/* anthropic_console_csv — an export shaped like the Anthropic Console's Usage tab (05
   §2.2.1: "Usage by API key / workspace / model, daily granularity; cost report daily"),
   one row per (date, workspace, model, service_tier) bucket, pre-joined against the cost
   report so every token class already carries its own cost. Column shape and header are
   P3a's pinned contract (tests/fixtures/usage/README.md: "a column rename here is a
   breaking change for that package, not a free edit").

   THE TRAP (05 §2.3.1 corollary, 16 §3.4 item 8): `uncached_input_tokens` is EXCLUSIVE of
   every cache field — total input = uncached + cache_creation(5m+1h) + cache_read. This
   file delegates the actual split to `domain/ingest.anthropicToCanonical`, which already
   encodes the trap (one `CanonicalRow` per billing class, cost never blended across
   classes) and is covered by P3a's own tests — re-deriving it here would be a second,
   driftable copy of a one-way door. */
import { anthropicToCanonical, isValidCalendarDate, type AnthropicRawBucket } from '@/domain/ingest'
import { decodeCsvBytes, emptyToNull, parseCount, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult } from './types'

const ADAPTER_ID = 'anthropic_console_csv'

/** Anthropic's Usage & Cost Admin API buckets are UTC-aligned by the provider's own
 *  convention (docs.anthropic.com — Usage & Cost API), not customer-configurable; the
 *  Console's CSV export inherits the same daily boundary. P4b's documented adapter
 *  convention, not a corpus-cited figure — see the P4b report's "corpus-silent choices". */
export const TIMEZONE_CONVENTION = 'UTC'

export const HEADER = [
  'date',
  'organization_id',
  'workspace_id',
  'model',
  'service_tier',
  'uncached_input_tokens',
  'cache_creation_5m_input_tokens',
  'cache_creation_1h_input_tokens',
  'cache_read_input_tokens',
  'output_tokens',
  'input_uncached_cost_usd',
  'cache_write_5m_cost_usd',
  'cache_write_1h_cost_usd',
  'cache_read_cost_usd',
  'output_cost_usd',
] as const

const SERVICE_TIERS = new Set(['standard', 'batch', 'priority'])

function toBucket(row: Record<string, string>, index: number): AnthropicRawBucket {
  if (!isValidCalendarDate(row.date)) {
    throw new Error(`${ADAPTER_ID}: row ${index}: date is not a valid calendar date: ${JSON.stringify(row.date)}`)
  }
  const serviceTier = emptyToNull(row.service_tier)
  if (serviceTier !== null && !SERVICE_TIERS.has(serviceTier)) {
    throw new Error(`${ADAPTER_ID}: row ${index}: unrecognised service_tier ${JSON.stringify(row.service_tier)}`)
  }
  return {
    date: row.date,
    organization_id: row.organization_id,
    workspace_id: emptyToNull(row.workspace_id),
    model: row.model,
    service_tier: serviceTier as 'standard' | 'batch' | 'priority' | undefined,
    uncached_input_tokens: parseCount(row.uncached_input_tokens, 'uncached_input_tokens', ADAPTER_ID),
    cache_creation: {
      ephemeral_5m_input_tokens: parseCount(row.cache_creation_5m_input_tokens, 'cache_creation_5m_input_tokens', ADAPTER_ID),
      ephemeral_1h_input_tokens: parseCount(row.cache_creation_1h_input_tokens, 'cache_creation_1h_input_tokens', ADAPTER_ID),
    },
    cache_read_input_tokens: parseCount(row.cache_read_input_tokens, 'cache_read_input_tokens', ADAPTER_ID),
    output_tokens: parseCount(row.output_tokens, 'output_tokens', ADAPTER_ID),
    cost: {
      input_uncached_usd: row.input_uncached_cost_usd,
      cache_write_5m_usd: row.cache_write_5m_cost_usd,
      cache_write_1h_usd: row.cache_write_1h_cost_usd,
      cache_read_usd: row.cache_read_cost_usd,
      output_usd: row.output_cost_usd,
    },
  }
}

export const anthropicConsoleCsv: CsvAdapter = {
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
    const rows = anthropicToCanonical({ results: buckets })
    const negatives = rows.filter((r) => r.quantity.isNegative() || r.cost.isNegative())
    if (negatives.length > 0) warnings.push(`${ADAPTER_ID}: ${negatives.length} row(s) carry a negative quantity or cost (credits/corrections)`)
    return { rows, header, warnings }
  },
}
