/* aws_cur_v2 — a CSV SUBSET of AWS Cost and Usage Report 2.0 (real CUR is Parquet on S3;
   the Parquet path is deferred per this build's deviation table and logged in
   docs/debt-register.md — this adapter reads the same column set from a CSV export a
   customer can pull via the CUR console's "Save as CSV," or by converting their S3 Parquet
   objects before sending). Column names follow AWS's own `category/attribute` CUR 2.0
   naming convention (docs.aws.amazon.com/cur/latest/userguide/ — data dictionary); this
   subset is P4b's own choice of the columns v0 actually reads, not the full CUR schema.

   No token classification (05 §2.2.1's AWS row: "Token counts are absent unless Bedrock
   model-invocation logging is on") — every row maps to `billing_class: null`, `unit:
   'usd'`, the same unclassified-cost-line convention as azure-cm.ts.

   Bedrock model mapping (`lineItem/UsageType`): modelled here as
   `<region>-<operation>:<bedrock-model-id>` — P4b's own convention for the fixtures in
   this package, flagged [EST] in the report (not verified against a live CUR export). A
   UsageType with no ':' yields `model: null` rather than a guess (16 §5.2's "honest
   representation" discipline, same as azure-cm.ts's MeterName heuristic).

   Restatement (05 §2.2.2: "AWS restates the CUR for up to ~3 days... Ingest is therefore
   idempotent and versioned"): this adapter does NOT carry a `statement_version` field on
   the row — the corpus's own canonical row (16 §5.2) has none, and
   `domain/ingest.naturalKey` + `compareReload` already model a restatement as the SAME
   natural key with a CHANGED cost (see `aws-cur.test.ts`, which parses a v1 and a restated
   v2 fixture and asserts identical keys, different cost — that comparison, not a row
   field, is the idempotency mechanism at this layer). */
import { Decimal } from '@/domain/decimal'
import { isValidCalendarDate, type CanonicalRow } from '@/domain/ingest'
import { dateOnlyFromTimestamp, decodeCsvBytes, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult } from './types'

const ADAPTER_ID = 'aws_cur_v2'

/** CUR line items are UTC (`lineItem/UsageStartDate`/`UsageEndDate` are always UTC per
 *  AWS's own data dictionary). P4b's documented adapter convention. */
export const TIMEZONE_CONVENTION = 'UTC'

export const HEADER = [
  'bill/BillingPeriodStartDate',
  'lineItem/UsageStartDate',
  'lineItem/UsageAccountId',
  'lineItem/ProductCode',
  'lineItem/UsageType',
  'lineItem/ResourceId',
  'lineItem/LineItemType',
  'lineItem/UsageAmount',
  'lineItem/UnblendedCost',
  'lineItem/CurrencyCode',
  'reservation/ReservationARN',
] as const

/** `<region>-<op>:<bedrock-model-id>` → the model id, or `null` when the UsageType carries
 *  no ':' (a non-Bedrock or unrecognised line). See module comment — [EST], P4b's own
 *  convention. */
function guessBedrockModel(usageType: string): string | null {
  const i = usageType.indexOf(':')
  return i === -1 ? null : usageType.slice(i + 1)
}

function isReservationLine(lineItemType: string, reservationArn: string): boolean {
  return reservationArn.trim().length > 0 || lineItemType === 'DiscountedUsage'
}

export const awsCurV2: CsvAdapter = {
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
      const occurredOn = dateOnlyFromTimestamp(row['lineItem/UsageStartDate'])
      if (!isValidCalendarDate(occurredOn)) {
        throw new Error(`${ADAPTER_ID}: row ${index}: lineItem/UsageStartDate is not a valid timestamp: ${JSON.stringify(row['lineItem/UsageStartDate'])}`)
      }
      currencies.add(row['lineItem/CurrencyCode'])
      const model = guessBedrockModel(row['lineItem/UsageType'])
      if (model === null) unresolvedModel++
      if (isReservationLine(row['lineItem/LineItemType'], row['reservation/ReservationARN'])) reservationLines++

      let quantity: Decimal
      let cost: Decimal
      try {
        quantity = new Decimal(row['lineItem/UsageAmount'])
        cost = new Decimal(row['lineItem/UnblendedCost'])
      } catch {
        throw new Error(`${ADAPTER_ID}: row ${index}: lineItem/UsageAmount or lineItem/UnblendedCost does not parse as a decimal`)
      }

      const resourceId = (row['lineItem/ResourceId'] ?? '').trim()
      rows.push({
        occurredOn,
        provider: 'aws_bedrock',
        accountRef: row['lineItem/UsageAccountId'],
        projectRef: resourceId.length > 0 ? resourceId : null,
        model,
        billingClass: null,
        quantity,
        unit: 'usd',
        cost,
        currency: row['lineItem/CurrencyCode'],
      })
    })

    if (currencies.size > 1) warnings.push(`${ADAPTER_ID}: mixed currencies in one file: ${[...currencies].join(', ')} (check 3)`)
    if (reservationLines > 0) warnings.push(`${ADAPTER_ID}: ${reservationLines} reservation/Provisioned-Throughput line(s) — Bedrock PT bills hourly regardless of utilisation (05 §2.2.1); this export carries only the charge, never the utilisation`)
    if (unresolvedModel > 0) warnings.push(`${ADAPTER_ID}: ${unresolvedModel} row(s) could not resolve a Bedrock model id from lineItem/UsageType; model left null`)
    const negatives = rows.filter((r) => r.quantity.isNegative() || r.cost.isNegative())
    if (negatives.length > 0) warnings.push(`${ADAPTER_ID}: ${negatives.length} row(s) carry a negative quantity or cost`)

    return { rows, header, warnings }
  },
}
