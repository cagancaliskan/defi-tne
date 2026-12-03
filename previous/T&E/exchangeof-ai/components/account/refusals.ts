/* The rules Account › Security's refusals cite (SECURITY-R1 SEC-011, SEC-036).

   Like every refusal catalogue (components/auth/refusals.ts), the CODE and the RULE are
   identifiers, not copy: the same bytes in both locales, what the audit row records and what a
   reader quotes back. Only the sentence is translated (`account.refusals.<code>`).

   Why a map of its own. The two-step and step-up codes (`mfa_code_invalid`, `step_up_failed`,
   …) join `AUTH_REFUSALS` with W1-L3; until then `refusalRule()` answers undefined for them, and
   <Refusal> cannot render without a rule. The codes this page's forms can receive are all
   here, the older ones read from `AUTH_REFUSALS` so the two never disagree, and an unknown
   code still gets a rule (the generic one) rather than a crash in front of the reader. The
   texts restate lib/auth/mfa.ts `MFA_RULE` and lib/auth/step-up.ts `STEP_UP_RULE`, which live
   in server modules a client bundle may not import. */
import { AUTH_REFUSALS } from '@/components/auth/refusals'

const OWN: Readonly<Record<string, string>> = {
  step_up_required: 'SEC-011 — a sensitive act needs the password, and the two-step code when it is on, confirmed in the last ten minutes',
  step_up_failed: 'SEC-011 — confirming needs the account’s own password, and the two-step code when it is on',
  step_up_locked: 'SEC-011 — five wrong confirmations in fifteen minutes pause confirming, and the person is told',
  mfa_required: 'SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  mfa_required_for_role: 'SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  mfa_code_invalid: 'SEC-011 — the code is the one the authenticator app shows now, or a recovery code not used before',
  mfa_locked: 'SEC-011 — repeated wrong codes lock the code step for a while',
  mfa_already_on: 'SEC-011 — two-step sign-in is turned on once, with the password and a first code',
  mfa_not_on: 'SEC-011 — only two-step sign-in that is on can be changed or turned off',
  mfa_not_started: 'SEC-011 — two-step sign-in is turned on with the password first, then a first code',
  mfa_challenge_expired: 'SEC-011 — the code step after the password lasts ten minutes and allows five tries',
}

const GENERIC = 'integrity §2.3 — the request was refused and the refusal recorded'

/** The rule printed in a refusal's Details fold, for any code this page can receive. */
export function accountRule(code: string): string {
  return OWN[code] ?? (AUTH_REFUSALS as Readonly<Record<string, string>>)[code] ?? GENERIC
}

/** The refusal codes Account › Security translates (`account.refusals.<code>`). */
export const ACCOUNT_REFUSAL_CODES = [
  'step_up_required',
  'step_up_failed',
  'step_up_locked',
  'mfa_required',
  'mfa_required_for_role',
  'mfa_code_invalid',
  'mfa_locked',
  'mfa_already_on',
  'mfa_not_on',
  'mfa_not_started',
  'mfa_challenge_expired',
  'impersonation_refused',
  'permission_denied',
  'last_owner',
  'trading_prohibition_stale',
] as const
export type AccountRefusalCode = (typeof ACCOUNT_REFUSAL_CODES)[number]
