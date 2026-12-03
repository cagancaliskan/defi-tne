/* domain/desk-fee — the Layer 1 success-fee formula, its recompute-and-block guard, the
   deal-stage sequence, and the frozen-baseline gate (PRD §3 schema block; 09 §6(c); 03 §5;
   plan Invariant 19). Pure TS, `Decimal`, no I/O.

   THREE NON-NEGOTIABLE RULES, verbatim from 05 §3 (PRD): (1) the baseline is frozen and
   countersigned BEFORE engagement — `baselineFreezeCheck` is that gate. (2)
   `realised_stranded` is computed at expiry by the same `model_version` that produced the
   baseline (this package does not compute stranding — that is `domain/strand`, P3b — it
   only clamps and fees the two numbers once they exist). (3) an independent recompute runs
   before every invoice and a discrepancy over 1% blocks issuance — `recompute`'s `blocked`.

   ONE IMPLEMENTATION: `deskFee` below is the only copy of the PRD §3 formula.
   `domain/fees` exposes it as `feeDesk` for the `desk_success` fee engine (20 §6 "a Desk
   fee is `desk_success` regardless of market form") by re-export, so the engine and the
   desk's own recompute cannot drift (wave-3 fix; P3f report, P5-B report request 7). */
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'
import { DEAL_STAGE, type DealStage } from '@/domain/enums'

// ── the formula (PRD §3 schema block: fee_rate CHECK BETWEEN 0.05 AND 0.25) ────────────
const FEE_RATE_MIN = new Decimal('0.05')
const FEE_RATE_MAX = new Decimal('0.25')
const FEE_RATE_DEFAULT = new Decimal('0.15')
/** PRD §3 step 6 / plan Invariant 19: independent recompute, >1% discrepancy blocks
 *  issuance. Mirrors `content/facts.ts` `fee.invoice.blocked_recompute_delta_pct`; kept as
 *  a literal here for the same reason `domain/fees` keeps its rates as literals — `domain/*`
 *  is pure and does not depend on `content/*`. */
const RECOMPUTE_BLOCK_DELTA_PCT = new Decimal('1.0')
/** 09 §6(a).7: "hand to the desk lead above $150k of projected stranding." Mirrors
 *  `content/facts.ts` `desk.lead_auto_threshold_usd`. */
export const HANDOFF_THRESHOLD_USD = new Decimal('150000')
/** `desk.fee_invoice.fee` / `recovered` are `numeric(20,6)`. */
const FEE_PLACES = 6

export interface DeskFeeResult {
  recovered: Decimal
  fee: Decimal
}

/** `recovered = clamp(baseline − realised, 0, baseline)`; `fee = clamp(rate × recovered,
 *  floor, cap ?? ∞)` (05 §3 PRD schema block, verbatim). `rate` must sit in [0.05, 0.25]
 *  or the call is refused — the same CHECK the DB puts on `deal.fee_rate`. Default 0.15 is
 *  the intra-group-reallocation rate. */
export function deskFee(
  baseline: DecimalLike,
  realised: DecimalLike,
  rate: DecimalLike = FEE_RATE_DEFAULT,
  floor: DecimalLike = ZERO,
  cap?: DecimalLike,
): DeskFeeResult {
  const r = dec(rate)
  if (r.lt(FEE_RATE_MIN) || r.gt(FEE_RATE_MAX)) {
    throw new Error(`deskFee: refused — fee_rate ${r.toString()} outside [0.05, 0.25] (PRD §3 CHECK)`)
  }
  const b = dec(baseline)
  const diff = b.minus(dec(realised))
  const recovered = Decimal.max(ZERO, Decimal.min(diff, b))
  const rawFee = r.times(recovered)
  const f = dec(floor)
  const fee = cap === undefined ? Decimal.max(f, rawFee) : Decimal.max(f, Decimal.min(rawFee, dec(cap)))
  return { recovered, fee }
}

export interface RecomputeResult extends DeskFeeResult {
  priorFee: Decimal
  /** Absolute percentage delta between the recomputed fee and the prior (invoiced) fee.
   *  `Infinity` when `priorFee` is zero and the recompute is not — an undefined percentage
   *  change is treated as blocking, never as "no prior fee to compare against". */
  deltaPct: Decimal
  /** `|delta| > 1%` (PRD §3 step 6; plan Invariant 19). Strictly greater-than: exactly
   *  1.00% does not block. */
  blocked: boolean
}

/** The independent recompute PRD §3 step 6 requires before every invoice. `priorFee` is
 *  the fee already on `fee_invoice` (or the figure quoted to the customer); this recomputes
 *  from the same `baseline`/`realised` inputs (already independently re-measured by the
 *  caller — this module has no visibility into `model_version`) and compares. */
export function recompute(
  baseline: DecimalLike,
  realised: DecimalLike,
  priorFee: DecimalLike,
  rate: DecimalLike = FEE_RATE_DEFAULT,
  floor: DecimalLike = ZERO,
  cap?: DecimalLike,
): RecomputeResult {
  const { recovered, fee } = deskFee(baseline, realised, rate, floor, cap)
  const prior = dec(priorFee)
  const deltaPct = prior.isZero()
    ? fee.isZero()
      ? ZERO
      : new Decimal(Infinity)
    : fee.minus(prior).abs().div(prior).times(100)
  return { recovered, fee, priorFee: prior, deltaPct, blocked: deltaPct.gt(RECOMPUTE_BLOCK_DELTA_PCT) }
}

// ── what an invoice bills: only what is new (SECURITY-R1 SEC-009) ───────────────────────
/* An invoice used to bill the whole cumulative fee on every click: a second press issued the
   same fee again (its recompute against the last invoice read 0 %), and a legitimate top-up
   after a new recovery was blocked (the cumulative fee is more than 1 % above the last
   invoice). The fee is cumulative; an invoice is the difference between the fee to date and
   everything already issued. Nothing new — or less than was issued — bills nothing. */
export interface InvoiceDue {
  /** `clamp(baseline − realised, 0, baseline)` — what `desk.fee_invoice.recovered` records. */
  recovered: Decimal
  /** The whole fee earned so far (`deskFee`). */
  feeToDate: Decimal
  /** Σ of the fees already issued on this deal. */
  issuedToDate: Decimal
  /** `feeToDate − issuedToDate`: what the next invoice bills. Zero or less ⇒ nothing to bill. */
  due: Decimal
}

export function invoiceDue(
  baseline: DecimalLike,
  realised: DecimalLike,
  issuedFees: readonly DecimalLike[],
  rate: DecimalLike = FEE_RATE_DEFAULT,
  floor: DecimalLike = ZERO,
  cap?: DecimalLike,
): InvoiceDue {
  const { recovered, fee } = deskFee(baseline, realised, rate, floor, cap)
  // Six places — `desk.fee_invoice.fee numeric(20,6)` — rounded here (half-even, domain/decimal)
  // so what was issued and what is earned compare exactly, and a rounding residue never reads
  // as a new amount to bill.
  const feeToDate = fee.toDP(FEE_PLACES)
  const issuedToDate = issuedFees.reduce<Decimal>((sum, f) => sum.plus(dec(f)), ZERO)
  return { recovered, feeToDate, issuedToDate, due: feeToDate.minus(issuedToDate) }
}

/** The independent recompute PRD §3 step 6 asks for, over what THIS invoice bills: `due` as
 *  this code computed it against `independentDue` computed by a second reader (the database's
 *  own arithmetic over its own rows, lib/actions/desk/deals.ts). Absolute percentage of the
 *  billed amount; strictly more than 1 % blocks, exactly 1 % does not — the same threshold
 *  and the same undefined-is-blocking rule as `recompute`. */
export function recomputeDue(due: DecimalLike, independentDue: DecimalLike): { deltaPct: Decimal; blocked: boolean } {
  const d = dec(due)
  const other = dec(independentDue)
  const deltaPct = d.isZero() ? (other.isZero() ? ZERO : new Decimal(Infinity)) : other.minus(d).abs().div(d.abs()).times(100)
  return { deltaPct, blocked: deltaPct.gt(RECOMPUTE_BLOCK_DELTA_PCT) }
}

// ── the frozen-baseline gate (05 §3 rule 1; PRD §3 `baseline_before_engagement` CHECK) ──
export interface GuardResult {
  guard: string
  passed: boolean
  reasonCode?: string
  detail?: string
}

export interface BaselineFreezeCtx {
  /** FK to `stranding_forecast` — the immutable forecast row the baseline is frozen from. */
  baselineForecastId: string | null
  /** The countersigned document (09 §6(c) step 2: "countersigned by the customer"). */
  baselineDocumentId: string | null
  baselineSignedAt: string | null
}

/** `baseline_before_engagement`: forecast row + countersigned document + `signed_at` all
 *  present before a deal may enter `engaged` (PRD §3 CHECK: `stage < 'engaged' OR
 *  baseline_signed_at IS NOT NULL)` — this mirrors that CHECK but additionally requires the
 *  forecast FK and the document, per 09 §6(c) step 2's full description of "freeze the
 *  baseline", not just the column the SQL CHECK alone can see. */
export function baselineFreezeCheck(deal: BaselineFreezeCtx): GuardResult {
  const passed = deal.baselineForecastId != null && deal.baselineDocumentId != null && deal.baselineSignedAt != null
  return {
    guard: 'baseline_before_engagement',
    passed,
    reasonCode: passed ? undefined : 'baseline_incomplete',
    detail: passed
      ? 'forecast + countersigned document + signed_at present'
      : 'missing one of: baseline forecast, countersigned document, signed_at',
  }
}

// ── stage sequence (desk.deal_stage; forward-only except → closed_lost) ────────────────
/** The forward path, `closed_lost` excluded — it is an exit from any of these, not a rung
 *  on the ladder. */
export const stageOrder: readonly DealStage[] = DEAL_STAGE.filter((s) => s !== 'closed_lost')

/** Forward-only, one stage at a time, except into `closed_lost`, which is reachable from
 *  any stage on the ladder except `realised` (a completed engagement does not "lose") and
 *  except itself. No skip, no backward move, no self-transition. */
export function canAdvance(from: DealStage, to: DealStage): boolean {
  if (from === to) return false
  if (to === 'closed_lost') return from !== 'realised' && from !== 'closed_lost'
  if (from === 'closed_lost' || from === 'realised') return false
  const fromIdx = stageOrder.indexOf(from)
  const toIdx = stageOrder.indexOf(to)
  if (fromIdx === -1 || toIdx === -1) return false
  return toIdx === fromIdx + 1
}

/** Whether a deal at `to` (arriving from `from`; `null` for a new row) must carry the full
 *  frozen baseline — the TypeScript twin of 0018's `baseline_before_engagement` CHECK and
 *  `deal_lost_keeps_baseline` trigger (05 §3 rule 1: "frozen and countersigned before
 *  engagement"). Every ladder stage from `engaged` on needs it; `closed_lost` needs it only
 *  when the deal had engaged, so a deal lost at `qualified` closes without one — which is
 *  exactly the move `canAdvance` allows. */
export function baselineRequired(from: DealStage | null, to: DealStage): boolean {
  const engagedAt = stageOrder.indexOf('engaged')
  if (to === 'closed_lost') {
    if (from === null || from === 'closed_lost') return false
    return stageOrder.indexOf(from) >= engagedAt
  }
  return stageOrder.indexOf(to) >= engagedAt
}

// ── the $150k handoff (09 §6(a).7) ──────────────────────────────────────────────────────
/** "Hand to the desk lead above $150k of projected stranding" — the auto-lead-creation
 *  threshold. Strictly above, per the corpus wording ("above", not "at or above"). */
export function needsDeskHandoff(projectedStrandingUsd: DecimalLike): boolean {
  return dec(projectedStrandingUsd).gt(HANDOFF_THRESHOLD_USD)
}
