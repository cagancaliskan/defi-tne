/* The committed fixtures. These tests are what make the fixtures a contract rather than a
   pile of CSV: the reconciliation exhibits of Invariant 22 are constructed to a target, the
   completeness gap is a specific six days, and the restated month is one month on one pair.
   Regenerate with `pnpm tsx scripts/gen-fixtures.ts`; if one of these fails, the fixture
   moved and something downstream was narrating a number that is no longer true. */
import { describe, expect, it } from 'vitest'
import { Decimal, dec } from '@/domain/decimal'
import { BILLING_CLASS } from '@/domain/enums'
import {
  FIXTURE_HEADER, FIXTURE_TENANTS, fixturePairs, readInvoiceFixture, readUsageFixture,
} from '@/adapters/fixtures'

/** The last complete month before CLOCK_EPOCH — the month every report reconciles. */
const CLOSED_MONTH = '2026-08'

function closedMonthTotal(provider: Parameters<typeof readUsageFixture>[0], slug: string): Decimal {
  return readUsageFixture(provider, slug)
    .filter((r) => !r.marker && r.occurredAt.slice(0, 7) === CLOSED_MONTH)
    .reduce((sum, r) => sum.plus(r.cost), new Decimal(0))
}

describe('every fixture pair exists and parses', () => {
  it('has a CSV and an invoice file for each (tenant, provider)', () => {
    for (const { provider, tenant } of fixturePairs()) {
      const rows = readUsageFixture(provider, tenant.slug)
      expect(rows.length, `${provider}/${tenant.slug}.csv`).toBeGreaterThan(0)
      expect(readInvoiceFixture(provider, tenant.slug), `${provider}/${tenant.slug}.invoices.json`).not.toBeNull()
    }
  })

  it('carries the declared header and no stray columns', () => {
    expect(FIXTURE_HEADER.length).toBe(15)
    // readUsageFixture throws on a header mismatch, so reading every pair is the assertion.
    expect(() => fixturePairs().forEach(({ provider, tenant }) => readUsageFixture(provider, tenant.slug))).not.toThrow()
  })

  it('reads identically twice (deterministic, cached or not)', () => {
    const a = readUsageFixture('azure_foundry', 'northwind').slice(0, 50).map((r) => r.cost.toString())
    const b = readUsageFixture('azure_foundry', 'northwind').slice(0, 50).map((r) => r.cost.toString())
    expect(a).toEqual(b)
  })

  it('uses every one of the eleven billing classes somewhere in the corpus', () => {
    const seen = new Set<string>()
    for (const { provider, tenant } of fixturePairs()) {
      for (const row of readUsageFixture(provider, tenant.slug)) if (row.billingClass) seen.add(row.billingClass)
    }
    for (const cls of BILLING_CLASS) expect([...seen], `billing class ${cls}`).toContain(cls)
  })
})

describe('the reconciliation exhibits (Invariant 22: ≤0.5% pass · ≤2% warn · >2% block)', () => {
  it('reconciles the closed month to exactly the tenant’s declared delta', () => {
    for (const { provider, tenant } of fixturePairs()) {
      const invoices = readInvoiceFixture(provider, tenant.slug)
      const stated = invoices?.totals[CLOSED_MONTH]
      if (!stated) continue
      const connector = closedMonthTotal(provider, tenant.slug)
      const delta = connector.minus(dec(stated)).div(dec(stated))
      expect(delta.toDP(6).toString(), `${provider}/${tenant.slug}`).toBe(dec(tenant.reconDelta).toDP(6).toString())
    }
  })

  it('places one tenant in each band', () => {
    const band = (d: string) => (dec(d).abs().lessThanOrEqualTo('0.005') ? 'pass' : dec(d).abs().lessThanOrEqualTo('0.02') ? 'warn' : 'block')
    for (const t of FIXTURE_TENANTS) expect(band(t.reconDelta), t.slug).toBe(t.reconOutcome)
    expect(FIXTURE_TENANTS.filter((t) => t.reconOutcome === 'warn').map((t) => t.slug)).toEqual(['seller-03'])
    expect(FIXTURE_TENANTS.filter((t) => t.reconOutcome === 'block').map((t) => t.slug)).toEqual(['seller-04'])
  })

  it('puts Northwind at +0.21%', () => {
    expect(FIXTURE_TENANTS.find((t) => t.slug === 'northwind')?.reconDelta).toBe('0.0021')
  })
})

describe('the shaped exhibits', () => {
  it('leaves exactly six Azure days missing for Northwind (2026-06-11 → 06-16)', () => {
    const days = new Set(readUsageFixture('azure_foundry', 'northwind').filter((r) => !r.marker).map((r) => r.occurredAt.slice(0, 10)))
    const june = ['11', '12', '13', '14', '15', '16'].map((d) => `2026-06-${d}`)
    for (const d of june) expect(days.has(d), `expected ${d} to be missing`).toBe(false)
    expect(days.has('2026-06-10')).toBe(true)
    expect(days.has('2026-06-17')).toBe(true)
  })

  it('restates exactly one month on exactly one pair', () => {
    const restated = fixturePairs()
      .map(({ provider, tenant }) => ({ provider, slug: tenant.slug, meta: readInvoiceFixture(provider, tenant.slug) }))
      .filter((x) => x.meta?.restatedMonth)
    expect(restated.map((x) => `${x.provider}/${x.slug}`)).toEqual(['azure_foundry/northwind'])
    expect(restated[0].meta?.restatedMonth).toBe('2026-07')
    const rows = readUsageFixture('azure_foundry', 'northwind')
    expect(rows.some((r) => r.marker === 'restatement')).toBe(true)
    expect(rows.filter((r) => !r.marker && r.occurredAt.slice(0, 7) === '2026-07').every((r) => r.statementVersion === 2)).toBe(true)
    expect(rows.filter((r) => !r.marker && r.occurredAt.slice(0, 7) === '2026-06').every((r) => r.statementVersion === 1)).toBe(true)
  })

  it('does not backfill the GCP export (PRD §2.2.1)', () => {
    const meta = readInvoiceFixture('google_vertex', 'seller-02')
    expect(meta?.earliestAvailable).toBeTruthy()
    const first = readUsageFixture('google_vertex', 'seller-02')[0]
    expect(first.occurredAt.slice(0, 10)).toBe(meta?.earliestAvailable)
    // …and it starts later than the tenant's Azure history, which is the point.
    const azureFirst = readUsageFixture('azure_foundry', 'seller-02')[0]
    expect(first.occurredAt > azureFirst.occurredAt).toBe(true)
  })

  it('gives the short-history tenant fewer than 28 days, so the forecast must refuse', () => {
    const tenant = FIXTURE_TENANTS.find((t) => t.slug === 'greenfield-ai')
    expect(tenant?.historyDays).toBe(20)
    const days = new Set(readUsageFixture('anthropic', 'greenfield-ai').map((r) => r.occurredAt.slice(0, 10)))
    expect(days.size).toBe(20)
  })

  it('names the served provider where it differs from the biller (OpenRouter column, PRD §2.2.1)', () => {
    const rows = readUsageFixture('aws_bedrock', 'seller-01')
    expect(rows.every((r) => r.servedProvider === 'anthropic')).toBe(true)
  })

  it('carries a reference quantity on the Azure rows (16 §7 qty_reference)', () => {
    const rows = readUsageFixture('azure_foundry', 'northwind').filter((r) => r.quantityUnit === 'token')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.quantityReference !== undefined && r.quantityReference.greaterThan(r.quantity))).toBe(true)
  })

  it('is quieter at weekends than on weekdays', () => {
    const rows = readUsageFixture('anthropic', 'northwind').filter((r) => r.billingClass === 'output_visible')
    const byDow = new Map<number, Decimal>()
    for (const r of rows) {
      // 1970-01-01 was a Thursday; 0 = Monday.
      const days = Math.floor(Date.parse(r.occurredAt) / 86_400_000)
      const dow = ((days % 7) + 10) % 7
      byDow.set(dow, (byDow.get(dow) ?? new Decimal(0)).plus(r.quantity))
    }
    const weekday = byDow.get(2) ?? new Decimal(0)
    const sunday = byDow.get(6) ?? new Decimal(0)
    expect(sunday.lessThan(weekday)).toBe(true)
  })
})

describe('the manifest is the seed’s contract', () => {
  it('has five customer tenants carrying an Azure connector (critic D29)', () => {
    const azure = FIXTURE_TENANTS.filter((t) => t.providers.includes('azure_foundry'))
    expect(azure.length).toBeGreaterThanOrEqual(5)
  })

  it('has unique slugs', () => {
    expect(new Set(FIXTURE_TENANTS.map((t) => t.slug)).size).toBe(FIXTURE_TENANTS.length)
  })

  it('covers all five connector surfaces', () => {
    const providers = new Set(FIXTURE_TENANTS.flatMap((t) => t.providers))
    expect([...providers].sort()).toEqual(['anthropic', 'aws_bedrock', 'azure_foundry', 'google_vertex', 'openai'])
  })
})
