/* Who is acting, and on whose authority the database work runs.

   The Transfers operations are the BROKER's operations (Invariant 10: T&E is never a
   principal, but it is the one running the lifecycle). A slice is touched by five kinds of
   people — the seller, the buyer, the provider's consent authority, the provider's
   engineer, the desk — and the rows one move writes span both parties and the platform:
   a consent writes `consent_instrument` (the provider's), `settlement` (both parties'),
   `payment_event` and `ledger.*` (the platform's). No single tenant session can write all
   of those under RLS, and none should: a provider's session writing a buyer's settlement
   row would be exactly the cross-tenant write Invariant 14 exists to stop.

   So every operation does two things, in this order:

     1. AUTHORISE the person in TypeScript, precisely: the permission verb from
        `lib/auth/roles.ts` AND the relationship to THIS slice (`assertSliceActor`) — the
        seller's own org, the buyer's own org, the authority named on the consent request,
        the provider org that authority belongs to, or the desk.
     2. RUN the database work as the platform (`systemCtx` → `app_staff`), with the
        person's user id and role in `app.user_id` / `app.role`, so every state-event row
        and every audit row names who actually did it.

   Pages keep reading through the person's own session and RLS; only the broker's writes
   run as the broker. `enterPrint` is the one exception, and it runs as `app_index`
   because the print is the index administrator's act across the barrier (ADR-03).

   AN IMPERSONATED ACTOR DOES NOTHING (Wave 0 round 4, 24 Sep 2026; 08 §6). An impersonated
   session carries the id of the person being impersonated, so a match, a settled-price
   signature, a funding retry, a withdrawal or an evidence pack it drove would be recorded as
   that person's own act. Everywhere else the rule is `can()`/`assert()` in lib/auth/access.ts:
   an impersonated session holds the READ verbs and nothing else. The Transfers doors never
   went through that predicate — `runForm` builds an Actor and the core asks `actorCan` — so
   the Actor now carries `impersonatedBy`, `actorCan` answers exactly what `can()` answers
   (the role fits the organisation's type, 0100; a write verb is refused under impersonation),
   and `operation()` (./run.ts) refuses an impersonated actor before any work, idempotency
   replay included, with `impersonation_refused` and an audit row naming the administrator. */
import type { OrgType } from '@/domain/enums'
import type { Permission } from '@/lib/auth/roles'
import { isReadVerb, permits, type AuthorityGrant, type Role } from '@/lib/auth/roles'
import type { AppSession, SessionHold } from '@/lib/auth/session'
import type { TransitionCtx } from '@/lib/actions/lifecycle/types'
import { one, raw, type Tx } from '@/lib/queries/transfers/sql'
import { TransferRefusal } from './state'

/** The refusal code for a write attempted through an impersonated session — the same word
 *  `assert()` throws and every area's guard answers (lib/auth/access.ts). */
export const IMPERSONATION_REFUSED = 'impersonation_refused' as const

export interface Actor {
  userId: string | null
  role: Role | null
  /** The organisation the person is acting for (null for a platform job). */
  tenantId: string | null
  orgType: OrgType | null
  /** W2 F1: the seat's grants (`AppSession.grants`) — an owner holding `buy` accepts a quote as
   *  a buyer officer does. Absent for a job and in older call sites: no grant. */
  grants?: readonly AuthorityGrant[]
  ip?: string | null
  /** Client-generated (COMMON §9). Jobs derive a stable one from the subject. */
  idempotencyKey?: string
  /** The administrator's own user id when the session is an impersonation (the admin
   *  plugin's marker, `AppSession.impersonatedBy`); null or absent for a person's own session
   *  and for a job. Present ⇒ the actor may read and nothing else. */
  impersonatedBy?: string | null
  /** SEC-011 / SEC-015 (fix round, verifier 1 note): the session's hold — at two-step
   *  enrolment or at a stale trading prohibition. Present ⇒ the actor may do NOTHING, reads
   *  included, exactly as `can()` answers under a hold. The page frames already refuse a held
   *  session before a Transfers door is reached; this keeps the core from depending on that. */
  hold?: SessionHold | null
  /** SEC-011: when the person last confirmed it was them (`AppSession.stepUpAt`, a wall-clock ISO
   *  instant). Read by the one Transfers act that asks for a fresh confirmation — the desk lead's
   *  re-freeze of a settled price (Round 4 · Part 2, #59; core/refreeze.ts). Absent for a job. */
  stepUpAt?: string | null
  /** Lane L5 (Round 4 · Part 3): the session's id (`AppSession.sessionId`), for the signing act's session sha256
   *  (lib/auth/signing-act.ts — only its hash is ever stored). Absent for a job. */
  sessionId?: string | null
}

/** The platform job actor: no person, no org. Every audit row still says `job:<kind>`. */
export function jobActor(kind: string): Actor {
  return { userId: null, role: null, tenantId: null, orgType: null, idempotencyKey: `job:${kind}`, impersonatedBy: null }
}

export function actorFromSession(session: AppSession, idempotencyKey?: string): Actor {
  return {
    userId: session.userId,
    role: session.role,
    tenantId: session.organizationId,
    orgType: session.orgType,
    grants: session.grants ?? [],
    ip: session.ip,
    idempotencyKey,
    impersonatedBy: session.impersonatedBy ?? null,
    hold: session.hold ?? null,
    stepUpAt: session.stepUpAt ?? null,
    sessionId: session.sessionId ?? null,
  }
}

/** The hold's refusal code (`mfa_required` / `trading_prohibition_stale`), or null. The words
 *  are lib/auth/access.ts `holdRefusal`'s. */
export function actorHoldRefusal(actor: Actor): 'mfa_required' | 'trading_prohibition_stale' | null {
  if (!actor.hold) return null
  return actor.hold === 'mfa_enrolment' ? 'mfa_required' : 'trading_prohibition_stale'
}

/** True when this actor is an impersonated session. */
export function isImpersonated(actor: Actor): boolean {
  return (actor.impersonatedBy ?? null) !== null
}

/** The broker's database context: `app_staff`, with the person named in the GUCs. */
export function systemCtx(actor: Actor): TransitionCtx {
  return {
    tenantId: null,
    userId: actor.userId,
    orgType: 'te_staff',
    role: actor.role,
    ip: actor.ip ?? null,
    idempotencyKey: actor.idempotencyKey,
  }
}

/** The index administrator's context for `market.print()` (ADR-03). */
export function indexCtx(actor: Actor): TransitionCtx {
  return {
    tenantId: null,
    userId: actor.userId,
    orgType: 'benchmark_admin',
    role: actor.role,
    ip: actor.ip ?? null,
    idempotencyKey: actor.idempotencyKey,
  }
}

/** The seat's own answer, before impersonation is asked about: a role that belongs to the
 *  organisation's type (`roleFits`, 0100) and carries the verb, or a customer owner's grant
 *  that does (`permits`). `seatHolds` in lib/auth/access.ts, over an Actor. */
function actorHolds(actor: Actor, permission: Permission): boolean {
  return permits(actor, permission)
}

/** `can()` over an Actor: the seat holds the verb, its role fits its organisation, and — for
 *  every verb but a read — the session is the person's own rather than an impersonation.
 *  tests/actions/transfers/impersonation.test.ts holds this equal to `can()` for every role,
 *  organisation type, verb and impersonation flag. */
export function actorCan(actor: Actor, permission: Permission): boolean {
  return actorHoldRefusal(actor) === null && actorHolds(actor, permission) && !(isImpersonated(actor) && !isReadVerb(permission))
}

/** A job has no role and needs none: jobs are scheduled by the platform, not requested. */
export function isJob(actor: Actor): boolean {
  return actor.userId === null && actor.role === null
}

export interface SliceParties {
  sliceId: string
  listingId: string
  sellerTenantId: string
  buyerTenantId: string
  state: string
  authorityId: string | null
  authorityUserId: string | null
  authorityProviderTenantId: string | null
}

export async function sliceParties(tx: Tx, sliceId: string): Promise<SliceParties | null> {
  return one<SliceParties>(
    tx,
    raw`select s.id as "sliceId", s.listing_id as "listingId", s.tenant_id as "sellerTenantId",
               s.buyer_tenant_id as "buyerTenantId", s.state::text as state,
               a.id as "authorityId", a.provider_user_id as "authorityUserId",
               a.provider_tenant_id as "authorityProviderTenantId"
          from market.slice s
          left join lateral (
            select cr.authority_id from market.consent_request cr
             where cr.slice_id = s.id order by cr.sent_at desc limit 1
          ) cr on true
          left join market.consent_authority a on a.id = cr.authority_id
         where s.id = ${sliceId}::uuid`,
  )
}

export type SliceRelation = 'seller' | 'buyer' | 'authority' | 'provider' | 'desk' | 'job'

/**
 * The relationship check. `permissions` are the verbs that let a person act at all; the
 * relationship narrows it to THIS slice. Throws a refusal (`permission_denied` /
 * `impersonation_refused` / `not_party` / `actor_not_authority`) rather than returning false,
 * so no caller can forget to check. A seat that holds one of the verbs but is being
 * impersonated is `impersonation_refused` — "this role lacks the verb" would be false; a seat
 * that holds none of them is `permission_denied`, impersonated or not (as `assert()` answers).
 */
export function assertSliceActor(
  actor: Actor,
  parties: SliceParties,
  allowed: readonly SliceRelation[],
  permissions: readonly Permission[],
): SliceRelation {
  if (isJob(actor)) {
    if (allowed.includes('job')) return 'job'
    throw new TransferRefusal('permission_denied', 'a scheduled job may not perform this step')
  }
  if (!permissions.some((p) => actorCan(actor, p))) {
    if (isImpersonated(actor) && permissions.some((p) => actorHolds(actor, p))) {
      throw new TransferRefusal('impersonation_refused', permissions.join(' | '))
    }
    throw new TransferRefusal('permission_denied', permissions.join(' | '))
  }
  if (actor.orgType === 'te_staff' && allowed.includes('desk')) return 'desk'
  if (allowed.includes('seller') && actor.tenantId === parties.sellerTenantId) return 'seller'
  if (allowed.includes('buyer') && actor.tenantId === parties.buyerTenantId) return 'buyer'
  if (allowed.includes('authority') && actor.userId !== null && actor.userId === parties.authorityUserId) return 'authority'
  if (allowed.includes('authority') && !allowed.includes('provider') && actor.orgType === 'provider' && actor.tenantId === parties.authorityProviderTenantId) {
    // A provider seat that is not the named authority may not sign (19 §5).
    throw new TransferRefusal('actor_not_authority', 'the consent is signed by the authority on the register')
  }
  if (allowed.includes('provider') && actor.orgType === 'provider' && actor.tenantId === parties.authorityProviderTenantId) return 'provider'
  throw new TransferRefusal('not_party', `${actor.orgType ?? 'none'} is not a party to slice ${parties.sliceId}`)
}
