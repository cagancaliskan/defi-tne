/* openrouter_activity — OpenRouter account activity (debt-register row 8: "a customer
   routing through a gateway"). One CSV row per (UTC day × endpoint), every column named
   exactly as OpenRouter's API reference names an `ActivityItem`:

   - openrouter.ai/docs/api/api-reference/analytics/get-user-activity (`GET /activity`,
     "Returns user activity data grouped by endpoint for the last 30 (completed) UTC days",
     read 12 Oct 2026). The required fields, in the order the reference lists them: date,
     model, model_permaslug, endpoint_id, provider_name, usage ("Total cost in USD
     (OpenRouter credits spent)"), byok_usage_inference ("BYOK inference cost in USD
     (external credits spent)"), requests, prompt_tokens, completion_tokens,
     reasoning_tokens, cached_tokens ("Total prompt tokens read from the provider prompt
     cache (cache hits)" — generally a subset of prompt_tokens, but for replayed
     response-cache hits it can exceed it). `workspace_id` appears only with
     `group_by=workspace` and is not in this header.
   - openrouter.ai/docs/guides/administration/activity-export: reasoning tokens "are
     included in completion tokens for billing"; BYOK spend is "estimated from market
     rates".
   - openrouter.ai/docs/guides/administration/usage-accounting: "Token counts are
     calculated using the model's native tokenizer".

   The Activity page's own "Export to… CSV" is NOT this file: OpenRouter does not document
   that file's columns, so this adapter does not claim to read it (README). The file this
   adapter reads is the `/activity` response written out as CSV under exactly these names.

   What the columns say, and what this adapter does about it:

   - TOKENS ARE CLASSIFIED. cached_tokens ⊂ prompt_tokens and reasoning_tokens ⊂
     completion_tokens, so a bucket splits into input_uncached (prompt − cached),
     input_cache_read (cached), output_visible (completion − reasoning) and
     output_reasoning (reasoning).
   - THE COST IS NOT. `usage` is one figure per row with no per-class split, so the
     bucket's cost rides one unclassified dollar line (05 §2.2.3) and the token lines
     carry none; check 9 reads 'derived', which is true. The effective rate (cost ÷ dTok
     over a model) still holds, because every token of the bucket is classified.
   - A BUCKET WHOSE SPLIT CANNOT HOLD is not classified at all: a row with cached_tokens >
     prompt_tokens (a replayed response-cache hit), reasoning_tokens > completion_tokens,
     or any BYOK spend (those tokens' inference was billed by another provider, at a price
     this file only estimates). Such a bucket is one unclassified token line carrying the
     cost, so no partial dTok sits under a whole day's money.
   - `byok_usage_inference` is never added to cost: it is an estimate of money paid to
     another provider, whose own export carries it. `cost` is `usage`, what OpenRouter
     charged.
   - NATIVE COUNTS ONLY, NEVER A RECOUNT. OpenRouter counts with the model's native
     tokenizer; this export carries no second, normalised count, so `qty_reference` stays
     null. Nothing here has the request text, so nothing tokenises.
   - `provider` is the gateway (`openrouter`, as `PROVIDER_KIND` carries it); the upstream
     goes to `served_provider` verbatim (`provider_name`), null when a bucket was served by
     more than one. `account_ref` is the constant `openrouter` (the export names no
     account), so the upload's `source_id` stays stable across files. `model` is
     OpenRouter's slug verbatim (`openai/gpt-4.1`), never rewritten into another
     catalogue's name.

   Buckets: `date` × `model`; the per-endpoint rows of one model on one day are summed (two
   endpoints of one model would otherwise share a natural key and fail check 6). */
import { Decimal, ZERO } from '@/domain/decimal'
import type { BillingClass } from '@/domain/enums'
import { isValidCalendarDate } from '@/domain/ingest'
import { decodeCsvBytes, emptyToNull, readHeaderRow, readRecords, requireExactHeader } from './_csv'
import type { CsvAdapter, CsvParseResult, GatewayRow } from './types'

const ADAPTER_ID = 'openrouter_activity'

/** "the last 30 (completed) UTC days" — the reference's own words. */
export const TIMEZONE_CONVENTION = 'UTC'

/** The gateway's own account label — see the module comment (`account_ref`). */
export const ACCOUNT_REF = 'openrouter'

export const HEADER = [
  'date',
  'model',
  'model_permaslug',
  'endpoint_id',
  'provider_name',
  'usage',
  'byok_usage_inference',
  'requests',
  'prompt_tokens',
  'completion_tokens',
  'reasoning_tokens',
  'cached_tokens',
] as const

function count(v: string | undefined, column: string, index: number): Decimal {
  const t = (v ?? '').trim()
  if (!/^\d+$/.test(t)) throw new Error(`${ADAPTER_ID}: row ${index}: ${column} is not a non-negative integer: ${JSON.stringify(v)}`)
  return new Decimal(t)
}

function usd(v: string | undefined, column: string, index: number): Decimal {
  const t = (v ?? '').trim()
  let d: Decimal
  try {
    d = new Decimal(t)
  } catch {
    throw new Error(`${ADAPTER_ID}: row ${index}: ${column} does not parse as a decimal: ${JSON.stringify(v)}`)
  }
  if (!d.isFinite() || d.isNegative()) throw new Error(`${ADAPTER_ID}: row ${index}: ${column} must be a finite, non-negative amount: ${JSON.stringify(v)}`)
  return d
}

function required(v: string | undefined, column: string, index: number): string {
  const t = emptyToNull(v)
  if (t === null) throw new Error(`${ADAPTER_ID}: row ${index}: ${column} is empty`)
  return t
}

type Bucket = {
  day: string
  model: string
  uncached: Decimal
  cacheRead: Decimal
  visible: Decimal
  reasoning: Decimal
  usage: Decimal
  byok: Decimal
  served: Set<string>
  /** A row reported more cached than prompt tokens (a replayed response-cache hit). */
  cacheOver: boolean
  /** A row reported more reasoning than completion tokens. */
  reasoningOver: boolean
}

/** The four token lines of a classified bucket, in a fixed order. */
const SPLIT: readonly (readonly [BillingClass, keyof Pick<Bucket, 'uncached' | 'cacheRead' | 'visible' | 'reasoning'>])[] = [
  ['input_uncached', 'uncached'],
  ['input_cache_read', 'cacheRead'],
  ['output_visible', 'visible'],
  ['output_reasoning', 'reasoning'],
]

export function parseOpenRouterActivity(file: Uint8Array, opts: { timezone: string }): { rows: GatewayRow[]; header: string[]; warnings: string[] } {
  const text = decodeCsvBytes(file)
  const header = readHeaderRow(text)
  requireExactHeader(header, HEADER, ADAPTER_ID)
  const records = readRecords(text)
  const warnings: string[] = []
  if (opts.timezone !== TIMEZONE_CONVENTION) {
    warnings.push(`${ADAPTER_ID}: buckets are OpenRouter's UTC days; requested opts.timezone=${JSON.stringify(opts.timezone)} is recorded but does not shift occurred_on`)
  }

  const seen = new Set<string>()
  const buckets = new Map<string, Bucket>()

  records.forEach((r, index) => {
    const day = (r.date ?? '').trim()
    if (!isValidCalendarDate(day)) throw new Error(`${ADAPTER_ID}: row ${index}: date is not a valid calendar date: ${JSON.stringify(r.date)}`)
    const model = required(r.model, 'model', index)
    required(r.model_permaslug, 'model_permaslug', index)
    const endpoint = required(r.endpoint_id, 'endpoint_id', index)
    const seenKey = JSON.stringify([day, endpoint])
    if (seen.has(seenKey)) throw new Error(`${ADAPTER_ID}: row ${index}: endpoint ${JSON.stringify(endpoint)} appears twice on ${day}; a doubled export would double its cost`)
    seen.add(seenKey)

    const usage = usd(r.usage, 'usage', index)
    const byok = usd(r.byok_usage_inference, 'byok_usage_inference', index)
    count(r.requests, 'requests', index)
    const prompt = count(r.prompt_tokens, 'prompt_tokens', index)
    const completion = count(r.completion_tokens, 'completion_tokens', index)
    const reasoning = count(r.reasoning_tokens, 'reasoning_tokens', index)
    const cached = count(r.cached_tokens, 'cached_tokens', index)

    const key = JSON.stringify([day, model])
    let b = buckets.get(key)
    if (!b) {
      b = { day, model, uncached: ZERO, cacheRead: ZERO, visible: ZERO, reasoning: ZERO, usage: ZERO, byok: ZERO, served: new Set(), cacheOver: false, reasoningOver: false }
      buckets.set(key, b)
    }
    const served = emptyToNull(r.provider_name)
    if (served !== null) b.served.add(served)
    b.usage = b.usage.plus(usage)
    b.byok = b.byok.plus(byok)
    // Each row's own split. A row that cannot be split adds its totals to the two fields
    // that still hold them (uncached ← prompt, visible ← completion); its bucket is drawn
    // unclassified below, where only the four fields' sum is read.
    if (cached.gt(prompt)) b.cacheOver = true
    if (reasoning.gt(completion)) b.reasoningOver = true
    if (cached.gt(prompt) || reasoning.gt(completion)) {
      b.uncached = b.uncached.plus(prompt)
      b.visible = b.visible.plus(completion)
    } else {
      b.uncached = b.uncached.plus(prompt.minus(cached))
      b.cacheRead = b.cacheRead.plus(cached)
      b.visible = b.visible.plus(completion.minus(reasoning))
      b.reasoning = b.reasoning.plus(reasoning)
    }
  })

  const rows: GatewayRow[] = []
  const withheld = { cacheOver: 0, reasoningOver: 0, byok: 0 }
  let mixedUpstream = 0
  let byokTotal = ZERO
  let empty = 0
  const ordered = [...buckets.values()].sort((a, b) => cmp(a.day, b.day) || cmp(a.model, b.model))
  for (const b of ordered) {
    const servedProvider = b.served.size === 1 ? [...b.served][0] : null
    if (b.served.size > 1) mixedUpstream++
    byokTotal = byokTotal.plus(b.byok)
    const base = { occurredOn: b.day, provider: 'openrouter' as const, accountRef: ACCOUNT_REF, projectRef: null, model: b.model, currency: 'USD', servedProvider, qtyReference: null }
    const tokens = b.uncached.plus(b.cacheRead).plus(b.visible).plus(b.reasoning)

    if (b.cacheOver) withheld.cacheOver++
    if (b.reasoningOver) withheld.reasoningOver++
    if (!b.byok.isZero()) withheld.byok++
    if (b.cacheOver || b.reasoningOver || !b.byok.isZero()) {
      if (tokens.isZero() && b.usage.isZero()) {
        empty++
        continue
      }
      // One unclassified line carries the whole bucket: its tokens and its cost.
      rows.push({ ...base, billingClass: null, quantity: tokens.isZero() ? b.usage : tokens, unit: tokens.isZero() ? 'usd' : 'token', cost: b.usage })
      continue
    }

    if (tokens.isZero() && b.usage.isZero()) {
      empty++
      continue
    }
    for (const [billingClass, field] of SPLIT) {
      if (b[field].isZero()) continue
      rows.push({ ...base, billingClass, quantity: b[field], unit: 'token', cost: ZERO })
    }
    // The bucket's money, unclassified: OpenRouter reports no per-class cost.
    if (!b.usage.isZero()) rows.push({ ...base, billingClass: null, quantity: b.usage, unit: 'usd', cost: b.usage })
  }

  warnings.push(`${ADAPTER_ID}: usage is one cost per row with no per-class split; each bucket's cost is an unclassified dollar line beside its classified tokens (check 9 reads 'derived')`)
  if (withheld.cacheOver > 0) warnings.push(`${ADAPTER_ID}: ${withheld.cacheOver} bucket(s) report more cached_tokens than prompt_tokens (replayed response-cache hits); their tokens are left unclassified`)
  if (withheld.reasoningOver > 0) warnings.push(`${ADAPTER_ID}: ${withheld.reasoningOver} bucket(s) report more reasoning_tokens than completion_tokens; their tokens are left unclassified`)
  if (withheld.byok > 0) warnings.push(`${ADAPTER_ID}: ${withheld.byok} bucket(s) include BYOK traffic; their tokens are left unclassified, and the BYOK inference estimate (${byokTotal.toString()} USD in this file) is not counted as cost — that money is on the other provider's bill`)
  if (mixedUpstream > 0) warnings.push(`${ADAPTER_ID}: ${mixedUpstream} bucket(s) were served by more than one provider; served_provider is left empty there`)
  if (empty > 0) warnings.push(`${ADAPTER_ID}: ${empty} bucket(s) had no tokens and no cost and produce no line`)
  return { rows, header, warnings }
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export const openRouterActivity: CsvAdapter = {
  adapter: ADAPTER_ID,
  parse(file, opts): CsvParseResult {
    return parseOpenRouterActivity(file, opts)
  },
}
