import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gcpBillingExportCsv, HEADER } from '@/adapters/csv/gcp-billing'
import { ZERO } from '@/domain/decimal'
import { naturalKey } from '@/domain/ingest'

const FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/gcp-billing/sample.csv')

describe('adapters/csv/gcp-billing', () => {
  it('maps a credit line to a negative-cost row (16 §5.2 "credits as negative lines")', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows, header, warnings } = gcpBillingExportCsv.parse(file, { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])
    expect(rows).toHaveLength(3)
    for (const r of rows) {
      expect(r.billingClass).toBeNull()
      expect(r.model).toBeNull()
      expect(r.unit).toBe('usd')
      expect(r.provider).toBe('google_vertex')
    }

    const credit = rows.find((r) => r.cost.isNegative())
    expect(credit).toBeDefined()
    expect(credit!.cost.toString()).toBe('-28.93')
    expect(credit!.projectRef).toBeNull() // GCP CUD credits are billing-account-level, not project-scoped
    expect(warnings.some((w) => /credit line/.test(w))).toBe(true)
    expect(warnings.some((w) => /negative/.test(w))).toBe(true)
  })

  it('a credit row does not collide on naturalKey with a usage row for the same day/project', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows } = gcpBillingExportCsv.parse(file, { timezone: 'UTC' })
    const keys = rows.map(naturalKey)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('reproduces the file’s own cost/credit figures net of credits', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows } = gcpBillingExportCsv.parse(file, { timezone: 'UTC' })
    const total = rows.reduce((acc, r) => acc.plus(r.cost), ZERO)
    expect(total.toString()).toBe('268.78') // 144.64 - 28.93 + 153.07
  })

  it('is idempotent: re-parsing the same file twice yields identical naturalKeys', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const first = gcpBillingExportCsv.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    const second = gcpBillingExportCsv.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    expect(second).toEqual(first)
  })

  it('header mismatch throws with the exact expected header', () => {
    const bad = new TextEncoder().encode('usage_start_time,billing_account_id\n2026-08-14T00:00:00Z,012345\n')
    expect(() => gcpBillingExportCsv.parse(bad, { timezone: 'UTC' })).toThrow(/header mismatch/)
  })
})
