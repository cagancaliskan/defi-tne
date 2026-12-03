/* passthrough — already canonical (16 §5.2: "passthrough (already canonical)"). The file
   IS the ten-column canonical CSV; this adapter is the identity function: parse each row
   with `domain/ingest.CanonicalRowSchema` directly, no mapping (tests/fixtures/usage/
   README.md). Still validated — an empty cell in a nullable column becomes `null`, not the
   literal string `""`; check 1 (header) is enforced like every other adapter. */
import { CANONICAL_HEADER, CanonicalRowSchema, type RawCanonicalRow } from '@/domain/ingest'
import { decodeCsvBytes, emptyToNull, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult } from './types'

const ADAPTER_ID = 'passthrough'

export const HEADER = CANONICAL_HEADER

export const passthroughCsv: CsvAdapter = {
  adapter: ADAPTER_ID,
  parse(file, opts): CsvParseResult {
    const text = decodeCsvBytes(file)
    const header = readHeaderRow(text)
    requireExactHeader(header, HEADER, ADAPTER_ID)
    const records = readRecords(text)
    const warnings: string[] = [`${ADAPTER_ID}: occurred_on is taken verbatim from the file; the requested timezone (opts.timezone=${JSON.stringify(opts.timezone)}) is the customer's own declared convention and is not applied by this adapter`]

    const raw: RawCanonicalRow[] = records.map((r) => ({
      occurred_on: r.occurred_on,
      provider: r.provider,
      account_ref: r.account_ref,
      project_ref: emptyToNull(r.project_ref),
      model: emptyToNull(r.model),
      billing_class: emptyToNull(r.billing_class),
      quantity: r.quantity,
      unit: r.unit,
      cost: r.cost,
      currency: r.currency,
    }))

    const rows = raw.map((r, index) => {
      const parsed = CanonicalRowSchema.safeParse(r)
      if (!parsed.success) {
        throw new Error(`${ADAPTER_ID}: row ${index} failed canonical validation: ${parsed.error.issues.map((i) => i.message).join('; ')}`)
      }
      return parsed.data
    })

    const negatives = rows.filter((r) => r.quantity.isNegative() || r.cost.isNegative())
    if (negatives.length > 0) warnings.push(`${ADAPTER_ID}: ${negatives.length} row(s) carry a negative quantity or cost (credits)`)
    const currencies = new Set(rows.map((r) => r.currency))
    if (currencies.size > 1) warnings.push(`${ADAPTER_ID}: mixed currencies in one file: ${[...currencies].join(', ')} — this file mixes two accounts (check 3)`)

    return { rows, header, warnings }
  },
}
