/* The shape every index Server Action is built on — the same five-part discipline as
   lib/actions/auth/guard.ts (P2): guard first, zod boundary, client idempotency key, one
   audit_event, refusal ≠ error. `writeAudit` and `withIdempotency` are P2's shared
   primitives and are reused, not copied.

   Two things are specific to this area:
     · a database refusal raised by P1's guards (`gov1_entity_missing: …`,
       `series_suspended: …`, `oversight_composition: …`) or by `market.refuse()`
       (DETAIL `reason=<code>`) is lifted into the same `{code, rule}` REFUSAL shape, never
       an error — the rule working is not the system failing;
     · the handler receives the session context `asIndex` needs, so no action can open a
       transaction as anything but app_index (ADR-10).

   NOT "use server": it exports a class and helpers. */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { NotPermitted, NotSignedIn, requireSession, type AppSession } from '@/lib/auth/session'
import { failed, invalid, ok, refused, type IndexActionState } from '@/components/index/action-state'
import { isIndexRefusalCode, type IndexRefusalCode } from '@/components/index/refusals'
import { isStepUpRequired, STEP_UP_REQUIRED } from '@/lib/auth/step-up'
import { log } from '@/lib/log'
import { writeAudit, type AuditInput } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'
import { pgMessage } from '@/lib/queries/index/sql'

export class Refused extends Error {
  readonly code: IndexRefusalCode
  readonly detail?: string
  constructor(code: IndexRefusalCode, detail?: string) {
    super(code)
    this.name = 'Refused'
    this.code = code
    this.detail = detail
  }
}

export type AuditMeta = Record<string, string | number | boolean | null>

/* AN IMPERSONATION IS NEVER RECORDED AS THE PERSON'S OWN ACT (Wave 0 round 3, verdict2-0 #2).
   An impersonated session carries the id of the person being impersonated, so every row it
   wrote read as theirs alone. Every row this wrapper writes for one — the handler's step rows,
   the outcome, a refusal, an error — carries `impersonatedBy`, set last so no handler detail
   overwrites it. A session that is the person's own writes exactly the detail it always did.
   The same stamp is in every area's guard (lib/actions/auth/guard.ts has the long form). */
function stamped(session: AppSession, meta: AuditMeta | undefined): AuditMeta | undefined {
  const by = session.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

/* THE INDEX ADMINISTRATOR'S ROWS ARE WRITTEN AS app_index (debt #46; 0052). Every row this wrapper
   writes for an index seat goes on its organisation's chain as `chain: 'index'` — an index
   transaction (lib/queries/auth/audit.ts `writeIndexAudit`): 0052 takes that chain out of the
   operating side's reach, so a staff transaction could no longer write it. A session of any other
   kind that reaches an index action — a staff or customer seat refused for want of the verb —
   writes on its own chain, as every other area does. tests/perimeter/index-audit-writes.test.ts
   holds the index area to this. */
function auditWriterFor(session: AppSession): (input: AuditInput) => Promise<string | null> {
  const chain = session.orgType === 'benchmark_admin' ? ({ chain: 'index' } as const) : {}
  return (input) => writeAudit({ ...input, ...chain })
}

export type Handler<TInput> = (ctx: {
  session: AppSession
  input: TInput
  audit: (action: string, resource?: string, meta?: AuditMeta) => Promise<string | null>
}) => Promise<IndexActionState>

export type GuardOptions<TSchema extends z.ZodType> = {
  action: string
  permission: Permission
  schema: TSchema
  form: FormData
  resource?: string
}

export function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of form.entries()) {
    if (typeof v !== 'string') continue
    const prior = out[k]
    if (prior === undefined) out[k] = v
    else if (Array.isArray(prior)) prior.push(v)
    else out[k] = [prior, v]
  }
  return out
}

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const path = issue.path.join('.') || '_'
    if (!(path in out)) out[path] = issue.message
  }
  return out
}

/** A database refusal, lifted: P1's guards put the code before the first colon; the
 *  market.refuse() helper carries `reason=<code>` in DETAIL. */
export function refusalFromDb(e: unknown): { code: IndexRefusalCode; detail: string } | null {
  if (typeof e !== 'object' || e === null) return null
  const detail = (e as { detail?: unknown }).detail
  if (typeof detail === 'string') {
    const m = /reason=([a-z0-9_]+)/.exec(detail)
    if (m && isIndexRefusalCode(m[1])) return { code: m[1], detail: pgMessage(e) ?? m[1] }
  }
  const msg = pgMessage(e)
  if (!msg) return null
  const head = /^([a-z0-9_]+)(?::| —)/.exec(msg)
  if (head && isIndexRefusalCode(head[1])) return { code: head[1], detail: msg }
  return null
}

export async function guarded<TSchema extends z.ZodType>(
  opts: GuardOptions<TSchema>,
  handler: Handler<z.output<TSchema>>,
): Promise<IndexActionState> {
  const parsed = opts.schema.safeParse(formToObject(opts.form))
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (!input.idempotencyKey) {
    log.error('index.action.missing_idempotency_key', { action: opts.action })
    return failed('missing_idempotency_key')
  }

  let session: AppSession
  try {
    session = await requireSession()
  } catch (e) {
    if (e instanceof NotSignedIn) return failed('not_signed_in')
    throw e
  }

  try {
    assert(session, opts.permission)
  } catch (e) {
    if (e instanceof NotPermitted) {
      // `permission_denied`, or `impersonation_refused` for any verb that is not a read in an
      // impersonated session (lib/auth/access.ts).
      const r = permissionRefusal(session, e.code, opts.permission)
      const ref = await auditWriterFor(session)({
        tenantId: session.organizationId,
        actorUserId: session.userId,
        actorRole: session.role,
        action: opts.action,
        resource: opts.resource,
        ip: session.ip,
        meta: stamped(session, r.meta),
      })
      return refused(r.code, ref ?? undefined, r.detail)
    }
    throw e
  }

  const write = auditWriterFor(session)
  const audit = (action: string, resource?: string, meta?: AuditMeta) =>
    write({ tenantId: session.organizationId, actorUserId: session.userId, actorRole: session.role, action, resource, ip: session.ip, meta: stamped(session, meta) })

  try {
    /* SCOPED (SECURITY-R1 SEC-045): the key is namespaced by the member's organisation before it
       reaches ops.idempotency_key (lib/queries/auth/idempotency.ts has the long form). */
    const { value, replayed } = await withIdempotency(input.idempotencyKey, opts.action, () => handler({ session, input, audit }), {
      id: session.organizationId ?? session.userId,
      tenantId: session.organizationId,
    })
    if (!replayed) await audit(opts.action, opts.resource, { outcome: value.status, ...(value.status === 'refused' ? { reason: value.code } : {}) })
    return value
  } catch (e) {
    /* SECURITY-R1 SEC-011: the four-eyes approval (`index.override`) asks for a confirmation in
       the last ten minutes (`requireStepUp`). Its own code and an audit row, before the generic
       NotPermitted branch, which it also is. The cast holds until components/index/refusals.ts
       (W1) carries `step_up_required`; the sentence is `index.refusal.step_up_required`. */
    if (isStepUpRequired(e)) {
      const ref = await audit(opts.action, opts.resource, { outcome: 'refused', reason: 'step_up_required', confirmedBefore: Boolean(session.stepUpAt) })
      return refused(STEP_UP_REQUIRED as IndexRefusalCode, ref ?? undefined)
    }
    const lifted = e instanceof Refused ? { code: e.code, detail: e.detail } : refusalFromDb(e)
    if (lifted) {
      const ref = await audit(opts.action, opts.resource, { outcome: 'refused', reason: lifted.code })
      return refused(lifted.code, ref ?? undefined, lifted.detail)
    }
    if (e instanceof NotPermitted) return refused('permission_denied', undefined, e.code)
    const ref = await audit(opts.action, opts.resource, { outcome: 'error' })
    log.error('index.action.failed', { action: opts.action, resource: opts.resource, ref, error: e })
    return failed('action_failed', ref ?? undefined)
  }
}

export { ok, refused, failed, invalid }
