/* anthropic_admin_api adapter core — the mapping only (I/O, polling and pagination are
   P4a's `adapters/mock` / a future real connector's job; this function is pure).

   THE TRAP (05 §2.3.1 corollary, 16 §3.4 item 8): Anthropic's `input_tokens` is EXCLUSIVE
   of the cache fields — total input = uncached + cache_creation(5m+1h) + cache_read. Every
   one of those five components becomes its own `CanonicalRow`; none is ever added into
   another. Getting this backwards mis-bills by exactly the cache size. */
import { Decimal } from '@/domain/decimal'
import type { BillingClass } from '@/domain/enums'
import type { CanonicalRow } from './canonical'

/** One usage+cost bucket — the shape of a row from Anthropic's Usage & Cost Admin API
 *  (05 §2.2.1: "Usage by API key / workspace / model, daily granularity; cost report
 *  daily"), joined on (date, workspace, model) for this adapter's purposes. Anthropic's
 *  real cost report breaks cost down by the same token-type categories the usage report
 *  uses, which is why this shape carries a cost figure per class rather than one blended
 *  total — no rate lookup is needed to reconstruct per-class cost. */
export interface AnthropicRawBucket {
  /** Bucket start date, `YYYY-MM-DD`. */
  date: string
  organization_id: string
  workspace_id: string | null
  model: string
  service_tier?: 'standard' | 'batch' | 'priority'
  uncached_input_tokens: number
  cache_creation: {
    ephemeral_5m_input_tokens: number
    ephemeral_1h_input_tokens: number
  }
  cache_read_input_tokens: number
  output_tokens: number
  cost: {
    input_uncached_usd: string
    cache_write_5m_usd: string
    cache_write_1h_usd: string
    cache_read_usd: string
    output_usd: string
  }
}

export interface AnthropicUsageReport {
  results: readonly AnthropicRawBucket[]
}

/** Anthropic → CanonicalRow[]. Five rows per bucket at most (fewer when a class is zero
 *  for that bucket) — one per billing class, cost carried alongside its own quantity,
 *  never blended with another class's. */
export function anthropicToCanonical(raw: AnthropicUsageReport): CanonicalRow[] {
  const out: CanonicalRow[] = []
  for (const bucket of raw.results) {
    const push = (billingClass: BillingClass, qty: number, costUsd: string) => {
      if (qty === 0) return
      out.push({
        occurredOn: bucket.date,
        provider: 'anthropic',
        accountRef: bucket.organization_id,
        projectRef: bucket.workspace_id,
        model: bucket.model,
        billingClass,
        quantity: new Decimal(qty),
        unit: 'token',
        cost: new Decimal(costUsd),
        currency: 'USD',
      })
    }
    push('input_uncached', bucket.uncached_input_tokens, bucket.cost.input_uncached_usd)
    push('input_cache_write_5m', bucket.cache_creation.ephemeral_5m_input_tokens, bucket.cost.cache_write_5m_usd)
    push('input_cache_write_1h', bucket.cache_creation.ephemeral_1h_input_tokens, bucket.cost.cache_write_1h_usd)
    push('input_cache_read', bucket.cache_read_input_tokens, bucket.cost.cache_read_usd)
    push('output_visible', bucket.output_tokens, bucket.cost.output_usd)
  }
  return out
}
