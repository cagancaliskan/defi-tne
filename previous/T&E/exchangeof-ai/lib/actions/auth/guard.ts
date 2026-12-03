/* The shape every Server Action in P2 is built on.

   COMMON.md §9, and the pattern from İşler/LISEUP/management_app/lib/actions/arama.ts: the
   guard is the FIRST line, zod is the boundary, the client's idempotency key is required
   on anything that mutates, one `audit_event` is written per action, and an error is
   logged with a code and never turned into an empty result.

   `guarded()` puts all five on one path so no action can quietly skip one:

     guarded({ action: 'auth.invite_member', permission: 'settings.members.write',
               schema: InviteInput, form }, async ({ session, input, audit }) => { … })

   It returns an `ActionState`, never throws at the caller, and distinguishes a REFUSAL
   (the rules working — rendered in --critical with the corpus rule) from an ERROR (the
   system failing). Both are audited: the refusal especially, because a refusal we cannot
   prove we made is a refusal that did not happen.

   This module is NOT `"use server"`: it exports types and a helper, and a `"use server"`
   file may export only async functions. */
import type { z } from 'zod'

import type { OrgType } from '@/domain/enums'
import { assert, IMPERSONATION_REFUSED, permissionRefusal } from '@/lib/auth/access'
import { AUTHORITY_ROLE, ROLES_BY_ORG_TYPE, type Permission, type Role } from '@/lib/auth/roles'
import { NotPermitted, NotSignedIn, requireSession, type AppSession } from '@/lib/auth/session'
import { failed, invalid, ok, refused, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { log } from '@/lib/log'
import { isStepUpRequired, STEP_UP_REQUIRED } from '@/lib/auth/step-up'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'

/* `step_up_required` (SECURITY-R1 SEC-011) joins AUTH_REFUSALS in components/auth/refusals.ts
   with the Wave 1 lane that owns that file (SECURITY-R1 §5, W1-L3). Until it does, the code
   travels as the string it already is — the audit row, the refusal and the form all carry
   `step_up_required` — and this is the one place the catalogue's type is widened for it. */
const STEP_UP_CODE = STEP_UP_REQUIRED as string as AuthRefusalCode

/* A HELD SESSION (SECURITY-R1 SEC-011, SEC-015; lib/auth/access.ts "A HELD SESSION"). `assert`
   throws the hold's own code and `permissionRefusal` hands it back as `hold`; this guard answers
   with it — `mfa_required` or `trading_prohibition_stale` — rather than `permission_denied`, so
   the form can say what to do. `trading_prohibition_stale` is already in AUTH_REFUSALS;
   `mfa_required` joins it with W1-L3 (the same widening as `step_up_required` above). */
function refusalCode(r: { code: AuthRefusalCode | 'permission_denied' | 'impersonation_refused'; hold?: 'mfa_required' | 'trading_prohibition_stale' | null }): AuthRefusalCode {
  return r.hold ? (r.hold as string as AuthRefusalCode) : r.code
}

/** Thrown inside a handler to return a refusal with its corpus rule and an audit row. */
export class Refused extends Error {
  readonly code: AuthRefusalCode
  readonly detail?: string
  constructor(code: AuthRefusalCode, detail?: string) {
    super(code)
    this.name = 'Refused'
    this.code = code
    this.detail = detail
  }
}

export type Handler<TInput, TOut> = (ctx: {
  session: AppSession
  input: TInput
  /** Writes an extra audit row inside the action (a step, a mock call). */
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>
}) => Promise<TOut>

export type GuardOptions<TSchema extends z.ZodType> = {
  /** The `audit_event.action` for this action. Registered in registry.ts. */
  action: string
  /** Null for the three actions a signed-out visitor performs (sign in, sign up, reset). */
  permission: Permission | null
  schema: TSchema
  form: FormData
  /** Mutating actions require the client key; a pure read may set this false. */
  requireIdempotencyKey?: boolean
  /** `tenant:<id>`, `waitlist_entry:<id>` — filled in by the handler when it knows. */
  resource?: string
  /** What the idempotency store KEEPS for a replay (SECURITY-R1 SEC-045). The first caller
   *  always gets the handler's own state; a double submit gets `persist(state)`. An action
   *  whose answer carries a secret — a report link's token, a TOTP enrolment URI, recovery
   *  codes — strips it here, so the secret is shown once and never written to
   *  `ops.idempotency_key`. Omitted: the state is stored as it is. */
  persist?: (state: ActionState) => ActionState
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

   An impersonated session carries the user id of the person being impersonated, so every row
   it wrote read as that person's: an ops_admin acting as a customer owner signed the finality
   acknowledgement, and `core.acknowledgement.signed_by` and the audit row both named the owner
   and nobody else. Every row this wrapper writes for an impersonated session — the step rows
   the handler writes through `audit`, the outcome row, a refusal, an error — now carries
   `impersonatedBy`, the administrator's own user id, last so a handler's detail cannot
   overwrite it. A session that is the person's own is untouched: its detail is byte for byte
   what it was, so no existing chain reads differently.

   Every row goes through `auditFor(session)`, whose `audit(action, resource, meta)` is called
   with the literal detail at each site — the shape tests/perimeter/tenant-audit-no-screening
   reads — and whose inner `write` hands the stamped detail to `writeAudit` untouched. */
type AuditMeta = Record<string, string | number | boolean | null>

function stamped(session: AppSession | null, meta: AuditMeta | undefined): AuditMeta | undefined {
  const by = session?.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

/** The audit writer for one session's rows: its organisation's chain, its user, its address,
 *  and the impersonator stamped on when there is one. */
function auditFor(session: AppSession | null) {
  const write = (action: string, resource: string | undefined, meta: AuditMeta | undefined) =>
    writeAudit({ tenantId: session?.organizationId ?? null, actorUserId: session?.userId ?? null, action, resource, ip: session?.ip ?? null, meta })
  return (action: string, resource?: string, meta?: AuditMeta) => write(action, resource, stamped(session, meta))
}

/* WHO MAY BE IMPERSONATED AT ALL (08 §6; lib/actions/auth/impersonate.ts), as one predicate so
   the page that draws the control and the action that performs it cannot disagree. `orgTypes`
   is every organisation type the person holds a seat in (`memberOrgTypes`). An index seat is
   GOV3's `barrier_crossing`; a staff, provider or regulator seat — alone or beside a customer
   seat — and no seat at all are `impersonation_refused`; a person whose every seat is in a
   customer organisation answers null. */
export function impersonationTargetRefusal(orgTypes: readonly string[]): 'barrier_crossing' | 'impersonation_refused' | null {
  if (orgTypes.includes('benchmark_admin')) return 'barrier_crossing'
  if (orgTypes.length === 0 || orgTypes.some((t) => t !== 'customer')) return 'impersonation_refused'
  return null
}

/* AN IMPERSONATED SESSION ACTS ON NOTHING — NOT EVEN ON THE PERSON'S OWN ACCOUNT (Wave 0
   round 4, verdict3-0 #3).

   `assert` refuses every held write under impersonation (lib/auth/access.ts), but an action
   declared `permission: null` never reaches `assert`. Those are the self-service ones, whose
   subject is `session.userId` — and under impersonation that id is the CUSTOMER's. So
   `revokeOtherSessionsAction` ended the customer's real sessions on every device, and
   `changePasswordAction` would change the customer's password, each recorded as the
   customer's own act.

   So a `permission: null` action is refused under impersonation too — the same code, rule,
   sentence and audit row as a held write — unless it is one of the three below, which act on
   the impersonated SESSION rather than on the person: ending it, handing it back, and
   choosing which of the person's organisations it looks at. Over HTTP lib/auth/server.ts
   leaves it only the first two (`IMPERSONATION_HTTP_ALLOWED`: get-session and sign-out);
   set-active is a Server Action alone since debt register #51 closed the HTTP door.
   The list is keyed on the audit action and lives here, in one place, so no action can opt
   itself out from its own file. */
export const IMPERSONATION_ALLOWED_ACTIONS: ReadonlySet<string> = new Set([
  'auth.sign_out',
  'auth.impersonate.stop',
  'auth.organization.set_active',
])

/** True when this session is an impersonation and a `permission: null` action is not one it
 *  may perform (see above). */
export function refusedSelfServiceWhileImpersonating(session: AppSession, action: string): boolean {
  return (session.impersonatedBy ?? null) !== null && !IMPERSONATION_ALLOWED_ACTIONS.has(action)
}

/* ONLY AN OWNER MAKES, CHANGES OR REMOVES AN OWNER (ADR-11; ADR-0003 #9; Wave 0 round 4,
   verdict3-0 #4, verdict3-1 #5).

   `settings.members.write` is held by `owner` and by `admin`. Without this rule an admin
   promoted themselves — or anyone — to owner, demoted an owner, or removed one, and the
   invitation's own `owner_by_owner_only` was a detour away: invite as viewer, then promote.
   The owner-equivalent seat is per organisation type; the action (lib/actions/auth/members.ts)
   refuses, and the page (settings/members) does not offer what the action would refuse. */
const OWNER_ROLE: Readonly<Record<OrgType, Role>> = {
  customer: 'owner',
  provider: 'account_owner',
  te_staff: 'ops_admin',
  benchmark_admin: 'index_admin',
  regulator_readonly: 'reader',
}

/** The seat that runs an organisation of this type. */
export function ownerRoleOf(orgType: OrgType | null): Role {
  return orgType === null ? 'owner' : OWNER_ROLE[orgType]
}

/** `owner_by_owner_only` when any of `roles` — the role a seat holds now, the role it would
 *  hold — is the organisation's owner-equivalent and the session's own seat is not; null
 *  otherwise. */
export function ownerSeatRefusal(
  session: { role: string | null; orgType: OrgType | null },
  roles: readonly (string | null)[],
): 'owner_by_owner_only' | null {
  const owner = ownerRoleOf(session.orgType)
  return session.role !== owner && roles.some((r) => r === owner) ? 'owner_by_owner_only' : null
}

/* ONLY AN OWNER APPOINTS A SIGNING OR BUYING OFFICER (SECURITY-R2 SEC2-002; F1; ADR-0003 #9).

   `signing_officer` and `buyer_officer` hold exactly the verbs of the `sign` and `buy` grants
   (lib/auth/roles.ts `GRANT_PERMS` is derived from them), and a grant is an owner's decision at
   both layers (`settings.authority.grant`; 0101 `grant_by_owner_only`). The officer seat was the
   side door: an admin — who holds `settings.members.write` — could invite a mailbox of their own
   as a signing officer, or turn a viewer into one, and sell or buy the company's capacity with
   no owner deciding it. So the seat follows the grant: in a customer organisation an officer
   seat is offered, made, changed or unmade by an owner only (`officer_by_owner_only`), and 0106
   refuses every path that forgets — the invitation row, the role change, the seat an
   invitation becomes. An owner-made officer is not demoted by an admin either.

   The TRADER (`trader`, Round 3 · Stage 3) holds both of those verb sets at once, so it is the same
   kind of seat: an owner's to offer, make, change and unmake (0107 §2 adds it to 0106's list). */
export const OFFICER_ROLES: readonly Role[] = [...Object.values(AUTHORITY_ROLE), 'trader']

/** The refusal a seat change meets for the session: `owner_by_owner_only` (ADR-11) first, then
 *  `officer_by_owner_only` when any of `roles` — the role held now, the role it would hold — is
 *  an officer seat of a customer organisation and the session's own seat is not an owner; null
 *  when the session may make the change. */
export function authoritySeatRefusal(
  session: { role: string | null; orgType: OrgType | null },
  roles: readonly (string | null)[],
): 'owner_by_owner_only' | 'officer_by_owner_only' | null {
  const owner = ownerSeatRefusal(session, roles)
  if (owner !== null) return owner
  if (session.orgType !== 'customer' || session.role === ownerRoleOf('customer')) return null
  return roles.some((r) => r !== null && (OFFICER_ROLES as readonly string[]).includes(r)) ? 'officer_by_owner_only' : null
}

/** The roles this session may offer or give a seat — its organisation's own, minus what
 *  `authoritySeatRefusal` refuses it. The one list People and Invite draw their role choices
 *  from (W4-L2), so a page never offers what the action would refuse. */
export function assignableRoles(session: { role: string | null; orgType: OrgType | null }): readonly Role[] {
  if (session.orgType === null) return []
  const own: readonly Role[] = ROLES_BY_ORG_TYPE[session.orgType]
  return own.filter((r) => authoritySeatRefusal(session, [r]) === null)
}

/** The one wrapper. Guard → zod → idempotency → work → audit → ActionState. */
export async function guarded<TSchema extends z.ZodType>(
  opts: GuardOptions<TSchema>,
  handler: Handler<z.output<TSchema>, ActionState>,
): Promise<ActionState> {
  const raw = formToObject(opts.form)
  const parsed = opts.schema.safeParse(raw)
  if (!parsed.success) {
    return invalid(fieldErrors(parsed.error))
  }
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('auth.action.missing_idempotency_key', { action: opts.action })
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
      // impersonated session (lib/auth/access.ts).
      const r = permissionRefusal(session, e.code, opts.permission)
      const ref = await audit(opts.action, opts.resource, r.meta)
      return refused(refusalCode(r), ref ?? undefined, r.detail)
    }
    throw e
  }

  if (opts.permission === null && refusedSelfServiceWhileImpersonating(session, opts.action)) {
    const r = permissionRefusal(session, IMPERSONATION_REFUSED, null)
    const ref = await audit(opts.action, opts.resource, r.meta)
    return refused(r.code, ref ?? undefined, r.detail)
  }

  try {
    const key = input.idempotencyKey ?? `${opts.action}:${session.userId}:${session.sessionId}`
    const { value, replayed } = await withIdempotency(
      key,
      opts.action,
      () => handler({ session, input, audit }),
      { id: session.organizationId ?? session.userId, tenantId: session.organizationId },
      { persist: opts.persist },
    )
    if (!replayed) {
      /* A RETURNED failure or refusal names its code on the row and carries the row's id back
         (Wave 0 round 3). A handler that answers `failed('not_found')` — the KYB steps, for a
         check that is not this organisation's — would otherwise leave one row reading
         `{ outcome: 'error' }` with no reason, and a banner telling the reader to quote a
         reference that was never given to it. One row either way: the id is this one's. */
      const ref =
        value.status === 'error' || value.status === 'refused'
          ? await audit(opts.action, opts.resource, { outcome: value.status, reason: value.code })
          : await audit(opts.action, opts.resource, { outcome: value.status })
      if ((value.status === 'error' || value.status === 'refused') && value.ref === undefined && ref) return { ...value, ref }
    }
    return value
  } catch (e) {
    return await toState(e, { action: opts.action, resource: opts.resource, session })
  }
}

/** The same guard for the three actions a signed-out visitor performs. No session, no
 *  permission — but the zod boundary, the idempotency key and the audit row all stay. */
export async function guardedPublic<TSchema extends z.ZodType>(
  opts: Omit<GuardOptions<TSchema>, 'permission'>,
  handler: (ctx: {
    input: z.output<TSchema>
    audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>
  }) => Promise<ActionState>,
): Promise<ActionState> {
  const parsed = opts.schema.safeParse(formToObject(opts.form))
  if (!parsed.success) return invalid(fieldErrors(parsed.error))
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }
  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('auth.action.missing_idempotency_key', { action: opts.action })
    return failed('missing_idempotency_key')
  }

  const audit = (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) =>
    writeAudit({ tenantId: null, actorUserId: null, action, resource, meta })

  try {
    const key = input.idempotencyKey ?? `${opts.action}:signed-out`
    const { value, replayed } = await withIdempotency(key, opts.action, () => handler({ input, audit }), null, { persist: opts.persist })
    if (!replayed) await audit(opts.action, opts.resource, { outcome: value.status })
    return value
  } catch (e) {
    return await toState(e, { action: opts.action, resource: opts.resource, session: null })
  }
}

async function toState(
  e: unknown,
  ctx: { action: string; resource?: string; session: AppSession | null },
): Promise<ActionState> {
  const audit = auditFor(ctx.session)
  if (e instanceof Refused) {
    const ref = await audit(ctx.action, ctx.resource, { outcome: 'refused', reason: e.code })
    return refused(e.code, ref ?? undefined, e.detail)
  }
  /* SECURITY-R1 SEC-011: `requireStepUp` inside a handler. Checked before `NotPermitted`,
     which it also is, so the form gets its own code — "Confirm it's you to continue." and the
     link to /account/confirm — rather than the generic permission refusal. */
  if (ctx.session !== null && isStepUpRequired(e)) {
    const ref = await audit(ctx.action, ctx.resource, { outcome: 'refused', reason: 'step_up_required', confirmedBefore: Boolean(ctx.session.stepUpAt) })
    return refused(STEP_UP_CODE, ref ?? undefined)
  }
  /* A handler that asserts a verb of its own (a scope-specific one, say) and is refused gets
     the same answer as the guard's own check (Wave 0 round 4, verdict3-0 #7): the refusal
     code — `impersonation_refused` for a held write under impersonation, which this used to
     flatten into `permission_denied` — and an audit row. It used to write no row at all. */
  if (e instanceof NotPermitted) {
    if (ctx.session === null) {
      const ref = await audit(ctx.action, ctx.resource, { outcome: 'refused', reason: 'permission_denied', permission: e.code })
      return refused('permission_denied', ref ?? undefined, e.code)
    }
    const r = permissionRefusal(ctx.session, e.code, null)
    const ref = await audit(ctx.action, ctx.resource, r.meta)
    return refused(refusalCode(r), ref ?? undefined, r.detail)
  }
  if (e instanceof NotSignedIn) return failed('not_signed_in')

  // Never swallowed, never rendered raw: the code is what the reader quotes, the detail
  // goes to the log, redacted.
  const ref = await audit(ctx.action, ctx.resource, { outcome: 'error' })
  log.error('auth.action.failed', { action: ctx.action, resource: ctx.resource, ref, error: e })
  return failed('action_failed', ref ?? undefined)
}

export { ok, refused, failed, invalid }
