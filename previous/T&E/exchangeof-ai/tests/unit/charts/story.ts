/* The Technical chart's local fixture STORY — the payload a rendering test draws, and nothing a
   reader ever sees (CLAUDE.md rule 2: a fixture lives in tests only, never as demo data in app
   code). It is the shape of what lane A's readers return: published days only (an unpublished day
   is absent), each with n > 0, a methodology change, a revision, and a run of assessment days, so
   every branch of the legend, the data window and the panels has something to show.

   The values are a deterministic walk, not market data: 100 + a triangle wave in hundredths,
   written as decimal strings the way the column stores them. Not a *.test.ts file. */
import { addCalendarDays, weekdayOf, epochDayOf } from '@/domain/clock/civil'
import type { TechnicalProps } from '@/components/charts/technical/props'
import type { ChartPayload, CountPoint, FixingPoint, StepPoint } from '@/lib/charts/types'
import { DEFAULT_VIEW } from '@/lib/charts/url'

export const TODAY = '2026-09-23'

/** Weekdays from `from` to `to`, a published day on each (weekends absent, as a gap). */
function weekdays(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addCalendarDays(d, 1)) {
    const wd = weekdayOf(epochDayOf(d))
    if (wd !== 0 && wd !== 6) out.push(d)
  }
  return out
}

/** A value on day i: a triangle wave around 100.00, two decimals, as a string. */
function value(i: number): string {
  const tri = Math.abs((i % 40) - 20) // 0…20
  const cents = 10000 + tri * 37 + (i % 7) * 11 // 100.00 … ~107.9
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}

export function storyPoints(): FixingPoint[] {
  return weekdays('2026-03-02', TODAY).map((t, i) => ({
    t,
    v: value(i),
    n: 5 + (i % 9),
    cp: 3 + (i % 4),
    pairs: 3 + (i % 3),
    // A run of assessment days (thresholds not met) in July.
    flagged: t >= '2026-07-06' && t <= '2026-07-17',
    publishedAt: `${t}T16:00:00.000Z`,
    revisedAt: t === '2026-08-12' ? '2026-08-13T09:30:00.000Z' : null,
    mv: t < '2026-06-01' ? 'ref-v0.1' : 'ref-v0.2',
  }))
}

export function storyPayload(): ChartPayload<FixingPoint> {
  return {
    id: 'index.fixing',
    code: 'AZ-PTU-WEU',
    name: 'Azure provisioned throughput · West Europe',
    instrument: 'azure_ptu',
    region: 'westeurope',
    provider: 'azure_foundry',
    audience: 'licensee',
    unit: '$/PTU-mo',
    decimals: 2,
    currency: 'USD',
    method: '#ref-v0',
    windowDaysByVersion: { 'ref-v0.1': 30, 'ref-v0.2': 30 },
    observedAt: `${TODAY}T16:00:00.000Z`,
    grain: 'day',
    points: storyPoints(),
    events: [
      { t: '2026-06-01', kind: 'methodology_change', version: 'ref-v0.2' },
      { t: '2026-08-12', kind: 'revision', reason: 'A late print was restated' },
    ],
    spans: [],
    truncated: false,
  }
}

export function storyListRate(): ChartPayload<StepPoint> {
  return {
    ...storyPayload(),
    id: 'ref.list_rate',
    audience: 'tenant',
    method: '#corridor',
    grain: 'step',
    points: [{ from: '2026-01-01', to: null, v: '110.00', kind: 'posted', basis: 'list', at: '2026-01-01T00:00:00.000Z' }],
    events: [],
  }
}

/** A second walk for a compared series: its own days (it skips some the primary published, and
 *  publishes a few the primary did not — a Saturday now and then), so the union axis and "No
 *  publication on this day" have something to show. `unit` decides whether Spread is possible. */
export function storyCompare(code: 'AZ-PTU-SEC' | 'OA-GC-USE' | 'VX-GSU-EUW'): ChartPayload<FixingPoint> {
  const spec = {
    'AZ-PTU-SEC': { name: 'Azure provisioned throughput · Sweden Central', instrument: 'azure_ptu', unit: '$/PTU-mo', scale: 1, offset: 3 },
    'OA-GC-USE': { name: 'OpenAI committed · US East', instrument: 'openai_gc', unit: '$/M dTok', scale: 0.02, offset: 0 },
    'VX-GSU-EUW': { name: 'Vertex provisioned throughput · Europe West', instrument: 'vertex_gsu', unit: '$/GSU-mo', scale: 1, offset: -6 },
  } as const
  const c = spec[code]
  const days: string[] = []
  for (let d = '2026-03-02'; d <= TODAY; d = addCalendarDays(d, 1)) {
    const wd = weekdayOf(epochDayOf(d))
    const i = days.length
    // Weekdays except every 9th; every third Saturday.
    if ((wd !== 0 && wd !== 6 && i % 9 !== 4) || (wd === 6 && epochDayOf(d) % 3 === 0)) days.push(d)
  }
  const points = days.map((t, i): FixingPoint => {
    const cents = Math.round((10000 + Math.abs((i % 34) - 17) * 41 + (i % 5) * 13) * c.scale) + Math.round(c.offset * 100 * c.scale)
    const v = `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
    return { t, v, n: 4 + (i % 7), cp: 3 + (i % 3), pairs: 3, flagged: i % 23 === 7, publishedAt: `${t}T16:00:00.000Z`, revisedAt: null, mv: 'ref-v0.2' }
  })
  return { ...storyPayload(), code, name: c.name, instrument: c.instrument, unit: c.unit, events: [], points }
}

/** All <provider> transfers per week: one count per ISO week (a missing week is 0, as fillWeeks
 *  makes it), the week holding today open. */
export function storyActivity(): ChartPayload<CountPoint> {
  const points: CountPoint[] = []
  for (let w = '2026-03-02', i = 0; w <= TODAY; w = addCalendarDays(w, 7), i++) points.push({ t: w, c: i % 6 === 3 ? 0 : 3 + ((i * 7) % 11), open: addCalendarDays(w, 7) > TODAY })
  return { ...storyPayload(), id: 'market.activity.count', audience: 'market', method: '#market-activity-v0', grain: 'week', points, events: [] }
}

export const STORY_LABELS: TechnicalProps['labels'] = {
  n: 'n = {n}',
  pairs: '{pairs} pairs',
  complete: '{value} complete',
  method: 'method',
  draft: 'DRAFT',
  suppressed: 'SUPPRESSED',
  founderInput: 'Not final',
  usdRef: 'USD ref. {value}',
  provenance: 'Provenance',
  basedOn: 'Based on {n} transactions from {m} counterparties.',
  nTransactions: '{n} transactions',
}

export function storyProps(over: Partial<TechnicalProps> = {}): TechnicalProps {
  const primary = storyPayload()
  const last = primary.points[primary.points.length - 1]!
  return {
    primary,
    compare: [],
    comparable: [
      { code: 'AZ-PTU-WEU', name: primary.name, instrument: 'azure_ptu', provider: primary.provider, unit: '$/PTU-mo', currency: 'USD', last, prev: primary.points[primary.points.length - 2]! },
      { code: 'OA-GC-USE', name: 'OpenAI committed · US East', instrument: 'openai_gc', provider: primary.provider, unit: '$/M dTok', currency: 'USD', last: { ...last, v: '2.19' }, prev: { ...last, v: '2.25' } },
      { code: 'AZ-PTU-SEC', name: 'Azure provisioned throughput · Sweden Central', instrument: 'azure_ptu', provider: primary.provider, unit: '$/PTU-mo', currency: 'USD', last: { ...last, v: '121.10' }, prev: { ...last, v: '120.40' } },
      { code: 'VX-GSU-EUW', name: 'Vertex provisioned throughput · Europe West', instrument: 'vertex_gsu', provider: primary.provider, unit: '$/GSU-mo', currency: 'USD', last: { ...last, v: '96.20' }, prev: { ...last, v: '96.90' } },
    ],
    listRate: storyListRate(),
    view: { ...DEFAULT_VIEW, chart: 'technical' },
    today: TODAY,
    locale: 'en',
    capabilities: { technical: true, snapshot: true, stamp: { licensedTo: 'Lakeshore' }, viewerKey: '0123456789abcdef', band: false },
    labels: STORY_LABELS,
    methodHref: '/en/method',
    hrefBase: '/series/AZ-PTU-WEU',
    ...over,
  }
}
