import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HEADER, openAiUsageExport } from '@/adapters/csv/openai-usage'
import { naturalKey } from '@/domain/ingest'

const FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/openai-usage/sample.csv')
const TRAP_FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/openai-usage/trap-negative.csv')

describe('adapters/csv/openai-usage', () => {
  it('splits the blended input cost proportional to the dtok weight ratio, summing back exactly', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows, header } = openAiUsageExport.parse(file, { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])

    const day1 = rows.filter((r) => r.occurredOn === '2026-08-14')
    expect(day1).toHaveLength(3) // input_uncached, input_cache_read, output_visible
    const byClass = Object.fromEntries(day1.map((r) => [r.billingClass, r]))

    // THE TRAP, the other direction: input_tokens (500,000,000) is INCLUSIVE of
    // input_cached_tokens (150,000,000) — uncached must be exactly the difference, never
    // the full 500,000,000.
    expect(byClass.input_uncached.quantity.toString()).toBe('350000000')
    expect(byClass.input_cache_read.quantity.toString()).toBe('150000000')

    // The blended input_cost_usd (875.00) has no per-class breakdown in the source; the
    // two split parts must sum back to it exactly, by construction.
    const splitSum = byClass.input_uncached.cost.plus(byClass.input_cache_read.cost)
    expect(splitSum.toString()).toBe('875')
    expect(byClass.output_visible.cost.toString()).toBe('1350')
  })

  it('is idempotent: re-parsing the same file twice yields identical naturalKeys', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const first = openAiUsageExport.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    const second = openAiUsageExport.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    expect(second).toEqual(first)
    expect(new Set(first).size).toBe(first.length)
  })

  it('throws when input_cached_tokens exceeds input_tokens (the trap backwards)', () => {
    const file = new Uint8Array(readFileSync(TRAP_FIXTURE))
    expect(() => openAiUsageExport.parse(file, { timezone: 'UTC' })).toThrow(/exceeds input_tokens/)
  })

  it('header mismatch throws with the exact expected header', () => {
    const bad = new TextEncoder().encode('date,org_id\n2026-08-14,org_09xyz\n')
    expect(() => openAiUsageExport.parse(bad, { timezone: 'UTC' })).toThrow(/header mismatch/)
    try {
      openAiUsageExport.parse(bad, { timezone: 'UTC' })
    } catch (e) {
      expect(String(e)).toContain(HEADER.join(','))
    }
  })

  it('treats an empty project_id cell as null, not the empty string', () => {
    const withEmptyProject = new TextEncoder().encode(
      `${HEADER.join(',')}\n2026-08-14,org_09xyz,,gpt-5.6-2026-06-01,1000000,0,500000,1.00,0.50\n`,
    )
    const { rows } = openAiUsageExport.parse(withEmptyProject, { timezone: 'UTC' })
    for (const r of rows) expect(r.projectRef).toBeNull()
  })
})
