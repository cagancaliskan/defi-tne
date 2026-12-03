/* lib/charts/shape.ts — charts spec §2.7-5, plus the ranges, breaks and scales both renderers
   share. Pure, so it is deterministic in any locale (no Intl anywhere in the module; the format
   test proves the locale half for lib/fmt/plot.ts).

   Calendar anchors used below: 2026-09-24 is a Thursday, so the ISO weeks are Mon 07, 14, 21 Sep. */
import { describe, expect, it } from 'vitest'
import { addCalendarDays } from '@/domain/clock/civil'
import { isoWeekStart } from '@/lib/queries/market/activity-weeks'
import {
  MIN_OBSERVATIONS,
  allPositive,
  availableRanges,
  baseOf,
  breaksBetween,
  bucketsOf,
  changeOver,
  closesOf,
  defaultRange,
  inWindow,
  isPublished,
  isoWeekStartOf,
  keyFacts,
  monthsBefore,
  observationsOf,
  publishedOf,
  rangeWindow,
  ratioOf,
  sampleWeekly,
  segmentsOf,
  spreadOf,
  stepAt,
  toIndexedOf,
  toPercentOf,
} from '@/lib/charts/shape'
import type { ChartEvent, ChartSpan, StepPoint } from '@/lib/charts/types'
import { every, pt, run } from './fixtures'

const TODAY = '2026-09-24'

describe('the one predicate', () => {
  it('a point is published only with a value and at least one transaction', () => {
    expect(MIN_OBSERVATIONS).toBe(6)
    expect(isPublished({ v: '1', n: 1 })).toBe(true)
    expect(isPublished({ v: null, n: 3 })).toBe(false)
    expect(isPublished({ v: '1', n: 0 })).toBe(false)
  })

  it('a point with n = 0 is not published and is not counted, drawn or bucketed', () => {
    const ps = [pt('2026-09-21', '10'), pt('2026-09-22', '11', { n: 0 }), pt('2026-09-23', '12')]
    expect(observationsOf(ps)).toBe(2)
    expect(publishedOf(ps).map((p) => p.t)).toEqual(['2026-09-21', '2026-09-23'])
    expect(bucketsOf(ps, 'week', TODAY)[0]!.days).toBe(2)
    expect(segmentsOf(ps, [], []).flatMap((s) => s.points.map((p) => p.t))).toEqual(['2026-09-21', '2026-09-23'])
  })

  it('a revised day keeps the latest statement of its value, whichever row arrives first', () => {
    const original = pt('2026-09-22', '100')
    const revised = pt('2026-09-22', '101', { revisedAt: '2026-09-23T09:00:00Z' })
    for (const rows of [[original, revised], [revised, original]]) {
      const ps = publishedOf([pt('2026-09-21', '99'), ...rows, pt('2026-09-23', '102')])
      expect(ps.map((p) => p.v)).toEqual(['99', '101', '102'])
      expect(bucketsOf(ps, 'week', TODAY)[0]!.h.v).toBe('102')
    }
  })
})

describe('calendar', () => {
  it('the ISO week start agrees with isoWeekStart (lib/queries/market/activity-weeks.ts) over 800 days', () => {
    for (let i = 0; i < 800; i++) {
      const d = addCalendarDays('2024-12-01', i)
      expect(isoWeekStartOf(d), d).toBe(isoWeekStart(d))
    }
    expect(isoWeekStartOf(TODAY)).toBe('2026-09-21')
  })

  it('a month back keeps the day, clamped to the shorter month', () => {
    expect(monthsBefore(TODAY, 3)).toBe('2026-06-24')
    expect(monthsBefore('2026-05-31', 3)).toBe('2026-02-28')
    expect(monthsBefore('2028-03-31', 1)).toBe('2028-02-29')
    expect(monthsBefore('2026-01-15', 13)).toBe('2024-12-15')
  })
})

describe('ranges', () => {
  it('rangeWindow names an inclusive calendar window ending today', () => {
    expect(rangeWindow('3m', TODAY, '2025-01-01')).toEqual({ from: '2026-06-24', to: TODAY })
    expect(rangeWindow('1y', TODAY, '2025-01-01')).toEqual({ from: '2025-09-24', to: TODAY })
    expect(rangeWindow('5y', TODAY, '2025-01-01')).toEqual({ from: '2021-09-24', to: TODAY })
    expect(rangeWindow('ytd', TODAY, '2025-01-01')).toEqual({ from: '2026-01-01', to: TODAY })
    expect(rangeWindow('all', TODAY, '2025-01-01')).toEqual({ from: '2025-01-01', to: TODAY })
    expect(inWindow([pt('2026-06-23', '1'), pt('2026-06-24', '1'), pt(TODAY, '1')], rangeWindow('3m', TODAY, TODAY)).map((p) => p.t)).toEqual(['2026-06-24', TODAY])
  })

  it('availableRanges hides a range under 6 published days and always offers All', () => {
    const weekly = every(TODAY, 30, 7) // 30 weekly points back to March
    expect(observationsOf(inWindow(weekly, rangeWindow('1m', TODAY, weekly[0]!.t)))).toBe(5)
    expect(availableRanges(weekly, TODAY)).toEqual(['3m', '6m', 'ytd', '1y', '5y', 'all'])
    expect(availableRanges(weekly, TODAY, ['3m', '1y', 'all'])).toEqual(['3m', '1y', 'all'])
    expect(availableRanges(every(TODAY, 5, 1), TODAY, ['3m', '1y', 'all'])).toEqual(['all'])
  })

  it("defaultRange is '3m' with 6 days in it, else '1y', else 'all'", () => {
    expect(defaultRange(every(TODAY, 30, 7), TODAY)).toBe('3m')
    const older = [...every('2026-03-01', 3, 7), ...every(TODAY, 5, 7)]
    expect(defaultRange(older, TODAY)).toBe('1y')
    expect(defaultRange(every(TODAY, 5, 7), TODAY)).toBe('all')
  })

  it('sampleWeekly picks each ISO week\'s last published day', () => {
    const ps = run('2026-09-07', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'])
    expect(sampleWeekly(ps).map((p) => [p.t, p.v])).toEqual([
      ['2026-09-13', '7'],
      ['2026-09-17', '11'],
    ])
  })
})

describe('segments break only at stored facts', () => {
  it('a kind change joins the line, and the joining step takes the later point\'s kind', () => {
    const ps = run('2026-09-01', ['1', '2', '3', '4', '5']).map((p, i) => ({ ...p, flagged: i === 2 || i === 3 }))
    const segs = segmentsOf(ps, [], [])
    expect(segs.map((s) => [s.kind, s.points.map((p) => p.v)])).toEqual([
      ['index', ['1', '2']],
      ['assessment', ['2', '3', '4']],
      ['index', ['4', '5']],
    ])
  })

  it('an unpublished day never breaks a line', () => {
    const ps = [pt('2026-09-01', '1'), pt('2026-09-15', '2')]
    expect(segmentsOf(ps, [], [])).toHaveLength(1)
  })

  it('a methodology change and a suspended span each break it, with no join', () => {
    const mv = [...run('2026-09-01', ['1', '2']), ...run('2026-09-03', ['3', '4'], { mv: 'ref-v0.2' })]
    expect(segmentsOf(mv, [], []).map((s) => s.points.map((p) => p.v))).toEqual([['1', '2'], ['3', '4']])
    const flat = run('2026-09-01', ['1', '2', '3', '4'])
    const byEvent = segmentsOf(flat, [], [{ t: '2026-09-03', kind: 'methodology_change', version: 'ref-v0.1' }])
    expect(byEvent.map((s) => s.points.length)).toEqual([2, 2])
    const span: ChartSpan = { from: '2026-09-05', to: '2026-09-08', kind: 'suspended' }
    const ps = [...run('2026-09-01', ['1', '2']), ...run('2026-09-09', ['3', '4'])]
    expect(segmentsOf(ps, [span], []).map((s) => s.points.map((p) => p.v))).toEqual([['1', '2'], ['3', '4']])
    expect(breaksBetween(ps[0]!, ps[1]!, [span])).toBe(false)
  })
})

describe('candles', () => {
  it('a 1-day bucket is a tick, and an empty week is absent', () => {
    const ps = [pt('2026-09-08', '10'), pt('2026-09-22', '11'), pt('2026-09-23', '12')]
    const b = bucketsOf(ps, 'week', TODAY)
    expect(b.map((x) => x.t)).toEqual(['2026-09-07', '2026-09-21'])
    expect(b[0]!.days).toBe(1)
    expect([b[0]!.o, b[0]!.h, b[0]!.l, b[0]!.c].every((p) => p === b[0]!.o)).toBe(true)
  })

  it('open is the first day, close the last, high and low the extremes (ties take the most recent day)', () => {
    const ps = run('2026-09-14', ['10', '13', '9', '13', '11'])
    const [b] = bucketsOf(ps, 'week', TODAY)
    expect([b!.o.v, b!.h.v, b!.l.v, b!.c.v, b!.days]).toEqual(['10', '13', '9', '11', 5])
    expect(b!.h.t).toBe('2026-09-17')
  })

  it('a flagged day makes the whole bucket an assessment', () => {
    const ps = run('2026-09-14', ['10', '11', '12'])
    ps[1] = { ...ps[1]!, flagged: true }
    expect(bucketsOf(ps, 'week', TODAY)[0]!.kind).toBe('assessment')
    expect(bucketsOf(run('2026-09-14', ['10']), 'week', TODAY)[0]!.kind).toBe('index')
  })

  it('a methodology change splits a week into two buckets; the later part takes the change day as t', () => {
    const ps = [...run('2026-09-07', ['10', '11']), ...run('2026-09-09', ['20', '21'], { mv: 'ref-v0.2' })]
    const b = bucketsOf(ps, 'week', '2026-09-10')
    expect(b.map((x) => [x.t, x.mv, x.days])).toEqual([
      ['2026-09-07', 'ref-v0.1', 2],
      ['2026-09-09', 'ref-v0.2', 2],
    ])
    // … and today (10 Sep) lies in the later part only
    expect(b.map((x) => x.partial)).toEqual([false, true])
    expect(segmentsOf(ps, [], [])).toHaveLength(2)
  })

  it('a suspended span splits a week too: no candle opens before a suspension and closes after it', () => {
    // Mon 10, Tue 11 published; suspended Wed–Thu; Fri 14 published again.
    const ps = [...run('2026-08-10', ['10', '11']), pt('2026-08-14', '30')]
    const span: ChartSpan = { from: '2026-08-12', to: '2026-08-13', kind: 'suspended' }
    expect(bucketsOf(ps, 'week', TODAY).map((b) => b.days)).toEqual([3])
    const b = bucketsOf(ps, 'week', TODAY, [span])
    expect(b.map((x) => [x.t, x.o.v, x.c.v, x.days])).toEqual([
      ['2026-08-10', '10', '11', 2],
      ['2026-08-14', '30', '30', 1],
    ])
    // The indicator reset falls exactly between the two parts, where the line breaks.
    expect(closesOf(ps, 'week', TODAY, [span]).map((c) => [c.t, c.v])).toEqual([
      ['2026-08-10', '11'],
      ['2026-08-14', null],
      ['2026-08-14', '30'],
    ])
  })

  it('a dated methodology-change event splits a bucket and resets the indicators even with no change of version', () => {
    const ps = run('2026-08-10', ['10', '11', '12'])
    const events: ChartEvent[] = [{ t: '2026-08-12', kind: 'methodology_change', version: 'ref-v0.1' }]
    expect(bucketsOf(ps, 'week', TODAY, [], events).map((b) => b.days)).toEqual([2, 1])
    expect(closesOf(ps, 'day', TODAY, [], events).map((c) => c.v)).toEqual(['10', '11', null, '12'])
  })

  it('partial is set only on the bucket holding today', () => {
    const ps = [...run('2026-09-14', ['1', '2']), ...run('2026-09-21', ['3', '4'])]
    expect(bucketsOf(ps, 'week', TODAY).map((b) => b.partial)).toEqual([false, true])
    expect(bucketsOf(ps, 'week', '2026-09-28').map((b) => b.partial)).toEqual([false, false])
    const months = [pt('2026-08-20', '1'), pt('2026-09-02', '2')]
    expect(bucketsOf(months, 'month', TODAY).map((b) => [b.t, b.partial])).toEqual([
      ['2026-08-01', false],
      ['2026-09-01', true],
    ])
  })
})

describe('closesOf — the indicator input', () => {
  it('Day: the published values, with a null reset before the first day of a new method', () => {
    const ps = [...run('2026-09-01', ['1', '2']), ...run('2026-09-03', ['3', '4'], { mv: 'ref-v0.2' })]
    expect(closesOf(ps, 'day', TODAY)).toEqual([
      { t: '2026-09-01', v: '1' },
      { t: '2026-09-02', v: '2' },
      { t: '2026-09-03', v: null },
      { t: '2026-09-03', v: '3' },
      { t: '2026-09-04', v: '4' },
    ])
  })

  it('Day: a suspended span resets too; the non-null entries are exactly the bars', () => {
    const ps = [...run('2026-09-01', ['1', '2']), ...run('2026-09-09', ['3'])]
    const closes = closesOf(ps, 'day', TODAY, [{ from: '2026-09-05', to: '2026-09-08', kind: 'suspended' }])
    expect(closes.map((c) => c.v)).toEqual(['1', '2', null, '3'])
    expect(closes.filter((c) => c.v !== null).map((c) => c.t)).toEqual(ps.map((p) => p.t))
  })

  it('Week: bucket closes, reset at the method split', () => {
    const ps = [...run('2026-08-31', ['1', '2']), ...run('2026-09-07', ['3', '4']), ...run('2026-09-09', ['5'], { mv: 'ref-v0.2' })]
    expect(closesOf(ps, 'week', TODAY)).toEqual([
      { t: '2026-08-31', v: '2' },
      { t: '2026-09-07', v: '4' },
      { t: '2026-09-09', v: null },
      { t: '2026-09-09', v: '5' },
    ])
  })
})

describe('change and scales, exact in decimal', () => {
  it('changeOver: the diff, the percent and the direction at the printed precision', () => {
    const c = changeOver([pt('2026-09-01', '100'), pt('2026-09-02', '104.2')], 2)!
    expect([c.first.v, c.last.v, c.diff, c.pct, c.direction]).toEqual(['100', '104.2', '4.2', '4.2', 'up'])
    expect(changeOver([pt('2026-09-01', '100'), pt('2026-09-02', '99')], 2)!.direction).toBe('down')
    expect(changeOver([pt('2026-09-01', '100'), pt('2026-09-02', '100.004')], 2)!.direction).toBe('flat')
    expect(changeOver([pt('2026-09-01', '100')], 2)).toBeNull()
  })

  it('changeOver gives a null percent when the first value is ≤ 0 (negative prices are real)', () => {
    const neg = changeOver([pt('2026-09-01', '-2'), pt('2026-09-02', '1')], 2)!
    expect([neg.diff, neg.pct, neg.direction]).toEqual(['3', null, 'up'])
    expect(changeOver([pt('2026-09-01', '0'), pt('2026-09-02', '1')], 2)!.pct).toBeNull()
  })

  it('toPercentOf and toIndexedOf are exact against a hand vector', () => {
    const xs = [{ t: 'a', v: '10' }, { t: 'b', v: '6' }, { t: 'c', v: '8' }, { t: 'd', v: '9.5' }]
    expect(toPercentOf(xs, '8').map((p) => p.v)).toEqual(['25', '-25', '0', '18.75'])
    expect(toIndexedOf(xs, '8').map((p) => p.v)).toEqual(['125', '75', '100', '118.75'])
    // precision 40, ROUND_HALF_EVEN (domain/decimal): (4/3 − 1) × 100 and 4/3 × 100
    expect(toPercentOf([{ t: 'a', v: '4' }], '3')[0]!.v).toBe('33.' + '3'.repeat(37))
    expect(toIndexedOf([{ t: 'a', v: '4' }], '3')[0]!.v).toBe('133.' + '3'.repeat(37))
    expect(toPercentOf(xs, '0')).toEqual([])
    expect(toIndexedOf(xs, '-1')).toEqual([])
  })

  it('baseOf is the first published day on or after the range start', () => {
    const ps = [pt('2026-06-20', '1'), pt('2026-06-26', '2', { n: 0 }), pt('2026-06-27', '3')]
    expect(baseOf(ps, '2026-06-24')!.t).toBe('2026-06-27')
    expect(baseOf(ps, '2026-07-01')).toBeNull()
  })

  it('spreadOf and ratioOf use common published days only; a zero divisor is absent', () => {
    const a = [pt('2026-09-01', '10'), pt('2026-09-02', '11'), pt('2026-09-03', '12'), pt('2026-09-05', '14')]
    const b = [pt('2026-09-02', '4'), pt('2026-09-03', '0'), pt('2026-09-04', '5'), pt('2026-09-05', '7', { n: 0 })]
    expect(spreadOf(a, b)).toEqual([
      { t: '2026-09-02', v: '7' },
      { t: '2026-09-03', v: '12' },
    ])
    expect(ratioOf(a, b)).toEqual([{ t: '2026-09-02', v: '2.75' }])
  })

  it('log needs every loaded value above zero', () => {
    expect(allPositive([pt('2026-09-01', '1'), pt('2026-09-02', '0.01')])).toBe(true)
    expect(allPositive([pt('2026-09-01', '1'), pt('2026-09-02', '0')])).toBe(false)
    expect(allPositive([pt('2026-09-01', '-3')])).toBe(false)
  })
})

describe('steps and key facts', () => {
  const step = (from: string, to: string | null, v: string): StepPoint => ({ from, to, v, kind: 'posted', basis: 'list', at: `${from}T00:00:00Z` })

  it('stepAt: from ≤ t < to, to exclusive, null open', () => {
    const steps = [step('2026-01-01', '2026-06-01', '1'), step('2026-06-01', null, '2')]
    expect(stepAt(steps, '2025-12-31')).toBeNull()
    expect(stepAt(steps, '2026-05-31')!.v).toBe('1')
    expect(stepAt(steps, '2026-06-01')!.v).toBe('2')
    expect(stepAt(steps, '2030-01-01')!.v).toBe('2')
  })

  it('keyFacts: high and low (ties → most recent), days, assessments, latest restatement date', () => {
    const ps = [
      pt('2026-09-01', '3'),
      pt('2026-09-02', '5', { revisedAt: '2026-09-04T08:00:00Z' }),
      pt('2026-09-03', '5'),
      pt('2026-09-04', '1', { flagged: true, revisedAt: '2026-09-05T08:00:00.250Z' }),
    ]
    const k = keyFacts(ps)!
    expect([k.high.t, k.low.t, k.days, k.assessments, k.lastRevision]).toEqual(['2026-09-03', '2026-09-04', 4, 1, '2026-09-05'])
    expect(keyFacts([])).toBeNull()
  })
})
