/* The obligation leg of the reconciliation, as pure decisions (Round 4 · Part 3 · Stage A, lane L10; plan "PART 3": "recon
   splits into money (ledger vs processor cache …) and obligation (statement vs buyer connector, 0.5 %/2 % bands;
   `unobserved` = Sev-3 note)"; 05 §4.4 "provider billing as observed through Layer 0"; CONNECT LIST row 33).

   THE TWO SIDES.
     statement  what the PROVIDER says it bills the buyer for the slice — the amount and the units on the execution
                form (market.provider_billing_observation, 0612), over the statement's own period;
     connector  what the BUYER'S OWN connector shows the provider billing it over the same period, once ingested: the
                buyer's register.usage_line rows at that provider on the account the execution names (Layer 0).
   Neither side is the ledger. That is the point: the old third leg compared the ledger with a copy of the transfer
   amount written at execution (the tautology removed with adapters/mock/provider-billing.ts).

   THE BANDS are domain/reconcile's month bands (16 §5.3 check 10; reconcileMonth): ≤ 0.5 % pass, ≤ 2 % warn, > 2 % break
   — the connector's total measured against the provider's statement. A warn is a Sev-3 note; a break is a Sev-2
   `ops.reconciliation_run` row (kind `ledger_provider_billing`) blocking both parties' next settlement (Invariant 22).

   ONE-SIDED, FOR NOW. [orchestrator decision, pending the founder's line] The connector side is ALL of the buyer's cost
   on that account over the period: the register rows do not yet carry the provider commitment ref, so other usage the
   buyer has on the account it names is indistinguishable from the slice. A connector ABOVE the statement therefore
   proves nothing (the extra is unattributed) and is a pass; only a connector BELOW the statement — the provider billed
   less than it stated — can warn or break. The deltas are still recorded either way. Two-sided bands return when
   connector rows carry the commitment ref.

   WHEN. A statement is judged once its period has closed and the connector has had OBLIGATION_INGEST_LAG_DAYS to ingest
   the last day (a provider's usage APIs and billing exports lag by a day or more). Before that it is `observing` —
   nothing is written and nobody is paged: a half-ingested period is not a break. A judged statement is final, except
   `unobserved` (nothing on the buyer's side yet: no connector, or no rows), which is asked again on every run until
   OBLIGATION_UNOBSERVED_GIVE_UP_DAYS after the period, as a Sev-3 note each time it is still so (the pager keeps one
   row per note).

   Pure: no I/O, no clock (the caller hands `today`), Decimal only. */
import { addDaysToIsoDate } from '@/adapters/shared/time'
import { Decimal, dec, type DecimalLike } from '@/domain/decimal'
import { reconcileMonth } from '@/domain/reconcile'

/** The period a statement covers, from the execution day. [orchestrator decision, pending the founder's line] One
 *  month: the provider's statement is what it bills the buyer for the slice's units in the month after execution. */
export const OBLIGATION_WINDOW_DAYS = 30
/** Days after the period's last day before the buyer's connector is expected to hold it. */
export const OBLIGATION_INGEST_LAG_DAYS = 3
/** After this many days past the period, an `unobserved` statement is left as it is (no more notes). */
export const OBLIGATION_UNOBSERVED_GIVE_UP_DAYS = 30

export type ObligationVerdict = 'pass' | 'warn' | 'break' | 'unobserved' | 'currency_mismatch'

export interface Statement {
  amount: DecimalLike
  currency: string
}

/** The buyer's connector over the period: the total per currency and how many rows made it. */
export interface ConnectorSide {
  /** Total cost by ISO currency (rows in other currencies are not converted: a rate would be a guess here). */
  byCurrency: ReadonlyMap<string, DecimalLike>
  rows: number
  /** False when the buyer holds no connector account at that provider at all. */
  connected: boolean
}

export interface ObligationReading {
  verdict: ObligationVerdict
  /** The connector's total in the statement's currency; null when there is none to compare. */
  connectorAmount: Decimal | null
  /** |connector − statement| / statement × 100, capped at 9999.9999 (the column's range); null without a comparison. */
  deltaPct: Decimal | null
  /** |connector − statement|, for the run row's `max_break_abs`; null without a comparison. */
  deltaAbs: Decimal | null
  /** Why `unobserved` (no_connector | no_rows), for the note. */
  reason?: 'no_connector' | 'no_rows'
}

const DELTA_CAP = new Decimal('9999.9999')

/** The period of a statement made on `executedOn`: [executedOn, executedOn + OBLIGATION_WINDOW_DAYS). */
export function statementPeriod(executedOn: string): { start: string; end: string } {
  return { start: executedOn, end: addDaysToIsoDate(executedOn, OBLIGATION_WINDOW_DAYS) }
}

/** `observing` until the period has closed and the ingest lag has passed; then `due`; `given_up` for an unobserved
 *  statement asked long enough. `periodEnd` is exclusive. */
export function obligationTiming(periodEnd: string, today: string, lastVerdict: ObligationVerdict | null): 'observing' | 'due' | 'final' | 'given_up' {
  if (lastVerdict !== null && lastVerdict !== 'unobserved') return 'final'
  const lastDay = addDaysToIsoDate(periodEnd, -1)
  if (today < addDaysToIsoDate(lastDay, OBLIGATION_INGEST_LAG_DAYS)) return 'observing'
  if (lastVerdict === 'unobserved' && today > addDaysToIsoDate(lastDay, OBLIGATION_UNOBSERVED_GIVE_UP_DAYS)) return 'given_up'
  return 'due'
}

/** The leg's verdict for one statement against the buyer's connector. */
export function obligationReading(statement: Statement, connector: ConnectorSide): ObligationReading {
  if (!connector.connected) return { verdict: 'unobserved', connectorAmount: null, deltaPct: null, deltaAbs: null, reason: 'no_connector' }
  if (connector.rows === 0) return { verdict: 'unobserved', connectorAmount: null, deltaPct: null, deltaAbs: null, reason: 'no_rows' }
  const currency = statement.currency.trim().toUpperCase()
  const own = connector.byCurrency.get(currency)
  if (own === undefined) return { verdict: 'currency_mismatch', connectorAmount: null, deltaPct: null, deltaAbs: null }
  const connectorAmount = dec(own)
  const { deltaPct, verdict } = reconcileMonth(connectorAmount, statement.amount)
  // One-sided (see the header): a connector at or above the statement may hold unattributed usage, so it is a pass.
  const below = connectorAmount.lt(dec(statement.amount))
  return {
    verdict: !below ? 'pass' : verdict === 'block' ? 'break' : verdict,
    connectorAmount,
    deltaPct: Decimal.min(deltaPct, DELTA_CAP).toDP(4),
    deltaAbs: connectorAmount.minus(dec(statement.amount)).abs(),
  }
}

/** The pager's severity for a verdict (null: nothing to say). */
export function obligationSeverity(v: ObligationVerdict): 'sev2' | 'sev3' | null {
  if (v === 'break') return 'sev2'
  if (v === 'pass') return null
  return 'sev3'
}
