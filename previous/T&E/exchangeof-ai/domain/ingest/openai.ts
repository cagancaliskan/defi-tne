/* openai_usage_export adapter core — the mapping only, pure.

   THE TRAP, the other direction (05 §2.3.1 corollary, 16 §3.4 item 8): OpenAI's
   `input_tokens` is INCLUSIVE of `cached_tokens` — the total already contains the cached
   portion, so the uncached count is `input_tokens - input_cached_tokens`. Getting this
   backwards (treating it as exclusive, the Anthropic convention) double-counts the cache
   tokens by exactly the cache size. */
import { Decimal, ZERO } from '@/domain/decimal'
import { BASE_WEIGHT } from '@/domain/dtok'
import type { BillingClass } from '@/domain/enums'
import type { CanonicalRow } from './canonical'

export interface OpenAiRawBucket {
  /** Bucket start date, `YYYY-MM-DD`. */
  date: string
  org_id: string
  project_id: string | null
  model: string
  /** INCLUSIVE of `input_cached_tokens` — OpenAI's own convention. */
  input_tokens: number
  input_cached_tokens: number
  output_tokens: number
  /** OpenAI's Costs API reports one blended input-cost line, already net of the cache
   *  discount, rather than a separate line per token class the way Anthropic's does. */
  cost: {
    input_usd: string
    output_usd: string
  }
}

export interface OpenAiUsageReport {
  data: readonly OpenAiRawBucket[]
}

const W_UNCACHED = BASE_WEIGHT.input_uncached as Decimal // 1.00
const W_CACHE_READ = BASE_WEIGHT.input_cache_read as Decimal // 0.10

/** OpenAI → CanonicalRow[]. The blended input-cost line has no per-class breakdown in the
 *  source, so it is split between `input_uncached` and `input_cache_read` proportional to
 *  the dtok-v0 weight ratio (1.00 : 0.10) — the same discount every published rate card
 *  applies to a cache read. This is a documented approximation (see the report's
 *  corpus-silent choices), not a re-measurement of the provider's actual rate card; it
 *  only has to hold the reconstructed TOTAL within 0.5%, which it does by construction
 *  since the two split parts always sum back to `cost.input_usd` exactly. */
export function openaiToCanonical(raw: OpenAiUsageReport): CanonicalRow[] {
  const out: CanonicalRow[] = []
  for (const bucket of raw.data) {
    const cachedTokens = bucket.input_cached_tokens
    const uncachedTokens = bucket.input_tokens - cachedTokens
    if (uncachedTokens < 0) {
      throw new Error(`openaiToCanonical: input_cached_tokens (${cachedTokens}) exceeds input_tokens (${bucket.input_tokens}) for ${bucket.model} on ${bucket.date}`)
    }

    const inputCostTotal = new Decimal(bucket.cost.input_usd)
    const weightedUncached = new Decimal(uncachedTokens).times(W_UNCACHED)
    const weightedCacheRead = new Decimal(cachedTokens).times(W_CACHE_READ)
    const weightedTotal = weightedUncached.plus(weightedCacheRead)
    const uncachedCost = weightedTotal.isZero() ? ZERO : inputCostTotal.times(weightedUncached).div(weightedTotal)
    const cacheReadCost = inputCostTotal.minus(uncachedCost)

    const push = (billingClass: BillingClass, qty: number, cost: Decimal) => {
      if (qty === 0) return
      out.push({
        occurredOn: bucket.date,
        provider: 'openai',
        accountRef: bucket.org_id,
        projectRef: bucket.project_id,
        model: bucket.model,
        billingClass,
        quantity: new Decimal(qty),
        unit: 'token',
        cost,
        currency: 'USD',
      })
    }
    push('input_uncached', uncachedTokens, uncachedCost)
    push('input_cache_read', cachedTokens, cacheReadCost)
    push('output_visible', bucket.output_tokens, new Decimal(bucket.cost.output_usd))
  }
  return out
}
