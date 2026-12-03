/* azure_cost_management_export — a column SUBSET of a real Azure Cost Management export
   (16 §5.2 names this adapter `azure_cost_management_export`, "columns subset"; the full
   export carries far more columns than v0 reads). Header is P3a's pinned contract
   (tests/fixtures/usage/README.md).

   Deliberately carries NO token classification (05 §2.2.3's documented gap, verbatim: "an
   Azure or GCP export gives you a cost line with no token classification at all, and the
   honest representation is an unclassified row"). Every row maps to `billing_class: null`,
   `unit: 'usd'` — the README's own instruction: `Quantity`'s meaning is mixed across
   meters (PTU reservation-hours vs. PAYG token counts) and there is no reliable way to
   recover a single token-count semantic from this column subset; `cost`/`currency` remain
   the authoritative $ figures and `unit !== 'token'` is what excludes the row from the
   dTok denominator downstream (16 §5.2).

   Amortised vs. actual cost (brief deliverable 1): this pinned column subset carries only
   ONE cost column (`CostInBillingCurrency`, the as-billed/actual view). Azure's amortised
   view is a SEPARATE export scope (`EffectiveCost` under "Amortized Cost") that this
   column subset does not include — rather than fabricate a second figure, this adapter
   reports only the actual cost and flags the gap in `docs/runbooks/azure-rotation.md` and
   `README.md`. Not fixed here; see the P4b report's "corpus-silent choices". */
import { Decimal } from '@/domain/decimal'
import { isValidCalendarDate, type CanonicalRow } from '@/domain/ingest'
import { decodeCsvBytes, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult } from './types'

const ADAPTER_ID = 'azure_cost_management_export'

/** Azure Cost Management aggregates a billing day in UTC (learn.microsoft.com/azure/cost-
 *  management-billing — Exports); not customer-configurable per export. P4b's documented
 *  adapter convention, not a corpus-cited figure. */
export const TIMEZONE_CONVENTION = 'UTC'

export const HEADER = ['Date', 'SubscriptionId', 'ResourceGroupName', 'ResourceId', 'MeterCategory', 'MeterSubCategory', 'MeterName', 'UnitOfMeasure', 'Quantity', 'CostInBillingCurrency', 'BillingCurrencyCode'] as const

/** Provisioned Throughput / reservation lines bill hourly regardless of utilisation (05
 *  §2.2.1's Azure row: reservation term/expiry and `ReservationUtilizationSummaries` live
 *  outside this cost export — this adapter can only flag which lines are capacity
 *  charges, never their utilisation). */
function isReservationLine(meterSubCategory: string): boolean {
  return /provisioned throughput|reservation/i.test(meterSubCategory)
}

/** Best-effort model slug from `MeterName` for pay-as-you-go token meters (the observed
 *  shape "<model> Tokens", e.g. "gpt-4o Tokens"). Not a corpus-cited rule — P4b's
 *  documented heuristic (flagged [EST] in the report); returns `null` rather than guessing
 *  wrong when the meter name does not match, matching 16 §5.2's "honest representation"
 *  discipline applied to `model` the same way it is applied to `billing_class`. */
/* SECURITY-R1 SEC-038: this used to be `/^(.*?)\s+Tokens$/i`, which backtracks quadratically on
   a long run of whitespace — 160 000 characters took 15.7 s, and a cell near the upload cap
   about ten minutes, on the one thread every tenant shares. The same rule in string
   operations, linear in the length: the trimmed name ends in "tokens" (ASCII, any case), at
   least one whitespace character precedes it, and what is left before that whitespace is the
   model. Same answers as the regex on every input the tests pin. */
const TOKENS_SUFFIX = 'tokens'
const ASCII_TOKENS = /^tokens$/i

export function guessModel(meterName: string): string | null {
  const t = meterName.trim()
  if (t.length <= TOKENS_SUFFIX.length) return null
  if (!ASCII_TOKENS.test(t.slice(-TOKENS_SUFFIX.length))) return null
  const before = t.slice(0, -TOKENS_SUFFIX.length)
  const model = before.trimEnd()
  // At least one whitespace character between the model and "Tokens", and a model at all.
  if (model.length === before.length || model.length === 0) return null
  // The regex's `.` never crossed a line terminator, so a multi-line name had no model.
  if (/[\n\r\u2028\u2029]/.test(model)) return null
  return model
}

export const azureCostManagementExport: CsvAdapter = {
  adapter: ADAPTER_ID,
  parse(file, opts): CsvParseResult {
    const text = decodeCsvBytes(file)
    const header = readHeaderRow(text)
    requireExactHeader(header, HEADER, ADAPTER_ID)
    const records = readRecords(text)
    const warnings: string[] = []
    if (opts.timezone !== TIMEZONE_CONVENTION) {
      warnings.push(`${ADAPTER_ID}: declared timezone is ${TIMEZONE_CONVENTION} (provider convention); requested opts.timezone=${JSON.stringify(opts.timezone)} is recorded but does not shift occurred_on`)
    }

    const currencies = new Set<string>()
    const rows: CanonicalRow[] = []
    let reservationLines = 0
    let unresolvedModel = 0

    records.forEach((row, index) => {
      if (!isValidCalendarDate(row.Date)) {
        throw new Error(`${ADAPTER_ID}: row ${index}: Date is not a valid calendar date: ${JSON.stringify(row.Date)}`)
      }
      currencies.add(row.BillingCurrencyCode)
      if (isReservationLine(row.MeterSubCategory)) reservationLines++
      const model = guessModel(row.MeterName)
      if (model === null) unresolvedModel++

      let quantity: Decimal
      let cost: Decimal
      try {
        quantity = new Decimal(row.Quantity)
        cost = new Decimal(row.CostInBillingCurrency)
      } catch {
        throw new Error(`${ADAPTER_ID}: row ${index}: Quantity/CostInBillingCurrency do not parse as decimals (${JSON.stringify(row.Quantity)}, ${JSON.stringify(row.CostInBillingCurrency)})`)
      }

      const resourceId = (row.ResourceId ?? '').trim()
      rows.push({
        occurredOn: row.Date,
        provider: 'azure_foundry',
        accountRef: row.SubscriptionId,
        projectRef: resourceId.length > 0 ? resourceId : row.ResourceGroupName,
        model,
        billingClass: null,
        quantity,
        unit: 'usd',
        cost,
        currency: row.BillingCurrencyCode,
      })
    })

    if (currencies.size > 1) warnings.push(`${ADAPTER_ID}: mixed currencies in one file: ${[...currencies].join(', ')} — this file mixes two billing accounts (check 3)`)
    if (reservationLines > 0) warnings.push(`${ADAPTER_ID}: ${reservationLines} reservation/Provisioned-Throughput line(s) — capacity charges billed hourly regardless of utilisation; this export carries no utilisation figure`)
    if (unresolvedModel > 0) warnings.push(`${ADAPTER_ID}: ${unresolvedModel} row(s) could not resolve a model slug from MeterName; model left null`)
    const negatives = rows.filter((r) => r.quantity.isNegative() || r.cost.isNegative())
    if (negatives.length > 0) warnings.push(`${ADAPTER_ID}: ${negatives.length} row(s) carry a negative quantity or cost (credits)`)

    return { rows, header, warnings }
  },
}
