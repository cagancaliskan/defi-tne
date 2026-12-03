/* The shape every Register Server Action is built on.

   The same five things on one path as P2's `lib/actions/auth/guard.ts` (COMMON.md §9):
   the guard is the first line, zod v4 is the boundary, the client's idempotency key is
   required on anything that mutates, one `audit_event` is written per action, and an error
   is logged with a code and never turned into an empty result.

   It carries this area's refusal catalogue (`components/register/refusals.ts`) rather than
   the auth one, and it hands the handler a tenant context so no action has to re-derive
   which organisation is active (ADR-08).

   NOT a `"use server"` file: it exports types and helpers, and a `"use server"` module may
   export only async functions. */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import { grantBehind, withGrant } from '@/lib/auth/grant-audit'
import type { Permission } from '@/lib/auth/roles'
import {
  activeTenant,
  NotPermitted,
  NotSignedIn,
  requireSession,
  type AppSession,
  type TenantContext,
} from '@/lib/auth/session'
import { failed, invalid, ok, refused, type RegisterState } from '@/components/register/action-state'
import type { RegisterRefusalCode } from '@/components/register/refusals'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'

/** Thrown inside a handler to return a refusal with its corpus rule and an audit row. */
export class Refused extends Error {
  readonly code: RegisterRefusalCode
  readonly detail?: string
  constructor(code: RegisterRefusalCode, detail?: string) {
    super(code)
    this.name = 'Refused'
    this.code = code
    this.detail = detail
  }
}

export type RegisterHandler<TInput> = (ctx: {
  session: AppSession
  tenant: TenantContext
  input: TInput
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>
}) => Promise<RegisterState>

export type RegisterGuardOptions<TSchema extends z.ZodType> = {
  action: string
  permission: Permission
  schema: TSchema
  form: FormData
  requireIdempotencyKey?: boolean
  resource?: string
  /** What a replay of this action is answered with, when it must be less than the first answer
   *  (SEC-045). The first caller always receives the whole state; `ops.idempotency_key` keeps
   *  `persist(state)`. `replayBody` below applies to every action whether or not this is set. */
  persist?: (state: RegisterState) => RegisterState
}

/* WHAT A REPLAY IS ANSWERED WITH (SECURITY-R1 SEC-045).

   The whole state used to go into `ops.idempotency_key.response`, which staff and the regulator
   can read and which outlives the request by a day. For `generateReportAction` that state's
   `detail` is the report's bearer link — `/r/<id>?t=<token>` — so the one secret
   lib/report/token.ts promises is "never stored" sat in a table for a day, readable by every
   staff seat. The first caller still receives the link; the stored copy (and therefore a double
   submit's answer) is the same `ok` without it. The rule is written on the shape, not on the one
   action, so a later action that returns a link in `detail` cannot store it by accident: any
   `detail` that carries a `?t=` / `&t=` bearer parameter is dropped from the stored copy. */
const BEARER_PARAM = /[?&]t=/

export function replayBody(state: RegisterState): RegisterState {
  if (state.status !== 'ok' && state.status !== 'refused') return state
  if (typeof state.detail !== 'string' || !BEARER_PARAM.test(state.detail)) return state
  const { detail: _dropped, ...rest } = state
  void _dropped
  return rest as RegisterState
}

function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of form.entries()) {
    if (typeof v !== 'string') {
      // A file arrives as a File; the CSV action reads it from the FormData itself.
      continue
    }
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
   The same stamp is in every area's guard (lib/actions/auth/guard.ts has the long form).
   `audit(action, resource, meta)` is called with the literal detail at every site, which is
   what tests/perimeter/tenant-audit-no-screening reads; `write` passes it on untouched. */
type AuditMeta = Record<string, string | number | boolean | null>

function stamped(session: AppSession, meta: AuditMeta | undefined): AuditMeta | undefined {
  const by = session.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

/** The audit writer for one session's rows, the impersonator stamped on when there is one — and,
 *  once the verb is known to be held, the owner's grant it rode on (W2-L1; lib/auth/grant-audit). */
function auditFor(session: AppSession, permission: Permission | null = null) {
  const grant = permission === null ? null : grantBehind(session, permission)
  const write = (action: string, resource: string | undefined, meta: AuditMeta | undefined) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, actorRole: session.role, action, resource, ip: session.ip, meta })
  return (action: string, resource?: string, meta?: AuditMeta) => write(action, resource, withGrant(grant, stamped(session, meta)))
}

/** Guard → zod → tenant → idempotency → work → audit → RegisterState. */
export async function guardedRegister<TSchema extends z.ZodType>(
  opts: RegisterGuardOptions<TSchema>,
  handler: RegisterHandler<z.output<TSchema>>,
): Promise<RegisterState> {
  let session: AppSession
  try {
    session = await requireSession()
  } catch (e) {
    if (e instanceof NotSignedIn) return failed('not_signed_in')
    throw e
  }

  const audit = auditFor(session)

  try {
    assert(session, opts.permission)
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

  const tenant = activeTenant(session)
  if (!tenant) return failed('no_active_organisation')
  const audited = auditFor(session, opts.permission)

  const parsed = opts.schema.safeParse(formToObject(opts.form))
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('register.action.missing_idempotency_key', { action: opts.action })
    return failed('missing_idempotency_key')
  }

  try {
    const key = input.idempotencyKey ?? `${opts.action}:${session.userId}:${session.sessionId}`
    // SEC-045: the key is scoped to the organisation (two tenants presenting one client token
    // each get their own answer), and the stored copy is the replay body, never a bearer link.
    const persist = opts.persist
    const { value, replayed } = await withIdempotency(
      key,
      opts.action,
      () => handler({ session, tenant, input, audit: audited }),
      { id: tenant.tenantId, tenantId: tenant.tenantId },
      { persist: (state) => replayBody(persist ? persist(state) : state) },
    )
    if (!replayed) await audited(opts.action, opts.resource, { outcome: value.status })
    return value
  } catch (e) {
    if (e instanceof Refused) {
      const ref = await audited(opts.action, opts.resource, { outcome: 'refused', reason: e.code })
      return refused(e.code, ref ?? undefined, e.detail)
    }
    if (e instanceof NotPermitted) return refused('permission_denied', undefined, e.code)
    if (e instanceof NotSignedIn) return failed('not_signed_in')
    const ref = await audited(opts.action, opts.resource, { outcome: 'error' })
    log.error('register.action.failed', { action: opts.action, resource: opts.resource, ref, error: e })
    return failed('action_failed', ref ?? undefined)
  }
}

export { ok, refused, failed, invalid }
