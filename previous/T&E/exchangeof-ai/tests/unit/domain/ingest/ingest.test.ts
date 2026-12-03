import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import {
  CANONICAL_HEADER,
  CanonicalRowSchema,
  compareReload,
  naturalKey,
  validate,
  VERSION,
  type AdapterSchema,
  type CanonicalRow,
  type RawCanonicalRow,
  type ValidationReport,
} from '@/domain/ingest'

const ADAPTER: AdapterSchema = { name: 'passthrough', header: [...CANONICAL_HEADER], timezone: 'UTC' }
const TODAY = '2026-09-14'

function row(overrides: Partial<RawCanonicalRow> = {}): RawCanonicalRow {
  return {
    occurred_on: '2026-08-14',
    provider: 'anthropic',
    account_ref: 'org_01abc',
    project_ref: 'platform-api',
    model: 'claude-sonnet-5-20260722',
    billing_class: 'input_uncached',
    quantity: '1000',
    unit: 'token',
    cost: '10.00',
    currency: 'USD',
    ...overrides,
  }
}

function canonical(overrides: Partial<CanonicalRow> = {}): CanonicalRow {
  return {
    occurredOn: '2026-08-14',
    provider: 'anthropic',
    accountRef: 'org_01abc',
    projectRef: 'platform-api',
    model: 'claude-sonnet-5-20260722',
    billingClass: 'input_uncached',
    quantity: new Decimal('1000'),
    unit: 'token',
    cost: new Decimal('10.00'),
    currency: 'USD',
    ...overrides,
  }
}

const CHECK = (r: ValidationReport, n: number) => r.checks.find((c) => c.n === n)!

describe('domain/ingest', () => {
  it('carries a version', () => {
    expect(VERSION).toBe('ingest-v0')
  })

  it('CanonicalRowSchema coerces quantity/cost to Decimal and allows billing_class null', () => {
    const parsed = CanonicalRowSchema.parse(row({ billing_class: null }))
    expect(parsed.quantity).toBeInstanceOf(Decimal)
    expect(parsed.cost).toBeInstanceOf(Decimal)
    expect(parsed.billingClass).toBeNull()
    expect(parsed.quantity.toString()).toBe('1000')
  })

  it('naturalKey is stable across the ten dimension columns', () => {
    const a = canonical()
    const b = canonical()
    expect(naturalKey(a)).toBe(naturalKey(b))
    expect(naturalKey(canonical({ model: 'other' }))).not.toBe(naturalKey(a))
  })

  it('a fully clean multi-day file passes every check and is not blocked', () => {
    const rows = [
      row({ occurred_on: '2026-08-14' }),
      row({ occurred_on: '2026-08-15' }),
      row({ occurred_on: '2026-08-16' }),
    ]
    const report = validate(rows, ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(['claude-sonnet-5-20260722']) })
    expect(report.blocked).toBe(false)
    expect(report.checks).toHaveLength(10)
    for (const c of report.checks) expect(c.passed).toBe(true)
  })

  describe('check 1 — header matches the adapter schema exactly', () => {
    it('hard-fails and blocks on a header mismatch', () => {
      const report = validate([row()], ADAPTER, { today: TODAY, header: ['occurred_on', 'provider'], pricePoints: new Set() })
      expect(CHECK(report, 1).passed).toBe(false)
      expect(CHECK(report, 1).level).toBe('hard')
      expect(report.blocked).toBe(true)
    })
  })

  describe('check 2 — dates parse, no future dates, timezone declared', () => {
    it('rejects an invalid calendar date', () => {
      const report = validate([row({ occurred_on: '2026-02-30' })], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 2).passed).toBe(false)
      expect(report.blocked).toBe(true)
    })
    it('rejects a future date', () => {
      const report = validate([row({ occurred_on: '2027-01-01' })], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 2).passed).toBe(false)
    })
    it('rejects an adapter with no declared timezone', () => {
      const undeclaredTz: AdapterSchema = { ...ADAPTER, timezone: '' }
      const report = validate([row()], undeclaredTz, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 2).passed).toBe(false)
      expect(CHECK(report, 2).detail).toMatch(/NOT declared/)
    })
  })

  describe('check 3 — one currency per file', () => {
    it('hard-fails on mixed currency', () => {
      const report = validate([row({ currency: 'USD' }), row({ currency: 'TRY' })], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 3).passed).toBe(false)
      expect(CHECK(report, 3).detail).toMatch(/mixed currencies/)
      expect(report.blocked).toBe(true)
    })
  })

  describe('check 4 — Decimal parse hard, negative sign soft', () => {
    it('hard-fails on an unparseable quantity', () => {
      const report = validate([row({ quantity: 'not-a-number' })], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 4).passed).toBe(false)
      expect(report.blocked).toBe(true)
    })
    it('allows a negative cost (a credit) but counts it — never blocks on sign alone', () => {
      const report = validate([row({ cost: '-5.00' })], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 4).passed).toBe(true)
      expect(CHECK(report, 4).detail).toMatch(/1 row\(s\) carry a negative/)
    })
  })

  describe('check 5 — contiguity, gaps enumerated (soft)', () => {
    it('finds no gap on consecutive days', () => {
      const report = validate([row({ occurred_on: '2026-08-14' }), row({ occurred_on: '2026-08-15' })], ADAPTER, {
        today: TODAY,
        header: [...CANONICAL_HEADER],
        pricePoints: new Set(),
      })
      expect(CHECK(report, 5).passed).toBe(true)
    })
    it('enumerates a gap and never blocks (soft)', () => {
      const report = validate([row({ occurred_on: '2026-08-14' }), row({ occurred_on: '2026-08-18' })], ADAPTER, {
        today: TODAY,
        header: [...CANONICAL_HEADER],
        pricePoints: new Set(['claude-sonnet-5-20260722']),
      })
      expect(CHECK(report, 5).passed).toBe(false)
      expect(CHECK(report, 5).level).toBe('soft')
      expect(CHECK(report, 5).detail).toMatch(/2026-08-15\.\.2026-08-17/)
      expect(report.blocked).toBe(false)
    })
  })

  describe('check 6 — duplicate natural keys (hard)', () => {
    it('flags a duplicate and blocks', () => {
      const report = validate([row(), row()], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 6).passed).toBe(false)
      expect(report.blocked).toBe(true)
    })
  })

  describe('check 7 — idempotent reload (0 new rows, 0 cost delta)', () => {
    it('passes trivially with no previous load supplied', () => {
      const report = validate([row()], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 7).passed).toBe(true)
    })
    it('passes when the reload matches the previous load exactly', () => {
      const report = validate([row()], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(), previousLoad: [canonical()] })
      expect(CHECK(report, 7).passed).toBe(true)
    })
    it('fails when the reload adds a new row', () => {
      const report = validate([row(), row({ billing_class: 'output_visible' })], ADAPTER, {
        today: TODAY,
        header: [...CANONICAL_HEADER],
        pricePoints: new Set(),
        previousLoad: [canonical()],
      })
      expect(CHECK(report, 7).passed).toBe(false)
      expect(report.blocked).toBe(true)
    })
    it('compareReload reports the new-row count and the cost delta directly', () => {
      const previous = [canonical()]
      const next = [canonical(), canonical({ billingClass: 'output_visible', cost: new Decimal('5') })]
      const cmp = compareReload(previous, next)
      expect(cmp.newRowCount).toBe(1)
      expect(cmp.costDelta.toString()).toBe('5')
    })
  })

  describe('check 8 — model resolves to a price_point for ≥90% of classified cost (soft <90%, hard <60%)', () => {
    function fiveRows(models: string[]) {
      return models.map((m, i) => row({ model: m, billing_class: 'input_uncached', cost: '20.00', occurred_on: `2026-08-1${i}` }))
    }
    it('passes at 100% resolution', () => {
      const models = ['m1', 'm2', 'm3', 'm4', 'm5']
      const report = validate(fiveRows(models), ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(models) })
      expect(CHECK(report, 8).passed).toBe(true)
    })
    it('soft-fails (does not block) at 80% resolution', () => {
      const models = ['m1', 'm2', 'm3', 'm4', 'm5']
      const report = validate(fiveRows(models), ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(['m1', 'm2', 'm3', 'm4']) })
      expect(CHECK(report, 8).passed).toBe(false)
      expect(CHECK(report, 8).level).toBe('soft')
      expect(report.blocked).toBe(false)
    })
    it('hard-fails (blocks) below 60% resolution', () => {
      const models = ['m1', 'm2', 'm3', 'm4', 'm5']
      const report = validate(fiveRows(models), ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(['m1', 'm2']) })
      expect(CHECK(report, 8).passed).toBe(false)
      expect(CHECK(report, 8).level).toBe('hard')
      expect(report.blocked).toBe(true)
    })
  })

  describe('check 9 — classified share ≥60% of cost (always soft)', () => {
    it('never blocks even at 0% classified', () => {
      const rows = [row({ billing_class: null, cost: '100' }), row({ billing_class: null, cost: '100', occurred_on: '2026-08-15' })]
      const report = validate(rows, ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 9).passed).toBe(false)
      expect(CHECK(report, 9).level).toBe('soft')
      expect(report.blocked).toBe(false)
    })
  })

  describe('check 10 — month-total reconciliation vs stated invoice (hard at the report boundary)', () => {
    function totalRow(cost: string) {
      return row({ cost, quantity: '1', unit: 'usd', billing_class: null })
    }
    it('0.4% passes', () => {
      const report = validate([totalRow('10040')], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(), statedInvoice: { total: '10000', currency: 'USD' } })
      expect(CHECK(report, 10).passed).toBe(true)
      expect(report.blocked).toBe(false)
    })
    it('1.9% warns but does not block', () => {
      const report = validate([totalRow('10190')], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(), statedInvoice: { total: '10000', currency: 'USD' } })
      expect(CHECK(report, 10).passed).toBe(true)
      expect(CHECK(report, 10).detail).toMatch(/warn/)
      expect(report.blocked).toBe(false)
    })
    it('2.1% blocks', () => {
      const report = validate([totalRow('10210')], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set(), statedInvoice: { total: '10000', currency: 'USD' } })
      expect(CHECK(report, 10).passed).toBe(false)
      expect(report.blocked).toBe(true)
    })
    it('passes trivially with no stated invoice supplied', () => {
      const report = validate([totalRow('999999')], ADAPTER, { today: TODAY, header: [...CANONICAL_HEADER], pricePoints: new Set() })
      expect(CHECK(report, 10).passed).toBe(true)
    })
  })
})
