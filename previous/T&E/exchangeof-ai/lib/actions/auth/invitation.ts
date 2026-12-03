/* Invitations: the second door.

   An invitation bypasses the waitlist because the invitation IS the decision — somebody who
   already holds a seat in the organisation put their name to it (`auth.invitation
   .inviter_id`), and that is the same decision the desk makes at the other door. Accepting
   one flips `auth.user.status` to `active`.

   The refusals that live here:
     · the invitation has expired or been used (48h, ADR-11);
     · ADR-09 exclusivity — a seat in the operating organisation and a seat in the index
       administrator cannot be held by one person. Better Auth's `beforeAddMember` hook
       raises it and P1's trigger on `auth.member` makes it impossible; this is where it is
       turned into a sentence a person can read;
     · `role_not_in_org` (0100, the membership perimeter) — the role offered must be one of
       the INVITING organisation's type. The zod enum below is every role there is, so until
       24 Sep 2026 a customer owner or admin could invite a seat as `ops_admin` or
       `index_admin`: staff or index verbs inside a customer organisation, the index barrier
       crossed from the inside. `auth.assert_role_fits_org` refuses the row at COMMIT; this
       belt refuses it first, with the sentence, and never calls Better Auth;
     · `owner_by_owner_only` — an owner seat is offered only by an owner. `admin` holds
       `settings.members.write` too, and without this an admin could mint the seat above
       their own.

   SECURITY-R1 (24 Sep 2026):
     · SEC-002 — only an account with a VERIFIED address accepts (Better Auth's
       `requireEmailVerificationOnInvitation`, lib/auth/server.ts). A brand-new account made
       here from the emailed invitation is verified by it; an existing unverified one is told to
       set a password through "Forgot password" first (a reset verifies the mailbox). After the
       seat is granted every OTHER session of the account ends: a seat is a privilege change,
       and a pre-registration's session must not inherit it.
     · SEC-066 — a new invitee's first "Accept" used to fail: the request headers were read
       before the account existed, so Better Auth saw no session. The new account is now signed
       in here and its own session cookie accepts.
     · SEC-001 — acceptance activates only a WAITLISTED account; a suspended one is refused
       `account_suspended` (an accomplice's invitation used to lift any suspension).
     · SEC-015 — a staff or index seat stays the person's only kind of seat (0104, and
       `beforeAcceptInvitation` in lib/auth/server.ts); either refusal is `org_type_exclusivity`.
     · SEC-011 / SEC-034 — inviting needs a step-up; the owners and admins are told of the
       invitation and of the new member (`member_invited`, `member_joined`), and the join is
       recorded on the organisation's own chain (`auth.member.joined`, SEC-033).

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D9, D13):
     · A free-mail invitee is refused `free_mail_domain` only by an organisation with a PROVEN
       domain of its own — there, a consumer mailbox is not a colleague's address. A company
       admitted on the registry path has no domain to protect, so its colleagues may use any
       address, and a new account made from its invitation enters `withFreeMailAllowed`.
     · A personal account has one person, for ever (`personal_account_single_member`; 0105's
       trigger refuses the invitation row too, and this is the sentence for it).

   SECURITY-R2 (26 Sep 2026, SEC2-L2):
     · SEC2-002 — a signing or buying officer is invited by an owner only
       (`officer_by_owner_only`, `authoritySeatRefusal` in lib/actions/auth/guard.ts): the seat
       carries exactly what the `sign` / `buy` grant carries, and a grant is an owner's decision.
       0106 refuses the invitation row and the seat it becomes on its own.
     · SEC2-031 — the bare id is on the inviter's members list, so it proves nothing about who
       holds it. Accepting with it answers `sign_in_to_accept` whatever exists — no "suspended",
       no "no account yet" — unless Better Auth matches the caller's OWN session to the invitee;
       only then is the invitee's account read. The mailed `<id>.<proof>` reaches the invitee's
       mailbox only, and keeps its answers. The session hook still refuses a suspended person.
     · SEC2-032 — a free-mail colleague is open only to a COMPANY admitted on the registry path
       (`admission_basis = 'representative_check'`) with no proven domain. A domain-path company
       whose proof a domain change voided (0044) does not become domainless; a legacy row with no
       basis fails closed.
     · SEC2-012 (L1 hand-off) — sign-up no longer signs in (`autoSignIn: false`), so a brand-new
       invitee's session comes from signing in with the password they chose a moment ago. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { failed, ok, type ActionState } from '@/components/auth/action-state'
import { isFreeMail, type AuthRefusalCode } from '@/components/auth/refusals'
import { Refused, authoritySeatRefusal, guarded, guardedPublic } from '@/lib/actions/auth/guard'
import { apiErrorCode } from '@/lib/auth/confirm'
import { parseInvitationLink } from '@/lib/auth/invitation-link'
import { clientIp } from '@/lib/auth/client-ip'
import { ALL_ROLES, roleFits } from '@/lib/auth/roles'
import { withFreeMailAllowed } from '@/lib/auth/free-mail-scope'
import { auth } from '@/lib/auth/server'
import { requireStepUp } from '@/lib/auth/step-up'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

/** The codes this file refuses with join AUTH_REFUSALS with W1-L3 (SECURITY-R1 §3). */
const code = (c: string) => c as AuthRefusalCode

/** What decides who may be invited (D9, D13): the account's kind, whether it proved a domain,
 *  and whether it was admitted on the registry path. `freeMailOpen` (SEC2-032): a colleague on
 *  free mail joins only a COMPANY admitted on the registry path that has no proven domain — the
 *  one account with no domain of its own to protect. A domain-path company whose proof was
 *  voided, and a legacy row with no basis, stay closed. */
async function invitingAccount(tenantId: string): Promise<{ personal: boolean; provenDomain: boolean; freeMailOpen: boolean }> {
  const found = await asStaff(null, (tx) =>
    rows<{ account_kind: string; proven: boolean; registry_path?: boolean | null }>(
      tx,
      raw`select account_kind::text as account_kind,
                 (nullif(btrim(corporate_domain), '') is not null and domain_dns_proof_at is not null) as proven,
                 (admission_basis is not distinct from 'representative_check') as registry_path
            from core.tenant where id = ${tenantId}::uuid`,
    ),
  )
  const personal = found[0]?.account_kind === 'personal'
  const provenDomain = found[0]?.proven === true
  const company = found[0]?.account_kind === 'company'
  return { personal, provenDomain, freeMailOpen: company && found[0]?.registry_path === true && !provenDomain }
}

/** The refusal code a seat-authority rule answers with (SEC2-002). `officer_by_owner_only`
 *  joins AUTH_REFUSALS with the lane that owns components/auth/refusals.ts (hand-off H-15). */
const OFFICER_BY_OWNER_ONLY = 'officer_by_owner_only'

/** True when the database refused a row by 0106's officer rule. */
function isOfficerRefusal(e: unknown): boolean {
  const err = e as { message?: unknown; cause?: { message?: unknown }; body?: { message?: unknown } } | null
  return [err?.message, err?.cause?.message, err?.body?.message].some((m) => typeof m === 'string' && m.includes(OFFICER_BY_OWNER_ONLY))
}

/** SEC2-031: is the caller signed in, in their OWN session, as the person the invitation was
 *  sent to? Better Auth's own answer, before anything about the invitee's account is read. */
async function ownSessionIsInvitee(incoming: Headers, email: string): Promise<boolean> {
  try {
    const found = (await auth.api.getSession({ headers: incoming })) as { user?: { email?: string | null } } | null
    const mine = found?.user?.email
    return typeof mine === 'string' && mine.toLowerCase() === email.toLowerCase()
  } catch {
    return false
  }
}

const InviteInput = z.object({
  email: z.string().email(),
  role: z.enum(ALL_ROLES as unknown as [string, ...string[]]),
  idempotencyKey: z.string().min(8),
})

export async function inviteMemberAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.invitation.create', permission: 'settings.members.write', schema: InviteInput, form },
    async ({ session, input, audit }) => {
      if (!session.organizationId || !session.orgType) throw new Refused('org_creation_refused', 'no active organisation')
      const inviting = await invitingAccount(session.organizationId)
      // D13: a personal account has one person; colleagues need a company account.
      if (inviting.personal) throw new Refused('personal_account_single_member')
      // D9, SEC2-032: a consumer mailbox is a colleague only of a registry-path company with no
      // proven domain; everywhere else it is refused.
      if (isFreeMail(input.email) && !inviting.freeMailOpen) throw new Refused('free_mail_domain')
      // The detail is identifiers, never prose: it is shown beside the code, untranslated. The
      // extra row records WHICH role was offered — the guard's own refusal row carries only
      // the code, and "an admin tried to invite an index_admin" is the fact worth keeping.
      if (!roleFits(session.orgType, input.role)) {
        await audit('auth.invitation.create', `tenant:${session.organizationId}`, { outcome: 'refused', reason: 'role_not_in_org', role: input.role, orgType: session.orgType })
        throw new Refused('role_not_in_org', `role:${input.role} org_type:${session.orgType}`)
      }
      // ADR-11 and SEC2-002: an owner seat, and a signing or buying officer's, is offered by an
      // owner only — refused before the step-up is asked for, and before Better Auth is called.
      const seatRefusal = authoritySeatRefusal(session, [input.role])
      if (seatRefusal !== null) {
        await audit('auth.invitation.create', `tenant:${session.organizationId}`, { outcome: 'refused', reason: seatRefusal, role: input.role, heldBy: session.role ?? 'none' })
        throw new Refused(code(seatRefusal), `role:${input.role} held:${session.role ?? 'none'}`)
      }
      requireStepUp(session)

      const h = await headers()
      try {
        await auth.api.createInvitation({
          // The role is one canonical slug of THIS organisation's type (zod against ALL_ROLES,
          // then `roleFits` above); Better Auth types this against its own inferred role union,
          // which is built from the same catalogue at runtime.
          body: { email: input.email, role: input.role as never, organizationId: session.organizationId },
          headers: h,
        })
      } catch (e) {
        // 0106: the database refused the row by the same rule (a seat that changed underneath).
        if (isOfficerRefusal(e)) throw new Refused(code(OFFICER_BY_OWNER_ONLY), `role:${input.role} held:${session.role ?? 'none'}`)
        throw e
      }

      const ref = await audit('auth.invitation.create', `tenant:${session.organizationId}`, { role: input.role })
      await notifySecurity({
        event: 'member_invited',
        tenantId: session.organizationId,
        subjectUserId: null,
        actorUserId: session.userId,
        auditRowId: ref,
        meta: { memberEmail: input.email },
      })
      return ok('invited')
    },
  )
}

const RevokeInput = z.object({ invitationId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function revokeInvitationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.invitation.cancel', permission: 'settings.members.write', schema: RevokeInput, form },
    async ({ session, input, audit }) => {
      const h = await headers()
      await auth.api.cancelInvitation({ body: { invitationId: input.invitationId }, headers: h })
      await audit('auth.invitation.cancel', `invitation:${input.invitationId}`, { tenantId: session.organizationId })
      return ok('revoked')
    },
  )
}

const AcceptInput = z.object({
  /** The `/invite/[token]` segment as the page read it: a bare invitation id, or the mailed
   *  `<id>.<proof>` (lib/auth/invitation-link.ts). Parsed below; anything else is a miss. */
  invitationId: z.string().min(36).max(96),
  /** Present when the invitee has no account yet. */
  name: z.string().min(2).max(120).optional(),
  password: z.string().min(12).optional(),
  locale: z.enum(['en', 'tr']).default('en'),
  idempotencyKey: z.string().min(8),
})

/** The cookies a `returnHeaders` call set, as a Cookie header (last write per name wins). */
function cookiesFrom(set: Headers, prior: string | null): string {
  const jar = new Map<string, string>()
  for (const pair of (prior ?? '').split(';').map((p) => p.trim()).filter(Boolean)) {
    const i = pair.indexOf('=')
    if (i > 0) jar.set(pair.slice(0, i), pair.slice(i + 1))
  }
  for (const c of set.getSetCookie?.() ?? []) {
    const [pair] = c.split(';')
    const i = pair.indexOf('=')
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1))
  }
  return [...jar].filter(([, v]) => v !== '').map(([k, v]) => `${k}=${v}`).join('; ')
}

/** A signed-out caller: the invitee may not have an account yet, which is the point. */
export async function acceptInvitationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.invitation.accept', schema: AcceptInput, form }, async ({ input, audit }) => {
    const incoming = await headers()
    const ip = clientIp(incoming)
    const link = parseInvitationLink(input.invitationId)
    if (!link) throw new Refused('invitation_expired', 'no such invitation')
    const invitationId = link.id

    const found = await asStaff(null, (tx) =>
      rows<{ email: string; status: string; expired: boolean; organization_id: string }>(
        tx,
        raw`select email, status, (expires_at <= ops.now()) as expired, organization_id
            from auth.invitation where id = ${invitationId}::uuid`,
      ),
    )
    const invitation = found[0]

    /* SEC2-031: THE BARE ID IS NOT A PROOF. The inviting organisation's owners and admins read it
       on their members list, so the answer to it must not depend on the invitee's account: it
       used to say "suspended" before any proof, and "no account yet" (`invitation_link_required`)
       against "sign in" for an existing one. Now an unproven id is one answer — sign in to accept
       — unless Better Auth has matched the caller's own session to the invitee, and only then is
       the invitee's account read. Nothing is created from a bare id either way (SEC-002). */
    if (!link.proven && !(invitation && (await ownSessionIsInvitee(incoming, invitation.email)))) {
      await audit('auth.invitation.accept', `invitation:${invitationId}`, { outcome: 'failed', reason: 'sign_in_to_accept', proven: false })
      return failed('sign_in_to_accept')
    }

    if (!invitation) throw new Refused('invitation_expired', 'no such invitation')
    if (invitation.status !== 'pending' || invitation.expired) throw new Refused('invitation_expired')

    // SEC-001: an invitation never lifts a suspension. Read for the mailed link's holder or the
    // invitee's own session only (SEC2-031).
    const account = await asStaff(null, (tx) =>
      // 0110 (debt #60): found by the invitation's address through the id door — staff read no address.
      rows<{ id: string; status: string }>(tx, raw`select id::text, status from auth."user" where id = auth.user_id_by_email(${invitation.email})`),
    )
    if (account[0]?.status === 'suspended') throw new Refused(code('account_suspended'))

    // The request the acceptance is made with: the caller's own session, or — for a brand-new
    // account — the session it signs in to with the password it just chose (SEC-066, SEC2-012).
    let h: Headers = incoming
    if (input.password && !account[0]) {
      /* SEC-002 fix round: a brand-new account is made — and its address marked verified —
         only from the MAILED link, whose proof the organisation that sent it never sees. Since
         SEC2-031 a bare id never gets this far without an account behind the caller's own
         session; this stays as the belt. Nothing is created. */
      if (!link.proven) {
        await audit('auth.invitation.accept', `invitation:${invitationId}`, {
          outcome: 'refused',
          reason: 'invitation_link_required',
          tenantId: invitation.organization_id,
        })
        throw new Refused(code('invitation_link_required'))
      }
      const signUp = () =>
        auth.api.signUpEmail({
          body: { name: input.name ?? invitation.email, email: invitation.email, password: input.password as string, locale: input.locale },
          returnHeaders: true,
        })
      /* D9, SEC2-032: a free-mail invitee becomes an account only when the inviting organisation
         is a registry-path company with no domain of its own to protect. Elsewhere the hook
         refuses it, as it always did. */
      const domainless = isFreeMail(invitation.email) && (await invitingAccount(invitation.organization_id)).freeMailOpen
      const created = (await (domainless ? withFreeMailAllowed('invitation_domainless', signUp) : signUp())) as unknown as {
        response: { user?: { id?: string } }
      }
      const newId = created.response?.user?.id
      // The invitation arrived at this address: the account created from it is verified (SEC-002).
      if (newId) {
        const { authSql } = await import('@/lib/db/client')
        await authSql()`update auth."user" set email_verified = true where id = ${newId}`
      }
      // SEC2-012: sign-up no longer signs in (autoSignIn: false); the new invitee's session comes
      // from the password they chose a moment ago.
      const signedIn = (await auth.api.signInEmail({
        body: { email: invitation.email, password: input.password as string },
        returnHeaders: true,
      })) as unknown as { headers: Headers }
      h = new Headers(incoming)
      h.set('cookie', cookiesFrom(signedIn.headers, incoming.get('cookie')))
    }

    let userId: string | null = null
    try {
      const accepted = (await auth.api.acceptInvitation({ body: { invitationId }, headers: h })) as { member?: { userId?: string } } | null
      userId = accepted?.member?.userId ?? account[0]?.id ?? null
    } catch (e) {
      // `beforeAcceptInvitation` and 0104's trigger both raise this; it is a governance refusal,
      // not a failure (ADR-09 / GOV3 / GOV4).
      const message = e instanceof Error ? e.message : String(e)
      if (message.includes('org_type_exclusivity') || message.includes('barrier_membership')) {
        throw new Refused('org_type_exclusivity')
      }
      // 0100: the seat's role is not of the organisation's type. Only an invitation written
      // before 0100 (or around it) can carry one; the trigger refuses the seat at COMMIT.
      if (message.includes('role_not_in_org')) {
        throw new Refused('role_not_in_org')
      }
      // 0105: a personal account has one seat.
      if (message.includes('personal_account_single_member')) {
        throw new Refused('personal_account_single_member')
      }
      // 0106 (SEC2-002): an officer seat comes only from an owner's invitation — the inviter is
      // no longer an owner, or the invitation was never an owner's.
      if (isOfficerRefusal(e)) {
        throw new Refused(code(OFFICER_BY_OWNER_ONLY))
      }
      const apiCode = apiErrorCode(e)
      // SEC-002: an existing account whose address was never verified. A password reset
      // verifies it (the link reaches the mailbox), and then the invitation can be accepted.
      if (apiCode === 'EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION') {
        throw new Refused(code('invitation_email_unverified'))
      }
      // No session: an invitee who already has an account signs in first (SEC-066; the page
      // links to sign-in with `next` = this invitation).
      if (apiCode === 'UNAUTHORIZED' || apiCode === 'YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION') {
        return failed('sign_in_to_accept')
      }
      throw e
    }

    // Activates a WAITLISTED account only (SEC-001).
    await asStaff(null, (tx) =>
      tx.execute(raw`update auth."user" set status = 'active' where id = auth.user_id_by_email(${invitation.email}) and status = 'waitlisted'`),
    )

    // A seat is a privilege change: every other session of the account ends (SEC-002).
    try {
      await auth.api.revokeOtherSessions({ headers: h })
    } catch (e) {
      log.warn('auth.invitation.revoke_others_failed', { code: apiErrorCode(e) })
    }

    const ref = await writeAudit({
      tenantId: invitation.organization_id,
      actorUserId: userId,
      action: 'auth.member.joined',
      resource: userId ? `member:${userId}` : `invitation:${invitationId}`,
      ip,
      meta: { invitationId },
    })
    await audit('auth.invitation.accept', `invitation:${invitationId}`, { tenantId: invitation.organization_id })
    if (userId) {
      await notifySecurity({ event: 'member_joined', tenantId: invitation.organization_id, subjectUserId: userId, actorUserId: userId, auditRowId: ref })
    }
    return ok('accepted')
  })
}
