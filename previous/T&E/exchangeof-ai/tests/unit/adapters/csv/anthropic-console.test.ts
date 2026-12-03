import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { anthropicConsoleCsv, HEADER } from '@/adapters/csv/anthropic-console'
import { naturalKey } from '@/domain/ingest'

const FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/anthropic-console/sample.csv')

function bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

describe('adapters/csv/anthropic-console', () => {
  it('parses the sample export into one CanonicalRow per non-zero billing class', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows, header, warnings } = anthropicConsoleCsv.parse(file, { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])

    // Row 1 (2026-08-14): uncached, cache_write_5m, cache_read, output_visible all
    // non-zero, cache_write_1h is zero and must be OMITTED (the shared push() skips
    // zero-quantity classes) — four rows, not five.
    const day1 = rows.filter((r) => r.occurredOn === '2026-08-14')
    expect(day1).toHaveLength(4)
    const byClass = Object.fromEntries(day1.map((r) => [r.billingClass, r]))
    expect(byClass.input_uncached.quantity.toString()).toBe('48213904')
    expect(byClass.input_uncached.cost.toString()).toBe('144.64')
    expect(byClass.input_cache_write_5m.cost.toString()).toBe('14.66')
    expect(byClass.input_cache_read.cost.toString()).toBe('60.57')
    expect(byClass.output_visible.cost.toString()).toBe('149.16')
    expect(byClass.input_cache_write_1h).toBeUndefined()

    // THE TRAP: uncached must never be inflated by folding a cache field into it — the
    // exclusive components stay four separate rows with four separate costs, never
    // summed into `input_uncached`.
    expect(byClass.input_uncached.quantity.toString()).not.toBe(
      byClass.input_uncached.quantity.plus(byClass.input_cache_write_5m.quantity).toString(),
    )

    // Row 4 (2026-08-17) is a deliberate negative-count/negative-cost correction line —
    // counted, not dropped, and flagged in warnings.
    const day4 = rows.filter((r) => r.occurredOn === '2026-08-17')
    expect(day4).toHaveLength(1)
    expect(day4[0].quantity.isNegative()).toBe(true)
    expect(warnings.some((w) => /negative/.test(w))).toBe(true)
  })

  it('reproduces the file’s own cost columns exactly (round-trip, 16 §5.3 check-4 spirit)', () => {
    const text = readFileSync(FIXTURE, 'utf8')
    const lines = text.trim().split('\n').slice(1)
    // Sum every *_cost_usd column across every data row, in cents, to avoid float drift.
    let centsTotal = 0
    for (const line of lines) {
      const cols = line.split(',')
      // columns 10..14 (0-indexed) are the five cost columns
      for (let i = 10; i <= 14; i++) centsTotal += Math.round(parseFloat(cols[i]) * 100)
    }

    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows } = anthropicConsoleCsv.parse(file, { timezone: 'UTC' })
    const rowsCents = rows.reduce((acc, r) => acc + Math.round(Number(r.cost.toString()) * 100), 0)
    expect(rowsCents).toBe(centsTotal)
  })

  it('is idempotent: re-parsing the same file twice yields identical naturalKeys', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const first = anthropicConsoleCsv.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    const second = anthropicConsoleCsv.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    expect(second).toEqual(first)
    expect(new Set(first).size).toBe(first.length) // no duplicate keys within one parse (check 6)
  })

  it('header mismatch throws with the exact expected header', () => {
    const bad = bytes('date,organization_id\n2026-08-14,org_01abc\n')
    expect(() => anthropicConsoleCsv.parse(bad, { timezone: 'UTC' })).toThrow(/header mismatch/)
    try {
      anthropicConsoleCsv.parse(bad, { timezone: 'UTC' })
    } catch (e) {
      expect(String(e)).toContain(HEADER.join(','))
    }
  })

  it('flags a non-UTC requested timezone as informational, without shifting dates', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows, warnings } = anthropicConsoleCsv.parse(file, { timezone: 'Europe/Istanbul' })
    expect(warnings.some((w) => /Europe\/Istanbul/.test(w))).toBe(true)
    expect(rows[0].occurredOn).toBe('2026-08-14')
  })

  it('rejects an unparseable calendar date', () => {
    const bad = bytes(`${HEADER.join(',')}\n2026-02-30,org_01abc,ws,model,standard,1,0,0,0,1,1.00,0.00,0.00,0.00,1.00\n`)
    expect(() => anthropicConsoleCsv.parse(bad, { timezone: 'UTC' })).toThrow(/calendar date/)
  })
})
