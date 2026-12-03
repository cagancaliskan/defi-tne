/* The shape every admin Server Action is built on — the same five-part discipline as
   lib/actions/auth/guard.ts (P2), which this package may not hand-edit: guard first line,
   zod boundary, idempotency key, one audit_event, refusal ≠ error. `writeAudit` and
   `withIdempotency` are P2's exported, provider-agnostic primitives, reused rather than
   duplicated (the same convention every wave-2 package's own guard.ts follows — see
   lib/actions/desk/guard.ts, which this file mirrors almost verbatim). */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { NotPermitted, NotSignedIn, requireSession, type AppSession } from '@/lib/auth/session'
import { failed, invalid, ok, refused, type AdminActionState } from '@/components/admin/action-state'
import type { AdminRefusalCode } from '@/components/admin/refusals'
import { log } from '@/lib/log'
import { isStepUpRequired, STEP_UP_REQUIRED } from '@/lib/auth/step-up'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'

/* SECURITY-R1 codes this guard answers with before W1-L6 adds them to ADMIN_REFUSALS
   (components/admin/refusals.ts; SECURITY-R1 §5): `step_up_required` (SEC-011), the holds'
   `mfa_required` / `trading_prohibition_stale`, and the lane's own refusals
   (`cannot_suspend_self`, `cannot_suspend_staff_org`, `mfa_reset_self`,
   `impersonation_reason_required`). They travel as the strings they are — the audit row, the
   refusal and the form all carry the same bytes — and this is the one place the catalogue's type
   is widened for them. */
export const adminCode = (c: string) => c as AdminRefusalCode

export class Refused extends Error {
  readonly code: AdminRefusalCode
  readonly detail?: string
  constructor(code: AdminRefusalCode, detail?: string) {
    super(code)
    this.name = 'Refused'
    this.code = code
    this.detail = detail
  }
}

export type Handler<TInput, TOut> = (ctx: {
  session: AppSession
  input: TInput
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>
}) => Promise<TOut>

export type GuardOptions<TSchema extends z.ZodType> = {
  action: string
  permission: Permission | null
  schema: TSchema
  form: FormData
  requireIdempotencyKey?: boolean
  resource?: string
  /** What the idempotency store keeps of a result that is shown once (SEC-045,
   *  lib/queries/auth/idempotency.ts): the reveal's address is returned to the reader and
   *  never stored — a double submit is answered with `persist(value)`. */
  persist?: (value: AdminActionState) => AdminActionState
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
function stamped(session: AppSession, meta: Record<string, string | number | boolean | null> | undefined): Record<string, string | number | boolean | null> | undefined {
  const by = session.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

/* A HELD WRITE UNDER IMPERSONATION IS `impersonation_refused`, NOT `permission_denied` (Wave 0
   round 4, verdict3-0 #6). `assert` (lib/auth/access.ts) refuses an impersonated session every
   verb that is not a read, with its own code; `permissionRefusal` turns either code into the
   state, the detail and the audit row every area's guard writes the same way. A NotPermitted a
   handler throws goes the same way, with its row — it used to come back with no row at all. */
async function refuseNotPermitted(session: AppSession, thrownCode: string, permission: Permission | null, ctx: { action: string; resource?: string }): Promise<AdminActionState> {
  const r = permissionRefusal(session, thrownCode, permission)
  const ref = await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: ctx.action,
    resource: ctx.resource,
    ip: session.ip,
    meta: stamped(session, r.meta),
  })
  // A held session answers with its hold's code (lib/auth/access.ts "A HELD SESSION").
  return refused(r.hold ? adminCode(r.hold) : r.code, ref ?? undefined, r.detail)
}

export async function guarded<TSchema extends z.ZodType>(
  opts: GuardOptions<TSchema>,
  handler: Handler<z.output<TSchema>, AdminActionState>,
): Promise<AdminActionState> {
  const raw = formToObject(opts.form)
  const parsed = opts.schema.safeParse(raw)
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('admin.action.missing_idempotency_key', { action: opts.action })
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
    if (opts.permission) assert(session, opts.permission)
  } catch (e) {
    if (e instanceof NotPermitted) return refuseNotPermitted(session, e.code, opts.permission, { action: opts.action, resource: opts.resource })
    throw e
  }

  const audit = (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, action, resource, ip: session.ip, meta: stamped(session, meta) })

  try {
    const key = input.idempotencyKey ?? `${opts.action}:${session.userId}:${session.sessionId}`
    const { value, replayed } = await withIdempotency(key, opts.action, () => handler({ session, input, audit }), { id: session.organizationId ?? session.userId, tenantId: session.organizationId }, { persist: opts.persist })
    if (!replayed) await audit(opts.action, opts.resource, { outcome: value.status })
    return value
  } catch (e) {
    return await toState(e, { action: opts.action, resource: opts.resource, session })
  }
}

async function toState(e: unknown, ctx: { action: string; resource?: string; session: AppSession }): Promise<AdminActionState> {
  if (e instanceof Refused) {
    const ref = await writeAudit({
      tenantId: ctx.session.organizationId,
      actorUserId: ctx.session.userId,
      action: ctx.action,
      resource: ctx.resource,
      ip: ctx.session.ip,
      meta: stamped(ctx.session, { outcome: 'refused', reason: e.code }),
    })
    return refused(e.code, ref ?? undefined, e.detail)
  }
  /* SEC-011: `requireStepUp` inside an admin handler. Checked before `NotPermitted`, which it
     also is, so the form gets "Confirm it's you to continue." and the link to /account/confirm
     rather than the generic permission refusal. */
  if (isStepUpRequired(e)) {
    const ref = await writeAudit({
      tenantId: ctx.session.organizationId,
      actorUserId: ctx.session.userId,
      action: ctx.action,
      resource: ctx.resource,
      ip: ctx.session.ip,
      meta: stamped(ctx.session, { outcome: 'refused', reason: 'step_up_required', confirmedBefore: Boolean(ctx.session.stepUpAt) }),
    })
    return refused(adminCode(STEP_UP_REQUIRED), ref ?? undefined)
  }
  if (e instanceof NotPermitted) return refuseNotPermitted(ctx.session, e.code, null, ctx)
  if (e instanceof NotSignedIn) return failed('not_signed_in')
  // SEC-033: a privileged act whose audit row could not be written did not happen.
  // By code, not `instanceof`: a test that replaces lib/queries/auth/audit still reaches it.
  if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'audit_unavailable') {
    log.error('admin.action.audit_unavailable', { action: ctx.action, resource: ctx.resource })
    return failed('audit_unavailable')
  }

  const ref = await writeAudit({
    tenantId: ctx.session.organizationId,
    actorUserId: ctx.session.userId,
    action: ctx.action,
    resource: ctx.resource,
    ip: ctx.session.ip,
    meta: stamped(ctx.session, { outcome: 'error' }),
  })
  log.error('admin.action.failed', { action: ctx.action, resource: ctx.resource, ref, error: e })
  return failed('action_failed', ref ?? undefined)
}

export { ok, refused, failed, invalid }
