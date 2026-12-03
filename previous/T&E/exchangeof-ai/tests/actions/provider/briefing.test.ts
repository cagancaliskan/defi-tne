/* The k-anonymity gate `/provider/briefing` applies before rendering a single figure —
   `domain/index.kAnon` (P3d's own function; this package never re-implements the rule),
   called exactly the way `lib/queries/provider/briefing.ts#briefing()` calls it: on each
   contributing tenant's SHARE of the total stranded value. P5-G brief's own test list:
   "briefing refuses <5 tenants or >30% weight". Pure domain math — no database. */
import { describe, expect, it } from 'vitest'
import { dec, ZERO } from '@/domain/decimal'
import { kAnon, type ContributorShare } from '@/domain/index'
import { BRIEFING_ROUNDING_USD, assembleCurve, publishedMonthUsd, type ForecastInput } from '@/lib/queries/provider/briefing-curve'

function shares(values: number[]): ContributorShare[] {
  const total = values.reduce((s, v) => s + v, 0)
  return values.map((v, i) => ({ contributorId: `t${i}`, share: total === 0 ? ZERO : dec(v).div(total) }))
}

describe('briefing k-anonymity — ≥5 contributors, none above 30% (05 §6)', () => {
  it('refuses with fewer than five contributing tenants, however evenly split', () => {
    const r = kAnon(shares([100, 100, 100, 100]))
    expect(r.ok).toBe(false)
    expect(r.reasons.length).toBeGreaterThan(0)
  })

  it('refuses when one tenant carries more than 30% of the total, even with five contributors', () => {
    const r = kAnon(shares([310, 172, 172, 173, 173]))
    expect(r.ok).toBe(false)
  })

  it('renders once there are five contributors and none exceeds 30%', () => {
    const r = kAnon(shares([200, 200, 200, 200, 200]))
    expect(r.ok).toBe(true)
    expect(r.reasons.length).toBe(0)
  })

  it('exactly five, exactly even — the boundary case the briefing page must actually clear', () => {
    const r = kAnon(shares([1, 1, 1, 1, 1]))
    expect(r.ok).toBe(true)
  })
})

/* `assembleCurve` — the whole briefing rule in one pure function (lib/queries/provider/
   briefing-curve.ts): one currency, k-anonymity on the curve, k-anonymity per month.
   P5-G#2: the wave-2 briefing summed a TRY forecast as if it were USD. */

const TRY_RATE = { id: 'fx-1', base: 'USD', quote: 'TRY', rateDate: '2026-09-13', rate: '40.0000000000' }
const usd = (tenantId: string, strandedP50: string, endsOn = '2027-01-20'): ForecastInput => ({ tenantId, endsOn, strandedP50, currency: 'USD', fx: null })

describe('assembleCurve — one currency before anything is summed (PRD §6; 05 §6)', () => {
  it('converts a TRY forecast through its dated rate; the raw sum would have refused the curve', () => {
    const input: ForecastInput[] = [
      usd('a', '10000'), usd('b', '10000'), usd('c', '10000'), usd('d', '10000'),
      { tenantId: 'e', endsOn: '2027-01-25', strandedP50: '400000', currency: 'TRY', fx: TRY_RATE },
    ]
    const c = assembleCurve(input)
    expect(c.ok).toBe(true)
    if (!c.ok) return
    expect(c.months).toEqual([{ month: '2027-01', strandedP50Usd: '50000', tenantCount: 5 }])
    expect(c.maxTenantShare).toBe('0.2')
    expect(c.fxRateDate).toBe('2026-09-13')

    const rawShare = 400000 / (40000 + 400000)
    expect(rawShare).toBeGreaterThan(0.3)
  })

  it('excludes and counts a non-USD forecast with no dated rate — never 1:1', () => {
    const c = assembleCurve([usd('a', '10000'), usd('b', '10000'), usd('c', '10000'), usd('d', '10000'), { tenantId: 'e', endsOn: '2027-01-25', strandedP50: '10000', currency: 'EUR', fx: null }])
    expect(c).toEqual({ ok: false, reasons: ['fewer_than_min_contributors'], excludedNoFx: 1 })
  })

  it('excludes a rate that does not price the currency against USD', () => {
    const c = assembleCurve([usd('a', '1'), { tenantId: 'e', endsOn: '2027-01-25', strandedP50: '10000', currency: 'EUR', fx: TRY_RATE }])
    expect(c.ok).toBe(false)
    expect(c.excludedNoFx).toBe(1)
  })
})

describe('assembleCurve — a month is a figure too', () => {
  it('withholds a month carried by fewer than five tenants while publishing the months that clear', () => {
    const c = assembleCurve([
      usd('a', '10000'), usd('b', '10000'), usd('c', '10000'), usd('d', '10000'), usd('e', '10000'),
      usd('f', '9000', '2027-03-10'),
    ])
    expect(c.ok).toBe(true)
    if (!c.ok) return
    expect(c.months.map((m) => m.month)).toEqual(['2027-01'])
    expect(c.withheldMonths).toBe(1)
    expect(JSON.stringify(c)).not.toContain('9000')
  })

  it('withholds a month where one tenant is above 30% of that month, even with five tenants', () => {
    const c = assembleCurve([
      usd('a', '10000'), usd('b', '10000'), usd('c', '10000'), usd('d', '10000'), usd('e', '10000'),
      usd('a', '1000', '2027-02-01'), usd('b', '1000', '2027-02-01'), usd('c', '1000', '2027-02-01'), usd('d', '1000', '2027-02-01'), usd('e', '8000', '2027-02-01'),
    ])
    expect(c.ok).toBe(true)
    if (!c.ok) return
    expect(c.months.map((m) => m.month)).toEqual(['2027-01'])
    expect(c.withheldMonths).toBe(1)
  })

  it('counts a tenant once across months for the curve-wide rule', () => {
    const c = assembleCurve([usd('a', '10000'), usd('a', '10000', '2027-02-01'), usd('b', '10000'), usd('c', '10000'), usd('d', '10000')])
    expect(c).toMatchObject({ ok: false, reasons: expect.arrayContaining(['fewer_than_min_contributors']) })
  })

  it('ignores zero and negative forecasts', () => {
    const c = assembleCurve([usd('a', '0'), usd('b', '10'), usd('c', '10'), usd('d', '10'), usd('e', '10'), usd('f', '10')])
    expect(c.ok).toBe(true)
    if (!c.ok) return
    expect(c.tenantCount).toBe(5)
  })
})

/* SECURITY-R1 SEC-022: what a provider reads of a month is rounded to ten thousand US dollars,
   so a customer joining or leaving a month cannot be read off the day-over-day difference. */
describe('publishedMonthUsd — a month as the provider reads it', () => {
  it('rounds to the nearest ten thousand, half to even, and returns a plain decimal string', () => {
    expect(BRIEFING_ROUNDING_USD).toBe(10000)
    expect(publishedMonthUsd('214000')).toBe('210000')
    expect(publishedMonthUsd('184250.5')).toBe('180000')
    expect(publishedMonthUsd('1250000')).toBe('1250000')
    expect(publishedMonthUsd('15000')).toBe('20000')
    expect(publishedMonthUsd('25000')).toBe('20000')
    expect(publishedMonthUsd('9999999.999999')).toBe('10000000')
  })

  it('a small newcomer inside the step moves nothing; any newcomer moves the month by whole steps, never by its own value', () => {
    // 214,000 → 210,000; with an 800 newcomer 214,800 → still 210,000.
    const base = assembleCurve([usd('a', '40000'), usd('b', '42000'), usd('c', '44000'), usd('d', '46000'), usd('e', '42000')])
    const plus = assembleCurve([usd('a', '40000'), usd('b', '42000'), usd('c', '44000'), usd('d', '46000'), usd('e', '42000'), usd('f', '800')])
    expect(base.ok && plus.ok).toBe(true)
    if (!base.ok || !plus.ok) return
    expect(publishedMonthUsd(plus.months[0]!.strandedP50Usd)).toBe(publishedMonthUsd(base.months[0]!.strandedP50Usd))
    const big = assembleCurve([usd('a', '40000'), usd('b', '42000'), usd('c', '44000'), usd('d', '46000'), usd('e', '42000'), usd('f', '37123')])
    if (!big.ok) return
    const moved = dec(publishedMonthUsd(big.months[0]!.strandedP50Usd)).minus(publishedMonthUsd(base.months[0]!.strandedP50Usd))
    expect(moved.mod(BRIEFING_ROUNDING_USD).isZero()).toBe(true)
    expect(moved.eq('37123')).toBe(false)
  })
})
