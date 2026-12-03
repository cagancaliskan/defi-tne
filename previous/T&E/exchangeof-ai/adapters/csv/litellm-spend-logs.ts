/* litellm_spend_logs — LiteLLM proxy spend logs (debt-register row 8: "a customer routing
   through a gateway"). One CSV row per request, a column SUBSET of the proxy's own
   `LiteLLM_SpendLogs` table, every column name exactly as the vendor defines it:

   - schema.prisma `model LiteLLM_SpendLogs` (github.com/BerriAI/litellm, commit
     d36b66e19ebd2cfc2728ac6e50cacee3e902fbd0, 9 Oct 2026): request_id, startTime, model,
     model_group, custom_llm_provider, team_id, prompt_tokens, completion_tokens,
     total_tokens, spend, cache_hit.
   - docs.litellm.ai/docs/proxy/cost_tracking ("Spend Tracking", read 12 Oct 2026): the
     spend-log entry format lists team_id, model_group, spend ("Spend in $"),
     total_tokens, completion_tokens, prompt_tokens; spend comes from LiteLLM's model cost
     map ("LiteLLM automatically tracks spend for all known models").
   - docs.litellm.ai/docs/completion/prompt_caching: prompt_tokens are "all prompt tokens
     including cache-miss and cache-hit input tokens".

   LiteLLM documents no CSV export of this table. The file this adapter reads is the table
   (or `/spend/logs/v2` rows, which carry the same names) written out as CSV with exactly
   this header, e.g. `\copy (select <these columns> from "LiteLLM_SpendLogs" …) to … csv
   header`. The README says so; nothing here guesses a column.

   What the columns can and cannot say, and what this adapter does about it:

   - NO TOKEN CLASSIFICATION. prompt_tokens mixes cache misses and cache hits (and the
     spend-log columns carry no split), so neither `input_uncached` nor `input_cache_read`
     can be told apart. Classifying only the output side would put a full day's spend over
     a partial dTok and inflate the effective rate, so nothing is classified: one
     unclassified line per bucket (05 §2.2.3: "an honest unclassified row"), its quantity
     the tokens that reached a provider, its cost the bucket's spend.
   - NATIVE COUNTS ONLY, NEVER A RECOUNT. The counts are the provider's usage figures as
     LiteLLM logged them; this export carries no second, normalised count, so
     `qty_reference` stays null. Nothing here has the request text, so nothing tokenises.
   - A LiteLLM CACHE HIT (`cache_hit` true) never reached a provider: its tokens are left
     out (they were not processed), its spend is kept (whatever LiteLLM recorded).
   - SPEND IS AN ESTIMATE. LiteLLM prices each call from its own cost map; the upstream
     provider's invoice is the money. Every parse says so in `warnings`, and says that
     loading this file and the same provider's own export double-counts the window.
   - `provider` is the gateway (`litellm`, as `PROVIDER_KIND` carries it); the upstream
     goes to `served_provider` verbatim (`custom_llm_provider`), null when a bucket was
     served by more than one. `account_ref` is the constant `litellm`: the log names no
     provider account, and a constant keeps the upload's `source_id`
     (`csv:litellm_spend_logs:litellm`) stable across files, so an overlapping reload
     dedupes instead of loading twice.

   Buckets: UTC day of `startTime` × `team_id` (→ `project_ref`) × model (`model`, else
   `model_group`). Per-request rows are summed into them; check 6 (no duplicate natural
   key) would refuse the raw per-request shape. */
import { Decimal, ZERO } from '@/domain/decimal'
import { isValidCalendarDate } from '@/domain/ingest'
import { decodeCsvBytes, emptyToNull, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult, GatewayRow } from './types'

const ADAPTER_ID = 'litellm_spend_logs'

/** The proxy writes `startTime` as a Prisma `DateTime`, which Postgres holds in UTC; a
 *  bucket is that UTC day. An explicit offset other than UTC is refused, not shifted. */
export const TIMEZONE_CONVENTION = 'UTC'

/** The gateway's own account label — see the module comment (`account_ref`). */
export const ACCOUNT_REF = 'litellm'

export const HEADER = [
  'request_id',
  'startTime',
  'model',
  'model_group',
  'custom_llm_provider',
  'team_id',
  'prompt_tokens',
  'completion_tokens',
  'total_tokens',
  'spend',
  'cache_hit',
] as const

/* A timestamp as Postgres, Prisma or `/spend/logs/v2` print it: `YYYY-MM-DD`, then `T` or a
   space, then the clock time, an optional fraction, and an optional UTC designator. A
   string split, never a Date (Invariant 9). */
const START_TIME = /^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(Z|[+-]\d{2}(?::?\d{2})?)?$/
const UTC_OFFSETS = new Set(['Z', '+00', '+0000', '+00:00', '-00', '-0000', '-00:00'])

export function utcDayOf(startTime: string, index: number): string {
  const m = START_TIME.exec(startTime.trim())
  if (!m) throw new Error(`${ADAPTER_ID}: row ${index}: startTime is not a timestamp: ${JSON.stringify(startTime)}`)
  const [, day, offset] = m
  if (offset !== undefined && !UTC_OFFSETS.has(offset)) {
    throw new Error(`${ADAPTER_ID}: row ${index}: startTime carries the offset ${offset}; export it in UTC (the bucket is the UTC day, never shifted here)`)
  }
  if (!isValidCalendarDate(day)) throw new Error(`${ADAPTER_ID}: row ${index}: startTime is not a valid calendar date: ${JSON.stringify(startTime)}`)
  return day
}

function count(v: string | undefined, column: string, index: number): Decimal {
  const t = (v ?? '').trim()
  if (!/^\d+$/.test(t)) throw new Error(`${ADAPTER_ID}: row ${index}: ${column} is not a non-negative integer: ${JSON.stringify(v)}`)
  return new Decimal(t)
}

function spendOf(v: string | undefined, index: number): Decimal {
  const t = (v ?? '').trim()
  let d: Decimal
  try {
    d = new Decimal(t)
  } catch {
    throw new Error(`${ADAPTER_ID}: row ${index}: spend does not parse as a decimal: ${JSON.stringify(v)}`)
  }
  if (!d.isFinite() || d.isNegative()) throw new Error(`${ADAPTER_ID}: row ${index}: spend must be a finite, non-negative amount: ${JSON.stringify(v)}`)
  return d
}

/* `cache_hit` is a text column the proxy fills from a Python bool or None. */
function isCacheHit(v: string | undefined, index: number): boolean {
  const t = (v ?? '').trim().toLowerCase()
  if (t === 'true') return true
  if (t === '' || t === 'false' || t === 'none') return false
  throw new Error(`${ADAPTER_ID}: row ${index}: cache_hit is neither true nor false: ${JSON.stringify(v)}`)
}

type Bucket = {
  day: string
  team: string | null
  model: string | null
  tokens: Decimal
  spend: Decimal
  served: Set<string>
  unrouted: boolean
}

export function parseLiteLlmSpendLogs(file: Uint8Array, opts: { timezone: string }): { rows: GatewayRow[]; header: string[]; warnings: string[] } {
  const text = decodeCsvBytes(file)
  const header = readHeaderRow(text)
  requireExactHeader(header, HEADER, ADAPTER_ID)
  const records = readRecords(text)
  const warnings: string[] = [
    `${ADAPTER_ID}: spend is LiteLLM's own estimate from its model cost map, not the provider's invoice; the provider's own export is the money, and loading both for one window counts it twice`,
  ]
  if (opts.timezone !== TIMEZONE_CONVENTION) {
    warnings.push(`${ADAPTER_ID}: buckets are UTC days of startTime; requested opts.timezone=${JSON.stringify(opts.timezone)} is recorded but does not shift occurred_on`)
  }

  const seen = new Set<string>()
  const buckets = new Map<string, Bucket>()
  let cacheHits = 0
  let totalMismatch = 0

  records.forEach((r, index) => {
    const requestId = (r.request_id ?? '').trim()
    if (requestId.length === 0) throw new Error(`${ADAPTER_ID}: row ${index}: request_id is empty`)
    if (seen.has(requestId)) throw new Error(`${ADAPTER_ID}: row ${index}: request_id ${JSON.stringify(requestId)} appears twice; a doubled export would double its spend`)
    seen.add(requestId)

    const day = utcDayOf(r.startTime ?? '', index)
    const prompt = count(r.prompt_tokens, 'prompt_tokens', index)
    const completion = count(r.completion_tokens, 'completion_tokens', index)
    const total = count(r.total_tokens, 'total_tokens', index)
    if (!total.eq(prompt.plus(completion))) totalMismatch++
    const spend = spendOf(r.spend, index)
    const hit = isCacheHit(r.cache_hit, index)
    if (hit) cacheHits++

    const team = emptyToNull(r.team_id)
    const model = emptyToNull(r.model) ?? emptyToNull(r.model_group)
    const key = JSON.stringify([day, team, model])
    let b = buckets.get(key)
    if (!b) {
      b = { day, team, model, tokens: ZERO, spend: ZERO, served: new Set(), unrouted: false }
      buckets.set(key, b)
    }
    // A cache hit never reached a provider: no tokens were processed, the spend stays.
    if (!hit) b.tokens = b.tokens.plus(prompt).plus(completion)
    b.spend = b.spend.plus(spend)
    const upstream = emptyToNull(r.custom_llm_provider)
    if (upstream === null) b.unrouted = true
    else b.served.add(upstream)
  })

  const rows: GatewayRow[] = []
  let mixedUpstream = 0
  let empty = 0
  const ordered = [...buckets.values()].sort((a, b) => cmp(a.day, b.day) || cmp(a.team ?? '', b.team ?? '') || cmp(a.model ?? '', b.model ?? ''))
  for (const b of ordered) {
    if (b.tokens.isZero() && b.spend.isZero()) {
      empty++
      continue
    }
    const single = b.served.size === 1 && !b.unrouted ? [...b.served][0] : null
    if (b.served.size > 1 || (b.served.size === 1 && b.unrouted)) mixedUpstream++
    // Tokens reached a provider → a token line; only spend (a cache hit LiteLLM priced) →
    // a dollar line. One unclassified line per bucket either way, so the key is unique.
    const tokenLine = !b.tokens.isZero()
    rows.push({
      occurredOn: b.day,
      provider: 'litellm',
      accountRef: ACCOUNT_REF,
      projectRef: b.team,
      model: b.model,
      billingClass: null,
      quantity: tokenLine ? b.tokens : b.spend,
      unit: tokenLine ? 'token' : 'usd',
      cost: b.spend,
      currency: 'USD',
      servedProvider: single,
      qtyReference: null,
    })
  }

  warnings.push(`${ADAPTER_ID}: no token classification — prompt_tokens mixes cache misses and cache hits and the log carries no split, so every line is unclassified (check 9 reads 'derived')`)
  if (cacheHits > 0) warnings.push(`${ADAPTER_ID}: ${cacheHits} request(s) were LiteLLM cache hits; their tokens never reached a provider and are left out, their spend is kept`)
  if (totalMismatch > 0) warnings.push(`${ADAPTER_ID}: ${totalMismatch} request(s) have total_tokens ≠ prompt_tokens + completion_tokens; the two parts are what is counted`)
  if (mixedUpstream > 0) warnings.push(`${ADAPTER_ID}: ${mixedUpstream} bucket(s) were served by more than one upstream (or partly by none named); served_provider is left empty there`)
  if (empty > 0) warnings.push(`${ADAPTER_ID}: ${empty} bucket(s) had no tokens and no spend and produce no line`)
  return { rows, header, warnings }
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export const liteLlmSpendLogs: CsvAdapter = {
  adapter: ADAPTER_ID,
  parse(file, opts): CsvParseResult {
    return parseLiteLlmSpendLogs(file, opts)
  },
}
