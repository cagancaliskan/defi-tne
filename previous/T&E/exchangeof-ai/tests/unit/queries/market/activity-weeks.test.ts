/* The weekly activity chart with money (plan v4.2 §9.3; 23 Sep 2026):
   lib/queries/market/activity-weeks.ts — the gap-fill, the open week, the per-currency value
   cells, the latest complete week, the all-withheld reading — and the two components that
   render only what it returns: components/app/activity-value.tsx (the ONE line under the
   compact chart) and components/app/activity-chart.tsx (the house wrapper around 21st.dev
   #29474, components/ui/stacked-activity.tsx).

   The rules pinned here: never a zero for a withheld value; never a sum across currencies;
   money never rounded before fmt-v0; never a fabricated week; the identity hue on the data
   marks only. Rendered to static markup with `createElement` (vitest collects *.test.ts). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ActivityChart } from '@/components/app/activity-chart'
import { ActivityValue, type ActivityValueLabels } from '@/components/app/activity-value'
import { count, money } from '@/lib/fmt/fmt-v0'
import type { WeeklyValuePoint } from '@/lib/queries/market/activity'
import {
  RANGE_WEEKS,
  activityWeeks,
  allWithheld,
  fillWeeks,
  hasShownCount,
  isoWeekStart,
  onlyWithheldCounts,
  valueCurrencies,
  valueLine,
  withheldCountWeeks,
  type ActivityWeek,
} from '@/lib/queries/market/activity-weeks'

/** A Wednesday: the current ISO week is 21 Sep, the latest complete one 14 Sep. */
const TODAY = '2026-09-23'

const withheldRow = (weekStart: string, currency: 'USD' | 'TRY'): WeeklyValuePoint => ({ weekStart, currency, faceValue: null, withheld: true })
const shownRow = (weekStart: string, currency: 'USD' | 'TRY', faceValue: string): WeeklyValuePoint => ({ weekStart, currency, faceValue, withheld: false })

describe('activityWeeks — the range gap-filled, each week joined to its value cells', () => {
  it.each([
    ['12w', 12, '2026-07-06'],
    ['26w', 26, '2026-03-30'],
    ['52w', 52, '2025-09-29'],
  ] as const)('%s: %i contiguous ISO weeks, oldest first, ending on the current week', (range, n, first) => {
    const weeks = activityWeeks([{ weekStart: '2026-09-14', slicesExecuted: 4 }], [], RANGE_WEEKS[range], TODAY)
    expect(weeks).toHaveLength(n)
    expect(weeks[0].weekStart).toBe(first)
    expect(weeks[n - 1].weekStart).toBe('2026-09-21')
    for (let k = 0; k < n; k++) expect(isoWeekStart(weeks[k].weekStart)).toBe(weeks[k].weekStart)
    expect(new Set(weeks.map((w) => w.weekStart)).size).toBe(n)
    // A week the view does not hold executed nothing — a true zero COUNT, never a value.
    expect(weeks.filter((w) => w.executed === 0)).toHaveLength(n - 1)
    expect(weeks.find((w) => w.weekStart === '2026-09-14')?.executed).toBe(4)
    expect(weeks.every((w) => w.values.length === 0)).toBe(true)
  })

  it('agrees with fillWeeks week for week (the compact chart and the sheet draw the same bars)', () => {
    const counts = [{ weekStart: '2026-08-31', slicesExecuted: 2 }, { weekStart: '2026-09-21', slicesExecuted: 1 }]
    expect(activityWeeks(counts, [], 12, TODAY).map((w) => ({ weekStart: w.weekStart, slicesExecuted: w.executed }))).toEqual(fillWeeks(counts, 12, TODAY))
  })

  it('marks the current ISO week open — and only it — whatever weekday today is', () => {
    for (const today of ['2026-09-21', '2026-09-23', '2026-09-27']) {
      const weeks = activityWeeks([], [], 12, today)
      expect(weeks.at(-1)).toMatchObject({ weekStart: '2026-09-21', open: true })
      expect(weeks.slice(0, -1).every((w) => !w.open)).toBe(true)
    }
    // On a Monday the week that ended last night is complete.
    const monday = activityWeeks([], [], 12, '2026-09-14')
    expect(monday.find((w) => w.weekStart === '2026-09-07')?.open).toBe(false)
    expect(monday.at(-1)).toMatchObject({ weekStart: '2026-09-14', open: true })
  })

  it('one cell per currency, USD before TRY whatever order the rows came in, never summed', () => {
    const weeks = activityWeeks([{ weekStart: '2026-09-14', slicesExecuted: 12 }], [shownRow('2026-09-14', 'TRY', '40000'), shownRow('2026-09-14', 'USD', '1250.5')], 12, TODAY)
    expect(weeks.find((w) => w.weekStart === '2026-09-14')?.values).toEqual([
      { currency: 'USD', faceValue: '1250.5', withheld: false },
      { currency: 'TRY', faceValue: '40000', withheld: false },
    ])
  })

  it('drops a value row outside the range rather than drawing it', () => {
    const weeks = activityWeeks([], [shownRow('2025-01-06', 'USD', '9'), shownRow('2026-09-28', 'USD', '9')], 12, TODAY)
    expect(weeks.flatMap((w) => w.values)).toEqual([])
  })

  it('a withheld row carries no value, even one the row arrived with', () => {
    const stray: WeeklyValuePoint = { weekStart: '2026-09-14', currency: 'USD', faceValue: '999.99', withheld: true }
    const weeks = activityWeeks([{ weekStart: '2026-09-14', slicesExecuted: 3 }], [stray], 12, TODAY)
    expect(weeks.find((w) => w.weekStart === '2026-09-14')?.values).toEqual([{ currency: 'USD', faceValue: null, withheld: true }])
  })

  it('keeps the face value byte for byte — the precision is fmt-v0 money() at render, not the query', () => {
    const raw = '1234.5678901234'
    const weeks = activityWeeks([{ weekStart: '2026-09-14', slicesExecuted: 6 }], [shownRow('2026-09-14', 'USD', raw), shownRow('2026-09-14', 'TRY', '1250000.005')], 12, TODAY)
    const cells = weeks.find((w) => w.weekStart === '2026-09-14')!.values
    expect(cells[0].faceValue).toBe(raw)
    expect(money(cells[0].faceValue!, 'USD', 2)).toBe('$1,234.57')
    expect(money(cells[1].faceValue!, 'TRY', 2)).toBe('TRY 1,250,000.00')
  })

  it('the query hands the view\'s decimal over as text, unrounded', () => {
    const src = readFileSync(join(process.cwd(), 'lib', 'queries', 'market', 'activity.ts'), 'utf8')
    expect(src).toMatch(/face_value::text as face_value/)
    expect(src).not.toMatch(/\bround\s*\(/i)
    expect(src).not.toMatch(/Number\(|parseFloat\(/)
  })
})

/* SECURITY-R1 SEC-021 (0045): the view prints NULL for a week whose count fails the k-rule.
   Such a week is a GAP — it keeps its place in the range with a null count — never a zero
   and never left out (which closed the gap and set its neighbours side by side). */
describe('a withheld count is a gap in its place, never a zero', () => {
  const counts = [
    { weekStart: '2026-08-31', slicesExecuted: null },
    { weekStart: '2026-09-07', slicesExecuted: 4 },
  ]

  it('fillWeeks keeps the week, in order, with a null count; a week the view does not hold is 0', () => {
    const filled = fillWeeks(counts, 4, TODAY)
    expect(filled).toEqual([
      { weekStart: '2026-08-31', slicesExecuted: null },
      { weekStart: '2026-09-07', slicesExecuted: 4 },
      { weekStart: '2026-09-14', slicesExecuted: 0 },
      { weekStart: '2026-09-21', slicesExecuted: 0 },
    ])
    expect(withheldCountWeeks(counts)).toEqual(['2026-08-31'])
  })

  it('activityWeeks carries the null as `executed`, beside the week\'s value cells', () => {
    const weeks = activityWeeks(counts, [withheldRow('2026-08-31', 'USD')], 4, TODAY)
    expect(weeks.map((w) => [w.weekStart, w.executed])).toEqual([['2026-08-31', null], ['2026-09-07', 4], ['2026-09-14', 0], ['2026-09-21', 0]])
    expect(weeks[0].values).toEqual([{ currency: 'USD', faceValue: null, withheld: true }])
  })

  it('bars are drawn only when some count can be shown; a range of withheld counts only is told apart', () => {
    expect(hasShownCount([null, 4, 0])).toBe(true)
    expect(hasShownCount([null, null, 0])).toBe(false)
    expect(hasShownCount([0, 0])).toBe(false)
    expect(onlyWithheldCounts([null, 0, null])).toBe(true)
    expect(onlyWithheldCounts([null, 2])).toBe(false)
    // Nothing executed at all is not "withheld": the sheet says nothing was executed.
    expect(onlyWithheldCounts([0, 0])).toBe(false)
  })

  it('the latest complete week can be one whose count is withheld', () => {
    const weeks = activityWeeks([{ weekStart: '2026-09-14', slicesExecuted: null }], [], 12, TODAY)
    expect(valueLine(weeks)).toEqual({ kind: 'week', weekStart: '2026-09-14', executed: null, values: [] })
  })
})

describe('valueCurrencies and allWithheld', () => {
  it('lists the currencies the range traded in, USD first; none when the value view is empty', () => {
    expect(valueCurrencies(activityWeeks([], [shownRow('2026-09-07', 'TRY', '1'), withheldRow('2026-09-14', 'USD')], 12, TODAY))).toEqual(['USD', 'TRY'])
    expect(valueCurrencies(activityWeeks([], [shownRow('2026-09-07', 'TRY', '1')], 12, TODAY))).toEqual(['TRY'])
    expect(valueCurrencies(activityWeeks([], [], 12, TODAY))).toEqual([])
  })

  it('is all-withheld only when there is at least one row and every row is withheld', () => {
    expect(allWithheld(activityWeeks([], [withheldRow('2026-09-07', 'USD'), withheldRow('2026-09-14', 'TRY')], 12, TODAY))).toBe(true)
    expect(allWithheld(activityWeeks([], [withheldRow('2026-09-07', 'USD'), shownRow('2026-09-14', 'TRY', '5')], 12, TODAY))).toBe(false)
    expect(allWithheld(activityWeeks([], [], 12, TODAY))).toBe(false)
  })
})

describe('valueLine — the latest complete week, or why its value is not shown', () => {
  const counts = [
    { weekStart: '2026-09-07', slicesExecuted: 9 },
    { weekStart: '2026-09-14', slicesExecuted: 7 },
    { weekStart: '2026-09-21', slicesExecuted: 2 },
  ]

  it('all withheld (the seed): the all-withheld reading, and no week, no money', () => {
    const weeks = activityWeeks(counts, [withheldRow('2026-09-07', 'USD'), withheldRow('2026-09-14', 'USD'), withheldRow('2026-09-21', 'TRY')], 12, TODAY)
    expect(valueLine(weeks)).toEqual({ kind: 'allWithheld' })
  })

  it('one currency withheld and the other not: the shown one keeps its value, the other none', () => {
    const weeks = activityWeeks(counts, [shownRow('2026-09-14', 'USD', '12500.123456'), withheldRow('2026-09-14', 'TRY')], 12, TODAY)
    expect(valueLine(weeks)).toEqual({
      kind: 'week',
      weekStart: '2026-09-14',
      executed: 7,
      values: [
        { currency: 'USD', faceValue: '12500.123456', withheld: false },
        { currency: 'TRY', faceValue: null, withheld: true },
      ],
    })
  })

  it('is the week before the current one, never the open week, even when only the open week has a value', () => {
    const weeks = activityWeeks(counts, [shownRow('2026-09-21', 'USD', '10'), shownRow('2026-09-07', 'USD', '10')], 12, TODAY)
    const line = valueLine(weeks)
    expect(line.kind).toBe('week')
    if (line.kind === 'week') {
      expect(line.weekStart).toBe('2026-09-14')
      expect(line.values).toEqual([]) // 14 Sep has no value row: said as "not available", not as $0.00
      expect(line.executed).toBe(7)
    }
  })

  it('a latest complete week that executed nothing carries count 0 and no cells', () => {
    const weeks = activityWeeks([{ weekStart: '2026-09-07', slicesExecuted: 3 }], [shownRow('2026-09-07', 'USD', '10')], 12, TODAY)
    expect(valueLine(weeks)).toEqual({ kind: 'week', weekStart: '2026-09-14', executed: 0, values: [] })
  })

  it('says nothing when the range holds no complete week', () => {
    expect(valueLine(activityWeeks(counts, [shownRow('2026-09-21', 'USD', '10')], 1, TODAY))).toEqual({ kind: 'none' })
  })
})

/* ── the components ──────────────────────────────────────────────────────────────────── */

const LABELS: ActivityValueLabels = {
  lastWeek: 'Latest full week',
  withheldIn: { USD: 'USD withheld', TRY: 'TRY withheld' },
  noneExecuted: 'no transfer executed',
  allWithheldShort: 'Values withheld: no week had enough sellers',
  allWithheld: 'No week in this range had enough sellers to show a value.',
  withheldWeek: "This week's value is withheld.",
  countWithheld: "This week's count is withheld.",
}
const render = (node: ReactNode) => renderToStaticMarkup(h('div', null, node))
/** Any money figure fmt-v0 could print for a ZERO: the thing a withheld value must never be. */
const ZERO_MONEY = /\$0\.00|TRY 0\.00/

describe('<ActivityValue> — the one line under the compact chart', () => {
  it('all withheld: the short sentence, the full one in title, and no money at all', () => {
    const html = render(h(ActivityValue, { line: { kind: 'allWithheld' }, labels: LABELS }))
    expect(html).toContain('data-activity-value="allWithheld"')
    expect(html).toContain(LABELS.allWithheldShort)
    expect(html).toContain(`title="${LABELS.allWithheld}"`)
    expect(html).not.toMatch(/\$|TRY \d/)
    expect(html).not.toMatch(ZERO_MONEY)
  })

  it('one currency shown, one withheld: the <Money> and the withheld words, in currency order', () => {
    const html = render(
      h(ActivityValue, {
        line: { kind: 'week', weekStart: '2026-09-14', executed: 7, values: [{ currency: 'USD', faceValue: '12500.123456', withheld: false }, { currency: 'TRY', faceValue: null, withheld: true }] },
        labels: LABELS,
      }),
    )
    expect(html).toContain('data-activity-value="week"')
    expect(html).toContain('<time dateTime="2026-09-14"')
    expect(html).toContain('14 Sep 2026')
    expect(html).toContain('$12,500.12')
    expect(html.indexOf('$12,500.12')).toBeLessThan(html.indexOf('TRY withheld'))
    expect(html).not.toMatch(ZERO_MONEY)
    expect(html).toContain('title="Latest full week · 14 Sep 2026 · $12,500.12 · TRY withheld"')
  })

  it('a week withheld in every currency it traded: the withheld words, the week sentence in title', () => {
    const html = render(h(ActivityValue, { line: { kind: 'week', weekStart: '2026-09-14', executed: 7, values: [{ currency: 'USD', faceValue: null, withheld: true }] }, labels: LABELS }))
    expect(html).toContain('data-activity-value="withheld"')
    expect(html).toContain('USD withheld')
    expect(html).toContain(`title="${LABELS.withheldWeek.replace("'", '&#x27;')}"`)
    expect(html).not.toMatch(ZERO_MONEY)
  })

  it('a week that executed nothing says so in words; one that executed without a value row prints the em dash', () => {
    const none = render(h(ActivityValue, { line: { kind: 'week', weekStart: '2026-09-14', executed: 0, values: [] }, labels: LABELS }))
    expect(none).toContain('no transfer executed')
    expect(none).not.toMatch(ZERO_MONEY)
    const missing = render(h(ActivityValue, { line: { kind: 'week', weekStart: '2026-09-14', executed: 4, values: [] }, labels: LABELS }))
    expect(missing).toContain('—')
    expect(missing).not.toContain('no transfer executed')
    expect(missing).not.toMatch(ZERO_MONEY)
  })

  it('a week whose count is withheld and has no value cell: the em dash, the reason in title — never "null", never a zero', () => {
    const html = render(h(ActivityValue, { line: { kind: 'week', weekStart: '2026-09-14', executed: null, values: [] }, labels: LABELS }))
    expect(html).toContain('data-activity-value="countWithheld"')
    expect(html).toContain('—')
    expect(html).toContain(`title="${LABELS.countWithheld.replace("'", '&#x27;')}"`)
    expect(html).not.toContain('null')
    expect(html).not.toContain('no transfer executed')
    expect(html).not.toMatch(ZERO_MONEY)
  })

  it('renders nothing when there is nothing to say', () => {
    expect(render(h(ActivityValue, { line: { kind: 'none' }, labels: LABELS }))).toBe('<div></div>')
  })
})

describe('<ActivityChart> — 21st.dev #29474 in the house wrapper', () => {
  const weeks: ActivityWeek[] = activityWeeks(
    [{ weekStart: '2026-09-07', slicesExecuted: 3 }, { weekStart: '2026-09-14', slicesExecuted: 1 }, { weekStart: '2026-09-21', slicesExecuted: 1 }],
    [withheldRow('2026-09-14', 'USD')],
    12,
    TODAY,
  )
  const html = renderToStaticMarkup(
    h(ActivityChart, {
      weeks: weeks.map((w) => w.weekStart),
      dayLabels: weeks.map((w) => `Week of ${w.weekStart}`),
      tickLabels: weeks.map((w) => `t${w.weekStart}`),
      values: weeks.map((w) => w.executed),
      display: weeks.map((w) => h('span', { 'data-display': w.weekStart }, w.executed === null ? '—' : count(w.executed))),
      color: 'var(--identity-azure_ptu)',
      label: 'Executed transfers',
      ariaLabel: 'Executed transfers per week, azure_foundry',
      regionLabel: 'Weekly activity',
      note: 'A week’s value is shown only when…',
      partialLast: true,
      partialNote: 'week in progress',
    }),
  )

  it('carries .catalog and points every --vz-* tone at a neutral theme token (dark mode follows the theme)', () => {
    expect(html).toMatch(/^<div data-activity-chart="" class="catalog min-w-0"/)
    for (const [prop, token] of [
      ['--vz-ink', '--foreground'],
      ['--vz-text2', '--foreground'],
      ['--vz-text3', '--muted-foreground'],
      ['--vz-muted', '--muted-foreground'],
      ['--vz-grid', '--border'],
      ['--vz-axis', '--input'],
      ['--vz-track', '--muted'],
    ]) expect(html).toContain(`${prop}:var(${token})`)
  })

  it('pans inside a focusable, named region rather than scrolling the document sideways', () => {
    expect(html).toContain('role="region" tabindex="0" aria-label="Weekly activity" class="overflow-x-auto"')
  })

  it('paints the identity hue on the data marks only — bar fills and the legend dot, never a stroke or text', () => {
    expect(html).toMatch(/<rect[^>]*fill="var\(--identity-azure_ptu\)"/)
    expect(html).toContain('background-color:var(--identity-azure_ptu)')
    expect(html).not.toMatch(/stroke="var\(--identity-/)
    expect(html).not.toMatch(/(?:^|[;"\s])color:var\(--identity-/)
    expect(html).not.toMatch(/border[^;"]*var\(--identity-/)
  })

  it('draws the pre-formatted labels: the accessible name, the y ticks through count(), the x ticks, the legend', () => {
    expect(html).toContain('aria-label="Executed transfers per week, azure_foundry"')
    // The busiest week is 3 → a step of 1: every tick is an integer, printed by fmt-v0.
    for (const t of ['1', '2', '3', '4']) expect(html).toMatch(new RegExp(`fill="var\\(--vz-muted,#8A8A8A\\)">${t}</text>`))
    expect(html).toContain('>t2026-07-06</text>')
    // The legend holds the last (open) week, hatched, with its partial note and its display node.
    expect(html).toContain('Week of 2026-09-21')
    expect(html).toContain('· week in progress')
    expect(html).toContain('data-display="2026-09-21"')
    expect(html).toContain('A week’s value is shown only when…')
  })

  it('draws a withheld (null) week as a gap: no bar in its place, and its legend value is the display node', () => {
    const gap = activityWeeks([{ weekStart: '2026-09-07', slicesExecuted: 3 }, { weekStart: '2026-09-14', slicesExecuted: null }], [], 12, TODAY)
    const out = renderToStaticMarkup(
      h(ActivityChart, {
        weeks: gap.map((w) => w.weekStart),
        dayLabels: gap.map((w) => w.weekStart),
        tickLabels: gap.map(() => ''),
        values: gap.map((w) => w.executed),
        display: gap.map((w) => (w.executed === null ? h('span', { 'data-count-withheld': '' }, 'Withheld') : h('span', null, count(w.executed)))),
        color: 'var(--identity-azure_ptu)',
        label: 'Executed transfers',
        ariaLabel: 'a',
        regionLabel: 'r',
        note: '',
        partialLast: false,
        partialNote: '',
      }),
    )
    // One bar only — the week of 7 Sep; the withheld week draws nothing and prints no count.
    expect(out.match(/<rect[^>]*fill="var\(--identity-azure_ptu\)"/g)).toHaveLength(1)
    expect(out).not.toContain('null')
  })

  it('leaves a fractional tick unlabelled rather than printing a fraction of a transfer', () => {
    const one = renderToStaticMarkup(
      h(ActivityChart, {
        weeks: weeks.map((w) => w.weekStart),
        dayLabels: weeks.map((w) => w.weekStart),
        tickLabels: weeks.map(() => ''),
        values: weeks.map((w, k) => (k === 3 ? 1 : 0)),
        display: weeks.map(() => null),
        color: 'var(--identity-azure_ptu)',
        label: 'Executed transfers',
        ariaLabel: 'a',
        regionLabel: 'r',
        note: '',
        partialLast: false,
        partialNote: '',
      }),
    )
    const ticks = [...one.matchAll(/fill="var\(--vz-muted,#8A8A8A\)">([^<]*)<\/text>/g)].map((m) => m[1])
    expect(ticks.filter((t) => t !== '')).toEqual(['1'])
    expect(ticks.some((t) => /[.,]\d/.test(t))).toBe(false)
  })
})
