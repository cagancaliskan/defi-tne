/* Constants (and the one pure helper that picks between two of them) shared between a
   `'use server'` action file and the page/query code that reads the same value. A `'use server'` module may only export async functions
   (Server Action references) — a runtime `export const` inside one breaks Next's build
   ("module has no exports at all" at every import site) — so anything else that needs to be
   imported by name lives here instead. */

import type { AccountKind } from '@/domain/enums'

/** `market.buyer_nda_acceptance.version` — bumped when the NDA text changes. The version a
 *  COMPANY accepts (`market-buyer.nda.body`). */
export const NDA_VERSION = 'nda-v1'

/** The version a PERSONAL account accepts: the personal confidentiality text
 *  (`market-buyer.nda.bodyPersonal`, provisional on the mock bundle — Q1; lib/auth/personal-texts.ts),
 *  beside the acknowledgements' `v1-personal` (components/auth/acknowledgement-versions.ts
 *  PERSONAL_ACKNOWLEDGEMENT_VERSION). Round 4 · Part 2 (W1a's follow-up; L-TRANSFERS). */
export const NDA_VERSION_PERSONAL = 'nda-v1-personal'

/** The NDA version in force for an account's kind — what the acceptance row records and what
 *  every reader asks for. The SQL readers that know only a tenant id switch on
 *  `core.tenant.account_kind` the same way (lib/actions/transfers/core/match.ts buyerEligibility,
 *  lib/queries/market-buyer/browse.ts). */
export function ndaVersionFor(accountKind: AccountKind | null | undefined): string {
  return accountKind === 'personal' ? NDA_VERSION_PERSONAL : NDA_VERSION
}
