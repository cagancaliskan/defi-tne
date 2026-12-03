/* ADR-01: lifecycle lives on the `slice` from `matched` onward; the `listing` is the
   offer. Two independent state machines, two independent matrices. This file is the
   SINGLE SOURCE — P1's `market.listing_transition` / `market.slice_transition` seed
   tables, and the DB triggers that enforce them, are generated FROM these constants
   (see `matrix.ts`); a parity test in `tests/db` asserts the database agrees.

   integrity.md §1.12 ("The listing state machine — matrix and trigger") describes one
   combined chain that runs through `matched…printed`; ADR-01 supersedes that with the
   listing/slice split recorded in the plan, so LISTING_TRANSITIONS stops at `listed` and
   SLICE_TRANSITIONS begins at `matched` (the slice's insert-time state — there is no
   transition row INTO `matched`, same as there is none into `intake`). */
import type { ListingState, SliceState } from '@/domain/enums'

export type TransitionKind = 'happy' | 'exit'

export interface TransitionRow<S extends string> {
  readonly from: S
  readonly to: S
  readonly kind: TransitionKind
  /** Name of the guard in `guards.ts` (`entryGuards`); `'free'` = unconditional. */
  readonly guard: string
}

// ── listing: intake → attested → kyb_cleared → consent_precheck → listed ──────────────
export const LISTING_TRANSITIONS: readonly TransitionRow<ListingState>[] = [
  // happy chain
  { from: 'intake', to: 'attested', kind: 'happy', guard: 'g_attested' },
  { from: 'attested', to: 'kyb_cleared', kind: 'happy', guard: 'g_kyb' },
  { from: 'kyb_cleared', to: 'consent_precheck', kind: 'happy', guard: 'g_precheck' },
  { from: 'consent_precheck', to: 'listed', kind: 'happy', guard: 'g_listed' },
  // exits
  { from: 'intake', to: 'rejected', kind: 'exit', guard: 'g_rejected' },
  { from: 'attested', to: 'rejected', kind: 'exit', guard: 'g_rejected' },
  { from: 'kyb_cleared', to: 'rejected', kind: 'exit', guard: 'g_rejected' },
  { from: 'consent_precheck', to: 'rejected', kind: 'exit', guard: 'g_rejected' },
  { from: 'listed', to: 'withdrawn', kind: 'exit', guard: 'free' },
  { from: 'listed', to: 'expired', kind: 'exit', guard: 'g_listing_expired' },
  // SECURITY-R2 SEC2-038 (0607): the seller discards a draft it will not finish, and its units
  // stop counting against the listing cap (08 §2.3). Free, like withdrawing an unmatched offer.
  { from: 'intake', to: 'withdrawn', kind: 'exit', guard: 'free' },
] as const

/** 20 §3 table of exits; the brief's superset of integrity.md's 7-code list. */
export const REJECTED_REASON_CODES = [
  'attestation_failed',
  'kyb_failed',
  'class_refused_in_writing',
  'authority_unknown',
  'stolen_inventory_red',
  'corridor_empty',
  'credit_broker',
  'promotional',
  'unverified_commitment',
  'under_120_days',
] as const
export type RejectedReasonCode = (typeof REJECTED_REASON_CODES)[number]

// ── slice: matched → consent_requested → consented → executed → settled → printed ─────
export const SLICE_TRANSITIONS: readonly TransitionRow<SliceState>[] = [
  // happy chain
  { from: 'matched', to: 'consent_requested', kind: 'happy', guard: 'g_consent_requested' },
  { from: 'consent_requested', to: 'consented', kind: 'happy', guard: 'g_consented' },
  { from: 'consented', to: 'executed', kind: 'happy', guard: 'g_executed' },
  { from: 'executed', to: 'settled', kind: 'happy', guard: 'g_settled' },
  { from: 'settled', to: 'printed', kind: 'happy', guard: 'g_printed' },
  // exits — NOTE deliberately no row with from ∈ {executed, settled, printed}: that is
  // what makes "no exit after executed" true by omission, not by a special case.
  { from: 'matched', to: 'withdrawn', kind: 'exit', guard: 'g_withdrawn_from_matched' },
  { from: 'matched', to: 'expired', kind: 'exit', guard: 'g_slice_expired' },
  { from: 'consent_requested', to: 'expired', kind: 'exit', guard: 'g_slice_expired' },
  { from: 'consented', to: 'expired', kind: 'exit', guard: 'g_slice_expired' },
  { from: 'consent_requested', to: 'refused', kind: 'exit', guard: 'g_refused' },
  { from: 'consented', to: 'failed_execution', kind: 'exit', guard: 'g_failed_execution' },
  { from: 'failed_execution', to: 'refunded', kind: 'exit', guard: 'g_refunded' },
] as const

// ── shared helpers ──────────────────────────────────────────────────────────────────
export function canTransition(table: readonly TransitionRow<string>[], from: string, to: string): boolean {
  return table.some((t) => t.from === from && t.to === to)
}

export function canTransitionListing(from: ListingState, to: ListingState): boolean {
  return canTransition(LISTING_TRANSITIONS, from, to)
}

export function canTransitionSlice(from: SliceState, to: SliceState): boolean {
  return canTransition(SLICE_TRANSITIONS, from, to)
}

export function guardFor(table: readonly TransitionRow<string>[], from: string, to: string): string | null {
  return table.find((t) => t.from === from && t.to === to)?.guard ?? null
}

/** Every `to` state reachable from `from` in one step — for building UI "legal exits". */
export function nextStates(table: readonly TransitionRow<string>[], from: string): readonly TransitionRow<string>[] {
  return table.filter((t) => t.from === from)
}
