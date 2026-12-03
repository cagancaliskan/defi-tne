/* lib/fmt/relative.ts + components/app/relative.tsx (plan v4.1 §1.4, 22 Sep 2026): civil-day
   distance over domain/clock's `diffCalendarDays`, the bucket boundaries, and the rendered
   `<time>` in both locales. */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Relative } from '@/components/app/relative'
import { bucket, relativeDays, type RelativeLabels } from '@/lib/fmt/relative'
import en from '@/messages/en/common.json'
import tr from '@/messages/tr/common.json'

// messages/<locale>/common.json is the `common` namespace itself; `relative` is its top level.
const block = (m: { relative: RelativeLabels }): RelativeLabels => m.relative

describe('relativeDays — UTC civil days, never elapsed milliseconds', () => {
  it('same civil day at 00:01Z and 23:59Z is 0, both ways', () => {
    expect(relativeDays('2026-09-22T23:59:00Z', '2026-09-22T00:01:00Z')).toBe(0)
    expect(relativeDays('2026-09-22T00:01:00Z', '2026-09-22T23:59:00Z')).toBe(0)
  })
  it('two minutes across midnight is a whole day', () => {
    expect(relativeDays('2026-09-23T00:01:00Z', '2026-09-22T23:59:00Z')).toBe(1)
    expect(relativeDays('2026-09-22T23:59:00Z', '2026-09-23T00:01:00Z')).toBe(-1)
  })
  it('accepts a date-only deadline beside an instant', () => {
    expect(relativeDays('2026-10-08', '2026-09-22T09:00:00.000Z')).toBe(16)
    expect(relativeDays('2026-09-20', '2026-09-22T09:00:00Z')).toBe(-2)
  })
  it('a pair straddling a DST change is unaffected (Europe 25 Oct, US 1 Nov 2026)', () => {
    expect(relativeDays('2026-10-26T00:30:00Z', '2026-10-24T23:30:00Z')).toBe(2)
    expect(relativeDays('2026-11-02T12:00:00Z', '2026-10-31T12:00:00Z')).toBe(2)
    expect(relativeDays('2026-03-30T00:00:00Z', '2026-03-28T23:59:59Z')).toBe(2)
  })
  it('refuses an instant without Z', () => {
    expect(() => relativeDays('2026-09-22T09:00:00+03:00', '2026-09-22T09:00:00Z')).toThrow(/Z/)
  })
})

describe('bucket', () => {
  it.each([
    [0, 'today', 0],
    [1, 'tomorrow', 0],
    [-1, 'yesterday', 0],
    [2, 'inDays', 2],
    [-2, 'daysAgo', 2],
    [59, 'inDays', 59],
    [-59, 'daysAgo', 59],
    [60, 'inMonths', 2],
    [-60, 'monthsAgo', 2],
    [400, 'inMonths', 13],
    [-400, 'monthsAgo', 13],
    [729, 'inMonths', 24],
    [-729, 'monthsAgo', 24],
    [730, 'inYears', 2],
    [-730, 'yearsAgo', 2],
    [1100, 'inYears', 3],
  ])('%i days → %s {value: %i}', (n, key, value) => {
    expect(bucket(n)).toEqual({ key, value })
  })
  it('no singular is ever needed: every placeholder bucket carries a value of at least 2', () => {
    for (let n = -2000; n <= 2000; n++) {
      const b = bucket(n)
      if (b.key !== 'today' && b.key !== 'tomorrow' && b.key !== 'yesterday') expect(b.value, `${n}`).toBeGreaterThanOrEqual(2)
    }
  })
  it('refuses a fractional distance', () => {
    expect(() => bucket(1.5)).toThrow(RangeError)
  })
})

describe('<Relative>', () => {
  const now = '2026-09-22T09:00:00.000Z'
  it('renders a <time> with the absolute stamp in title and the relative string as text', () => {
    const html = renderToStaticMarkup(createElement(Relative, { iso: '2026-10-08T14:00:00Z', now, labels: block(en) }))
    expect(html).toBe('<time dateTime="2026-10-08T14:00:00Z" title="8 Oct 2026 14:00 UTC" data-relative="inDays">in 16 days</time>')
  })
  it('a date-only deadline titles with the date, no invented midnight', () => {
    const html = renderToStaticMarkup(createElement(Relative, { iso: '2026-09-21', now, labels: block(en) }))
    expect(html).toContain('title="21 Sep 2026"')
    expect(html).toContain('>yesterday<')
  })
  it('both locales print the same digits', () => {
    const iso = '2024-01-01T00:00:00Z'
    const e = renderToStaticMarkup(createElement(Relative, { iso, now, labels: block(en) }))
    const t = renderToStaticMarkup(createElement(Relative, { iso, now, labels: block(tr) }))
    expect(e).toContain('>2 years ago<')
    expect(t).toContain('>2 yıl önce<')
  })
})
