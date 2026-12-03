/* What a refusal SAYS and what it OFFERS, when the form that received it did not say
   (SECURITY-R1 UI hand-off, W1-L3, 25 Sep 2026).

   The security round taught the server two dozen new refusals — the step-up, two-step sign-in,
   suspension, the invitation link, re-verification. Each form in this package used to name every
   code it could meet in its own `messages` map, and anything it did not name fell through to the
   generic failure sentence ("The request could not be completed…"), which is false for a refusal:
   nothing failed, a rule was applied. So the sentence and the one next step now have a DEFAULT,
   looked up here by code, and `<StateBanner>` (form-parts.tsx) consults it after the form's own
   map. A form still overrides either by naming the code itself.

   Pure: no React, no next-intl, no server module — so the client banner and the unit test both
   import it. The sentences live in `messages/{en,tr}/{auth,onboarding}.json`, the two catalogues
   that reach the browser whole (i18n/client-messages.ts).

   `next` — the page to come back to — is built from the CURRENT path on the client, where
   lib/auth/step-up.ts `safeNextPath` cannot be imported (it pulls the session module, Better
   Auth and the database client). It does not need to be: /account/confirm and /login both run
   `safeNextPath` on arrival and drop a `next` they do not accept, and `stepUpAction` runs it
   again before it answers. tests/unit/components/auth/refusal-copy.test.ts holds every href this
   file builds for the lane's own pages to `safeNextPath`. */
import { routes, withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

/** A message in one of the two client-shipped namespaces. */
export type CopyKey = { ns: 'auth' | 'onboarding'; key: string }

/** Codes whose sentence is `auth.refusals.<code>`. */
export const AUTH_SENTENCE_CODES = [
  'account_suspended',
  'tenant_suspended',
  'step_up_required',
  'step_up_failed',
  'step_up_locked',
  'mfa_required',
  'mfa_code_invalid',
  'mfa_locked',
  'mfa_already_on',
  'mfa_not_on',
  'mfa_not_started',
  'mfa_required_for_role',
  'mfa_challenge_expired',
  'mfa_reset_self',
  'mfa_reset_elsewhere',
  'impersonation_reason_required',
  'trading_prohibition_stale',
  'invitation_email_unverified',
  'invitation_link_required',
  'sign_in_to_accept',
  'sign_up_limited',
  // W2-L7 (DECISIONS-SPEC D9, D11, D13, D6, J32; added at the W2 closing gate).
  'representative_unverified',
  'personal_account_single_member',
  'personal_texts_pending',
  'account_kind_fixed',
  'liveness_consent_missing',
  // SECURITY-R2 SEC2-002 (hand-off H-15): an admin inviting or re-seating an officer.
  'officer_by_owner_only',
  // SEC-L2 (29 Sep 2026): the email confirmation link and its resend.
  'email_link_expired',
  'email_verify_limited',
  // Round 3 · Stage 6 (lane B): /contact, metered per network (lib/actions/public/leads.ts).
  'lead_limited',
  // Round 4 · Part 2 (debt #3, #47): passkeys and recovery from a lost phone (sentences by C0b).
  'passkey_needs_two_step',
  'passkey_not_found',
  'passkey_verification_failed',
  'passkey_limit',
  'recovery_already_open',
  'recovery_not_open',
  'recovery_limited',
  'recovery_not_available',
  'recovery_check_failed',
  'recovery_link_invalid',
] as const

/** Codes whose sentence is `onboarding.refusals.<code>`. SECURITY-R2 SEC2-009 (hand-off H-15):
 *  `kyb_in_review` — the details under an open check are not edited until it finishes. */
export const ONBOARDING_SENTENCE_CODES = ['identity_reverification_pending', 'profile_locked_use_settings', 'kyb_in_review'] as const

const AUTH_SET: ReadonlySet<string> = new Set(AUTH_SENTENCE_CODES)
const ONBOARDING_SET: ReadonlySet<string> = new Set(ONBOARDING_SENTENCE_CODES)

/** Where the default sentence for `code` lives, or null when there is none (the form's
 *  `fallback` then speaks). */
export function refusalSentenceKey(code: string): CopyKey | null {
  if (AUTH_SET.has(code)) return { ns: 'auth', key: `refusals.${code}` }
  if (ONBOARDING_SET.has(code)) return { ns: 'onboarding', key: `refusals.${code}` }
  // The sentence every area uses for a write under impersonation (settings-forms.tsx).
  if (code === 'impersonation_refused') return { ns: 'auth', key: 'guard.impersonationRefused' }
  return null
}

/** The one next step a refusal offers: a label and a locale-less href for `@/i18n/navigation`. */
export type DefaultRemedy = { label: CopyKey; href: string }

/** The locale-prefixed path of the page the reader is on — what `safeNextPath` accepts. `pathname`
 *  is `@/i18n/navigation`'s, which is locale-less (`/settings/members`). */
export function herePath(locale: string, pathname: string): string {
  const p = pathname.startsWith('/') ? pathname : `/${pathname}`
  return p === '/' ? `/${locale}` : `/${locale}${p}`
}

/** "Confirm it's you", and come back here (SEC-011). */
export function stepUpHref(here: string): string {
  return withQuery(routes.account.confirm, { next: here })
}

/** "Sign in", and come back here (SEC-066: the invitation's own page). */
export function signInHref(here: string): string {
  return withQuery(routes.auth.login, { next: here })
}

/** The default next step for `code`, or null. `here` is `herePath(locale, pathname)`. */
export function defaultRemedy(code: string, here: string): DefaultRemedy | null {
  switch (code) {
    case 'step_up_required':
      return { label: { ns: 'auth', key: 'remedy.confirm' }, href: stepUpHref(here) }
    // The two holds (lib/auth/access.ts): both are lifted on the account page.
    case 'mfa_required':
      return { label: { ns: 'auth', key: 'remedy.turnOnTwoStep' }, href: routes.account.security }
    case 'trading_prohibition_stale':
      return { label: { ns: 'auth', key: 'remedy.signProhibition' }, href: routes.account.security }
    // SEC-002: a password reset reaches the mailbox, and so confirms it.
    case 'invitation_email_unverified':
      return { label: { ns: 'auth', key: 'forgot.title' }, href: routes.auth.forgot }
    case 'sign_in_to_accept':
      return { label: { ns: 'auth', key: 'login.submit' }, href: signInHref(here) }
    // SEC-L2: a new confirmation link is sent from the Waitlist page, which asks the signed-out
    // reader to sign in first and comes back.
    case 'email_link_expired':
      return { label: { ns: 'auth', key: 'verifyEmail.getNewLink' }, href: routes.auth.waitlist }
    case 'mfa_challenge_expired':
      return { label: { ns: 'auth', key: 'login.submit' }, href: routes.auth.login }
    // SEC-004: a verified organisation's identity changes in settings.
    case 'profile_locked_use_settings':
      return { label: { ns: 'onboarding', key: 'remedy.openSettings' }, href: settingsHref('company') }
    default:
      return null
  }
}

/** The hold codes and where each is lifted, for the page-level gate (customer-gate.tsx). */
export const HOLD_REMEDY: Readonly<Record<'mfa_required' | 'trading_prohibition_stale', { label: string; title: string }>> = {
  mfa_required: { label: 'remedy.turnOnTwoStep', title: 'guard.holdMfaTitle' },
  trading_prohibition_stale: { label: 'remedy.signProhibition', title: 'guard.holdProhibitionTitle' },
}

/** A validated `next` (`/en/invite/…`) as the locale-less path `@/i18n/navigation` takes. */
export function localeLess(next: string): string {
  const rest = next.replace(/^\/(en|tr)(?=\/|\?|$)/, '')
  return rest === '' ? '/' : rest.startsWith('?') ? `/${rest}` : rest
}
