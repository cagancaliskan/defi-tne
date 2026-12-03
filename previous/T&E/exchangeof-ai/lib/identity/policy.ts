/* The vendor's verdict, read the app's way, and the founder's F6 default (Round 4 · Part 3 · Stage A, lane L4; plan
   "PART 3", "Identity (Sumsub)": "default F6: T1 clears automatically on GREEN with no hit/PEP; T2/T3/RED/hits → the
   compliance queue"; ADR-0017 §3 decision 6; migration 0916). PURE: no database, no adapter, no clock.

   F6 IS A DEFAULT, PENDING THE FOUNDER'S LINE. It is written as the narrowest rule that does what the plan says, and
   every doubt goes to the queue — the queue is where every check went before Part 3, so a "no" here costs an analyst's
   minute and a wrong "yes" costs a tier nobody looked at:
     · only a check that asked for T1 (buy only — 08 §2.1: no money leaves the buyer's own account at T1 without a
       collected payment method, and selling needs T2);
     · only the vendor's COMPLETED review with GREEN;
     · no vendor label that names a sanctions, PEP, adverse-media or criminal finding, even on GREEN;
     · no sanctions hit or near miss on the organisation, its owners or the person that is not disposed as a false
       positive, and no screen still running;
     · no "yes" to the PEP question (an owner's or the person's own);
     · not a person another account already holds (J31; 0908's flag — the database would refuse the clear anyway);
     · no signing authority left to confirm (J41): a company whose people who can sign or buy were not all named by the
       registry at admission needs an analyst's tick, exactly as `decideKybAction` does.
   T2 and T3 never clear here: owners, the bank account and the video check are an analyst's to weigh. */
import type { KybPoll, KybReview } from '@/adapters/types'
import type { KybTier } from '@/domain/enums'

/** The vendor's verdict as 0916 stores it. */
export type VendorVerdict = {
  state: KybReview['state']
  answer: 'green' | 'red' | null
  rejectType: 'final' | 'retry' | null
  labels: readonly string[]
}

/** The verdict in a poll: the vendor's own review when it gave one, else derived from the three-word status (a decided
 *  mock case without a review is `completed`; a pending one is `pending`). */
export function verdictOf(poll: KybPoll): VendorVerdict {
  const r = poll.review
  if (r) return { state: r.state, answer: r.answer ?? null, rejectType: r.answer === 'red' ? (r.rejectType ?? 'final') : null, labels: [...r.labels] }
  if (poll.status === 'pending') return { state: 'pending', answer: null, rejectType: null, labels: [] }
  return poll.status === 'cleared'
    ? { state: 'completed', answer: 'green', rejectType: null, labels: [] }
    : { state: 'completed', answer: 'red', rejectType: 'final', labels: poll.findings.map((f) => f.toUpperCase()) }
}

/** A vendor label that names a finding an analyst must see, whatever the answer. */
export function isFindingLabel(label: string): boolean {
  return /SANCTION|PEP|ADVERSE|CRIMINAL|AML|WATCHLIST|FRAUD/i.test(label)
}

export type PolicyFacts = {
  tierRequested: KybTier
  verdict: VendorVerdict
  /** Hits and near misses not disposed as a false positive, on the organisation, its owners or the person. */
  openScreenFindings: number
  /** Screens the vendor has not answered yet (compliance.screen_request). */
  pendingScreens: number
  /** A "yes" to the PEP question on this check. */
  pep: boolean
  duplicateIdentity: boolean
  /** J41: true when a person must still confirm who can sign or buy (lib/actions/compliance/kyb.ts `authorityRefusal`). */
  authorityToConfirm: boolean
}

export type PolicyWhy =
  | 'not_completed'
  | 'not_t1'
  | 'red'
  | 'vendor_finding'
  | 'screen_finding'
  | 'screen_pending'
  | 'pep'
  | 'duplicate_identity'
  | 'authority_to_confirm'

export type PolicyDecision = { clear: true } | { clear: false; why: PolicyWhy }

/** F6 (above). Every refusal names why, for the staff chain's audit row. */
export function f6Decision(f: PolicyFacts): PolicyDecision {
  if (f.verdict.state !== 'completed') return { clear: false, why: 'not_completed' }
  if (f.verdict.answer !== 'green') return { clear: false, why: 'red' }
  if (f.tierRequested !== 'T1') return { clear: false, why: 'not_t1' }
  if (f.verdict.labels.some(isFindingLabel)) return { clear: false, why: 'vendor_finding' }
  if (f.openScreenFindings > 0) return { clear: false, why: 'screen_finding' }
  if (f.pendingScreens > 0) return { clear: false, why: 'screen_pending' }
  if (f.pep) return { clear: false, why: 'pep' }
  if (f.duplicateIdentity) return { clear: false, why: 'duplicate_identity' }
  if (f.authorityToConfirm) return { clear: false, why: 'authority_to_confirm' }
  return { clear: true }
}

/** J41 as `decideKybAction` reads it: confirmation is needed unless nobody can sign or buy, or every holder was named by
 *  the registry at admission. */
export function authorityToConfirm(holders: readonly { registryMatched: boolean }[]): boolean {
  return holders.length > 0 && !holders.every((h) => h.registryMatched)
}

/** The worst result of a set of screen hits — the one an owner row points at. */
export function worstResult(hits: readonly { result: 'hit' | 'near_miss' }[]): 'clear' | 'near_miss' | 'hit' {
  return hits.some((h) => h.result === 'hit') ? 'hit' : hits.length > 0 ? 'near_miss' : 'clear'
}
