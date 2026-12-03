/* gcp_billing_export_csv — a column subset of GCP's detailed usage-cost export
   (cloud.google.com/billing/docs/how-to/export-data-bigquery-tables/detailed-usage),
   flattened to CSV. P4b's own choice of columns for v0 — the BigQuery export nests
   `credits` as a repeated field per usage row; this flattened shape represents each credit
   as its OWN row instead, which is what "credits as negative lines" (16 §5.2) means for a
   CSV adapter (see the mapping below).

   No token classification and no reliable model column (05 §2.2.1's GCP row: "Token
   counts are not in billing; they come from Vertex request logs if the customer enabled
   them" — and `sku_description` free text is not a stable model identifier the way
   Azure's "<model> Tokens" meter-name convention is). Every row maps to `billing_class:
   null`, `model: null`, `unit: 'usd'` — the same unclassified-cost-line convention as
   azure-cm.ts and aws-cur.ts, chosen here deliberately over a guessed regex: 16 §5.2's
   discipline is an honest null over a wrong guess, and unlike Azure's "<model> Tokens"
   meter name there is no comparably narrow, defensible pattern to key off for GCP SKU
   descriptions. Flagged as a corpus-silent choice in the P4b report.

   `earliest_available` (05 §2.2.2: "GCP detailed export gives nothing before the day it
   was enabled") is a connector-level fact (`FetchWindow.earliestAvailable` in
   `adapters/types.ts`), not something a CSV file can assert about itself — flagged in
   README.md and the provider rotation runbook rather than guessed at here. */
import { Decimal } from '@/domain/decimal'
import { isValidCalendarDate, type CanonicalRow } from '@/domain/ingest'
import { dateOnlyFromTimestamp, decodeCsvBytes, emptyToNull, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult } from './types'

const ADAPTER_ID = 'gcp_billing_export_csv'

/** GCP's detailed billing export timestamps (`usage_start_time`) are UTC (GCP's own
 *  BigQuery export schema documentation). P4b's documented adapter convention. */
export const TIMEZONE_CONVENTION = 'UTC'

export const HEADER = ['usage_start_time', 'usage_end_time', 'billing_account_id', 'project_id', 'service_description', 'sku_description', 'location_region', 'usage_amount', 'usage_unit', 'cost', 'currency', 'credit_amount', 'credit_description'] as const

function parseDecimalColumn(v: string, column: string, index: number): Decimal {
  try {
    return new Decimal(v)
  } catch {
    throw new Error(`${ADAPTER_ID}: row ${index}: ${column} does not parse as a decimal: ${JSON.stringify(v)}`)
  }
}

export const gcpBillingExportCsv: CsvAdapter = {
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
    let creditLines = 0

    records.forEach((row, index) => {
      const occurredOn = dateOnlyFromTimestamp(row.usage_start_time)
      if (!isValidCalendarDate(occurredOn)) {
        throw new Error(`${ADAPTER_ID}: row ${index}: usage_start_time is not a valid timestamp: ${JSON.stringify(row.usage_start_time)}`)
      }
      currencies.add(row.currency)

      const quantity = parseDecimalColumn(row.usage_amount, 'usage_amount', index)
      const creditAmountStr = emptyToNull(row.credit_amount)
      let cost: Decimal
      if (creditAmountStr !== null) {
        const creditAmount = parseDecimalColumn(creditAmountStr, 'credit_amount', index)
        if (!creditAmount.isZero()) {
          // "credits as negative lines" (16 §5.2): a row carrying a non-zero
          // credit_amount IS a credit line — its canonical cost is the credit, negative,
          // regardless of the sign GCP reports (credit magnitudes are positive "amount
          // credited" figures in the export).
          cost = creditAmount.abs().negated()
          creditLines++
        } else {
          cost = parseDecimalColumn(row.cost, 'cost', index)
        }
      } else {
        cost = parseDecimalColumn(row.cost, 'cost', index)
      }

      rows.push({
        occurredOn,
        provider: 'google_vertex',
        accountRef: row.billing_account_id,
        projectRef: emptyToNull(row.project_id),
        model: null,
        billingClass: null,
        quantity,
        unit: 'usd',
        cost,
        currency: row.currency,
      })
    })

    if (currencies.size > 1) warnings.push(`${ADAPTER_ID}: mixed currencies in one file: ${[...currencies].join(', ')} (check 3)`)
    if (creditLines > 0) warnings.push(`${ADAPTER_ID}: ${creditLines} credit line(s) mapped to negative cost`)
    const negatives = rows.filter((r) => r.quantity.isNegative() || r.cost.isNegative())
    if (negatives.length > 0) warnings.push(`${ADAPTER_ID}: ${negatives.length} row(s) carry a negative quantity or cost`)

    return { rows, header, warnings }
  },
}
