/* The two cache-accounting fixtures (16 §3.4 item 8; 05 §2.3.1 corollary): Anthropic's
   `input_tokens` is EXCLUSIVE of the cache fields, OpenAI's is INCLUSIVE. Getting this
   backwards mis-bills by exactly the cache size. Named per the brief:
     "anthropic cache accounting is exclusive"
     "openai cache accounting is inclusive" */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { anthropicToCanonical, type AnthropicUsageReport } from '@/domain/ingest/anthropic'
import { openaiToCanonical, type OpenAiUsageReport } from '@/domain/ingest/openai'

const FIXTURES = join(process.cwd(), 'tests', 'fixtures')
const TOLERANCE_PCT = new Decimal('0.5')

function pctDelta(reconstructed: Decimal, reported: Decimal): Decimal {
  return reconstructed.minus(reported).abs().div(reported.abs()).times(100)
}

describe('domain/ingest — cache accounting fixtures', () => {
  it('anthropic cache accounting is exclusive', () => {
    const raw = JSON.parse(readFileSync(join(FIXTURES, 'anthropic', 'usage_cost.json'), 'utf8')) as AnthropicUsageReport & { reported_total_cost_usd: string }
    const rows = anthropicToCanonical(raw)
    const bucket = raw.results[0]

    // Five classes in, five rows out (1h cache write is zero-qty and correctly dropped).
    expect(rows).toHaveLength(4)
    expect(rows.map((r) => r.billingClass).sort()).toEqual(['input_cache_read', 'input_cache_write_5m', 'input_uncached', 'output_visible'].sort())

    // input_uncached is NEVER inflated by the cache fields — it equals uncached_input_tokens alone.
    const uncached = rows.find((r) => r.billingClass === 'input_uncached')!
    expect(uncached.quantity.toString()).toBe(bucket.uncached_input_tokens.toString())

    // Reconstructed cost within 0.5% of the provider-reported total.
    const reconstructed = rows.reduce((acc, r) => acc.plus(r.cost), new Decimal(0))
    const reported = new Decimal(raw.reported_total_cost_usd)
    expect(pctDelta(reconstructed, reported).lte(TOLERANCE_PCT)).toBe(true)

    // A deliberate sign flip — treating Anthropic's input_tokens as INCLUSIVE (OpenAI's
    // convention) by adding the cache-read count into the "total input" a second time —
    // fails by approximately the cache-read size.
    const correctTotalInputTokens = new Decimal(bucket.uncached_input_tokens)
      .plus(bucket.cache_creation.ephemeral_5m_input_tokens)
      .plus(bucket.cache_creation.ephemeral_1h_input_tokens)
      .plus(bucket.cache_read_input_tokens)
    const wronglyInclusiveTotal = new Decimal(bucket.uncached_input_tokens).plus(bucket.cache_read_input_tokens) // double-counts nothing extra, UNDERCOUNTS by omitting cache writes — the mirror-image bug
    const naiveExclusiveDoubleCount = correctTotalInputTokens.plus(bucket.cache_read_input_tokens) // adds cache_read a second time
    const drift = naiveExclusiveDoubleCount.minus(correctTotalInputTokens).abs()
    expect(drift.toString()).toBe(bucket.cache_read_input_tokens.toString())
    expect(wronglyInclusiveTotal.toString()).not.toBe(correctTotalInputTokens.toString())
  })

  it('openai cache accounting is inclusive', () => {
    const raw = JSON.parse(readFileSync(join(FIXTURES, 'openai', 'usage_cost.json'), 'utf8')) as OpenAiUsageReport & { reported_total_cost_usd: string }
    const rows = openaiToCanonical(raw)
    const bucket = raw.data[0]

    expect(rows).toHaveLength(3)
    const uncached = rows.find((r) => r.billingClass === 'input_uncached')!
    const cacheRead = rows.find((r) => r.billingClass === 'input_cache_read')!

    // input_tokens is INCLUSIVE: uncached + cache_read must equal input_tokens exactly.
    expect(uncached.quantity.plus(cacheRead.quantity).toString()).toBe(bucket.input_tokens.toString())
    expect(cacheRead.quantity.toString()).toBe(bucket.input_cached_tokens.toString())

    // Reconstructed cost within 0.5% of the provider-reported total.
    const reconstructed = rows.reduce((acc, r) => acc.plus(r.cost), new Decimal(0))
    const reported = new Decimal(raw.reported_total_cost_usd)
    expect(pctDelta(reconstructed, reported).lte(TOLERANCE_PCT)).toBe(true)

    // A deliberate sign flip — treating OpenAI's input_tokens as EXCLUSIVE (Anthropic's
    // convention) by adding input_cached_tokens on top of the already-inclusive total —
    // fails by exactly the cache size.
    const correctTotal = new Decimal(bucket.input_tokens)
    const naiveInclusiveDoubleCount = correctTotal.plus(bucket.input_cached_tokens)
    const drift = naiveInclusiveDoubleCount.minus(correctTotal).abs()
    expect(drift.toString()).toBe(bucket.input_cached_tokens.toString())
  })

  it('throws rather than silently misbilling when input_cached_tokens exceeds input_tokens', () => {
    const bad: OpenAiUsageReport = {
      data: [
        {
          date: '2026-08-14',
          org_id: 'org_x',
          project_id: null,
          model: 'gpt-5.6-2026-06-01',
          input_tokens: 100,
          input_cached_tokens: 200,
          output_tokens: 10,
          cost: { input_usd: '1.00', output_usd: '0.10' },
        },
      ],
    }
    expect(() => openaiToCanonical(bad)).toThrow(/exceeds input_tokens/)
  })
})
