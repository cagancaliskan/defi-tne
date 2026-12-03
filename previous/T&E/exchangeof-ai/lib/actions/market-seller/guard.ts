/* The shape every Server Action in this package is built on.

   Same five things on one path as P2's `lib/actions/auth/guard.ts` — guard first line,
   zod at the boundary, the client's idempotency key on anything that mutates, one
   `audit_event` per action, an error logged with a code and never turned into an empty
   result — reusing P2's primitives (`requireSession`, `assert`, `withIdempotency`,
   `writeAudit`) rather than re-implementing them.

   It is a separate wrapper for exactly one reason: the refusal CODE. P2's `Refused`
   carries `AuthRefusalCode`, a closed union of auth's own refusals, and this package
   refuses for reasons the corpus wrote about a market (`./refusals`). A cast at each
   throw site would type-check and lie; a second wrapper over the same primitives keeps
   the catalogue honest and keeps `marketRefusalRule(code)` total.

   It also carries the seller context every action here needs: the active tenant, which
   `withSession` (P1) is handed, and which is null for a person with no seat.

   NOT `"use server"` — it exports types, a class and a helper, and a `"use server"` file
   may export only async functions. */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import { grantBehind, withGrant } from '@/lib/auth/grant-audit'
import { loadClockOverride } from '@/lib/db/client'
import type { Permission } from '@/lib/auth/roles'
import { NotPermitted, NotSignedIn, activeTenant, requireSession, type AppSession, type TenantContext } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'
import { failed, invalid, ok, refused, type MarketActionState } from './state'
import type { MarketSellerRefusalCode } from './refusals'

/** Thrown inside a handler to return a refusal with its corpus rule and an audit row. */
export class MarketRefused extends Error {
  readonly code: MarketSellerRefusalCode
  readonly detail?: string
  constructor(code: MarketSellerRefusalCode, detail?: string) {
    super(code)
    this.name = 'MarketRefused'
    this.code = code
    this.detail = detail
  }
}

/** Thrown when the person holds no seat at all — the caller sends them to the waitlist. */
export class NoActiveTenant extends Error {
  constructor() {
    super('no_active_tenant')
    this.name = 'NoActiveTenant'
  }
}

export type MarketHandler<TInput> = (ctx: {
  session: AppSession
  /** The active organisation: what `withSession` is handed (ADR-08, ADR-10). */
  tenant: TenantContext
  input: TInput
  /** Writes an extra audit row inside the action (a poll, a mock call, a transition). */
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>
}) => Promise<MarketActionState>

export type MarketGuardOptions<TSchema extends z.ZodType> = {
  /** The `audit_event.action`. Registered in `./registry.ts`. */
  action: string
  permission: Permission
  schema: TSchema
  form: FormData
  /** `listing:<id>`, `quote:<id>` — filled in by the handler when it knows. */
  resource?: string
  /** Mutating actions require the client key; a preview/read may set this false. */
  requireIdempotencyKey?: boolean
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
   state, the detail and the audit row every area's guard writes the same way. `can()` answered
   a bare false, so this wrapper said "your role does not carry this permission" to an
   administrator acting as a signing officer who does carry it. A NotPermitted a handler throws
   goes the same way, with its row. */
async function refuseNotPermitted(session: AppSession, thrownCode: string, permission: Permission | null, ctx: { action: string; resource?: string }): Promise<MarketActionState> {
  const r = permissionRefusal(session, thrownCode, permission)
  const ref = await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: ctx.action,
    resource: ctx.resource,
    ip: session.ip,
    meta: stamped(session, r.meta),
  })
  return refused(r.code, ref ?? undefined, r.detail)
}

/** The one wrapper. Guard → zod → idempotency → work → audit → MarketActionState. */
export async function marketGuarded<TSchema extends z.ZodType>(
  opts: MarketGuardOptions<TSchema>,
  handler: MarketHandler<z.output<TSchema>>,
): Promise<MarketActionState> {
  const parsed = opts.schema.safeParse(formToObject(opts.form))
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('market.action.missing_idempotency_key', { action: opts.action })
    return failed('missing_idempotency_key')
  }

  // The clock is a snapshot refreshed at each entry point (adapters/mock/clock.ts), so a
  // `pnpm clock advance` between two submits is seen by the second one.
  await loadClockOverride().catch(() => null)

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
    if (e instanceof NotPermitted) return refuseNotPermitted(session, e.code, opts.permission, { action: opts.action, resource: opts.resource })
    throw e
  }

  const tenant = activeTenant(session)
  if (!tenant) return failed('no_active_tenant')

  // W2-L1: an owner's act on a grant says so on its rows (lib/auth/grant-audit.ts).
  const grant = grantBehind(session, opts.permission)
  const audit = (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, action, resource, ip: session.ip, meta: withGrant(grant, stamped(session, meta)) })

  try {
    const key = input.idempotencyKey ?? `${opts.action}:${session.userId}:${session.sessionId}`
    // The handler AND its audit row are one unit of work under the key: a replay returns the
    // stored state (with the audit ref it already carries) and writes nothing new.
    const { value } = await withIdempotency(key, opts.action, async () => {
      const state = await handler({ session, tenant, input, audit })
      // A handler RETURNS a refusal (rather than throwing one) when the rows that record it
      // must survive — the declaration that names a credit broker, the poll that failed, the
      // red screen that counts towards 3-in-30-days. A throw inside the seller's transaction
      // would roll exactly that evidence back. The audit row is written here either way.
      const ref = await audit(opts.action, opts.resource ?? resourceOf(input), {
        outcome: state.status,
        code: 'code' in state && typeof state.code === 'string' ? state.code : null,
        detail: state.status === 'refused' ? (state.detail ?? null) : null,
      })
      if ((state.status === 'refused' || state.status === 'ok' || state.status === 'error') && !state.ref && ref) {
        return { ...state, ref } as MarketActionState
      }
      return state
    }, { id: session.organizationId ?? session.userId, tenantId: session.organizationId })
    return value
  } catch (e) {
    return toState(e, { action: opts.action, resource: opts.resource ?? resourceOf(input), session })
  }
}

/** `listing:<id>` / `rfq:<id>` / `envelope:<id>` from the validated input, for the audit row. */
function resourceOf(input: unknown): string | undefined {
  if (typeof input !== 'object' || input === null) return undefined
  const i = input as Record<string, unknown>
  if (typeof i.listingId === 'string') return `listing:${i.listingId}`
  if (typeof i.rfqId === 'string') return `rfq:${i.rfqId}`
  if (typeof i.envelopeId === 'string') return `envelope:${i.envelopeId}`
  if (typeof i.commitmentId === 'string') return `commitment:${i.commitmentId}`
  return undefined
}

async function toState(e: unknown, ctx: { action: string; resource?: string; session: AppSession }): Promise<MarketActionState> {
  if (e instanceof MarketRefused) {
    const ref = await writeAudit({
      tenantId: ctx.session.organizationId,
      actorUserId: ctx.session.userId,
      action: ctx.action,
      resource: ctx.resource,
      ip: ctx.session.ip,
      meta: stamped(ctx.session, { outcome: 'refused', reason: e.code, detail: e.detail ?? null }),
    })
    return refused(e.code, ref ?? undefined, e.detail)
  }
  if (e instanceof NotPermitted) return refuseNotPermitted(ctx.session, e.code, null, ctx)
  if (e instanceof NotSignedIn) return failed('not_signed_in')
  if (e instanceof NoActiveTenant) return failed('no_active_tenant')

  // A refusal the DATABASE raised. `market.refuse(code, message)` (0007) raises with the
  // code as SQLSTATE MESSAGE; the trigger is the real guard and its word is final, so the
  // action reports the trigger's own code rather than inventing a second vocabulary.
  const dbCode = dbRefusalCode(e)
  if (dbCode) {
    const ref = await writeAudit({
      tenantId: ctx.session.organizationId,
      actorUserId: ctx.session.userId,
      action: ctx.action,
      resource: ctx.resource,
      ip: ctx.session.ip,
      meta: stamped(ctx.session, { outcome: 'refused', reason: dbCode, source: 'database_guard' }),
    })
    return refused('transition_refused', ref ?? undefined, dbCode)
  }

  // Never swallowed, never rendered raw: the code is what the reader quotes, the detail
  // goes to the log, redacted.
  const ref = await writeAudit({
    tenantId: ctx.session.organizationId,
    actorUserId: ctx.session.userId,
    action: ctx.action,
    resource: ctx.resource,
    ip: ctx.session.ip,
    meta: stamped(ctx.session, { outcome: 'error' }),
  })
  log.error('market.action.failed', { action: ctx.action, resource: ctx.resource, ref, error: e })
  return failed('action_failed', ref ?? undefined)
}

/** `market.refuse(code, msg)` (0007) raises SQLSTATE 23514 with `DETAIL = 'reason=<code>'`.
 *  The DETAIL is what identifies OUR refusal: 23514 alone is any check violation, so a
 *  plain CHECK failure stays an error and only a guard's deliberate refusal is read back
 *  as one. */
export function dbRefusalCode(e: unknown): string | null {
  if (typeof e !== 'object' || e === null) return null
  const err = e as { code?: string; detail?: string }
  if (err.code !== '23514' || typeof err.detail !== 'string') return null
  const m = /^reason=([a-z][a-z0-9_]*)$/.exec(err.detail.trim())
  return m ? m[1] : null
}

export { ok, refused, failed, invalid }
