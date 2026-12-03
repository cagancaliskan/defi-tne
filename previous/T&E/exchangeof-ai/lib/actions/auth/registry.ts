/* P2's action register: every Server Action in this package, with the permission it
   asserts and the `audit_event.action` it writes.

   COMMON.md §16 asks for the fragment; P6's perimeter sweep walks `lib/actions/registry.ts`
   (generated) and checks each module against a row here. The register exists so the
   question "which verbs can this application perform, and who may perform them?" has a
   file-sized answer rather than a grep-sized one.

   `permission: null` marks the four actions a signed-out visitor performs and the ones a
   session performs ON ITSELF — sign out, switch the active organisation, change the
   password, end its other sessions. Those four are authorised by holding the session, not
   by an org-administration verb; putting `settings.security.write` on the last two meant
   six of the eight customer roles could not change their own password at all. They still
   take an idempotency key and still audit. */
import type { Permission } from '@/lib/auth/roles'

export type ActionSpec = {
  /** `<module>.<export>` as the generated registry keys it. */
  name: string
  permission: Permission | null
  auditAction: string
  /** True when a signed-out visitor may call it. */
  signedOut?: boolean
}

export const AUTH_ACTIONS: readonly ActionSpec[] = [
  { name: 'auth/sign-in.signInAction', permission: null, auditAction: 'auth.sign_in', signedOut: true },
  { name: 'auth/sign-up.signUpAction', permission: null, auditAction: 'auth.sign_up', signedOut: true },
  /* Round 3 · Stage 6 (lane B; plan Part 5a): /contact — the waitlist, a question, a provider's
     enrolment. Signed out like sign-up, so its row lives in this fragment (a `null` permission is
     the auth fragment's alone, tests/perimeter/action-registry.test.ts). */
  { name: 'public/leads.submitLeadAction', permission: null, auditAction: 'public.lead.submit', signedOut: true },
  { name: 'auth/sign-out.signOutAction', permission: null, auditAction: 'auth.sign_out' },

  { name: 'auth/password.requestPasswordResetAction', permission: null, auditAction: 'auth.password.forgot', signedOut: true },
  { name: 'auth/password.resetPasswordAction', permission: null, auditAction: 'auth.password.reset', signedOut: true },
  // Self-service, on `session.userId`: knowing the current password is the authorisation.
  { name: 'auth/password.changePasswordAction', permission: null, auditAction: 'auth.password.change' },

  { name: 'auth/waitlist.verifyDomainAction', permission: 'compliance.waitlist.approve', auditAction: 'auth.waitlist.verify_domain' },
  { name: 'auth/waitlist.approveWaitlistEntryAction', permission: 'compliance.waitlist.approve', auditAction: 'auth.waitlist.approve' },
  { name: 'auth/waitlist.declineWaitlistEntryAction', permission: 'compliance.waitlist.approve', auditAction: 'auth.waitlist.decline' },

  { name: 'auth/invitation.inviteMemberAction', permission: 'settings.members.write', auditAction: 'auth.invitation.create' },
  { name: 'auth/invitation.revokeInvitationAction', permission: 'settings.members.write', auditAction: 'auth.invitation.cancel' },
  { name: 'auth/invitation.acceptInvitationAction', permission: null, auditAction: 'auth.invitation.accept', signedOut: true },

  { name: 'auth/members.changeMemberRoleAction', permission: 'settings.members.write', auditAction: 'auth.member.update_role' },
  { name: 'auth/members.removeMemberAction', permission: 'settings.members.write', auditAction: 'auth.member.remove' },
  { name: 'auth/members.setActiveOrganizationAction', permission: null, auditAction: 'auth.organization.set_active' },
  // Self-service too: it ends the caller's OWN other sessions and nobody else's.
  { name: 'auth/members.revokeOtherSessionsAction', permission: null, auditAction: 'auth.session.revoke_others' },

  { name: 'auth/organization.updateOrganizationAction', permission: 'settings.org.write', auditAction: 'auth.organization.update' },

  { name: 'auth/impersonate.impersonateUserAction', permission: 'admin.impersonate', auditAction: 'auth.impersonate' },
  { name: 'auth/impersonate.stopImpersonatingAction', permission: null, auditAction: 'auth.impersonate.stop' },

  /* SECURITY-R1 (24 Sep 2026). Every one of these but the member reset acts on the caller's
     OWN account, so it is `permission: null` like the password change: the password (and the
     code) is the authorisation, `guarded()` refuses it under impersonation, and it is allowed
     under a hold — these are the actions that lift one. */
  // SEC-011 · confirm it's you (the step-up `requireStepUp` sends a person through)
  { name: 'auth/step-up.stepUpAction', permission: null, auditAction: 'auth.step_up' },
  // SEC-011 · two-step sign-in
  { name: 'auth/mfa.startEnrolAction', permission: null, auditAction: 'auth.mfa.enrol_start' },
  { name: 'auth/mfa.confirmEnrolAction', permission: null, auditAction: 'auth.mfa.enable' },
  { name: 'auth/mfa.verifySignInCodeAction', permission: null, auditAction: 'auth.mfa.verify', signedOut: true },
  { name: 'auth/mfa.useRecoveryCodeAction', permission: null, auditAction: 'auth.mfa.recovery_code', signedOut: true },
  { name: 'auth/mfa.regenerateRecoveryCodesAction', permission: null, auditAction: 'auth.mfa.recovery_codes_regenerate' },
  { name: 'auth/mfa.disableTwoFactorAction', permission: null, auditAction: 'auth.mfa.disable' },
  { name: 'auth/mfa.resetMemberTwoStepAction', permission: 'settings.members.write', auditAction: 'auth.mfa.reset' },
  // SEC-066 · one session ended by its id; leaving an organisation
  { name: 'auth/members.revokeSessionAction', permission: null, auditAction: 'auth.session.revoke' },
  { name: 'auth/members.leaveOrganizationAction', permission: null, auditAction: 'auth.member.leave' },
  // SEC-034 / SEC-036 · "This wasn't me"
  { name: 'auth/password.reportNotMeAction', permission: null, auditAction: 'security.not_me' },
  // SEC-015 · GOV4, allowed under the trading-prohibition hold it lifts
  { name: 'auth/trading-prohibition.signTradingProhibitionAction', permission: null, auditAction: 'auth.trading_prohibition.sign' },

  /* W2-L1 (F1, ADR-0003 #9 amended; 0101): an owner gives or takes away `sign` / `buy`. Owners
     only (`settings.authority.grant`), a fresh step-up, every owner told. */
  { name: 'auth/members.grantAuthorityAction', permission: 'settings.authority.grant', auditAction: 'auth.member.grant_authority' },
  { name: 'auth/members.revokeAuthorityAction', permission: 'settings.authority.grant', auditAction: 'auth.member.revoke_authority' },

  /* W2-L7 (DECISIONS-SPEC D9, J32, J38): the applicant's own registry and video check, on their
     own undecided application — authorised by holding the session, like the other self-service
     rows; refused under impersonation by `guarded()`. */
  { name: 'auth/representative.startRepresentativeCheckAction', permission: null, auditAction: 'auth.waitlist.representative_check' },

  /* SEC-L2 (founder decision 29 Sep 2026, option A): the applicant's email confirmation link. The
     link itself is the authorisation for confirming — no session, like the password reset; the
     resend is the applicant's own, on their own account. */
  { name: 'auth/email-verify.confirmEmailAction', permission: null, auditAction: 'auth.email.verify', signedOut: true },
  { name: 'auth/email-verify.resendVerificationAction', permission: null, auditAction: 'auth.email.verify_resend' },

  /* ROUND 4 · PART 2 (W0, lane C0a): declared as stubs that refuse `not_built` until their lanes
     fill them — the rows stand from now on. The weekly prices email (L-PRICES; signed out, like
     /contact): subscribe from the landing, then the one button on each link page. */
  { name: 'public/prices.subscribePricesAction', permission: null, auditAction: 'public.prices.subscribe', signedOut: true },
  { name: 'public/prices.confirmPricesAction', permission: null, auditAction: 'public.prices.confirmed', signedOut: true },
  { name: 'public/prices.unsubscribePricesAction', permission: null, auditAction: 'public.prices.unsubscribed', signedOut: true },
  /* Passkeys (L-AUTH, #3; founder Q4): added and removed by the person on their own account, after
     step-up, like the two-step rows; the sign-in pair is signed out, like `signInAction`. */
  { name: 'auth/passkey.addPasskeyAction', permission: null, auditAction: 'auth.passkey.add' },
  { name: 'auth/passkey.removePasskeyAction', permission: null, auditAction: 'auth.passkey.remove' },
  { name: 'auth/passkey.passkeySignInOptionsAction', permission: null, auditAction: 'auth.passkey.sign_in_options', signedOut: true },
  { name: 'auth/passkey.passkeySignInAction', permission: null, auditAction: 'auth.passkey.sign_in', signedOut: true },
  /* Recovery from a lost phone (L-AUTH, #47): started between the password and the code, cancelled
     from the mail's link — both signed out, like `verifySignInCodeAction`. */
  { name: 'auth/recovery.startTwoStepRecoveryAction', permission: null, auditAction: 'auth.two_step_recovery.start', signedOut: true },
  { name: 'auth/recovery.cancelTwoStepRecoveryAction', permission: null, auditAction: 'auth.two_step_recovery.cancel', signedOut: true },
]
