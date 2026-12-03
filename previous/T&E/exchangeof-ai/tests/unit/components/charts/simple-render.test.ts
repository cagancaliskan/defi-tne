/* The Simple chart rendered to static markup — what a server render (and a reader with JavaScript
   off) gets, pinned against the markup contract of charts spec §3.2 and the house rules:

     · the plot is `svg[role="img"]` named by its summary, a ring on the latest day, amber only on
       index segments and marks;
     · the slider: `role="slider"`, min/max/now at rest on the latest day, and a value text that
       says the same date, value and kind as the table's newest row (e2e test 3's invariant);
     · exactly one DISPLAY figure (the headline), amber exactly when the day is an index day;
     · the ranges are links carrying the view, the current one a fill with `aria-current`;
     · the legend only with both kinds; the assessments-only sentence and the assessment note;
     · line 4 only when the list rate holds;
     · no bare digit, no underline class, no hand-written amber, identical numbers in EN and TR;
     · the thin state: the days as a list and one sentence, no slider and no ranges.
   `createElement`, not JSX: vitest collects *.test.ts. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_VIEW } from '@/lib/charts/url'
import type { ChartPayload, FixingPoint } from '@/lib/charts/types'
import { every } from '../../charts/fixtures'
import { storyListRate, storyPayload, TODAY } from '../../charts/story'
import { bareDigits, figureStrings, words } from './simple-fixtures'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
  useLinkStatus: () => ({ pending: false }),
}))

const { SimpleChart } = await import('@/components/charts/simple/simple-chart')
const { ChartThin } = await import('@/components/charts/simple/chart-thin')
const { HeadlineBlock } = await import('@/components/charts/simple/headline')
const { simpleModel } = await import('@/components/charts/simple/model')

const METHOD = '/en/method'
const render = (over: Partial<Parameters<typeof SimpleChart>[0]> = {}, locale: 'en' | 'tr' = 'en') =>
  renderToStaticMarkup(h(SimpleChart, { payload: storyPayload(), view: DEFAULT_VIEW, today: TODAY, hrefBase: '/series/AZ-PTU-WEU', methodHref: METHOD, words: words(locale), ...over }))

const count = (html: string, re: RegExp) => [...html.matchAll(re)].length
const attr = (html: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(html)?.[1]

describe('Simple · the picture', () => {
  const html = render()

  it('is an svg[role=img] named by its summary, with a ring on the latest day', () => {
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Azure provisioned throughput · West Europe, 3M: from \$107\.47\/PTU-mo to \$102\.59\/PTU-mo\."/)
    expect(count(html, /data-last-point/g)).toBe(1)
  })

  it('draws index days amber and assessment days grey and dashed, and nothing else in amber', () => {
    expect(html).toMatch(/<path[^>]*data-kind="index"[^>]*stroke="var\(--signal\)"/)
    expect(html).toMatch(/<path[^>]*data-kind="assessment"[^>]*stroke="var\(--muted-foreground\)"[^>]*stroke-dasharray="4 3"/)
    const amber = [...html.matchAll(/<path[^>]*stroke="var\(--signal\)"[^>]*>/g)].map((m) => m[0])
    expect(amber.every((p) => p.includes('data-kind="index"'))).toBe(true)
  })

  it('draws the price labels right of the plot and the date ticks under it, words hidden from assistive tech', () => {
    expect(html).toMatch(/data-chart-ticks="y"/)
    expect(count(html, /data-chart-ticks="x"/g)).toBe(2) // wide and phone rows
    expect(html).toMatch(/aria-hidden="true" data-chart-ticks="y"/)
  })
})

describe('Simple · the slider', () => {
  const html = render()
  const slider = /<div role="slider"[^>]*>/.exec(html)?.[0] ?? ''

  it('is a focusable slider at rest on the latest day', () => {
    expect(slider).toContain('tabindex="0"')
    expect(attr(slider, 'aria-label')).toBe('Published days')
    expect(attr(slider, 'aria-valuemin')).toBe('0')
    expect(attr(slider, 'aria-valuemax')).toBe('66')
    expect(attr(slider, 'aria-valuenow')).toBe('66')
    expect(attr(slider, 'aria-valuetext')).toBe('23 Sep 2026, $102.59/PTU-mo, Index')
    expect(slider).toContain('touch-action:pan-y')
  })

  it('says what the table’s newest row says', () => {
    const firstRow = /<tbody[^>]*>\s*<tr[^>]*>([\s\S]*?)<\/tr>/.exec(html)?.[1] ?? ''
    expect(firstRow).toContain('23 Sep 2026')
    expect(firstRow).toContain('$102.59/PTU-mo')
    expect(firstRow).toContain('Index')
  })

  it('draws no hairline at rest (the server knows no pointer)', () => {
    expect(html).not.toContain('data-scrub-rule')
  })
})

describe('Simple · the headline', () => {
  const html = render()

  it('has exactly one display figure, amber on an index day', () => {
    expect(count(html, /class="kpi"/g)).toBe(1)
    const head = /<div data-figure="series:chart:headline"[^>]*>/.exec(html)?.[0] ?? ''
    expect(attr(head, 'data-source-kind')).toBe('transacted')
    expect(html).toMatch(/data-figure="series:chart:headline"[\s\S]*?data-tone="signal"/)
  })

  it('shows the change since the range’s first day as a solid badge with its direction', () => {
    expect(html).toMatch(/data-delta=""/)
    expect(html).toMatch(/data-direction="down"/)
    expect(html).toContain('since <time dateTime="2026-06-23"')
  })

  it('names the day and its kind, and the sample', () => {
    expect(html).toMatch(/data-chart-day[^>]*><time dateTime="2026-09-23"[^>]*>23 Sep 2026<\/time>/)
    expect(html).toMatch(/data-sample-line[^>]*>Based on \d+ transactions from \d+ counterparties\./)
  })

  it('reserves no list-rate line without a list rate, and draws it when it holds', () => {
    expect(html).not.toContain('data-list-rate')
    const withList = render({ listRate: storyListRate() })
    expect(withList).toMatch(/data-list-rate/)
    expect(withList).toContain('below the list rate')
    const fig = /<div data-figure="series:chart:vsList"[^>]*>/.exec(withList)?.[0] ?? ''
    expect(attr(fig, 'data-source-kind')).toBe('derived')
    expect(withList).toMatch(/data-figure="series:chart:vsList"[\s\S]*?data-tone="accent"/)
  })

  it('on the range’s first day the badge slot is empty (no change from itself)', () => {
    const m = simpleModel({ payload: storyPayload(), view: { range: null }, today: TODAY, words: words() })
    const first = renderToStaticMarkup(h(HeadlineBlock, { p: m.points[0]!, since: m.base, words: { ...words(), figure: words().figure }, methodHref: METHOD }))
    expect(first).not.toContain('data-delta')
    expect(first).toMatch(/data-chart-change/)
  })
})

describe('Simple · the day line', () => {
  const m = simpleModel({ payload: storyPayload(), view: { range: null }, today: TODAY, words: words() })
  const day = (t: string, twoKinds = false) => renderToStaticMarkup(h(HeadlineBlock, { p: m.points.find((p) => p.t === t)!, since: m.base, words: words(), methodHref: METHOD, twoKinds }))

  it('says "revised" on a restated day, and only there', () => {
    expect(day('2026-08-12')).toMatch(/data-chart-day[\s\S]*?<span class="text-muted-foreground">revised<\/span>/)
    expect(day('2026-08-11')).not.toContain('>revised<')
  })

  it('reserves the kind word’s second line on a phone only when the range holds assessment days', () => {
    expect(day('2026-09-23', true)).toMatch(/data-chart-day="true" class="[^"]*min-h-10 md:min-h-5/)
    expect(day('2026-09-23', false)).not.toMatch(/min-h-10/)
    expect(render()).toMatch(/data-chart-day="true" class="[^"]*min-h-10/) // the story's 3M holds July's assessments
  })
})

describe('Simple · ranges, legend, fold', () => {
  const html = render()

  it('ranges are links that keep the view; the current one is marked, not underlined', () => {
    const nav = /<nav[^>]*data-chart-ranges[\s\S]*?<\/nav>/.exec(html)?.[0] ?? ''
    const links = [...nav.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1])
    expect(links).toEqual(['/series/AZ-PTU-WEU?range=3m', '/series/AZ-PTU-WEU?range=1y', '/series/AZ-PTU-WEU?range=all'])
    expect(html).toMatch(/<a href="\/series\/AZ-PTU-WEU\?range=3m"[^>]*aria-current="true"/)
    expect(html).toMatch(/<nav aria-label="Range" data-chart-ranges/)
  })

  it('keeps a Technical view in the range links (what survives a mode switch lives in the URL)', () => {
    const tech = render({ view: { ...DEFAULT_VIEW, chart: 'simple', interval: 'week', type: 'candles' } })
    expect(tech).toContain('href="/series/AZ-PTU-WEU?chart=simple&amp;range=1y&amp;iv=w&amp;type=candles"')
  })

  it('the legend appears with both kinds, as dots, never lines', () => {
    expect(html).toMatch(/data-chart-legend/)
    expect(html).toContain('data-swatch="index"')
    expect(html).toContain('data-swatch="assessment"')
    expect(html).toContain('Assessment (trade thresholds not met)')
  })

  it('the table is a closed fold named for what it holds, with column provenance', () => {
    expect(html).toMatch(/<details data-fold="chart-table"/)
    expect(html).toMatch(/<summary[^>]*>Every published day/)
    expect(html).toContain('data-column-provenance')
    expect(count(html, /data-figure-cell=/g)).toBe(67)
  })

  it('writes no assessment note when the latest day is an index day', () => {
    expect(html).not.toContain('data-assessment-note')
  })
})

describe('Simple · states', () => {
  it('assessments only: a grey line, no legend, one sentence, the note, a plain headline', () => {
    const p: ChartPayload<FixingPoint> = { ...storyPayload(), points: storyPayload().points.map((d) => ({ ...d, flagged: true })) }
    const html = render({ payload: p })
    expect(html).not.toMatch(/stroke="var\(--signal\)"/)
    expect(html).toContain('data-chart-legend="assessments-only"')
    expect(html).not.toContain('data-swatch')
    expect(html).toContain('data-assessment-note')
    const head = /<div data-figure="series:chart:headline"[^>]*>/.exec(html)?.[0] ?? ''
    expect(attr(head, 'data-source-kind')).toBe('assessment')
    expect(html).not.toMatch(/data-figure="series:chart:headline"[\s\S]{0,400}data-tone="signal"/)
  })

  it('over 18 months the fold says it holds one day a week', () => {
    const p: ChartPayload<FixingPoint> = { ...storyPayload(), points: every(TODAY, 120, 7), events: [] }
    const html = render({ payload: p, view: { ...DEFAULT_VIEW, range: 'all' } })
    expect(html).toMatch(/<summary[^>]*>Last published day of each week/)
    expect(html).toContain('data-sampled=""')
  })

  it('a truncated history says so under the table, on the range that reaches it', () => {
    expect(render({ payload: { ...storyPayload(), truncated: true }, view: { ...DEFAULT_VIEW, range: 'all' } })).toContain('Earlier days are available through the licensed history feed.')
    expect(render({ payload: { ...storyPayload(), truncated: true } })).not.toContain('licensed history feed')
  })
})

describe('Simple · the number contract', () => {
  it('has no bare digit, no underline, no hand-written amber, no blur', () => {
    for (const html of [render(), render({ listRate: storyListRate() }, 'tr')]) {
      expect(bareDigits(html)).toEqual([])
      expect(html).not.toMatch(/\bunderline\b/)
      expect(html).not.toMatch(/\btext-signal\b/)
      expect(html).not.toMatch(/backdrop-blur/)
    }
  })

  it('prints identical numbers in EN and TR', () => {
    const en = figureStrings(render({ listRate: storyListRate() }, 'en'))
    const tr = figureStrings(render({ listRate: storyListRate() }, 'tr'))
    expect(en.length).toBeGreaterThan(60)
    expect(tr).toEqual(en)
  })

  it('the slider value text is fmt-v0’s in both locales', () => {
    const v = (html: string) => attr(/<div role="slider"[^>]*>/.exec(html)?.[0] ?? '', 'aria-valuetext')
    expect(v(render({}, 'tr'))).toMatch(/^23 Sep 2026, \$102\.59\/PTU-mo, /)
  })
})

describe('Thin: fewer than six published days', () => {
  const p: ChartPayload<FixingPoint> = { ...storyPayload(), points: storyPayload().points.slice(-3) }
  const html = renderToStaticMarkup(h(ChartThin, { payload: p, words: words(), methodHref: METHOD }))

  it('lists the days newest first, each a figure, and says when a chart starts', () => {
    expect([...html.matchAll(/<li data-chart-day[^>]*><time dateTime="([^"]+)"/g)].map((m) => m[1])).toEqual(['2026-09-23', '2026-09-22', '2026-09-21'])
    expect(count(html, /data-figure="series:chart:thin:/g)).toBe(3)
    expect(html).toContain('A chart starts at 6 published days. This series has 3 so far.')
  })

  it('draws no slider, no ranges and no plot', () => {
    expect(html).not.toContain('role="slider"')
    expect(html).not.toContain('data-chart-ranges')
    expect(html).not.toContain('role="img"')
    expect(bareDigits(html)).toEqual([])
  })
})
