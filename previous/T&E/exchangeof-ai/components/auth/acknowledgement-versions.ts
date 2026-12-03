/* The version of each acknowledgement text currently in `messages/<locale>/onboarding.json`.

   ADR-15 stores a version on every `core.acknowledgement` row, and this is where the
   current one is declared. Bumping a text bumps its version here, and every tenant is asked
   to sign the new one — which is the entire reason the column exists: "the customer
   accepted the terms" is worth nothing a year later, "this tenant signed telemetry_licence
   v1 at 09:14 UTC against this document hash" is an answer.

   Here rather than beside the action because a `"use server"` module may export only async
   functions, and the page renders these beside each text. */
import type { AccountKind, AcknowledgementKind } from '@/domain/enums'

export const ACKNOWLEDGEMENT_VERSION: Record<AcknowledgementKind, string> = {
  finality: 'v1',
  telemetry_licence: 'v1',
  marketing_constraints: 'v1',
  mirror_intermediation_ban: 'v1',
  contributor_code: 'v1',
  imbalance_terms: 'v1',
}

/* PERSONAL ACCOUNTS SIGN PERSONAL VERSIONS (DECISIONS-SPEC D11; decisions/solo.md §3.7; R27).
   "On behalf of the organisation" is untrue for a person, so a personal account's texts are new
   keys (`…bodyPersonal`) at their own version — never the company texts moved. While
   PERSONAL_TEXTS_STATUS is `pending` (lib/auth/personal-texts.ts) nothing here is signable by
   a personal account; the versions exist so the rows, when they come, say which text. The two
   kinds a personal account never signs (a contributor's code, the unbuilt venue's terms) keep
   the company version. */
export const PERSONAL_ACKNOWLEDGEMENT_VERSION: Partial<Record<AcknowledgementKind, string>> = {
  finality: 'v1-personal',
  telemetry_licence: 'v1-personal',
  marketing_constraints: 'v1-personal',
  mirror_intermediation_ban: 'v1-personal',
}

/** The version in force for this account: the personal one for a personal account, when there
 *  is one. Every reader of a version goes through here (onboardingState, the sign action). */
export function acknowledgementVersionFor(kind: AcknowledgementKind, accountKind: AccountKind): string {
  return (accountKind === 'personal' ? PERSONAL_ACKNOWLEDGEMENT_VERSION[kind] : undefined) ?? ACKNOWLEDGEMENT_VERSION[kind]
}

/* THE OWN-ACCOUNT STATEMENT (DECISIONS-SPEC D10, J29). "I act for myself. Nobody else owns or
   controls this account or my trades here." A personal account signs it at T1 — the standard
   answer to "acting for someone else" (08 §2.1's UBO question, for a person). It is a
   declaration of FACT, like the sign-up's business-use tick, not one of the pending agreements:
   it is signable now. Its version is stamped on core.personal_identity.own_account_version, and
   T1 counts as complete only at the version in force — 0049's `core.personal_identity_complete`
   carries the same literal, pinned by tests/unit/lib/own-account-version.test.ts. A reworded
   statement bumps both, in one change, and every person is asked again. */
export const OWN_ACCOUNT_VERSION = 'v1'

/** Shown on the onboarding page but not signable as rows: `core.acknowledgement_kind` is a
 *  closed enum of six (domain/enums.ts) and these two are conditions OF the terms rather
 *  than separate instruments. P2's report asks whether they should become kinds. */
export const ACKNOWLEDGEMENT_NOTICES = ['sanction_ladder', 'audit_right'] as const
export type AcknowledgementNotice = (typeof ACKNOWLEDGEMENT_NOTICES)[number]
