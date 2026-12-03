/* domain/desk — the six-play Layer 1 runbook engine (09 §6(c) step 3; 05 §3 plays table;
   plan `desk.playbook_step` / `desk.azure_exchange_budget`; integrity §1.4). Pure TS,
   `Decimal`, no I/O — `today` and the Azure rolling-12-month refund total are both
   arguments, never read from `lib/clock` or a database.

   OWNERSHIP NOTE for the orchestrator: `docs/ownership.json`'s `P3f-domain` row lists
   `domain/fx/**`, `domain/desk-fee/**` and `content/facts.ts` but not `domain/desk/**`,
   even though this brief (P3f-fx-desk-facts.md) explicitly requires "`domain/desk/**`
   (playbook rules)". No other package's ownership row claims `domain/desk/**` either
   (`B-desk` owns `app/.../desk/**`, `lib/actions/desk/**`, `lib/queries/desk/**` — the
   application layer, not this domain module). This package therefore built it here and
   flags the gap in its report for `docs/ownership.json` to be corrected to include
   `domain/desk/**` and `tests/unit/domain/desk/**` under `P3f-domain`. */
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'
import type { DealPlay } from '@/domain/enums'
import { diffDays, type IsoDate } from '@/domain/lifecycle/time'

// ── the $50,000 rolling-12-month Azure exchange budget (05 §3; 09 §6(c) step 3) ────────
/** "The $50,000 rolling-12-month cap is a reservations-wide cap on a billing profile or
 *  enrolment, not a PTU-specific one" (05 §3). Mirrors `content/facts.ts`
 *  `desk.azure_exchange_budget_usd`. */
const AZURE_EXCHANGE_BUDGET_CAP_USD = new Decimal('50000')
/** 09 §6(a).7 / §6(b).5: "an Azure exchange or Vertex scope change is impractical inside
 *  90 days of expiry." Applies to BOTH `azure_exchange` and `vertex_scope_change`. */
const MIN_REMAINING_DAYS_FOR_EXCHANGE_PLAYS = 90

export interface AzureExchangeBudgetResult {
  capUsd: Decimal
  usedUsd: Decimal
  remainingUsd: Decimal
  exhausted: boolean
}

/** `azureExchangeBudget(refundsLast12m)`: the reservations-wide cap minus what has already
 *  been refunded in the rolling 12-month window (the caller aggregates the window — this
 *  module does no date filtering of a refund ledger, only the cap arithmetic). Never
 *  negative: a remaining budget below zero clamps to zero rather than reporting an
 *  over-refunded figure as still "available". */
export function azureExchangeBudget(refundedLast12mUsd: DecimalLike): AzureExchangeBudgetResult {
  const used = dec(refundedLast12mUsd)
  const remaining = Decimal.max(ZERO, AZURE_EXCHANGE_BUDGET_CAP_USD.minus(used))
  return { capUsd: AZURE_EXCHANGE_BUDGET_CAP_USD, usedUsd: used, remainingUsd: remaining, exhausted: remaining.lte(ZERO) }
}

/** 05 §3: Azure reservation cancellations are refunded to the ORIGINAL PAYMENT INSTRUMENT
 *  — the card for card purchases, invoice credit on the next bill for MCA wire purchases —
 *  never as Azure credit. Surfaced on the `azure_exchange` step so the desk consultant
 *  reads it before proposing the play. */
export const REFUND_INSTRUMENT_NOTE_AZURE =
  'Azure reservation cancellations are refunded to the original payment instrument — the card for card purchases, or as a credit on the next invoice for MCA wire purchases — never as Azure credit (05 §3).'

// ── the six plays, in 09 §6(c) step 3 sequence ──────────────────────────────────────────
/** 09 §6(c) step 3, verbatim order: "Internal reallocation always first … Then Azure
 *  reservation exchange … Then OpenAI Guaranteed Capacity re-pointing … Vertex GSU scope
 *  change; renegotiation support. Provider-consented reassignment last." NOTE: this
 *  differs from the PRD §3 reference table's listing order (which lists Vertex before
 *  OpenAI GC) — that table is a reference of the six plays, not a sequencing rule; 09
 *  §6(c) is the explicit runbook sequence this brief asks `playbookFor` to follow, and is
 *  what is implemented below. Flagged in this package's report as a corpus-internal
 *  inconsistency worth the founder's eye. */
const RUNBOOK_ORDER: readonly DealPlay[] = [
  'internal_realloc',
  'azure_exchange',
  'openai_gc_repoint',
  'vertex_scope_change',
  'renegotiation',
  'consented_reassignment',
]

/** Cycle time per play, 05 §3 plays table (weeks). `consented_reassignment` carries none
 *  (the table's own "—"). Mirrors `content/facts.ts`'s desk-play cycle-time entries. */
const CYCLE_WEEKS: Record<DealPlay, readonly [number, number] | null> = {
  internal_realloc: [2, 4],
  azure_exchange: [4, 8],
  vertex_scope_change: [6, 10],
  openai_gc_repoint: [4, 8],
  renegotiation: [8, 16],
  consented_reassignment: null,
}

/** The subset of `register.commitment` (plus the Azure billing-profile refund total, which
 *  actually lives on `desk.azure_exchange_budget`, a sibling table — folded in here as one
 *  field so `playbookFor` can keep the brief's exact two-positional-argument signature)
 *  that the playbook eligibility rules read. */
export interface PlaybookCommitment {
  exchangeable: boolean
  finalExchangeUsed: boolean
  /** `null` for a non-Azure instrument (no cliff applies). '2027-02-01' for Azure PTU. */
  exchangePolicyCliff: IsoDate | null
  /** "except for one final exchange if purchased before that date" (05 §3) — true when
   *  the account holds that one reserved final exchange, purchased before the cliff. Only
   *  read once `today ≥ exchangePolicyCliff`. */
  finalExchangePurchasedBeforeCliff: boolean
  scopeChangeable: boolean
  portable: boolean
  endsOn: IsoDate
  /** Rolling-12-month refunds already taken against this billing profile / enrolment
   *  (`desk.azure_exchange_budget.refunded_to_date`). Defaults to zero — an unengaged
   *  commitment has not exchanged anything yet. */
  azureRefundedLast12mUsd?: DecimalLike
}

export interface PlaybookStep {
  play: DealPlay
  /** 1-based position in the 09 §6(c) runbook sequence. */
  seq: number
  eligible: boolean
  /** Set only when `eligible` is false — the first failing condition. */
  reasonCode?: string
  detail?: string
  cycleWeeksMin: number | null
  cycleWeeksMax: number | null
  refundInstrumentNote?: string
}

/** `playbookFor(commitment, today) → PlaybookStep[]`, in runbook (c) order, with per-play
 *  eligibility (05 §3; 09 §6(a).7; §6(b).5; §6(c) step 3). */
export function playbookFor(commitment: PlaybookCommitment, today: IsoDate): PlaybookStep[] {
  const remainingDays = diffDays(today, commitment.endsOn)
  const budget = azureExchangeBudget(commitment.azureRefundedLast12mUsd ?? ZERO)

  return RUNBOOK_ORDER.map((play, i) => {
    const seq = i + 1
    const [cycleWeeksMin, cycleWeeksMax] = CYCLE_WEEKS[play] ?? [null, null]
    const step = (eligible: boolean, reasonCode?: string, detail?: string, refundInstrumentNote?: string): PlaybookStep => ({
      play,
      seq,
      eligible,
      reasonCode: eligible ? undefined : reasonCode,
      detail,
      cycleWeeksMin,
      cycleWeeksMax,
      refundInstrumentNote,
    })

    switch (play) {
      case 'internal_realloc':
        // "Always first" — no eligibility condition given by the corpus beyond that.
        return step(true)

      case 'azure_exchange': {
        if (!commitment.exchangeable) return step(false, 'not_exchangeable')
        if (commitment.finalExchangeUsed) return step(false, 'final_exchange_used')
        const pastCliff = commitment.exchangePolicyCliff !== null && diffDays(today, commitment.exchangePolicyCliff) <= 0
        if (pastCliff && !commitment.finalExchangePurchasedBeforeCliff) return step(false, 'past_cliff_no_final_exchange')
        if (remainingDays < MIN_REMAINING_DAYS_FOR_EXCHANGE_PLAYS) return step(false, 'under_90_days')
        if (budget.exhausted) return step(false, 'budget_exhausted')
        return step(true, undefined, undefined, REFUND_INSTRUMENT_NOTE_AZURE)
      }

      case 'openai_gc_repoint':
        if (!commitment.portable) return step(false, 'not_portable')
        return step(true)

      case 'vertex_scope_change': {
        if (!commitment.scopeChangeable) return step(false, 'not_scope_changeable')
        if (remainingDays < MIN_REMAINING_DAYS_FOR_EXCHANGE_PLAYS) return step(false, 'under_90_days')
        return step(true)
      }

      case 'renegotiation':
        // Advisory/service work — no eligibility gate given by the corpus.
        return step(true)

      case 'consented_reassignment':
        // Last, and only where already negotiated (09 §6(c)) — this module has no
        // visibility into a negotiated-consent flag, so it is always offered as the
        // final rung; the desk action layer is where "already negotiated" is checked
        // against `consent_authority`.
        return step(true, undefined, 'opens market.listing in intake')

      default:
        return step(false, 'unknown_play')
    }
  })
}
