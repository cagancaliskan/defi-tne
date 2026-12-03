/* domain/reconcile — three-way reconciliation and the desk-fee independent recompute.
   05 §4.4 (the ledger: "Daily three-way reconciliation: ledger ↔ Stripe balance
   transactions ↔ provider billing as observed through Layer 0. Any break > $0.01 opens a
   Sev-2 and blocks the next settlement run for the affected counterparty."); 16 §5.3 check
   10 (month-total vs stated invoice); Invariant 19 (desk fee recompute >1% blocks).

   Pure TypeScript, no I/O, Decimal only. */
import { Decimal, dec, type DecimalLike, ZERO } from '@/domain/decimal'

export const VERSION = 'reconcile-v0' as const

// ── month reconciliation (16 §5.3 check 10 / PRD 2.10.2) ──────────────────

export type ReconcileVerdict = 'pass' | 'warn' | 'block'

export interface ReconcileMonthResult {
  deltaPct: Decimal
  verdict: ReconcileVerdict
}

const PASS_THRESHOLD_PCT = new Decimal('0.5')
const WARN_THRESHOLD_PCT = new Decimal('2')

/** `sum` is the ingested month total, `stated` the customer's own invoice total.
 *  ≤0.5% pass, ≤2% warn, >2% block (hard at the report boundary — 16 §3.4 item 6). */
export function reconcileMonth(sum: DecimalLike, stated: DecimalLike): ReconcileMonthResult {
  const s = dec(sum)
  const t = dec(stated)
  let deltaPct: Decimal
  if (t.isZero()) {
    // No stated total to compare against: a zero-vs-zero month reconciles cleanly; any
    // ingested cost against a $0 stated invoice is an unbounded delta — treat as blocking.
    deltaPct = s.isZero() ? ZERO : new Decimal('999999')
  } else {
    deltaPct = s.minus(t).abs().div(t.abs()).times(100)
  }
  const verdict: ReconcileVerdict = deltaPct.lte(PASS_THRESHOLD_PCT) ? 'pass' : deltaPct.lte(WARN_THRESHOLD_PCT) ? 'warn' : 'block'
  return { deltaPct, verdict }
}

// ── three-way reconciliation (05 §4.4) ─────────────────────────────────────

export interface CounterpartyAmount {
  counterparty: string
  amount: DecimalLike
  currency: string
}

const BREAK_THRESHOLD = new Decimal('0.01')

export interface Break {
  counterparty: string
  /** Present only for the pairs that actually exceeded the $0.01 threshold. */
  ledgerVsProcessor: Decimal | null
  ledgerVsProviderBilling: Decimal | null
  processorVsProviderBilling: Decimal | null
}

function sumByCounterparty(lines: readonly CounterpartyAmount[]): Map<string, Decimal> {
  const out = new Map<string, Decimal>()
  for (const l of lines) {
    const prev = out.get(l.counterparty) ?? ZERO
    out.set(l.counterparty, prev.plus(dec(l.amount)))
  }
  return out
}

/** ledger ↔ processor (Stripe balance transactions) ↔ provider billing (observed through
 *  Layer 0 execution confirmations). Any absolute difference > $0.01 on any pair is a
 *  break; breaks are keyed by counterparty so a break on one counterparty never blocks
 *  another's settlement. */
export function threeWay(
  ledgerLines: readonly CounterpartyAmount[],
  processorTxns: readonly CounterpartyAmount[],
  providerBillingObs: readonly CounterpartyAmount[],
): Break[] {
  const ledger = sumByCounterparty(ledgerLines)
  const processor = sumByCounterparty(processorTxns)
  const providerBilling = sumByCounterparty(providerBillingObs)

  const counterparties = new Set<string>([...ledger.keys(), ...processor.keys(), ...providerBilling.keys()])
  const breaks: Break[] = []

  for (const cp of counterparties) {
    const l = ledger.get(cp) ?? ZERO
    const p = processor.get(cp) ?? ZERO
    const b = providerBilling.get(cp) ?? ZERO

    const lp = l.minus(p).abs()
    const lb = l.minus(b).abs()
    const pb = p.minus(b).abs()

    const lpBreak = lp.gt(BREAK_THRESHOLD)
    const lbBreak = lb.gt(BREAK_THRESHOLD)
    const pbBreak = pb.gt(BREAK_THRESHOLD)

    if (lpBreak || lbBreak || pbBreak) {
      breaks.push({
        counterparty: cp,
        ledgerVsProcessor: lpBreak ? lp : null,
        ledgerVsProviderBilling: lbBreak ? lb : null,
        processorVsProviderBilling: pbBreak ? pb : null,
      })
    }
  }
  return breaks
}

// ── desk fee independent recompute (Invariant 19 / 20 §11) ────────────────

function clamp(v: Decimal, floor: Decimal, cap: Decimal): Decimal {
  if (v.lt(floor)) return floor
  if (v.gt(cap)) return cap
  return v
}

export interface DeskFeeRecompute {
  /** The originally invoiced fee, from `baseline`. */
  fee: Decimal
  /** The independent recompute, from `realised`. */
  recomputeFee: Decimal
  deltaPct: Decimal
  /** > 1% delta blocks the invoice (Invariant 19: `fee_invoice.blocked GENERATED`). */
  blocked: boolean
}

const RECOMPUTE_BLOCK_THRESHOLD_PCT = new Decimal('1')

/** `baseline` is the frozen forecast value the original fee was invoiced against;
 *  `realised` is the same quantity recomputed from actuals at the same `model_version`.
 *  Both fees clamp to `[floor, cap]`. */
export function deskFeeRecompute(baseline: DecimalLike, realised: DecimalLike, rate: DecimalLike, floor: DecimalLike, cap: DecimalLike): DeskFeeRecompute {
  const r = dec(rate)
  const f = dec(floor)
  const c = dec(cap)
  const fee = clamp(dec(baseline).times(r), f, c)
  const recomputeFee = clamp(dec(realised).times(r), f, c)
  const deltaPct = fee.isZero() ? (recomputeFee.isZero() ? ZERO : new Decimal('999999')) : recomputeFee.minus(fee).abs().div(fee.abs()).times(100)
  return { fee, recomputeFee, deltaPct, blocked: deltaPct.gt(RECOMPUTE_BLOCK_THRESHOLD_PCT) }
}
