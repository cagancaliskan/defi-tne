import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HEADER, passthroughCsv } from '@/adapters/csv/passthrough'
import { naturalKey } from '@/domain/ingest'

const FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/passthrough/sample.csv')

describe('adapters/csv/passthrough', () => {
  it('is the identity function: CanonicalRowSchema, no mapping', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows, header } = passthroughCsv.parse(file, { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])
    expect(rows).toHaveLength(4)
    expect(rows[0].billingClass).toBe('input_uncached')
    expect(rows[0].quantity.toString()).toBe('48213904')
  })

  it('billing_class = null is legal (05 §2.2.3) — an empty cell becomes null, not ""', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows } = passthroughCsv.parse(file, { timezone: 'UTC' })
    const unclassified = rows.filter((r) => r.billingClass === null)
    expect(unclassified).toHaveLength(2)
    for (const r of unclassified) {
      expect(r.model).toBeNull()
      expect(typeof r.billingClass).not.toBe('string')
    }
  })

  it('project_ref = "" also becomes null', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows } = passthroughCsv.parse(file, { timezone: 'UTC' })
    const withoutProject = rows.find((r) => r.accountRef === 'acme-spreadsheet')
    expect(withoutProject?.projectRef).toBeNull()
  })

  it('is idempotent: re-parsing the same file twice yields identical naturalKeys', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const first = passthroughCsv.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    const second = passthroughCsv.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    expect(second).toEqual(first)
  })

  it('header mismatch throws with the exact expected header', () => {
    const bad = new TextEncoder().encode('occurred_on,provider\n2026-08-14,anthropic\n')
    expect(() => passthroughCsv.parse(bad, { timezone: 'UTC' })).toThrow(/header mismatch/)
  })

  it('a row that fails canonical validation throws (e.g. an unknown provider)', () => {
    const bad = new TextEncoder().encode(`${HEADER.join(',')}\n2026-08-14,not_a_real_provider,acct,,,,1,usd,1.00,USD\n`)
    expect(() => passthroughCsv.parse(bad, { timezone: 'UTC' })).toThrow(/failed canonical validation/)
  })
})
