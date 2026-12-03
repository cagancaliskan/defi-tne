/* The shape every buyer-side Market Server Action is built on. Same five things on one
   path as P2's `lib/actions/auth/guard.ts` and A-register's `lib/actions/register/
   guard.ts` (COMMON.md §9): the guard is the first line, zod v4 is the boundary, the
   client's idempotency key is required on anything that mutates, one `audit_event` is
   written per action, and an error is logged with a code and never turned into an empty
   result. Carries this area's own refusal catalogue and hands the handler a tenant
   context so no action re-derives which organisation is active (ADR-08).

   NOT a `"use server"` file: it exports types and a helper, and a `"use server"` module
   may export only async functions. */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import { grantBehind, withGrant } from '@/lib/auth/grant-audit'
import type { Permission } from '@/lib/auth/roles'
import { activeTenant, NotPermitted, NotSignedIn, requireSession, type AppSession, type TenantContext } from '@/lib/auth/session'
import { failed, invalid, ok, refused, type MarketBuyerState } from '@/components/market/action-state'
import type { MarketBuyerRefusalCode } from '@/components/market/refusals'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'

/** Thrown inside a handler to return a refusal with its corpus rule and an audit row. */
export class Refused extends Error {
  readonly code: MarketBuyerRefusalCode
  readonly detail?: string
  constructor(code: MarketBuyerRefusalCode, detail?: string) {
    super(code)
    this.name = 'Refused'
    this.code = code
    this.detail = detail
  }
}

export type MarketBuyerHandler<TInput> = (ctx: {
  session: AppSession
  tenant: TenantContext
  input: TInput
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>
}) => Promise<MarketBuyerState>

export type MarketBuyerGuardOptions<TSchema extends z.ZodType> = {
  action: string
  permission: Permission
  schema: TSchema
  form: FormData
  requireIdempotencyKey?: boolean
  resource?: string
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
   state, the detail and the audit row every area's guard writes the same way — so an
   administrator acting as a buyer officer is not told the buyer officer's role lacks the verb.
   A NotPermitted a handler throws goes the same way, with its row. */
async function refuseNotPermitted(session: AppSession, thrownCode: string, permission: Permission | null, action: string, resource: string | undefined): Promise<MarketBuyerState> {
  const r = permissionRefusal(session, thrownCode, permission)
  const ref = await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action,
    resource,
    ip: session.ip,
    meta: stamped(session, r.meta),
  })
  return refused(r.code, ref ?? undefined, r.detail)
}

/** Guard → zod → tenant → idempotency → work → audit → MarketBuyerState. */
export async function guardedMarketBuyer<TSchema extends z.ZodType>(
  opts: MarketBuyerGuardOptions<TSchema>,
  handler: MarketBuyerHandler<z.output<TSchema>>,
): Promise<MarketBuyerState> {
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
    if (e instanceof NotPermitted) return refuseNotPermitted(session, e.code, opts.permission, opts.action, opts.resource)
    throw e
  }

  const tenant = activeTenant(session)
  if (!tenant) return failed('no_active_organisation')

  const parsed = opts.schema.safeParse(formToObject(opts.form))
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('market_buyer.action.missing_idempotency_key', { action: opts.action })
    return failed('missing_idempotency_key')
  }

  // W2-L1: an owner's act on a grant says so on its rows (lib/auth/grant-audit.ts).
  const grant = grantBehind(session, opts.permission)
  const audit = (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, actorRole: session.role, action, resource, ip: session.ip, meta: withGrant(grant, stamped(session, meta)) })

  try {
    const key = input.idempotencyKey ?? `${opts.action}:${session.userId}:${session.sessionId}`
    const { value, replayed } = await withIdempotency(key, opts.action, () => handler({ session, tenant, input, audit }), { id: session.organizationId ?? session.userId, tenantId: session.organizationId })
    if (!replayed) await audit(opts.action, opts.resource, { outcome: value.status })
    return value
  } catch (e) {
    if (e instanceof Refused) {
      const ref = await audit(opts.action, opts.resource, { outcome: 'refused', reason: e.code })
      return refused(e.code, ref ?? undefined, e.detail)
    }
    if (e instanceof NotPermitted) return refuseNotPermitted(session, e.code, null, opts.action, opts.resource)
    if (e instanceof NotSignedIn) return failed('not_signed_in')
    const ref = await audit(opts.action, opts.resource, { outcome: 'error' })
    log.error('market_buyer.action.failed', { action: opts.action, resource: opts.resource, ref, error: e })
    return failed('action_failed', ref ?? undefined)
  }
}

export { ok, refused, failed, invalid }
