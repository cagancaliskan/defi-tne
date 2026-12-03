/* Seats: change a role, remove a seat, switch the active organisation, end a session.

   Three rules the organisation plugin does not know about:
     · a role has to belong to the ORG TYPE (`role_not_in_org`, 0100). `index_admin` in a
       customer organisation is not a mistake the matrix would catch — every role is a valid
       string — so it is refused here, before the database refuses the row at COMMIT
       (`auth.assert_role_fits_org`);
     · only an owner makes, changes or removes an owner (`owner_by_owner_only`, ADR-11;
       `ownerSeatRefusal` in lib/actions/auth/guard.ts). `admin` holds
       `settings.members.write` too, and until Wave 0 round 4 an admin could promote
       themselves or anyone else to owner, demote an owner, or remove one — the invitation's
       own `owner_by_owner_only` was one detour away: invite as viewer, then promote;
     · an organisation keeps at least one owner-equivalent, so the last one cannot be
       demoted or removed. An organisation with nobody who can invite is an organisation
       that needs a support ticket to do anything.
   Each refusal writes a row naming the roles involved as well as the guard's own row, as the
   invitation belt does: "an admin tried to make someone an owner" is the fact worth keeping.
   The detail beside the code is identifiers, never prose — it is shown untranslated.

   SECURITY-R1 (24 Sep 2026):
     · SEC-068 — the last-owner rule used to read in one transaction and write in another, so two
       owners demoting each other at the same moment both saw two owners and left none. The
       read and the write are now ONE transaction that locks the organisation's owner seats
       (`for update`) first: the second demotion waits, re-reads one owner, and is refused
       `last_owner`.
     · SEC-011 — a role change and a removal need a step-up (`requireStepUp`, ten minutes).
     · SEC-034 — the member, the owners and the admins are told (`member_role_changed`,
       `member_removed`; `owner_changed` to every owner when an owner seat is involved).
     · SEC-066 — one session ended by its id (the server resolves the token; a token never
       reaches the browser), and leaving an organisation.

   OWNER AUTHORITY GRANTS (W2-L1, F1, 24 Sep 2026; ADR-0003 #9 amended; 0101):
     · `grantAuthorityAction` / `revokeAuthorityAction` — an owner gives or takes away `sign`,
       `buy` or both (`settings.authority.grant`, owners only); refused under impersonation (the
       verb is a write), outside a customer organisation (`grant_customer_only`) and without a
       fresh step-up (SEC-011 — the confirmation IS the password check, never a second one here);
       the target row is read with the owner seats locked (SEC-068); every owner is told
       (`authority_granted` / `authority_revoked`); one audit row per grant row, on
       `member_grant:<id>`. No password and no permission verb reaches an audit row or the
       idempotency body — the input carries neither.
     · A grant never outlives the owner seat: demoting an owner, removing one and an owner leaving
       take the seat's live grants away FIRST, in the same transaction (`role_changed`,
       `member_removed`), and audit each before the seat's own row. 0101's seat trigger refuses
       any path that forgets (`grants_live`).
     · Nobody changes their own role (`member_self_change`, ADR-0003 #9 rule 5).

   OFFICERS ARE AN OWNER'S TO APPOINT (SECURITY-R2 SEC2-002, 26 Sep 2026): a role change that
   makes, changes or unmakes a `signing_officer` or `buyer_officer` seat — the current role OR
   the new one — is an owner's (`officer_by_owner_only`, `authoritySeatRefusal`), so an admin
   neither appoints an officer nor demotes one an owner appointed. 0106 refuses the role change
   below TypeScript too, and its refusal reads as the same code. The Trader (Round 3 · Stage 3) is
   such a seat (`OFFICER_ROLES`, 0107 §2).

   DEPARTMENTS (Round 3 · Stage 3, 0107): removing a seat deletes the person's department row in the
   same transaction. Placing a person in a department is lib/actions/settings/departments.ts. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { revalidatePath } from 'next/cache'

import { failed, ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { Refused, authoritySeatRefusal, guarded, ownerRoleOf, ownerSeatRefusal } from '@/lib/actions/auth/guard'
import { authorityWords } from '@/lib/actions/auth/authority-words'
import { ALL_ROLES, AUTHORITY_GRANTS, roleFits, type AuthorityGrant } from '@/lib/auth/roles'
import { auth } from '@/lib/auth/server'
import { requireStepUp } from '@/lib/auth/step-up'
import { notifySecurity } from '@/lib/notify/security'
import { asStaff, raw, rows, type Tx } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'

/** SEC2-002's refusal. It joins AUTH_REFUSALS with the lane that owns components/auth/refusals.ts
 *  (hand-off H-15); its sentence is `auth.refusals.officer_by_owner_only`. */
const OFFICER_BY_OWNER_ONLY = 'officer_by_owner_only' as string as AuthRefusalCode

/** True when the database refused the statement with this rule's code (0106 raises `<code>: …`). */
function dbRefusalIs(e: unknown, code: string): boolean {
  const messages = [(e as { message?: unknown } | null)?.message, (e as { cause?: { message?: unknown } } | null)?.cause?.message]
  return messages.some((m) => typeof m === 'string' && m.includes(`${code}:`))
}

const ChangeRoleInput = z.object({
  memberUserId: z.string().uuid(),
  role: z.enum(ALL_ROLES as unknown as [string, ...string[]]),
  idempotencyKey: z.string().min(8),
})

export async function changeMemberRoleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.member.update_role', permission: 'settings.members.write', schema: ChangeRoleInput, form },
    async ({ session, input, audit }) => {
      if (!session.organizationId || !session.orgType) throw new Refused('org_creation_refused', 'no active organisation')
      const organizationId = session.organizationId
      const resource = `member:${input.memberUserId}`

      if (!roleFits(session.orgType, input.role)) {
        await audit('auth.member.update_role', resource, { outcome: 'refused', reason: 'role_not_in_org', role: input.role, orgType: session.orgType })
        throw new Refused('role_not_in_org', `role:${input.role} org_type:${session.orgType}`)
      }
      requireStepUp(session)

      const ownerRole = ownerRoleOf(session.orgType)
      // SEC-068: read, check and write in ONE transaction holding the owner seats.
      let outcome:
        | { kind: 'not_found' }
        | { kind: 'seat_refused'; code: 'owner_by_owner_only' | 'officer_by_owner_only'; current: string }
        | { kind: 'self_change' }
        | { kind: 'last_owner' }
        | { kind: 'changed'; from: string; revoked: GrantRow[] }
      try {
        outcome = await asStaff(session.userId, async (tx) => {
          const seat = await lockedSeat(tx, organizationId, input.memberUserId, ownerRole)
          // Not a seat in this organisation: nothing to change, and "the role is changed" would be false.
          if (seat.role === null) return { kind: 'not_found' as const }
          // ADR-11 and SEC2-002: an owner seat and an officer seat — held now or to be held — are an owner's.
          const refusal = authoritySeatRefusal(session, [input.role, seat.role])
          if (refusal !== null) return { kind: 'seat_refused' as const, code: refusal, current: seat.role }
          // ADR-0003 #9 rule 5: nobody changes their own role — another owner does.
          if (input.memberUserId === session.userId) return { kind: 'self_change' as const }
          if (isLastOwner(seat, ownerRole, input.role)) return { kind: 'last_owner' as const }
          // An owner leaving the owner seat leaves its grants first (0101: `grants_live` otherwise).
          const revoked = seat.role === ownerRole && input.role !== ownerRole
            ? await revokeLiveGrants(tx, { organizationId, memberUserId: input.memberUserId, actorUserId: session.userId, reason: 'role_changed' })
            : []
          await tx.execute(raw`
            update auth.member set role = ${input.role}
             where organization_id = ${organizationId}::uuid and user_id = ${input.memberUserId}::uuid
          `)
          return { kind: 'changed' as const, from: seat.role, revoked }
        })
      } catch (e) {
        // 0106: the database refused the role change by the same rule.
        if (dbRefusalIs(e, OFFICER_BY_OWNER_ONLY)) throw new Refused(OFFICER_BY_OWNER_ONLY, `role:${input.role} held:${session.role ?? 'none'}`)
        throw e
      }
      if (outcome.kind === 'not_found') return failed('not_found')
      if (outcome.kind === 'seat_refused') {
        await audit('auth.member.update_role', resource, { outcome: 'refused', reason: outcome.code, role: input.role, currentRole: outcome.current, heldBy: session.role ?? 'none' })
        throw new Refused(outcome.code === 'owner_by_owner_only' ? 'owner_by_owner_only' : OFFICER_BY_OWNER_ONLY, `role:${input.role} current:${outcome.current} held:${session.role ?? 'none'}`)
      }
      if (outcome.kind === 'self_change') throw new Refused('member_self_change')
      if (outcome.kind === 'last_owner') throw new Refused('last_owner')

      // The grants' rows first: they were taken away before the seat changed.
      for (const g of outcome.revoked) {
        await audit('auth.member.revoke_authority', `member_grant:${g.id}`, { tenantId: organizationId, member: input.memberUserId, authority: g.authority, reason: 'role_changed' })
      }
      const ref = await audit('auth.member.update_role', resource, { role: input.role, from: outcome.from, tenantId: organizationId })
      await notifySecurity({ event: 'member_role_changed', tenantId: organizationId, subjectUserId: input.memberUserId, actorUserId: session.userId, auditRowId: ref })
      if (outcome.from === ownerRole || input.role === ownerRole) {
        await notifySecurity({ event: 'owner_changed', tenantId: organizationId, subjectUserId: input.memberUserId, actorUserId: session.userId, auditRowId: ref })
      }
      return ok('role_changed')
    },
  )
}

const RemoveInput = z.object({ memberUserId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function removeMemberAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.member.remove', permission: 'settings.members.write', schema: RemoveInput, form },
    async ({ session, input, audit }) => {
      if (!session.organizationId || !session.orgType) throw new Refused('org_creation_refused', 'no active organisation')
      const organizationId = session.organizationId
      const resource = `member:${input.memberUserId}`
      requireStepUp(session)

      const ownerRole = ownerRoleOf(session.orgType)
      const outcome = await asStaff(session.userId, async (tx) => {
        const seat = await lockedSeat(tx, organizationId, input.memberUserId, ownerRole)
        if (seat.role === null) return { kind: 'not_found' as const }
        if (ownerSeatRefusal(session, [seat.role]) !== null) return { kind: 'owner_by_owner_only' as const, current: seat.role }
        if (isLastOwner(seat, ownerRole, null)) return { kind: 'last_owner' as const }
        const revoked = seat.role === ownerRole
          ? await revokeLiveGrants(tx, { organizationId, memberUserId: input.memberUserId, actorUserId: session.userId, reason: 'member_removed' })
          : []
        /* A person who leaves the company leaves its department too (0107 keeps the row otherwise;
           the reads join auth.member, so this is tidiness, not a rule). It goes FIRST: 0107's trigger
           lets an owner or an admin delete it, and it looks for the acting person's own owner/admin
           seat in auth.member, which an owner or admin removing their own seat has just deleted. */
        if (session.orgType === 'customer') {
          await tx.execute(raw`
            delete from core.member_department
             where tenant_id = ${organizationId}::uuid and user_id = ${input.memberUserId}::uuid
          `)
        }
        await tx.execute(raw`
          delete from auth.member
           where organization_id = ${organizationId}::uuid and user_id = ${input.memberUserId}::uuid
        `)
        return { kind: 'removed' as const, from: seat.role, revoked }
      })
      if (outcome.kind === 'not_found') return failed('not_found')
      if (outcome.kind === 'owner_by_owner_only') {
        await audit('auth.member.remove', resource, { outcome: 'refused', reason: 'owner_by_owner_only', currentRole: outcome.current, heldBy: session.role ?? 'none' })
        throw new Refused('owner_by_owner_only', `current:${outcome.current} held:${session.role ?? 'none'}`)
      }
      if (outcome.kind === 'last_owner') throw new Refused('last_owner')

      for (const g of outcome.revoked) {
        await audit('auth.member.revoke_authority', `member_grant:${g.id}`, { tenantId: organizationId, member: input.memberUserId, authority: g.authority, reason: 'member_removed' })
      }
      const ref = await audit('auth.member.remove', resource, { tenantId: organizationId, from: outcome.from })
      await notifySecurity({ event: 'member_removed', tenantId: organizationId, subjectUserId: input.memberUserId, actorUserId: session.userId, auditRowId: ref })
      if (outcome.from === ownerRole) {
        await notifySecurity({ event: 'owner_changed', tenantId: organizationId, subjectUserId: input.memberUserId, actorUserId: session.userId, auditRowId: ref })
      }
      return ok('removed')
    },
  )
}

type Seat = { role: string | null; owners: number }

/** The member's current role in this organisation (null: no seat here) and how many
 *  owner-equivalent seats the organisation has — read with the owner seats and the member's
 *  own seat LOCKED (`for update`), inside the caller's transaction, so no other change to the
 *  owners can interleave between this read and the caller's write (SEC-068). */
async function lockedSeat(tx: Tx, organizationId: string, memberUserId: string, ownerRole: string): Promise<Seat> {
  const locked = await rows<{ user_id: string; role: string }>(
    tx,
    raw`select user_id::text as user_id, role from auth.member
         where organization_id = ${organizationId}::uuid
           and (role = ${ownerRole} or user_id = ${memberUserId}::uuid)
         order by user_id
           for update`,
  )
  const mine = locked.find((r) => r.user_id === memberUserId)
  return { role: mine?.role ?? null, owners: locked.filter((r) => r.role === ownerRole).length }
}

/** The last owner-equivalent seat is neither demoted nor removed. */
function isLastOwner(seat: Seat, ownerRole: string, nextRole: string | null): boolean {
  return seat.role === ownerRole && nextRole !== ownerRole && seat.owners <= 1
}

const SetActiveInput = z.object({ organizationId: z.string().uuid(), idempotencyKey: z.string().min(8) })

/** ADR-08: switching the active organisation is what sets `app.tenant_id` on every later
 *  request. It is refused for an organisation this person holds no seat in — the session
 *  is the boundary, and a boundary you can set from a form field is not one. */
export async function setActiveOrganizationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.organization.set_active', permission: null, schema: SetActiveInput, form },
    async ({ session, input, audit }) => {
      if (!session.memberships.some((m) => m.organizationId === input.organizationId)) {
        throw new Refused('permission_denied', 'no seat in that organisation')
      }
      const h = await headers()
      await auth.api.setActiveOrganization({ body: { organizationId: input.organizationId }, headers: h })
      await audit('auth.organization.set_active', `tenant:${input.organizationId}`)
      // `to` is the point: the active organisation is read from the SESSION on the next
      // request, so the page has to be re-requested. Returning a bare ok left the reader on
      // a stale page that still named the old organisation and still offered "Make active"
      // beside the one they had just made active — the switch looked like it had failed.
      return ok('switched', undefined, routes.settings.section('company'))
    },
  )
}

const RevokeSessionInput = z.object({ sessionToken: z.string().min(8).optional(), idempotencyKey: z.string().min(8) })

/* `permission: null` for the same reason `changePasswordAction` is: this ends THIS person's
   other sessions, and the subject is `session.userId`. It used to demand
   `settings.security.write`, which only `owner` and `admin` hold, so the six other customer
   roles were offered "End every other session" on /settings/security and refused on click —
   on the one page where somebody who thinks their laptop was taken would go.

   Better Auth checks ownership of `sessionToken` against the caller before revoking it, so
   dropping the verb does not widen what a seat can reach: it can still only end its own.

   Under impersonation `session.userId` is the CUSTOMER, so this ended the customer's real
   sessions on every device. `guarded()` refuses it there (`impersonation_refused`, audited;
   `IMPERSONATION_ALLOWED_ACTIONS` in lib/actions/auth/guard.ts), as it refuses every
   `permission: null` action but sign-out, stop-impersonating and set-active. */
export async function revokeOtherSessionsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.session.revoke_others', permission: null, schema: RevokeSessionInput, form },
    async ({ session, input, audit }) => {
      const h = await headers()
      if (input.sessionToken) {
        await auth.api.revokeSession({ body: { token: input.sessionToken }, headers: h })
        await audit('auth.session.revoke', `user:${session.userId}`)
      } else {
        await auth.api.revokeOtherSessions({ headers: h })
        await audit('auth.session.revoke_others', `user:${session.userId}`)
      }
      return ok('sessions_revoked')
    },
  )
}

const RevokeOneInput = z.object({ sessionId: z.string().uuid(), idempotencyKey: z.string().min(8) })

/* ONE SESSION, BY ITS ID (SEC-066). Account › Security draws one line per device with its own
   "Sign out"; the browser only ever holds the session's id — a token is the session, and never
   leaves the server. The token is looked up here, among THIS person's own sessions only, and
   Better Auth ends it (it checks ownership again). A support session (impersonated) is one of
   the person's rows too, and ending it is theirs to do. Self-service like the others:
   `permission: null`, refused under impersonation, allowed under a hold. */
export async function revokeSessionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.session.revoke', permission: null, schema: RevokeOneInput, form },
    async ({ session, input, audit }) => {
      const { authSql } = await import('@/lib/db/client')
      const found = await authSql()<{ token: string }[]>`
        select token from auth.session where id = ${input.sessionId} and user_id = ${session.userId}`
      const token = found[0]?.token
      if (!token) return failed('not_found')
      const h = await headers()
      await auth.api.revokeSession({ body: { token }, headers: h })
      const ref = await audit('auth.session.revoke', `user:${session.userId}`, { outcome: 'ended', current: input.sessionId === session.sessionId })
      await notifySecurity({ event: 'sessions_ended', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      return ok('session_revoked')
    },
  )
}

const LeaveInput = z.object({ organizationId: z.string().uuid(), idempotencyKey: z.string().min(8) })

/* LEAVE AN ORGANISATION (SEC-066). A person ends their own seat. The organisation keeps at least
   one owner-equivalent, so its last one is refused `last_owner` (hand the seat on first), in the
   same locked transaction as a role change (SEC-068). The owners and admins are told. */
export async function leaveOrganizationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.member.leave', permission: null, schema: LeaveInput, form },
    async ({ session, input, audit }) => {
      const seat = session.memberships.find((m) => m.organizationId === input.organizationId)
      if (!seat) throw new Refused('permission_denied', 'no seat in that organisation')
      const ownerRole = ownerRoleOf(seat.orgType)
      const outcome = await asStaff(session.userId, async (tx) => {
        const locked = await lockedSeat(tx, input.organizationId, session.userId, ownerRole)
        if (locked.role === null) return 'not_found' as const
        if (isLastOwner(locked, ownerRole, null)) return 'last_owner' as const
        // An owner leaving takes their own grants away first (0101: `grants_live` otherwise).
        const revoked = locked.role === ownerRole
          ? await revokeLiveGrants(tx, { organizationId: input.organizationId, memberUserId: session.userId, actorUserId: session.userId, reason: 'member_removed' })
          : []
        /* The person leaves their department too, in this transaction and BEFORE the seat, as
           removeMemberAction does: a re-invited person starts in "No department". 0108 lets a
           person delete their own core.member_department row whatever their seat (0107 let only
           an owner or an admin). */
        if (seat.orgType === 'customer') {
          await tx.execute(raw`
            delete from core.member_department
             where tenant_id = ${input.organizationId}::uuid and user_id = ${session.userId}::uuid
          `)
        }
        await tx.execute(raw`
          delete from auth.member
           where organization_id = ${input.organizationId}::uuid and user_id = ${session.userId}::uuid
        `)
        return { revoked }
      })
      if (outcome === 'not_found') return failed('not_found')
      if (outcome === 'last_owner') throw new Refused('last_owner')
      // Written to the organisation's own chain: the person is leaving IT.
      const { writeAudit } = await import('@/lib/queries/auth/audit')
      for (const g of outcome.revoked) {
        await writeAudit({ tenantId: input.organizationId, actorUserId: session.userId, action: 'auth.member.revoke_authority', resource: `member_grant:${g.id}`, ip: session.ip, meta: { tenantId: input.organizationId, member: session.userId, authority: g.authority, reason: 'member_removed' } })
      }
      const ref = await writeAudit({ tenantId: input.organizationId, actorUserId: session.userId, action: 'auth.member.leave', resource: `member:${session.userId}`, ip: session.ip, meta: { role: seat.role } })
      await audit('auth.member.leave', `tenant:${input.organizationId}`, { outcome: 'left' })
      await notifySecurity({ event: 'member_removed', tenantId: input.organizationId, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      return ok('left', undefined, routes.home)
    },
  )
}

/* ── OWNER AUTHORITY GRANTS (W2-L1, F1; ADR-0003 #9 amended; 0101) ─────────────────────── */

type RevokeReason = 'revoked' | 'role_changed' | 'member_removed'
type GrantRow = { id: string; authority: AuthorityGrant }

/** Take a seat's live grants away — all of them, or the ones named — inside the caller's
 *  transaction, as the session (`revoked_by` is pinned to `core.current_user()` by 0101's policy
 *  and trigger). Answers the rows taken away, so each gets its own audit row. */
async function revokeLiveGrants(
  tx: Tx,
  a: { organizationId: string; memberUserId: string; actorUserId: string; reason: RevokeReason; only?: readonly AuthorityGrant[] },
): Promise<GrantRow[]> {
  const only = a.only ? raw`and authority = any(string_to_array(${a.only.join(',')}, ','))` : raw``
  const found = await tx.execute(raw`
    update core.member_grant
       set revoked_by = ${a.actorUserId}::uuid, revoked_at = ops.now(), revoke_reason = ${a.reason}
     where tenant_id = ${a.organizationId}::uuid and user_id = ${a.memberUserId}::uuid and revoked_at is null ${only}
     returning id::text as id, authority
  `)
  return ((found as unknown as { id: string; authority: string }[] | undefined) ?? [])
    .filter((r): r is GrantRow => (AUTHORITY_GRANTS as readonly string[]).includes(r.authority))
}

/** `both` is the one-person "Turn on…" (DECISIONS-SPEC J14): two rows, two audit rows, one mail. */
const GRANT_CHOICES = ['sign', 'buy', 'both'] as const
function grantsOf(choice: (typeof GRANT_CHOICES)[number]): AuthorityGrant[] {
  return choice === 'both' ? [...AUTHORITY_GRANTS] : [choice]
}

/* The database's own words for a grant refusal (0101), raised in the transaction: the same code
   the action would have answered, so a path the TypeScript did not foresee still reads as the rule. */
const DB_GRANT_CODES = ['grant_owner_only', 'grant_by_owner_only', 'grant_customer_only', 'grants_live'] as const satisfies readonly AuthRefusalCode[]
function grantRefusalOf(e: unknown): AuthRefusalCode | null {
  const messages = [(e as { message?: unknown } | null)?.message, (e as { cause?: { message?: unknown } } | null)?.cause?.message]
  for (const m of messages) {
    if (typeof m !== 'string') continue
    const code = DB_GRANT_CODES.find((c) => m.startsWith(`${c}:`))
    if (code) return code
    // 23505 on member_grant_one_live: two gives raced; the second is simply already given.
    if (m.includes('member_grant_one_live')) return 'already_granted'
  }
  return null
}

const GrantInput = z.object({
  memberUserId: z.string().uuid(),
  authority: z.enum(GRANT_CHOICES),
  idempotencyKey: z.string().min(8),
})

/** An owner gives `sign`, `buy` or both to an owner of their organisation — themselves included. */
export async function grantAuthorityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.member.grant_authority', permission: 'settings.authority.grant', schema: GrantInput, form },
    async ({ session, input, audit }) => {
      if (!session.organizationId) throw new Refused('org_creation_refused', 'no active organisation')
      if (session.orgType !== 'customer') throw new Refused('grant_customer_only', `org_type:${session.orgType ?? 'none'}`)
      const organizationId = session.organizationId
      requireStepUp(session)

      const wanted = grantsOf(input.authority)
      let outcome: { kind: 'not_found' } | { kind: 'not_owner' } | { kind: 'already' } | { kind: 'given'; rows: GrantRow[] }
      try {
        outcome = await asStaff(session.userId, async (tx) => {
          // SEC-068: the owner seats and the target's row, locked, so no demotion interleaves.
          const seat = await lockedSeat(tx, organizationId, input.memberUserId, 'owner')
          if (seat.role === null) return { kind: 'not_found' as const }
          const active = await rows<{ status: string }>(tx, raw`select status from auth."user" where id = ${input.memberUserId}::uuid`)
          if (seat.role !== 'owner' || active[0]?.status !== 'active') return { kind: 'not_owner' as const }
          const live = await rows<{ authority: string }>(
            tx,
            raw`select authority from core.member_grant
                 where tenant_id = ${organizationId}::uuid and user_id = ${input.memberUserId}::uuid and revoked_at is null`,
          )
          const missing = wanted.filter((g) => !live.some((l) => l.authority === g))
          if (missing.length === 0) return { kind: 'already' as const }
          const given: GrantRow[] = []
          for (const authority of missing) {
            const r = await rows<{ id: string }>(
              tx,
              raw`insert into core.member_grant (tenant_id, user_id, authority, granted_by)
                  values (${organizationId}::uuid, ${input.memberUserId}::uuid, ${authority}, ${session.userId}::uuid)
                  returning id::text as id`,
            )
            if (r[0]) given.push({ id: r[0].id, authority })
          }
          return { kind: 'given' as const, rows: given }
        })
      } catch (e) {
        const code = grantRefusalOf(e)
        if (code) throw new Refused(code)
        throw e
      }
      if (outcome.kind === 'not_found') return failed('not_found')
      if (outcome.kind === 'not_owner') throw new Refused('grant_owner_only')
      if (outcome.kind === 'already') throw new Refused('already_granted')

      const self = input.memberUserId === session.userId
      let ref: string | null = null
      for (const g of outcome.rows) {
        ref = await audit('auth.member.grant_authority', `member_grant:${g.id}`, { tenantId: organizationId, member: input.memberUserId, authority: g.authority, self })
      }
      await notifySecurity({
        event: 'authority_granted',
        tenantId: organizationId,
        subjectUserId: input.memberUserId,
        actorUserId: session.userId,
        auditRowId: ref,
        meta: { byName: session.name },
        localized: authorityWords(outcome.rows.map((g) => g.authority)),
      })
      revalidatePath(routes.settings.root)
      return ok('authority_granted')
    },
  )
}

const RevokeGrantInput = z.object({
  memberUserId: z.string().uuid(),
  authority: z.enum(GRANT_CHOICES),
  idempotencyKey: z.string().min(8),
})

/** An owner takes `sign`, `buy` or both away from an owner of their organisation. What was
 *  already signed stays valid; it takes effect on that person's next page. */
export async function revokeAuthorityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.member.revoke_authority', permission: 'settings.authority.grant', schema: RevokeGrantInput, form },
    async ({ session, input, audit }) => {
      if (!session.organizationId) throw new Refused('org_creation_refused', 'no active organisation')
      if (session.orgType !== 'customer') throw new Refused('grant_customer_only', `org_type:${session.orgType ?? 'none'}`)
      const organizationId = session.organizationId
      requireStepUp(session)

      let revoked: GrantRow[] | null
      try {
        revoked = await asStaff(session.userId, async (tx) => {
          const seat = await lockedSeat(tx, organizationId, input.memberUserId, 'owner')
          if (seat.role === null) return null
          return revokeLiveGrants(tx, { organizationId, memberUserId: input.memberUserId, actorUserId: session.userId, reason: 'revoked', only: grantsOf(input.authority) })
        })
      } catch (e) {
        const code = grantRefusalOf(e)
        if (code) throw new Refused(code)
        throw e
      }
      if (revoked === null) return failed('not_found')
      if (revoked.length === 0) throw new Refused('not_granted')

      let ref: string | null = null
      for (const g of revoked) {
        ref = await audit('auth.member.revoke_authority', `member_grant:${g.id}`, { tenantId: organizationId, member: input.memberUserId, authority: g.authority, reason: 'revoked' })
      }
      await notifySecurity({
        event: 'authority_revoked',
        tenantId: organizationId,
        subjectUserId: input.memberUserId,
        actorUserId: session.userId,
        auditRowId: ref,
        meta: { byName: session.name },
        localized: authorityWords(revoked.map((g) => g.authority)),
      })
      revalidatePath(routes.settings.root)
      return ok('authority_revoked')
    },
  )
}
