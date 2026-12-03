/* `assert(session, permission)` — the static permission matrix, applied.

   integrity §2.3. Two properties matter more than the code:

   1. It is STATIC. The matrix is `PERMS` in lib/auth/roles.ts, a literal, checked at
      compile time against the closed `Permission` union. There is no rule engine, no
      per-tenant override and no database lookup on the authorization path, so "who may do
      this?" is answerable by reading one file, which is what an auditor will ask for.
   2. It THROWS. An action that checks a permission and carries on with a narrower result
      is an action that will one day return the narrower result to someone who should have
      seen everything — or to someone who should have seen nothing. The refusal is the
      return value.

   Four-eyes verbs are not a permission check at all: holding the verb lets you REQUEST the
   action; performing it needs a second named person who also holds it and who does not own
   the revenue line (08 §6). `requireFourEyes` is the gate.

   GRANTS (W2 F1, ADR-0003 #9). The verb sets are still static; which customer owner also holds
   `sign` or `buy` is membership data, read with the seat at session start (`AppSession.grants`,
   lib/queries/auth/tenant.ts). `can(session, p)` is `permits(session, p)` (lib/auth/roles.ts)
   under the hold and the impersonation rule below — so an owner holding `buy` accepts a quote
   exactly as a buyer officer does, and a grant on any other seat confers nothing. */
import type { AuditAction } from '@/domain/audit'
import type { FourEyesKind } from '@/domain/enums'
import { ruleAdmits } from '@/lib/auth/page-read'
import { FOUR_EYES_PERMISSIONS, isFourEyes, isReadVerb, PERMS, permits, PROVIDER_ROLES, roleFits, WRITE_VERBS, type Permission, type Role } from '@/lib/auth/roles'
import { getSession, NotPermitted, type AppSession, type SessionHold } from '@/lib/auth/session'
import { areasFor } from '@/lib/auth/areas'
import { asStaff, raw, readOrNull, rows, type Tx } from '@/lib/queries/auth/sql'
import { areaOf, pathOf, type AreaKey } from '@/lib/routes'

/* AN IMPERSONATED SESSION ONLY READS (Wave 0, 24 Sep 2026; 08 §6).

   Round 2 refused an impersonated session the four-eyes verbs, the appeal decision and
   `settings.payout.write`: four eyes means two named PEOPLE, and an impersonated session
   carries the id of the person being impersonated. That closed the payout collapse and left
   everything else a person signs in their own name — an impersonated owner still signed the
   `finality` acknowledgement, recorded as the owner's own act with no trace of the operator,
   and could accept an NDA or a quote, add an owner seat, change the security settings.

   So an impersonated session now holds the READ verbs and nothing else (`READ_VERBS` in
   lib/auth/roles.ts; every other permission is a write by construction, so a verb added
   later is refused here until someone classifies it as a read). Support impersonates a
   customer to see what the customer sees; there is no act a support operator should perform
   in a customer's name. The refusal is its own code, so the audit row says what actually
   happened rather than "this role lacks the verb" — which would be false: the borrowed role
   does carry it.

   The other halves: lib/actions/auth/impersonate.ts impersonates only a seat in a customer
   organisation, and lib/auth/server.ts closes Better Auth's own /admin/* endpoints over HTTP,
   so its impersonate-user endpoint is reachable only through that action. A path that checks
   a verb with the role-only `hasPermission` instead of `can`/`assert` bypasses this rule —
   `can` is the one predicate. */

/** The `NotPermitted` code `assert` throws for a verb an impersonated session may not use. */
export const IMPERSONATION_REFUSED = 'impersonation_refused' as const

/** The verbs an impersonated session never carries: every permission that is not a read. */
export const IMPERSONATION_REFUSED_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>(WRITE_VERBS)

/** True when this session is an impersonation and the verb is one it may not use. */
export function refusedWhileImpersonating(session: AppSession, permission: Permission): boolean {
  return (session.impersonatedBy ?? null) !== null && !isReadVerb(permission)
}

/* A HELD SESSION DOES NOTHING BUT LIFT ITS HOLD (SECURITY-R1 SEC-011, SEC-015).

   `session.hold` is set by `getSession` (lib/auth/session.ts): `mfa_enrolment` for a person
   holding a seat that needs two-step sign-in without it (when enforced, lib/auth/mfa.ts),
   `trading_prohibition` for a staff or index seat without a record from the last 365 days. Under
   either, `can()` answers false for EVERY verb — reads included — `assert` throws the hold's own
   refusal code, and `mayEnterArea` refuses every area. What still works is what never asks a
   verb: the account page, sign-out, and the `permission: null` actions that lift the hold
   (enrolment, the step-up, signing the prohibition). The refusal names what to do:
   `mfa_required` ("Turn on two-step sign-in" → /account/security) or
   `trading_prohibition_stale` (sign it there). */

/** The refusal code for a session's hold. */
export const HOLD_REFUSAL: Readonly<Record<SessionHold, 'mfa_required' | 'trading_prohibition_stale'>> = {
  mfa_enrolment: 'mfa_required',
  trading_prohibition: 'trading_prohibition_stale',
}

/** The refusal this session answers every verb and area with, or null when it is not held. */
export function holdRefusal(session: { hold?: SessionHold | null }): 'mfa_required' | 'trading_prohibition_stale' | null {
  return session.hold ? HOLD_REFUSAL[session.hold] : null
}

/** True for a `NotPermitted` code that is a hold's refusal rather than a verb. */
export function isHoldRefusal(code: string): code is 'mfa_required' | 'trading_prohibition_stale' {
  return code === 'mfa_required' || code === 'trading_prohibition_stale'
}

/** The seat's own answer, before impersonation is asked about: a role that belongs to the
 *  active organisation's type (`roleFits`, 0100) and carries the verb — or, for a customer
 *  owner, a grant that carries it (`permits`). A misfit seat — an `ops_admin` or `index_admin`
 *  slug in a customer organisation — holds nothing. */
function seatHolds(session: AppSession, permission: Permission): boolean {
  return permits(session, permission)
}

/** True when the session's role in the ACTIVE organisation carries the verb, the role fits the
 *  organisation's type — and, for every verb but a read, the session is the person's own
 *  rather than an impersonation. */
export function can(session: AppSession, permission: Permission): boolean {
  return holdRefusal(session) === null && seatHolds(session, permission) && !refusedWhileImpersonating(session, permission)
}

/* `seatCan()` — the render-time predicate, for any page in any area.

   `can()` needs a session; a Server Component that wants to ask "should I draw this button?"
   had to be handed one. RegisterFrame and IndexFrame solved that by publishing `can` on their
   page context, and 27 pages use it. DeskFrame, ComplianceFrame, AdminFrame and
   ProviderFrame published nothing, so no page in those four areas could gate a control even
   if it wanted to — 65 action controls rendered for every seat that could enter the area,
   and refused on click. An `officer_ceo` was shown Attest, Precheck and Reject on every row
   of /desk/pipeline while holding none of those three verbs.

   This needs no frame and no plumbing: `getSession` is wrapped in React's `cache()`, so
   asking again inside the page costs nothing.

       const may = await seatCan()
       {may('desk.lead.write') && <ManualMetricEditor … />}

   Hiding is not the security boundary — the action still asserts. This is only about not
   promising something the product will refuse. */
export async function seatCan(): Promise<(p: Permission) => boolean> {
  const session = await getSession()
  return (p) => (session !== null && can(session, p))
}

/** The guard. Throws `NotPermitted` carrying the permission code, which the action turns
 *  into a `refused` state and an audit row — or carrying `impersonation_refused` when the
 *  seat holds the verb but the session is an impersonation and the verb is not a read (see
 *  above). A verb the seat does not hold at all is the permission's code, impersonated or not:
 *  that refusal is true of the seat whoever is driving it. */
export function assert(session: AppSession, permission: Permission): void {
  const held = holdRefusal(session)
  if (held !== null) throw new NotPermitted(held)
  if (!seatHolds(session, permission)) {
    throw new NotPermitted(permission)
  }
  if (refusedWhileImpersonating(session, permission)) {
    throw new NotPermitted(IMPERSONATION_REFUSED)
  }
}

/** What a guard writes and returns for a `NotPermitted` thrown by `assert`: the refusal
 *  code, the audit detail and the detail shown beside the code. Shared by every area's
 *  guard so the impersonation refusal reads the same wherever it is met. */
export function permissionRefusal(
  session: AppSession,
  thrownCode: string,
  permission: Permission | null,
): { code: 'permission_denied' | typeof IMPERSONATION_REFUSED; meta: Record<string, string | null>; detail: string; hold: 'mfa_required' | 'trading_prohibition_stale' | null } {
  /* A HOLD is answered `permission_denied` here, with the hold's code as the detail and as the
     audit row's reason, so every area's refusal catalogue keeps compiling; a guard whose
     catalogue carries the hold's own code (lib/actions/auth/guard.ts) reads `hold` and answers
     with it. */
  if (isHoldRefusal(thrownCode)) {
    return {
      code: 'permission_denied',
      meta: { outcome: 'refused', reason: thrownCode, permission: permission ?? 'none', role: session.role ?? 'none' },
      detail: thrownCode,
      hold: thrownCode,
    }
  }
  if (thrownCode === IMPERSONATION_REFUSED) {
    return {
      code: IMPERSONATION_REFUSED,
      meta: {
        outcome: 'refused',
        reason: IMPERSONATION_REFUSED,
        permission: permission ?? 'none',
        role: session.role ?? 'none',
        impersonatedBy: session.impersonatedBy ?? null,
      },
      detail: permission ?? IMPERSONATION_REFUSED,
      hold: null,
    }
  }
  return {
    code: 'permission_denied',
    meta: { outcome: 'refused', reason: 'permission_denied', permission: thrownCode, role: session.role ?? 'none' },
    detail: thrownCode,
    hold: null,
  }
}

/** Every verb a role carries — the matrix view on /settings/roles reads this. */
export function permissionsOf(role: Role): readonly Permission[] {
  return PERMS[role]
}

// ── areas (integrity §2.3, the same matrix the shell navigates by) ─────────

/* An AREA is coarser than a permission and is checked earlier: `finance` holds no market
   verb, but the refusal a finance seat meets at `/market` is not "you may not create a
   listing", it is "this area is not yours" — and it has to be met at the PAGE, before any
   query runs, because a page that renders and then hides its buttons has already read the
   rows (product.md §0; `AREAS_BY_ROLE` in lib/queries/auth/shell.ts).

   The shell hides an area a seat may not enter, which is why this looked fine for a wave:
   nobody clicks a tab that is not there. Typing the URL is not a click, and the smoke sweep
   types the URL as every refused seat (e2e/journeys/smoke.spec.ts). `mayEnterArea` is the
   one predicate; `areaGate` in components/auth/customer-gate.tsx is the REF state and the
   audit row that go with a `false`. */
export function areaOfRoute(current: string): AreaKey | null {
  /* The PATH decides the area, never the query (22 Sep 2026, plan §2.3). The market
     workspace is one page whose tabs, sheets and region are query parameters, so a frame
     gating `/market?i=azure_ptu&sel=…&tab=money` must reach the same answer as one gating
     `/market` — a prefix test on the raw string reads it as no area at all. */
  /* No `/signatures` branch (M4, 23 Sep 2026). The inbox it gated as the market is the
     market's Documents tab, one document is `/market/documents/:id`, and the old paths answer
     308 (lib/routes.ts `RETIRED`) before any page or gate runs. */
  return areaOf(pathOf(current))
}

/** True when the session's role in the ACTIVE organisation may open this area at all. A role
 *  that does not belong to the organisation's type opens nothing (0100): a customer seat
 *  holding the `ops_admin` slug does not reach /admin or /desk, one holding `index_admin`
 *  does not reach /index. */
export function mayEnterArea(session: AppSession, area: AreaKey): boolean {
  // A held session enters no area (see "A HELD SESSION" above); `holdRefusal` names why.
  return holdRefusal(session) === null && roleFits(session.orgType, session.role) && areasFor(session.role).includes(area)
}

/* A PAGE, NOT ONLY AN AREA (25 Sep 2026, founder answer 5; ADR-0012).

   Inside the desk, compliance, admin, regulator and index areas every page also carries a read
   rule — `PAGE_READ` in lib/auth/page-read.ts, any of its verbs — so a seat that may enter the
   desk no longer reads every desk page: ops_admin opens instrument rules and register-ops, not
   the deals; an officer opens the Friday sheet, not the leads. `mayOpen` is the whole answer for
   a session: the area (`mayEnterArea`, holds and misfits included) and then the page's verbs
   through `can` (impersonation included — every read verb survives it, and only a customer seat
   is ever impersonated). The gate, `entryOf`, `entityViewerOf` and the work queues ask this; a
   path outside every area (auth, account, method, `/series/:id`) has no rule and opens. */
export function mayOpen(session: AppSession, href: string): boolean {
  const area = areaOfRoute(href)
  if (area !== null && !mayEnterArea(session, area)) return false
  return ruleAdmits(href, (p) => can(session, p))
}

/* THE PROVIDER AREA HONOURS THE HOLD (SECURITY-R2 SEC2-013).

   The provider portal has its own predicate, stricter than the area matrix (a provider role IN
   a provider organisation — components/provider/access.ts), and that predicate never read
   `session.hold`: a provider owner who had not yet turned on two-step sign-in read every
   provider page and downloaded the briefing PDF, while every other area refused the same
   session. `providerAreaStatus` is the whole answer, in the order the other gates use
   (components/auth/customer-gate.tsx `holdIsTheReason`): a seat that would not enter the area
   anyway is `denied` — true of it held or not — and `held` is answered only when the hold is
   the whole reason, so the refusal can name the remedy (`holdRefusal(session)` →
   /account/security). The frame and the PDF route switch to it in hand-off H-1. */

/** What the provider area owes a session: no session, not a provider seat, a provider seat
 *  under a hold, or the way in. */
export type ProviderAreaStatus = 'signed_out' | 'denied' | 'held' | 'ok'

const PROVIDER_AREA_ROLES: ReadonlySet<string> = new Set<string>(PROVIDER_ROLES)

export function providerAreaStatus(
  session: { role: string | null; orgType: string | null; organizationId: string | null; hold?: SessionHold | null } | null,
): ProviderAreaStatus {
  if (!session) return 'signed_out'
  if (!session.role || !PROVIDER_AREA_ROLES.has(session.role)) return 'denied'
  if (session.orgType !== 'provider' || !session.organizationId) return 'denied'
  if (holdRefusal(session) !== null) return 'held'
  return 'ok'
}

/** The `audit_event.action` a refused area attempt is recorded under, per area, so the
 *  register reads as the attempt it was rather than as one undifferentiated denial. Typed
 *  against `domain/audit`'s catalogue: an area whose name is not in it stops compiling
 *  here, which is the tie a runtime string cannot make. */
export const AREA_DENIED_ACTION: Record<AreaKey, AuditAction> = {
  register: 'register.access_denied',
  market: 'market.access_denied',
  desk: 'desk.access_denied',
  compliance: 'compliance.access_denied',
  index: 'index.access_denied',
  provider: 'provider.access_denied',
  admin: 'admin.access_denied',
  regulator: 'regulator.access_denied',
}

export function areaDeniedAction(area: AreaKey): AuditAction {
  return AREA_DENIED_ACTION[area]
}

// ── four eyes (08 §6) ─────────────────────────────────────────────────────

/* ONE APPROVAL, ONE CHANGE, ONE SUBJECT (Wave 0, 24 Sep 2026).

   Three things were wrong here, and each let one approval do more than one thing:
     · the verdict read the NEWEST row for a subject whether or not it had already been
       executed, so an applied approval passed again (a second payout apply with any account
       succeeded; a second ladder or halt apply rewrote `executed_at` and wrote a false audit
       row);
     · the approve step looked a row up by id alone, so a seat holding `halt.restore` could
       approve a `lift_suspension` or a payout row by posting its id;
     · the not-the-revenue-owner rule ran only at USE, so a tagged approver's signature sat on
       the row as though it counted.
   The verdict now reads unexecuted rows only; `consumeFourEyes` stamps `executed_at` once,
   inside the transaction that performs the effect; the approve step is bound to its kind; and
   the tag is checked when the signature is given as well as when it is used. The database
   holds the same line (`ops.four_eyes_once`, 0902), refuses a request INSERTED already
   signed (`ops.four_eyes_born_unsigned`, 0903), and — for a payout change — spends the
   approval in the very statement that moves the account (0903), so that one kind is stamped
   by the trigger rather than by `consumeFourEyes`. */

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/** A kind with no request path in the product matches nothing, so nothing can be requested
 *  for it by accident: the guarantee payment has no caller yet, and a methodology change is
 *  decided by the oversight committee (`index.oversight_decision`), never through this table. */
const NO_REQUEST_PATH = /(?!)/

/** The one subject format each kind accepts — the thing the approval is ABOUT. */
export const FOUR_EYES_SUBJECT: Readonly<Record<FourEyesKind, RegExp>> = {
  payout_destination_change: new RegExp(`^payout_account:${UUID}$`),
  lift_suspension: new RegExp(`^sanction_event:${UUID}$`),
  halt_restore: new RegExp(`^halt:${UUID}$`),
  index_override: new RegExp(`^series:${UUID}$`),
  // Round 4 · Part 3 (lane L3a, 0614): the slice whose day-28 collection a halt keeps from the clock's refund.
  refund_now: new RegExp(`^slice:${UUID}$`),
  guarantee_payment_over_25k: NO_REQUEST_PATH,
  methodology_change: NO_REQUEST_PATH,
}

export function isFourEyesSubject(kind: FourEyesKind, subjectRef: string): boolean {
  return FOUR_EYES_SUBJECT[kind].test(subjectRef)
}

export type FourEyesVerdict =
  | { ok: true; actionId: string }
  | { ok: false; reason: 'not_requested' | 'same_person' | 'revenue_owner' | 'not_approved' | 'unavailable' | 'already_executed' }

/** The kind recorded on `ops.four_eyes_action` for a four-eyes verb. */
export function fourEyesKind(permission: Permission): string | null {
  return isFourEyes(permission) ? FOUR_EYES_PERMISSIONS[permission] : null
}

/** Which revenue line a four-eyes kind belongs to, for the approver tag check. */
export function revenueLineOf(kind: FourEyesKind): 'settlement' | 'index' | 'desk' {
  switch (kind) {
    case 'payout_destination_change':
    case 'guarantee_payment_over_25k':
    case 'refund_now':
      return 'settlement'
    case 'index_override':
    case 'methodology_change':
      return 'index'
    case 'lift_suspension':
    case 'halt_restore':
      return 'desk'
  }
}

/** The `core.staff_tag` value that disqualifies an approver for this kind. */
export function revenueOwnerTag(kind: FourEyesKind): string {
  return `revenue_owner:${revenueLineOf(kind)}`
}

/** True when `userId` carries the revenue-owner tag of the line `kind` touches (08 §6). The
 *  tag lives in `core.staff_tag`, so this is a read, inside the caller's transaction. */
export async function approverCarriesRevenueTag(tx: Tx, userId: string, kind: FourEyesKind): Promise<boolean> {
  const r = await rows<{ hit: boolean }>(
    tx,
    raw`select exists (select 1 from core.staff_tag s where s.user_id = ${userId}::uuid and s.tag = ${revenueOwnerTag(kind)}) as hit`,
  )
  return r[0]?.hit === true
}

type VerdictRow = {
  id: string
  requested_by: string
  approved_by: string | null
  approved_at: Date | string | null
  executed_at: Date | string | null
  approver_tags: string[] | null
}

function verdictOf(kind: FourEyesKind, row: VerdictRow | undefined): FourEyesVerdict {
  if (!row) return { ok: false, reason: 'not_requested' }
  // Unexecuted rows sort first, so an executed row here means there is no live one.
  if (row.executed_at !== null) return { ok: false, reason: 'already_executed' }
  if (!row.approved_by || !row.approved_at) return { ok: false, reason: 'not_approved' }
  if (row.approved_by === row.requested_by) return { ok: false, reason: 'same_person' }
  if ((row.approver_tags ?? []).includes(revenueOwnerTag(kind))) return { ok: false, reason: 'revenue_owner' }
  return { ok: true, actionId: row.id }
}

/** Checks that an approved, UNEXECUTED `four_eyes_action` exists for this subject, that the
 *  approver is not the requester, and that the approver does not carry the `revenue_owner:*`
 *  tag of the line the action touches. The DB CHECK enforces the second; the tag check is
 *  only expressible here because the tag lives in `core.staff_tag` (integrity §2.5).
 *
 *  A RETURNED request (0912, W5-S) is closed: it is never the verdict's row, so a subject whose
 *  only request was returned reads `not_requested` — ask again.
 *
 *  Pass the effect's own transaction as `tx` and the row is read `FOR UPDATE`, so a second
 *  apply running at the same moment waits for this one and then finds it executed. Without
 *  `tx` it is a read-only pre-check in its own transaction. */
export async function requireFourEyes(kind: FourEyesKind, subjectRef: string, tx?: Tx): Promise<FourEyesVerdict> {
  const read = (t: Tx) =>
    rows<VerdictRow>(
      t,
      raw`select f.id::text as id, f.requested_by::text as requested_by, f.approved_by::text as approved_by, f.approved_at, f.executed_at,
                 array(select s.tag from core.staff_tag s where s.user_id = f.approved_by) as approver_tags
            from ops.four_eyes_action f
           where f.kind = ${kind}::ops.four_eyes_kind and f.subject_ref = ${subjectRef}
             and f.returned_at is null
           order by (f.executed_at is null) desc, f.requested_at desc
           limit 1${tx ? raw` for update of f` : raw``}`,
    )
  if (tx) return verdictOf(kind, (await read(tx))[0])
  const found = await readOrNull('ops.four_eyes_action', () => asStaff(null, read))
  if (found === null) return { ok: false, reason: 'unavailable' }
  return verdictOf(kind, found[0])
}

/** Thrown by `consumeFourEyes` when the approval has already been used (or was never given). */
export class FourEyesAlreadyExecuted extends Error {
  readonly code = 'four_eyes_already_executed'
  constructor(readonly actionId: string) {
    super(`four_eyes_already_executed: ${actionId}`)
    this.name = 'FourEyesAlreadyExecuted'
  }
}

/** Stamps `executed_at` on an approved, unexecuted action — once. Call it inside the same
 *  transaction as the effect it authorises, so the effect and the stamp commit or roll back
 *  together; a second caller finds no row to stamp and throws. */
export async function consumeFourEyes(tx: Tx, actionId: string): Promise<void> {
  const done = await rows<{ id: string }>(
    tx,
    raw`update ops.four_eyes_action set executed_at = ops.now()
         where id = ${actionId}::uuid and executed_at is null and approved_at is not null
         returning id::text as id`,
  )
  if (!done[0]) throw new FourEyesAlreadyExecuted(actionId)
}
