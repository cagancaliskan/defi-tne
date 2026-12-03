/* components/charts/paths.ts — the price chart's geometry, added by lane B (charts spec §3.2.2):
   `domainOf` (a padded, data-driven value span, never forced to zero), `timeTicks` (calendar
   boundaries, aligned to the calendar and never more than asked), `segmentPaths` (one polyline per
   stored-fact segment). Pure numbers; the labels are lib/fmt/plot.ts's. */
import { describe, expect, it } from 'vitest'
import { dayIndex, domainOf, fromDayIndex, scaleLinear, segmentPaths, timeTicks } from '@/components/charts/paths'

describe('domainOf', () => {
  it('pads the span by 8% each side and never reaches for zero', () => {
    const [lo, hi] = domainOf([114, 122])
    expect(lo).toBeCloseTo(114 - 0.64, 10)
    expect(hi).toBeCloseTo(122 + 0.64, 10)
    expect(lo).toBeGreaterThan(0)
  })

  it('keeps negative prices negative (a negative price is real)', () => {
    const [lo, hi] = domainOf([-5, -1])
    expect(hi).toBeLessThan(0)
    expect(lo).toBeLessThan(-5)
  })

  it('widens a flat run around its value, and an empty one is [0, 1]', () => {
    expect(domainOf([100, 100, 100])).toEqual([92, 108])
    expect(domainOf([0, 0])).toEqual([-1, 1])
    expect(domainOf([])).toEqual([0, 1])
    expect(domainOf([Number.NaN, 3, Number.POSITIVE_INFINITY, 5])[0]).toBeLessThan(3)
  })

  it('honours another padding', () => {
    expect(domainOf([0, 10], 0)).toEqual([0, 10])
  })
})

describe('timeTicks', () => {
  it('a three-month window ticks on the first of each month, as months', () => {
    const t = timeTicks('2026-06-23', '2026-09-23', 6)
    expect(t.map((x) => x.t)).toEqual(['2026-07-01', '2026-08-01', '2026-09-01'])
    expect(t.every((x) => x.kind === 'month')).toBe(true)
  })

  it('never returns more than asked, and asks less on a phone', () => {
    for (const [from, to] of [
      ['2026-06-23', '2026-09-23'],
      ['2025-09-23', '2026-09-23'],
      ['2021-09-23', '2026-09-23'],
      ['2026-09-01', '2026-09-23'],
      ['2026-09-20', '2026-09-23'],
      ['2000-01-01', '2026-09-23'],
    ] as const) {
      expect(timeTicks(from, to, 6).length).toBeLessThanOrEqual(6)
      expect(timeTicks(from, to, 3).length).toBeLessThanOrEqual(3)
      for (const tick of timeTicks(from, to, 6)) {
        expect(tick.t >= from && tick.t <= to).toBe(true)
      }
    }
  })

  it('labels 1 January as the year, inside a month step', () => {
    const t = timeTicks('2025-09-23', '2026-09-23', 6)
    expect(t.find((x) => x.t === '2026-01-01')?.kind).toBe('year')
    expect(t.filter((x) => x.kind === 'month').every((x) => !x.t.endsWith('-01-01'))).toBe(true)
  })

  it('weeks tick on Mondays; days on the day', () => {
    const w = timeTicks('2026-08-30', '2026-09-23', 4)
    for (const tick of w) expect(((dayIndex(tick.t) - 4) % 7 + 7) % 7).toBe(0)
    const d = timeTicks('2026-09-20', '2026-09-23', 6)
    expect(d.map((x) => x.t)).toEqual(['2026-09-20', '2026-09-21', '2026-09-22', '2026-09-23'])
    expect(d.every((x) => x.kind === 'day')).toBe(true)
  })

  it('is aligned to the calendar: shifting the window by a day never moves a tick that stays in it', () => {
    const a = timeTicks('2025-03-10', '2026-09-23', 6).map((x) => x.t)
    const b = timeTicks('2025-03-11', '2026-09-24', 6).map((x) => x.t)
    expect(a.filter((t) => t >= '2025-03-11')).toEqual(b.filter((t) => t <= '2026-09-23'))
  })

  it('a five-year window ticks on years', () => {
    const t = timeTicks('2021-09-23', '2026-09-23', 6)
    expect(t.map((x) => x.t)).toEqual(['2022-01-01', '2023-01-01', '2024-01-01', '2025-01-01', '2026-01-01'])
    expect(t.every((x) => x.kind === 'year')).toBe(true)
  })

  it('round-trips its own day indices', () => {
    for (const tick of timeTicks('2019-02-11', '2026-09-23', 6)) expect(fromDayIndex(dayIndex(tick.t))).toBe(tick.t)
  })
})

describe('segmentPaths', () => {
  const x = scaleLinear([0, 10], [0, 1000])
  const y = scaleLinear([0, 10], [1000, 0])
  it('one polyline per segment, keeping its kind; a one-point segment has no path', () => {
    const out = segmentPaths(
      [
        { kind: 'index' as const, points: [{ x: 0, y: 0 }, { x: 5, y: 5 }] },
        { kind: 'assessment' as const, points: [{ x: 7, y: 7 }] },
      ],
      x,
      y,
    )
    expect(out[0]).toMatchObject({ kind: 'index', d: 'M0.00 1000.00L500.00 500.00' })
    expect(out[1]).toMatchObject({ kind: 'assessment', d: '' })
  })
})
