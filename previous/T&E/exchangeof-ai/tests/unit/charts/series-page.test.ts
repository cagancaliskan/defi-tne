/* /[locale]/series/[id] — the four states of charts spec §4.3, with every read stubbed.

     refused    chartFor refused → today's page: the headline Panel with its stamp and the two
                count rows, the lede, `public.never` plus EXACTLY ONE access line
                (`[data-chart-access]`, founder answer 1: never "history is licensed"), its link
                only when the reader can act, and NO other chart read (no list rate, no compare
                list, no activity) — a refused viewer costs one entitlement check;
     thin       fewer than six published days → today's Panel with the chart's list where the two
                count rows were, no mode link, `public.never` only;
     simple     ≥ 6 days → ONE Panel whose action is the mode link and whose body is the chart; no
                stamp action, no count rows, no page-level display figure, no lede; the mode link
                carries the reconciled view (a compared code the viewer may not compare is gone);
     technical  `?chart=technical` or the remembered cookie → `<Shell fit width="full">` with the
                chart alone (no PageHeader: the workspace's header row is the h1), the mix handed
                to Details, compared series and the activity pane read.
   And: a URL never widens the audience (a refused viewer asking for Technical gets today's page),
   a thin series is never Technical, and the not-found series reads no chart at all.

   The chart component itself is stubbed to a marker carrying the props the page decided; the
   components/charts tests cover what it draws. */
import { createElement as h, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChartCapabilities, ChartResult, ComparableSeries, FixingPoint } from '@/lib/charts/types'
import { renderServer } from '../components/account/render'
import { every } from './fixtures'

const s = vi.hoisted(() => ({
  cookie: null as string | null,
  viewer: { kind: 'public' } as Record<string, unknown>,
  chart: { ok: false, refused: 'customers_only' } as unknown,
  headline: null as unknown,
  reads: [] as string[],
  comparable: [] as unknown[],
}))

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, string>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ setRequestLocale: () => {}, getTranslations: async (ns: string) => t(ns) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => (name === 'te-chart' && s.cookie !== null ? { name, value: s.cookie } : undefined) }) }))
vi.mock('@/i18n/navigation', () => ({ Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children) }))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => null }))
vi.mock('@/lib/clock', () => ({ clock: () => ({ today: () => '2026-09-14', iso: () => '2026-09-14T09:00:00.000Z' }) }))
vi.mock('@/lib/queries/auth/shell', () => ({ authedShellData: async () => ({}) }))
vi.mock('@/components/app/shell', () => ({
  Shell: ({ children, fit, width }: { children?: ReactNode; fit?: boolean; width?: string }) => h('main', { 'data-fit': String(!!fit), 'data-width': width ?? 'measure' }, children),
}))
vi.mock('@/lib/queries/index/public', () => ({
  currentHeadline: async (key: string) => {
    s.reads.push(`headline:${key}`)
    return s.headline
  },
}))
vi.mock('@/lib/charts/entitlement', () => ({
  viewerOf: async () => s.viewer,
  // lib/charts/entitlement.ts `accessLine`, in shape (tests/unit/charts/entitlement.test.ts pins the real one).
  accessLine: (refused: string, v: { canVerify?: boolean }) =>
    ({
      customers_only: { key: 'access.customersOnly', link: null },
      verification_required: { key: 'access.verify', link: v.canVerify ? { key: 'access.verifyLink', href: '/onboarding/kyb' } : null },
      two_step_required: { key: 'access.twoStep', link: { key: 'access.twoStepLink', href: '/account/security' } },
      acting: { key: 'access.acting', link: null },
    })[refused] ?? null,
}))
vi.mock('@/lib/charts/for', () => ({
  chartFor: async (_v: unknown, req: { id: string; key: string }) => {
    s.reads.push(`chart:${req.id}`)
    if (req.id === 'index.fixing') return s.chart
    return { ok: false, refused: 'area' }
  },
  capabilitiesFor: (_v: unknown, chart: ChartResult<FixingPoint>): ChartCapabilities => ({
    technical: chart.ok && chart.payload.points.length >= 6,
    snapshot: false,
    stamp: null,
    viewerKey: null,
    band: false,
  }),
  comparableFor: async () => (s.reads.push('comparable'), s.comparable),
  compareFor: async (_v: unknown, codes: readonly string[]) => (s.reads.push(`compare:${codes.join(',')}`), []),
  activityFor: async () => (s.reads.push('activity'), { ok: false, refused: 'area' }),
}))
vi.mock('@/components/charts/series-chart', () => ({
  SeriesChart: (p: { mode: string; view: { compare: string[]; chart: string | null }; details?: ReactNode; surface: string }) =>
    h('section', { 'data-series-chart': p.mode, 'data-surface': p.surface, 'data-compare': p.view.compare.join(',') }, p.details ?? null),
}))
vi.mock('@/components/figure/figure', () => ({
  Figure: (p: { where: string; size?: string; o: { sourceKind: string } }) => h('span', { 'data-figure': p.where, 'data-size': p.size ?? 'inline', 'data-source-kind': p.o.sourceKind }),
}))
vi.mock('@/components/figure/figure-cell', () => ({ FigureCell: (p: { where: string }) => h('span', { 'data-figure-cell': p.where }) }))
// The real <Stamp>: it is pure (lib/fmt), and a stub here hid a page that handed a UTC instant
// to `mode="dateOnly"` — which throws, and in production is React #441 (Round 4 · Wave 2 fix D2).
vi.mock('@/components/figure/state-chip', () => ({ StateChip: (p: { code: string; gloss: string }) => h('span', { 'data-state-chip': '', 'data-code': p.code }, p.gloss) }))

const { default: SeriesPage } = await import('@/app/[locale]/series/[id]/page')

const CODE = 'TE.openai_gc.us-east.D2.6-12'
const OTHER = 'TE.neocloud_top.us-east.D2.0-3'

const HEADLINE = {
  id: 'series-b',
  code: CODE,
  displayName: 'OpenAI GC · US-East · D2 · 6-12 months',
  instrument: 'openai_gc',
  region: 'us-east',
  dataClass: 'D2',
  tenorBucket: '6-12',
  unit: 'per_unit',
  seriesState: 'published',
  suspendedAt: null,
  delistedAt: null,
  asOf: '2026-09-13',
  revisionNo: 0,
  value: '0.6253562500',
  currency: 'USD',
  nTx: 7,
  nPairs: 5,
  counterparties: 12,
  basisComposition: { print: '1' },
  flagged: false,
  flagReason: null,
  attribution: {},
  methodologyVersion: 'ref-v0',
  publishedAt: '2026-09-13T16:00:00.000Z',
  revisedAt: null,
}

function payload(points: FixingPoint[]) {
  return {
    ok: true,
    payload: {
      id: 'index.fixing', code: CODE, name: HEADLINE.displayName, instrument: 'openai_gc', region: 'us-east', provider: 'openai',
      audience: 'licensee', unit: 'per_unit', decimals: 4, currency: 'USD', method: '#ref-v0', windowDaysByVersion: {},
      observedAt: points[points.length - 1]!.publishedAt, grain: 'day', points, events: [], spans: [], truncated: false,
    },
  }
}

const COMPARABLE_OTHER: ComparableSeries = {
  code: OTHER, name: 'Neocloud', instrument: 'neocloud_top', provider: 'together', unit: 'per_unit', currency: 'USD',
  last: every('2026-09-13', 1, 1)[0]!, prev: null,
} as unknown as ComparableSeries

async function render(search: Record<string, string> = {}): Promise<string> {
  const el = await (SeriesPage as unknown as (p: unknown) => Promise<unknown>)({ params: Promise.resolve({ locale: 'en', id: CODE }), searchParams: Promise.resolve(search) })
  return renderServer(el as never)
}

beforeEach(() => {
  s.cookie = null
  s.viewer = { kind: 'public' }
  s.chart = { ok: false, refused: 'customers_only' }
  s.headline = HEADLINE
  s.reads = []
  s.comparable = []
})

describe('the series page: refused', () => {
  it('is today\'s page, and reads nothing past the entitlement', async () => {
    const html = await render()
    expect(html).toContain(`data-public-series="${CODE}"`)
    expect(html).not.toContain('data-series-chart')
    expect(html).not.toContain('data-chart-mode-link')
    expect(html).toContain('data-figure="public/series:value"')
    expect(html).toContain('data-size="display"')
    expect(html).toContain('data-published-at')
    // W4 (B1-R; w4-settings-front.md §6.6): the sentence carries both counts, so the two count
    // boxes and the kicker are not drawn.
    expect(html).not.toContain('data-figure-cell="public/series:nTx"')
    expect(html).not.toContain('index.public.key')
    expect(html).toContain('index.public.never')
    // One access line, never "history is licensed" (founder answer 1).
    expect(html.match(/data-chart-access=/g)).toHaveLength(1)
    expect(html).toContain('data-chart-access="customers_only"')
    expect(html).toContain('charts.access.customersOnly')
    expect(html).not.toContain('index.public.historyLicensed')
    expect(html).not.toContain('<a ') // nothing to act on: the signed-out header already carries "Sign in"
    // The title is the plain display name, the code under it in muted mono (plan rule 7).
    expect(html).toContain(`<h1>${HEADLINE.displayName}</h1>`)
    expect(html).toContain(`>${CODE}</code>`)
    // Round 4 · D6: the kind is the meta line's FIRST word, never a chip; the page draws no chip.
    expect(html).toContain('data-series-kind="index"')
    expect(html.indexOf('data-series-kind')).toBeLessThan(html.indexOf(`>${CODE}</code>`))
    expect(html).not.toContain('data-state-chip')
    expect(s.reads).toEqual([`headline:${CODE}`, 'chart:index.fixing'])
  })

  it('D6: a revised, suspended day says so in words — "Revised {date}" and the state — never a chip; the mix names each basis', async () => {
    s.headline = { ...HEADLINE, revisionNo: 1, revisedAt: '2026-09-14T10:00:00.000Z', seriesState: 'suspended', flagged: true, basisComposition: { venue_print: '0.6', desk_brokered: '0.4' } }
    const html = await render()
    expect(html).toContain('data-series-kind="assessment"')
    expect(html).toContain('index.public.assessmentGloss')
    expect(html).toContain('data-series-revised="1"')
    expect(html).toContain('index.public.revised')
    // The revision is an instant: its date is printed from the UTC stamp, never parsed as YYYY-MM-DD.
    expect(html).toMatch(/<time dateTime="2026-09-14T10:00:00\.000Z"[^>]*>14 Sep 2026<\/time>/)
    expect(html).toContain('data-series-state="suspended"')
    expect(html).toContain('index.public.state.suspended')
    expect(html).toContain('data-basis="venue_print"')
    expect(html).toContain('title="venue_print"')
    expect(html).not.toContain('data-state-chip')
    expect(html).not.toMatch(/>r1</)
  })

  it('a customer below T1 who may finish verification gets the one line and its link; one who may not, the line alone', async () => {
    s.viewer = { kind: 'tenant', canVerify: true }
    s.chart = { ok: false, refused: 'verification_required' }
    let html = await render()
    expect(html.match(/data-chart-access=/g)).toHaveLength(1)
    expect(html).toContain('data-chart-access="verification_required"')
    expect(html).toContain('charts.access.verify')
    expect(html).toContain('href="/onboarding/kyb"')
    expect(html).toContain('charts.access.verifyLink')
    s.viewer = { kind: 'tenant', canVerify: false }
    html = await render()
    expect(html).toContain('charts.access.verify')
    expect(html).not.toContain('charts.access.verifyLink')
  })

  it('a held verified customer is sent to their own two-step page; an impersonation is told why, with no link', async () => {
    s.viewer = { kind: 'held' }
    s.chart = { ok: false, refused: 'two_step_required' }
    let html = await render()
    expect(html).toContain('data-chart-access="two_step_required"')
    expect(html).toContain('href="/account/security"')
    s.viewer = { kind: 'acting' }
    s.chart = { ok: false, refused: 'acting' }
    html = await render()
    expect(html).toContain('data-chart-access="acting"')
    expect(html).toContain('charts.access.acting')
    expect(html).not.toContain('charts.access.twoStep')
  })

  it('a refusal with nothing to say (not_found) prints no access line', async () => {
    s.chart = { ok: false, refused: 'not_found' }
    const html = await render()
    expect(html).toContain('index.public.never')
    expect(html).not.toContain('data-chart-access')
  })

  it('a URL asking for Technical changes nothing for a refused reader', async () => {
    const html = await render({ chart: 'technical', cmp: OTHER })
    expect(html).toContain('data-fit="false"')
    expect(html).not.toContain('data-series-chart')
    expect(s.reads).not.toContain('comparable')
    expect(s.reads.some((r) => r.startsWith('compare:'))).toBe(false)
  })

  it('an unknown series reads no chart at all', async () => {
    s.headline = null
    const html = await render()
    expect(html).toContain('index.public.notFound')
    expect(s.reads).toEqual([`headline:${CODE}`])
  })
})

describe('the series page: an entitled reader', () => {
  beforeEach(() => {
    // A verified customer without a licence (founder answer 1) — the page cannot tell it from a licensee.
    s.viewer = { kind: 'tenant', verified: true, historyLicence: false }
  })

  it('thin (fewer than six days): today\'s Panel with the chart list, no mode link, public.never only', async () => {
    s.chart = payload(every('2026-09-13', 2, 1))
    const html = await render({ chart: 'technical' })
    expect(html).toContain('data-fit="false"')
    expect(html).toContain('data-series-chart="simple"')
    expect(html).not.toContain('data-chart-mode-link')
    expect(html).toContain('data-published-at')
    expect(html).not.toContain('data-figure-cell="public/series:nTx"') // the list replaces the count rows
    expect(html).toContain('index.public.never')
    expect(html).not.toContain('index.public.historyLicensed')
    expect(html).not.toContain('data-chart-access')
    expect(s.reads).not.toContain('comparable') // Technical is not offered, so nothing to compare
  })

  it('simple: one Panel, the mode link its one action, the chart its body', async () => {
    s.chart = payload(every('2026-09-13', 30, 1))
    s.comparable = [COMPARABLE_OTHER]
    const html = await render({ cmp: `${OTHER},TE.not.yours.D2.0-3` })
    expect(html).toContain('data-fit="false"')
    expect(html).toContain('data-series-chart="simple"')
    // The link carries the view, re-checked: the code this viewer may not compare is gone.
    expect(html).toContain(`href="/series/${CODE}?chart=technical&amp;cmp=${OTHER}"`)
    expect(html).toContain('data-chart-mode-link="technical"')
    expect(html).not.toContain('data-published-at')
    expect(html).not.toContain('data-figure="public/series:value"') // the chart's headline is the one display figure
    expect(html).not.toContain('data-figure-cell="public/series:nTx"')
    expect(html).not.toContain('index.public.key') // no lede: the title already names it
    expect(html).not.toContain('data-series-kind') // the kind is line 2 of the chart's block
    expect(html).not.toContain('data-state-chip') // D6: attributes are words
    expect(html).toContain('index.public.mixHeading')
    expect(html).toContain('index.public.never')
    expect(html).not.toContain('index.public.historyLicensed')
    expect(s.reads).toContain('chart:ref.list_rate')
    expect(s.reads.some((r) => r.startsWith('compare:'))).toBe(false)
    expect(s.reads).not.toContain('activity')
  })

  it('technical: the workspace owns the screen, with the mix in Details and the compared series read', async () => {
    s.chart = payload(every('2026-09-13', 30, 1))
    s.comparable = [COMPARABLE_OTHER]
    const html = await render({ chart: 'technical', cmp: OTHER })
    expect(html).toContain('data-fit="true"')
    expect(html).toContain('data-width="full"')
    expect(html).toContain('data-series-chart="technical"')
    expect(html).toContain(`data-compare="${OTHER}"`)
    expect(html).not.toContain('<h1>') // the workspace's header row carries it
    expect(html).not.toContain('data-page-header')
    expect(html).toContain('index.public.mixHeading') // handed to Details
    expect(s.reads).toContain(`compare:${OTHER}`)
    expect(s.reads).toContain('activity')
  })

  it('the remembered mode opens Technical; an explicit ?chart=simple wins over it', async () => {
    s.chart = payload(every('2026-09-13', 30, 1))
    s.cookie = 'technical'
    expect(await render()).toContain('data-series-chart="technical"')
    expect(await render({ chart: 'simple' })).toContain('data-series-chart="simple"')
    s.cookie = 'nonsense'
    expect(await render()).toContain('data-series-chart="simple"')
  })
})
