/* The shape every Compliance Server Action is built on — the same five-part discipline as
   lib/actions/auth/guard.ts (P2) and lib/actions/desk/guard.ts (P5-B), neither of which this
   package hand-edits: guard first line, zod boundary, idempotency key, one audit_event,
   refusal ≠ error. `writeAudit` and `withIdempotency` are P2's exported, provider-agnostic
   primitives, reused rather than duplicated.

   This module is NOT "use server": it exports types and a helper. */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { NotPermitted, NotSignedIn, requireSession, type AppSession } from '@/lib/auth/session'
import { failed, invalid, ok, refused, type ComplianceActionState } from '@/components/compliance/action-state'
import type { ComplianceRefusalCode } from '@/components/compliance/refusals'
import { isStepUpRequired, stepUpFresh, STEP_UP_REQUIRED } from '@/lib/auth/step-up'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'

export class Refused extends Error {
  readonly code: ComplianceRefusalCode | (string & {})
  readonly detail?: string
  constructor(code: ComplianceRefusalCode | (string & {}), detail?: string) {
    super(code)
    this.name = 'Refused'
    this.code = code
    this.detail = detail
  }
}

/** SECURITY-R2 SEC2-026 (SEC-033's contract): `{ required: true }` makes a row the act cannot
 *  happen without — a row the chain cannot record THROWS (`AuditUnavailable`) and the action
 *  answers `failed` instead of reporting an unrecorded decision as done. */
export type AuditOptions = { required?: boolean }

export type Handler<TInput, TOut> = (ctx: {
  session: AppSession
  input: TInput
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>, opts?: AuditOptions) => Promise<string | null>
}) => Promise<TOut>

export type GuardOptions<TSchema extends z.ZodType> = {
  action: string
  permission: Permission | null
  schema: TSchema
  form: FormData
  requireIdempotencyKey?: boolean
  resource?: string
  /** SECURITY-R2 SEC2-025: the act verifies a customer's terms or gives them back — the session
   *  must have confirmed it is its person in the last ten minutes (SEC-011, lib/auth/step-up.ts).
   *  Checked after the permission and before the handler: refused `step_up_required` with a row;
   *  the form links to `/account/confirm?next=<this page>` (hand-off H-8). An impersonated
   *  session is never fresh. The desk guard carries the same option (L6). */
  stepUp?: boolean
}

function formToObject(form: FormData): Record<string, unknown> {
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

/* AN IMPERSONATION IS NEVER RECORDED AS THE PERSON'S OWN ACT (Wave 0 round 3, verdict2-0 #2).
   An impersonated session carries the id of the person being impersonated, so every row it
   wrote read as theirs alone. Every row this wrapper writes for one — the handler's step rows,
   the outcome, a refusal, an error — carries `impersonatedBy`, set last so no handler detail
   overwrites it. A session that is the person's own writes exactly the detail it always did.
   The same stamp is in every area's guard (lib/actions/auth/guard.ts has the long form). */
type AuditMeta = Record<string, string | number | boolean | null>

function stamped(session: AppSession, meta: AuditMeta | undefined): AuditMeta | undefined {
  const by = session.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

/** The audit writer for one session's rows, the impersonator stamped on when there is one; a
 *  handler's decision row may be `required` (SEC2-026). */
function auditFor(session: AppSession) {
  const write = (action: string, resource: string | undefined, meta: AuditMeta | undefined, required: boolean) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, action, resource, ip: session.ip, meta, ...(required ? { required: true } : {}) })
  return (action: string, resource?: string, meta?: AuditMeta, opts?: AuditOptions) => write(action, resource, stamped(session, meta), opts?.required === true)
}

export async function guarded<TSchema extends z.ZodType>(
  opts: GuardOptions<TSchema>,
  handler: Handler<z.output<TSchema>, ComplianceActionState>,
): Promise<ComplianceActionState> {
  const raw = formToObject(opts.form)
  const parsed = opts.schema.safeParse(raw)
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('compliance.action.missing_idempotency_key', { action: opts.action })
    return failed('missing_idempotency_key')
  }

  let session: AppSession
  try {
    session = await requireSession()
  } catch (e) {
    if (e instanceof NotSignedIn) return failed('not_signed_in')
    throw e
  }

  const audit = auditFor(session)

  try {
    if (opts.permission) assert(session, opts.permission)
  } catch (e) {
    if (e instanceof NotPermitted) {
      // `permission_denied`, or `impersonation_refused` for any verb that is not a read in an
      // impersonated session (lib/auth/access.ts) — both audited, both a refusal.
      const r = permissionRefusal(session, e.code, opts.permission)
      const ref = await audit(opts.action, opts.resource, r.meta)
      return refused(r.code, ref ?? undefined, r.detail)
    }
    throw e
  }

  if (opts.stepUp && !stepUpFresh(session)) {
    const ref = await audit(opts.action, opts.resource, { outcome: 'refused', reason: STEP_UP_REQUIRED, confirmedBefore: Boolean(session.stepUpAt) })
    return refused(STEP_UP_REQUIRED, ref ?? undefined)
  }

  try {
    const key = input.idempotencyKey ?? `${opts.action}:${session.userId}:${session.sessionId}`
    /* SCOPED (SECURITY-R1 SEC-045): the key is namespaced by the caller's organisation (their
       own user when they hold no seat) before it reaches ops.idempotency_key, so two officers
       — or a staff and a customer form minting the same token — each get their own answer.
       lib/queries/auth/idempotency.ts has the long form. */
    const { value, replayed } = await withIdempotency(key, opts.action, () => handler({ session, input, audit }), {
      id: session.organizationId ?? session.userId,
      tenantId: session.organizationId,
    })
    if (!replayed) await audit(opts.action, opts.resource, { outcome: value.status })
    return value
  } catch (e) {
    return await toState(e, { action: opts.action, resource: opts.resource, session })
  }
}

async function toState(e: unknown, ctx: { action: string; resource?: string; session: AppSession }): Promise<ComplianceActionState> {
  const audit = auditFor(ctx.session)
  if (e instanceof Refused) {
    const ref = await audit(ctx.action, ctx.resource, { outcome: 'refused', reason: e.code })
    return refused(e.code, ref ?? undefined, e.detail)
  }
  /* SECURITY-R1 SEC-011: a handler that calls `requireStepUp` (every four-eyes approve and
     apply, the payout apply) is answered with its own code — "Confirm it's you to continue."
     and the link to /account/confirm — and an audit row, before the generic NotPermitted
     branch below, which it also is. */
  if (isStepUpRequired(e)) {
    const ref = await audit(ctx.action, ctx.resource, { outcome: 'refused', reason: 'step_up_required', confirmedBefore: Boolean(ctx.session.stepUpAt) })
    return refused(STEP_UP_REQUIRED, ref ?? undefined)
  }
  if (e instanceof NotPermitted) return refused('permission_denied', undefined, e.code)
  if (e instanceof NotSignedIn) return failed('not_signed_in')

  const ref = await audit(ctx.action, ctx.resource, { outcome: 'error' })
  log.error('compliance.action.failed', { action: ctx.action, resource: ctx.resource, ref, error: e })
  return failed('action_failed', ref ?? undefined)
}

export { ok, refused, failed, invalid }
