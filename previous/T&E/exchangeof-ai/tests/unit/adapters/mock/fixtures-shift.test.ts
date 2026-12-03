/* The fixtures re-dated on read (round 3 · plan Part 4a).

   The committed files are dated against 2026-09-14; the seed anchors them to the day it ran
   (`mock.fixture_anchor`) and the reader moves every date by `anchor − 2026-09-14` days. No
   file is rewritten, so three things have to hold and each is pinned here:

     · shift 0 IS the committed file — the recomputed invoice totals equal the committed
       `*.invoices.json` byte for byte (the generator and the reader share `statedTotals`);
     · a shift moves EVERY row (and the two invoice dates) by exactly that many days, and
       nothing else about a row — ids, quantities and costs are the same line on any day;
     · after a shift that crosses month boundaries, the totals are still consistent: every
       month equals the shifted rows' own total except the NEW closed month, which reconciles
       to exactly the tenant's declared delta (Invariant 22's exhibits survive the re-date). */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Decimal, dec } from '@/domain/decimal'
import { addCalendarDays } from '@/domain/clock/civil'
import {
  FIXTURE_EPOCH_DATE, closedMonthOf, fixturePairs, fixtureShiftDays, invoiceFixturePath,
  readInvoiceFixture, readUsageFixture, statedTotals,
} from '@/adapters/fixtures'

/** 2026-09-14 + 25 = 2026-10-09: history ends 10-08, the closed month becomes 2026-09. */
const SHIFT = 25

function monthTotals(rows: readonly { occurredAt: string; cost: Decimal; marker: string }[]): Map<string, Decimal> {
  const out = new Map<string, Decimal>()
  for (const r of rows) {
    if (r.marker) continue
    const m = r.occurredAt.slice(0, 7)
    out.set(m, (out.get(m) ?? new Decimal(0)).plus(r.cost))
  }
  return out
}

describe('the shift', () => {
  it('is anchor − 2026-09-14 in days, and 0 without an anchor', () => {
    expect(FIXTURE_EPOCH_DATE).toBe('2026-09-14')
    expect(fixtureShiftDays(null)).toBe(0)
    expect(fixtureShiftDays(undefined)).toBe(0)
    expect(fixtureShiftDays('2026-09-14')).toBe(0)
    expect(fixtureShiftDays('2026-10-09')).toBe(SHIFT)
    expect(fixtureShiftDays('2026-09-01')).toBe(-13)
    expect(fixtureShiftDays('2027-09-14')).toBe(365)
  })

  it('names the closed month as the month before the given day (year boundary included)', () => {
    expect(closedMonthOf('2026-09-14')).toBe('2026-08')
    expect(closedMonthOf('2026-10-01')).toBe('2026-09')
    expect(closedMonthOf('2027-01-09')).toBe('2026-12')
    expect(closedMonthOf('2026-03-31')).toBe('2026-02')
  })
})

describe('shift 0 is the committed file', () => {
  it('statedTotals over the committed rows reproduces every committed *.invoices.json byte for byte', () => {
    for (const { provider, tenant } of fixturePairs()) {
      const path = invoiceFixturePath(provider, tenant.slug)
      const committed = readFileSync(path, 'utf8')
      const parsed = JSON.parse(committed) as { totals: Record<string, string> }
      const rows = readUsageFixture(provider, tenant.slug)
      expect(statedTotals(rows, closedMonthOf(FIXTURE_EPOCH_DATE), tenant.reconDelta), path).toEqual(parsed.totals)
      // …and the reader's own shift-0 answer, serialised the way the generator writes it.
      const read = readInvoiceFixture(provider, tenant.slug, 0)
      expect(JSON.stringify(read, null, 2) + '\n', path).toBe(committed)
    }
  })

  it('the default argument is shift 0', () => {
    expect(readUsageFixture('azure_foundry', 'northwind')).toBe(readUsageFixture('azure_foundry', 'northwind', 0))
    expect(readInvoiceFixture('azure_foundry', 'northwind')).toBe(readInvoiceFixture('azure_foundry', 'northwind', 0))
  })
})

describe(`shift +${SHIFT} moves every row`, () => {
  it('moves each row’s date by exactly the shift and changes nothing else', () => {
    for (const { provider, tenant } of fixturePairs()) {
      const base = readUsageFixture(provider, tenant.slug, 0)
      const moved = readUsageFixture(provider, tenant.slug, SHIFT)
      expect(moved.length, `${provider}/${tenant.slug}`).toBe(base.length)
      for (let i = 0; i < base.length; i++) {
        const b = base[i]
        const m = moved[i]
        expect(m.occurredAt).toBe(`${addCalendarDays(b.occurredAt.slice(0, 10), SHIFT)}${b.occurredAt.slice(10)}`)
        expect({ ...m, occurredAt: b.occurredAt }).toEqual(b)
      }
    }
  })

  it('ends history the day before the anchor, and does not touch the shift-0 rows', () => {
    const anchor = addCalendarDays(FIXTURE_EPOCH_DATE, SHIFT)
    const days = readUsageFixture('anthropic', 'northwind', SHIFT).filter((r) => !r.marker).map((r) => r.occurredAt.slice(0, 10))
    expect(days.reduce((a, b) => (b > a ? b : a))).toBe(addCalendarDays(anchor, -1))
    const base = readUsageFixture('anthropic', 'northwind', 0).filter((r) => !r.marker).map((r) => r.occurredAt.slice(0, 10))
    expect(base.reduce((a, b) => (b > a ? b : a))).toBe('2026-09-13')
  })

  it('keeps the shaped exhibits, moved: Northwind’s six missing Azure days, the GCP start, the restatement', () => {
    const azure = new Set(readUsageFixture('azure_foundry', 'northwind', SHIFT).filter((r) => !r.marker).map((r) => r.occurredAt.slice(0, 10)))
    for (let d = 11; d <= 16; d++) expect(azure.has(addCalendarDays(`2026-06-${d}`, SHIFT))).toBe(false)
    expect(azure.has(addCalendarDays('2026-06-10', SHIFT))).toBe(true)
    expect(azure.has(addCalendarDays('2026-06-17', SHIFT))).toBe(true)

    const gcp = readInvoiceFixture('google_vertex', 'seller-02', SHIFT)
    expect(gcp?.earliestAvailable).toBe(addCalendarDays(readInvoiceFixture('google_vertex', 'seller-02', 0)!.earliestAvailable!, SHIFT))
    expect(readUsageFixture('google_vertex', 'seller-02', SHIFT)[0].occurredAt.slice(0, 10)).toBe(gcp?.earliestAvailable)

    const marker = readUsageFixture('azure_foundry', 'northwind', SHIFT).find((r) => r.marker === 'restatement')
    expect(marker?.occurredAt.slice(0, 10)).toBe(addCalendarDays('2026-07-01', SHIFT))
    expect(readInvoiceFixture('azure_foundry', 'northwind', SHIFT)?.restatedMonth).toBe(marker?.occurredAt.slice(0, 7))
    expect(readInvoiceFixture('openai', 'northwind', SHIFT)?.restatedMonth).toBeNull()
  })
})

describe(`shift +${SHIFT}: month-boundary totals stay consistent`, () => {
  const closed = closedMonthOf(addCalendarDays(FIXTURE_EPOCH_DATE, SHIFT))

  it('the closed month moves with the anchor', () => {
    expect(closed).toBe('2026-09')
  })

  it('every month is the shifted rows’ own total, except the closed month, which reconciles to the declared delta', () => {
    for (const { provider, tenant } of fixturePairs()) {
      const rows = readUsageFixture(provider, tenant.slug, SHIFT)
      const invoices = readInvoiceFixture(provider, tenant.slug, SHIFT)
      expect(invoices, `${provider}/${tenant.slug}`).not.toBeNull()
      const own = monthTotals(rows)
      expect(Object.keys(invoices!.totals).sort(), `${provider}/${tenant.slug}`).toEqual([...own.keys()].sort())
      for (const [month, total] of own) {
        const stated = dec(invoices!.totals[month])
        if (month === closed) {
          const delta = total.minus(stated).div(stated)
          expect(delta.toDP(6).toString(), `${provider}/${tenant.slug} ${month}`).toBe(dec(tenant.reconDelta).toDP(6).toString())
        } else {
          expect(stated.toString(), `${provider}/${tenant.slug} ${month}`).toBe(total.toDP(6, Decimal.ROUND_HALF_EVEN).toString())
        }
      }
    }
  })

  it('a month split by the shift carries exactly the costs that moved into it (no line lost or double-counted)', () => {
    for (const { provider, tenant } of fixturePairs()) {
      const sumAll = (xs: readonly { cost: Decimal; marker: string }[]) => xs.filter((r) => !r.marker).reduce((s, r) => s.plus(r.cost), new Decimal(0))
      expect(sumAll(readUsageFixture(provider, tenant.slug, SHIFT)).toString(), `${provider}/${tenant.slug}`)
        .toBe(sumAll(readUsageFixture(provider, tenant.slug, 0)).toString())
    }
    // 2026-08-07..31 (shift 0) is exactly 2026-09-01..25 (shift +25) for one known pair.
    const before = readUsageFixture('anthropic', 'northwind', 0).filter((r) => !r.marker && r.occurredAt.slice(0, 10) >= '2026-08-07' && r.occurredAt.slice(0, 10) <= '2026-08-31')
    const after = readUsageFixture('anthropic', 'northwind', SHIFT).filter((r) => !r.marker && r.occurredAt.slice(0, 10) >= '2026-09-01' && r.occurredAt.slice(0, 10) <= '2026-09-25')
    expect(after.map((r) => r.sourceLineId)).toEqual(before.map((r) => r.sourceLineId))
  })

  it('a negative shift works the same way (an anchor before 2026-09-14)', () => {
    const rows = readUsageFixture('openai', 'buyer-01', -20)
    const invoices = readInvoiceFixture('openai', 'buyer-01', -20)
    const closedNeg = closedMonthOf(addCalendarDays(FIXTURE_EPOCH_DATE, -20)) // 2026-08-25 → 2026-07
    expect(closedNeg).toBe('2026-07')
    const total = monthTotals(rows).get(closedNeg)!
    const stated = dec(invoices!.totals[closedNeg])
    expect(total.minus(stated).div(stated).toDP(6).toString()).toBe(dec('0.0009').toDP(6).toString())
  })
})
