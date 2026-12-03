/* NUMBER BOXES AND CHARTS, HELD (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §6.3, plan §2 rule 8,
   §7 "Goes", §10 "Number boxes (in code) 369 → ≤ 5").

     1. NUMBER BOXES IN CODE ≤ 5. Every JSX call site of `<StatTile` and `<StatStrip` in house code
        (app/**, components/** but the catalog, the printed report, the dev pages and the component
        itself). A strip counts its `items` length where that is a literal, and 4 where it is not;
        a tile inside a strip is the strip's. The examiner pages count toward the 5.
     2. CHARTS ONLY WHERE RULE 8 ALLOWS. A file that renders `<SeriesChart`, `<StackedBars`,
        `<AreaChart`, `<LineChart`, `<Band`, `<ActivityChart` (a chart of ours — a lucide
        icon of the same name is not one) or a literal `data-chart=` is in CHART_FILES, with why.
        The chart library itself (components/charts/**, and the activity chart's own file) is where
        charts are defined, not a place one is drawn. A stale row fails.
     3. NO TIMELINE CHART AND NO KANBAN (plan §7): nothing in app/** (the dev gallery aside)
        imports components/app/timeline or components/app/kanban, by path or through the barrel.

   Comments are blanked before scanning, so a rule quoted in prose is not a hit. */
import { describe, expect, it } from 'vitest'

import { CHART_ROUTES, SPEND_CHART } from '@/e2e/budgets'
import { read, repoFiles } from '../helpers/perimeter'

/* Plan rule 8 and Q1 (Stop 2): no chart on Spend — `SPEND_CHART` in e2e/budgets.ts. When the
   founder says yes, it flips with a CHART_FILES row for the Spend page, in the same change. */

const BOX_MAX = 5

/** Source with comments blanked to spaces — lines kept. */
function code(file: string): string {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])(\/\/.*)$/gm, (_m, a: string, b: string) => a + ' '.repeat(b.length))
}

const HOUSE = repoFiles(['app', 'components'], ['.ts', '.tsx']).filter(
  (f) => !f.startsWith('components/ui/') && !f.startsWith('components/report/') && !f.startsWith('app/[locale]/dev/') && !f.startsWith('app/r/'),
)

/** Rule 1 — the boxes one file draws. */
export function boxesIn(src: string): number {
  let n = 0
  const strips: [number, number][] = []
  for (const m of src.matchAll(/<StatStrip\b([^>]*)>/g)) {
    const items = /\bitems=\{\s*\[([^\]]*)\]/.exec(m[1]!)
    n += items ? items[1]!.split(',').filter((x) => x.trim()).length : 4
    const close = src.indexOf('</StatStrip>', m.index)
    strips.push([m.index!, close === -1 ? m.index! : close])
  }
  for (const m of src.matchAll(/<StatTile\b/g)) if (!strips.some(([a, b]) => m.index! > a && m.index! < b)) n++
  return n
}

/** The rule-8 places (plan §2 rule 8; BUILD-SPEC-W3-7 §6 "Charts"), each file with why. */
export const CHART_FILES: readonly { file: string; route: string; why: string }[] = [
  { file: 'components/register/commitments-chart.tsx', route: 'register.commitments', why: 'Commitments: the monthly bars of what ends (Q3), drawn by the Commitments page' },
  { file: 'app/[locale]/(customer)/register/commitments/[id]/page.tsx', route: 'register.commitment', why: 'a commitment: the usage chart, Simple only (V7)' },
  { file: 'app/[locale]/series/[id]/page.tsx', route: 'series', why: '/series/[id]: the published series' },
  { file: 'app/[locale]/(customer)/market/_sheets/activity.tsx', route: 'market.root#sheet:activity', why: 'the Market activity sheet: the weekly activity chart at full size' },
  { file: 'app/[locale]/(index)/index/series/[id]/page.tsx', route: 'index.series', why: 'the index series page, which stays a page to host the chart workspace (V25, V32)' },
  { file: 'components/landing/index-chart.tsx', route: 'home', why: 'the landing\'s first screen (part 1d, 16 Oct 2026; the founder: "the graph … should be fitting the width of the screen"): the price index of the frozen sample as a full-bleed price chart a candlestick chart of the sample index, one canvas, the landing\'s one chart (the LED matrix it replaced lagged the first scroll)' },
]

/** Where charts are defined, not drawn. */
const LIBRARY = (f: string) => f.startsWith('components/charts/') || f === 'components/app/activity-chart.tsx'

const CHART_TAGS = ['SeriesChart', 'StackedBars', 'AreaChart', 'LineChart', 'Band', 'ActivityChart'] as const

/** Rule 2 — does this source draw a chart? A tag imported from lucide-react is an icon. */
export function drawsChart(src: string): boolean {
  if (/\bdata-chart=/.test(src)) return true
  const lucide = new Set(
    [...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim().split(/\s+as\s+/).pop()!)),
  )
  return CHART_TAGS.some((t) => !lucide.has(t) && new RegExp(`<${t}\\b`).test(src))
}

describe('number boxes and charts (plan rule 8, §10)', () => {
  it('number boxes in code: at most five', () => {
    const per = HOUSE.map((f) => [f, boxesIn(code(f))] as const).filter(([, n]) => n > 0)
    const total = per.reduce((a, [, n]) => a + n, 0)
    expect(total, per.map(([f, n]) => `${f}: ${n}`).join('\n')).toBeLessThanOrEqual(BOX_MAX)
  })

  it('charts are drawn only in the rule-8 places', () => {
    const allowed = new Set(CHART_FILES.map((c) => c.file))
    const outside = HOUSE.filter((f) => !LIBRARY(f) && !allowed.has(f) && drawsChart(code(f)))
    expect(outside).toEqual([])
  })

  it('every CHART_FILES row still draws a chart, and says why (no stale row)', () => {
    for (const c of CHART_FILES) {
      expect(HOUSE, c.file).toContain(c.file)
      expect(drawsChart(code(c.file)), `${c.file}: no chart any more — delete the row`).toBe(true)
      expect(c.why.length).toBeGreaterThan(0)
    }
    expect(CHART_FILES.some((c) => c.file.includes('/register/spend/')), 'a Spend row exists only when SPEND_CHART').toBe(SPEND_CHART)
  })

  it('the chart files are the places e2e/budgets.ts CHART_ROUTES measures, one for one', () => {
    expect(new Set(CHART_FILES.map((c) => c.route))).toEqual(new Set(CHART_ROUTES))
  })

  it('no Timeline chart and no Kanban in the product (plan §7 "Goes")', () => {
    const hits = repoFiles(['app'], ['.ts', '.tsx'])
      .filter((f) => !f.startsWith('app/[locale]/dev/'))
      .filter((f) => {
        const src = code(f)
        return /from\s+['"]@\/components\/app\/(timeline|kanban)['"]/.test(src) || /import\s*\{[^}]*\b(Timeline|StateRail|Kanban)\b[^}]*\}\s*from\s*['"]@\/components\/app['"]/.test(src)
      })
    expect(hits).toEqual([])
  })

  it('the scanners bite (negative controls)', () => {
    expect(boxesIn('<StatTile label="a" /><StatTile label="b" /><StatTile /><StatTile /><StatTile /><StatTile />')).toBe(6)
    expect(boxesIn('<StatStrip cols={4}>{xs.map((x) => <StatTile key={x} />)}</StatStrip>')).toBe(4)
    expect(boxesIn('<StatStrip items={[a, b]} />')).toBe(2)
    expect(drawsChart('return <LineChart series={s} />')).toBe(true)
    expect(drawsChart("import { LineChart } from 'lucide-react'\nconst icon = <LineChart />")).toBe(false)
    expect(drawsChart('<div data-chart="x" />')).toBe(true)
  })
})
