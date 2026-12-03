/* openai_usage_export — OpenAI's organization Usage + Costs export (05 §2.2.1), one row
   per (date, project, model) bucket. Column shape and header are P3a's pinned contract
   (tests/fixtures/usage/README.md).

   THE TRAP, the other direction (05 §2.3.1 corollary, 16 §3.4 item 8): `input_tokens` is
   INCLUSIVE of `input_cached_tokens` — the opposite convention from Anthropic. This file
   delegates to `domain/ingest.openaiToCanonical`, which derives
   `uncached = input_tokens - input_cached_tokens` and throws if that goes negative — the
   "backwards" failure mode (getting the direction wrong double-counts the cache by exactly
   its size). See `openai-usage.test.ts` for a fixture that deliberately trips it. */
import { isValidCalendarDate, openaiToCanonical, type OpenAiRawBucket } from '@/domain/ingest'
import { decodeCsvBytes, emptyToNull, parseCount, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult } from './types'

const ADAPTER_ID = 'openai_usage_export'

/** OpenAI's usage API buckets are UTC-aligned by the provider's own convention
 *  (platform.openai.com/docs — Usage API), not customer-configurable. P4b's documented
 *  adapter convention, not a corpus-cited figure. */
export const TIMEZONE_CONVENTION = 'UTC'

export const HEADER = ['date', 'org_id', 'project_id', 'model', 'input_tokens', 'input_cached_tokens', 'output_tokens', 'input_cost_usd', 'output_cost_usd'] as const

function toBucket(row: Record<string, string>, index: number): OpenAiRawBucket {
  if (!isValidCalendarDate(row.date)) {
    throw new Error(`${ADAPTER_ID}: row ${index}: date is not a valid calendar date: ${JSON.stringify(row.date)}`)
  }
  return {
    date: row.date,
    org_id: row.org_id,
    project_id: emptyToNull(row.project_id),
    model: row.model,
    input_tokens: parseCount(row.input_tokens, 'input_tokens', ADAPTER_ID),
    input_cached_tokens: parseCount(row.input_cached_tokens, 'input_cached_tokens', ADAPTER_ID),
    output_tokens: parseCount(row.output_tokens, 'output_tokens', ADAPTER_ID),
    cost: { input_usd: row.input_cost_usd, output_usd: row.output_cost_usd },
  }
}

export const openAiUsageExport: CsvAdapter = {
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
    const buckets = records.map((r, i) => toBucket(r, i))
    // openaiToCanonical throws if a bucket's input_cached_tokens exceeds input_tokens —
    // the trap the other direction (module comment above). Let it propagate as a hard
    // parse failure rather than silently clamping to zero.
    const rows = openaiToCanonical({ data: buckets })
    const negatives = rows.filter((r) => r.quantity.isNegative() || r.cost.isNegative())
    if (negatives.length > 0) warnings.push(`${ADAPTER_ID}: ${negatives.length} row(s) carry a negative quantity or cost (credits/corrections)`)
    return { rows, header, warnings }
  },
}
