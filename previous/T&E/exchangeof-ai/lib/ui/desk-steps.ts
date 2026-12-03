/* THE DESK'S STEP TABLE — which row of Desk › Today, if any, a listing or a slice is at
   (Wave 5, W5-L2, 26 Sep 2026; w5-staff-lists.md §4.3). Pure: no I/O, no clock.

   Every listing state and every slice state maps to one step or to none. The state alone is not
   always the whole answer, so each state names the step it OPENS and the facts refine it:

     listing  intake            check        the desk confirms the capacity exists (attest)
              attested          —            compliance's business check runs; not the desk's
              kyb_cleared       ask          ask the provider whether it can consent (precheck)
              consent_precheck  —            the venue lists it on its own (`g_listed`)
              listed            match        only when the desk arranges the price and units are left
              rejected, withdrawn, expired   —

     slice    matched           letter       or confirm_wait (the buyer confirms first), or
                                             no_person (nobody at the provider can consent yet)
              consent_requested answer       while the letter is still `sent`
              consented         deliver
              executed          payout       only when the payout run's last try failed or the
                                             28 days ran out; payout_held while a blocker stands;
                                             otherwise none (the run pays it)
              settled           proof        a desk deal always; a posted offer only when the
                                             automatic proof was refused; print_wait once the
                                             pack is complete
              printed, and every exit        —

   ROUND 3 · STAGE 5 (plan 3d; ADR-0015): the desk sees a transfer only where a person is needed.
   A posted offer asks the provider at the buyer's press (the letter goes on its own), the
   settlement run pays the seller and the `evidence_assembly` job seals the proof — so on a posted
   offer `letter` means the automatic letter did not go out (a person is on file and the slice is
   still at `matched`), `payout` that the run could not pay, and `proof` that the job's assembly
   was refused. A desk deal (and an RFQ trade, whose letter is still the desk's) keeps its
   `letter` and its desk-lead `proof` press; `match` stays the desk's for desk deals only
   (`listingStep`).

   `STEP_VERB` is the verb that makes a step the reader's own: a row whose step has no verb
   (`confirm_wait`, `payout_held`, `print_wait`) waits on someone else and is never counted.
   tests/unit/lib/desk-steps.test.ts holds the table total over `LISTING_STATE` and `SLICE_STATE`. */
import type { ListingState, SliceState } from '@/domain/enums'
import { addDaysToZ } from '@/domain/lifecycle'
import type { Permission } from '@/lib/auth/roles'

/** A Today row that is a transfer step (`data-work-row`). */
export type DeskStep =
  | 'check'
  | 'ask'
  | 'match'
  | 'confirm_wait'
  | 'letter'
  | 'no_person'
  | 'answer'
  | 'deliver'
  | 'payout'
  | 'payout_held'
  | 'proof'
  | 'print_wait'

/** The step a listing's state opens, before its facts refine it. */
export const LISTING_STEP: Readonly<Record<ListingState, 'check' | 'ask' | 'match' | null>> = {
  intake: 'check',
  attested: null,
  kyb_cleared: 'ask',
  consent_precheck: null,
  listed: 'match',
  rejected: null,
  withdrawn: null,
  expired: null,
}

/** The step a slice's state opens, before its facts refine it. */
export const SLICE_STEP: Readonly<Record<SliceState, 'letter' | 'answer' | 'deliver' | 'payout' | 'proof' | null>> = {
  matched: 'letter',
  consent_requested: 'answer',
  consented: 'deliver',
  executed: 'payout',
  settled: 'proof',
  printed: null,
  withdrawn: null,
  expired: null,
  refused: null,
  failed_execution: null,
  refunded: null,
}

/** The verb that acts on each step now; null = the step waits on someone else. */
export const STEP_VERB: Readonly<Record<DeskStep, Permission | null>> = {
  check: 'desk.listing.attest',
  ask: 'desk.listing.precheck',
  match: 'desk.match.create',
  confirm_wait: null,
  letter: 'desk.consent_request.create',
  no_person: 'desk.authority.write',
  answer: 'slice.transition.consented',
  deliver: 'slice.transition.executed',
  payout: 'settlement.payout',
  payout_held: null,
  proof: 'evidence_pack.write',
  print_wait: null,
}

/** The facts that refine a listing's step. */
export type ListingStepFacts = {
  state: ListingState
  /** `price_mode_at_listing`: only a desk-arranged offer is matched by the desk (Mode 1). */
  priceMode: string
  /** `units_available > 0`. */
  unitsLeft: boolean
}

/** The Today step a listing is at, or null. A listed offer the seller prices itself (posted,
 *  RFQ) is matched by its buyers, never the desk; one with nothing left has been matched. */
export function listingStep(l: ListingStepFacts): 'check' | 'ask' | 'match' | null {
  const step = LISTING_STEP[l.state]
  if (step === 'match') return l.priceMode === 'desk' && l.unitsLeft ? 'match' : null
  return step
}

/** The facts that refine a slice's step. */
export type SliceStepFacts = {
  state: SliceState
  /** The match's price mode (`market.match.price_mode`: `desk`, `rfq`, `posted`), or null. A
   *  posted offer's letter, payout and proof happen on their own (Round 3 · Stage 5). */
  priceMode: string | null
  /** A buyer confirmation of price and units is still pending (founder decision 4, 0606). */
  buyerConfirming: boolean
  /** The latest consent request's state (`sent`, `consented`, `refused`, `expired`), or null. */
  consentRequest: string | null
  /** An active person at the provider who can consent is on the register. */
  personOnFile: boolean
  /** `settlementBlockers()` returned any code for this executed slice. */
  blocked: boolean
  /** The payout run's last try at this executed slice was refused or failed, or its 28 days have
   *  run out unpaid: the run will not pay it on its own. */
  payoutFailed: boolean
  /** The evidence pack is complete (`market.evidence_pack.complete`). */
  packComplete: boolean
  /** The last try at sealing this settled slice's pack was refused or failed
   *  (`evidence.complete` on its chain). */
  assemblyRefused: boolean
}

/** Is this the automatic path — a posted offer, whose letter, payout and proof need nobody? Pure. */
export function automatic(priceMode: string | null): boolean {
  return priceMode === 'posted'
}

/** The Today step a slice is at, or null. */
export function sliceStep(s: SliceStepFacts): DeskStep | null {
  switch (SLICE_STEP[s.state]) {
    case 'letter':
      // A letter already sent moves the slice on; until then the buyer's confirmation comes
      // first, and a provider with nobody to write to needs a person before it needs a letter.
      // On a posted offer a person on file and no letter means the automatic letter failed.
      if (s.consentRequest !== null) return null
      if (s.buyerConfirming) return 'confirm_wait'
      return s.personOnFile ? 'letter' : 'no_person'
    case 'answer':
      return s.consentRequest === 'sent' ? 'answer' : null
    case 'deliver':
      return 'deliver'
    case 'payout':
      // The settlement run pays; the desk sees a payout only while it is held, or once the run
      // could not pay it.
      if (s.blocked) return 'payout_held'
      return s.payoutFailed ? 'payout' : null
    case 'proof':
      if (s.packComplete) return 'print_wait'
      // A desk deal's proof is the desk lead's press; a posted offer's is the job's, unless refused.
      return !automatic(s.priceMode) || s.assemblyRefused ? 'proof' : null
    case null:
      return null
  }
}

/* THE STANDING BROKER STATEMENT'S CLOCK (Round 3 · Stage 5; the record is
   lib/actions/desk/standing-statement.ts). Not a transfer step: one Today row for the desk lead
   when it is due. Pure. */

/** How long one statement holds (founder, 9 Oct 2026: "every 90 days"). */
export const BROKER_STATEMENT_DAYS = 90

/** Today asks for the next statement this many days before the current one ends. */
export const BROKER_STATEMENT_RENEW_DAYS = 7

/** Is a statement that ends at `validUntil` still in force at `now`? */
export function statementInForce(validUntil: string, now: string): boolean {
  return Date.parse(validUntil) > Date.parse(now)
}

/** Should Today ask for the next statement at `now`? — none in force, or the one in force ends
 *  within BROKER_STATEMENT_RENEW_DAYS. */
export function statementDue(current: { validUntil: string } | null, now: string): boolean {
  if (!current || !statementInForce(current.validUntil, now)) return true
  return Date.parse(addDaysToZ(now, BROKER_STATEMENT_RENEW_DAYS)) >= Date.parse(current.validUntil)
}
