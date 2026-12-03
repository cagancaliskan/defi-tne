/* The shape the "capacities I want" Server Actions are built on (Round 3 · Stage 6, lane C;
   lib/actions/market/wants.ts).

   The same five things on one path as every area's guard (COMMON.md §9; the long form is
   lib/actions/register/guard.ts): the guard is the first line, zod v4 is the boundary, the
   client's idempotency key is required, one `audit_event` is written per action (the impersonator
   stamped on, the owner's grant named), and an error is logged with a code and never turned into
   an empty result.

   Its own state and refusal list, because these switches are neither the Register's nor the
   buyer's: a want is one person's preference about the market, and its one product refusal —
   `instrument_not_open` (a rule refused in writing, Bedrock) — belongs to no other catalogue. The
   client islands (components/market/follow-switch.tsx) import the TYPES only.

   NOT a `"use server"` file: it exports types and helpers, and a `"use server"` module may export
   only async functions. */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import { grantBehind, withGrant } from '@/lib/auth/grant-audit'
import type { Permission } from '@/lib/auth/roles'
import { activeTenant, NotPermitted, NotSignedIn, requireSession, type AppSession, type TenantContext } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'

/** Every refusal a want action can return. The sentence for each is
 *  `market-common.follow.refused.<code>` in both locales. */
export const WANT_REFUSALS = {
  /** 0915; a rule refused in writing (Bedrock) or none in force: nothing will be offered or asked. */
  instrument_not_open: '0915 — only an instrument open on the board can be followed',
  /** 20 §7: buying starts at T1, so being told about an offer does too. */
  tier_required: '20 §7 — a buyer is T1 or above',
  permission_denied: 'integrity §2.3 — the static permission matrix',
  impersonation_refused: '08 §6 — an impersonated session only reads: a preference is the person’s own',
  not_found: 'Invariant 14 — a row outside this person does not exist for this session',
} as const

export type WantRefusalCode = keyof typeof WANT_REFUSALS

export type WantState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string }
  | { readonly status: 'invalid'; readonly fields: Readonly<Record<string, string>> }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: WantRefusalCode; readonly ref?: string; readonly detail?: string }

export const WANT_IDLE: WantState = { status: 'idle' }

/** Thrown inside a handler to return a refusal with an audit row. */
export class WantRefused extends Error {
  readonly code: WantRefusalCode
  readonly detail?: string
  constructor(code: WantRefusalCode, detail?: string) {
    super(code)
    this.name = 'WantRefused'
    this.code = code
    this.detail = detail
  }
}

type AuditMeta = Record<string, string | number | boolean | null>

export type WantHandler<TInput> = (ctx: {
  session: AppSession
  tenant: TenantContext
  input: TInput
  audit: (action: string, resource?: string, meta?: AuditMeta) => Promise<string | null>
}) => Promise<WantState>

export type WantGuardOptions<TSchema extends z.ZodType> = {
  action: string
  permission: Permission
  schema: TSchema
  form: FormData
  resource?: string
}

function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of form.entries()) if (typeof v === 'string' && !(k in out)) out[k] = v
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

/* An impersonation is never recorded as the person's own act (verdict2-0 #2): every row this
   guard writes for one carries `impersonatedBy`, set last. */
function stamped(session: AppSession, meta: AuditMeta | undefined): AuditMeta | undefined {
  const by = session.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

function auditFor(session: AppSession, permission: Permission | null) {
  const grant = permission === null ? null : grantBehind(session, permission)
  return (action: string, resource?: string, meta?: AuditMeta) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, actorRole: session.role, action, resource, ip: session.ip, meta: withGrant(grant, stamped(session, meta)) })
}

/** Guard → zod → tenant → idempotency → work → audit → WantState. */
export async function guardedWant<TSchema extends z.ZodType>(opts: WantGuardOptions<TSchema>, handler: WantHandler<z.output<TSchema>>): Promise<WantState> {
  let session: AppSession
  try {
    session = await requireSession()
  } catch (e) {
    if (e instanceof NotSignedIn) return { status: 'error', code: 'not_signed_in' }
    throw e
  }

  try {
    assert(session, opts.permission)
  } catch (e) {
    if (e instanceof NotPermitted) {
      // `permission_denied`, or `impersonation_refused` for a write verb in an impersonated
      // session (lib/auth/access.ts) — both audited, both a refusal.
      const r = permissionRefusal(session, e.code, opts.permission)
      const ref = await auditFor(session, null)(opts.action, opts.resource, r.meta)
      return { status: 'refused', code: r.code, ref: ref ?? undefined, detail: r.detail }
    }
    throw e
  }

  const tenant = activeTenant(session)
  if (!tenant) return { status: 'error', code: 'no_active_organisation' }
  const audit = auditFor(session, opts.permission)

  const parsed = opts.schema.safeParse(formToObject(opts.form))
  if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error) }
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }
  if (!input.idempotencyKey) {
    log.error('market.want.missing_idempotency_key', { action: opts.action })
    return { status: 'error', code: 'missing_idempotency_key' }
  }

  try {
    const { value, replayed } = await withIdempotency(input.idempotencyKey, opts.action, () => handler({ session, tenant, input, audit }), { id: tenant.tenantId, tenantId: tenant.tenantId })
    if (!replayed) await audit(opts.action, opts.resource, { outcome: value.status })
    return value
  } catch (e) {
    if (e instanceof WantRefused) {
      const ref = await audit(opts.action, opts.resource, { outcome: 'refused', reason: e.code })
      return { status: 'refused', code: e.code, ref: ref ?? undefined, detail: e.detail }
    }
    if (e instanceof NotPermitted) return { status: 'refused', code: 'permission_denied', detail: e.code }
    if (e instanceof NotSignedIn) return { status: 'error', code: 'not_signed_in' }
    const ref = await audit(opts.action, opts.resource, { outcome: 'error' })
    log.error('market.want.action_failed', { action: opts.action, resource: opts.resource, ref, error: e })
    return { status: 'error', code: 'action_failed', ref: ref ?? undefined }
  }
}
