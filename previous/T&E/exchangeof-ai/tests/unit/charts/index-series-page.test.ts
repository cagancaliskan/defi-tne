/* /index/series/[id] with the chart (charts spec §4.1, §4.3), every read stubbed.

     simple      the default — the chart region is the house chart on the Index surface, with the
                 band layer passed and the mode link as its one action; the console (the
                 threshold panel in "How this value is built", compute, the published days) is
                 all still there (Wave 6, W6-L4: the page's regions became its head, Today's
                 value, the days and the folds — A6 §6.15);
     technical   `?chart=technical` → IndexFrame `fit`, the chart ALONE: no compute, publish or
                 restore form, and none of the console's reads (no window computation, no points
                 table, no entity or halt read);
     memory      the device's remembered mode is never read here (the console opens with its
                 forms, critique 1 D5);
     no days     a series with no published day draws no chart region;
     refused     a seat the frame refuses reads nothing. */
import { createElement as h, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChartCapabilities, ChartResult, FixingPoint } from '@/lib/charts/types'
import { renderServer } from '../components/account/render'
import { every } from './fixtures'

const s = vi.hoisted(() => ({
  allowed: true,
  cookiesRead: 0,
  chart: { ok: false, refused: 'not_found' } as unknown,
  reads: [] as string[],
}))

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, string>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ setRequestLocale: () => {}, getTranslations: async (ns: string) => t(ns) }))
vi.mock('next/headers', () => ({
  cookies: async () => {
    s.cookiesRead++
    return { get: () => ({ name: 'te-chart', value: 'technical' }) }
  },
}))
vi.mock('@/i18n/navigation', () => ({ Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children) }))
vi.mock('@/lib/clock', () => ({ clock: () => ({ today: () => '2026-09-14', iso: () => '2026-09-14T09:00:00.000Z' }) }))
vi.mock('@/components/index/index-frame', () => ({
  IndexFrame: ({ children, fit, title, actions }: { children?: ReactNode; fit?: boolean; title: string; actions?: ReactNode }) =>
    h('main', { 'data-fit': String(!!fit), 'data-title': title }, actions ? h('div', { 'data-page-actions': '' }, actions) : null, children),
  Section: ({ title, children }: { title: string; children?: ReactNode }) => h('section', { 'data-section': title }, children),
  indexContext: async () => ({
    session: s.allowed ? { userId: 'u-index', role: 'index_admin', orgType: 'benchmark_admin' } : null,
    allowed: s.allowed,
    tableLabels: {},
    figureLabels: {},
    refusalLabels: { label: '', rule: '', audited: '' },
    form: (submit: string) => ({ submit }),
    can: () => true,
  }),
}))
vi.mock('@/components/index/threshold-panel', () => ({ ThresholdPanel: () => h('div', { 'data-threshold': '' }) }))
vi.mock('@/components/index/action-form', () => ({ IndexActionForm: (p: { id: string }) => h('form', { 'data-index-form': p.id }) }))
vi.mock('@/components/index/index-table', () => ({ IndexTable: () => h('table', { 'data-index-table': '' }) }))
vi.mock('@/components/index/action-owner', () => ({ ActionOwner: () => h('p', { 'data-action-owner': '' }) }))
vi.mock('@/components/app/refusal', () => ({ Refusal: (p: { code: string }) => h('p', { 'data-refusal': p.code }) }))
vi.mock('@/lib/actions/index/series', () => ({
  approveRestoreAction: async () => null,
  publishTodayAction: async () => null,
  requestRestoreAction: async () => null,
  suspendSeriesAction: async () => null,
}))
const SERIES = {
  id: '0b1c2d3e-0000-4000-8000-000000000002', code: 'TE.openai_gc.us-east.D2.6-12', displayName: 'OpenAI GC', instrument: 'openai_gc', region: 'us-east',
  dataClass: 'D2', tenorBucket: '6-12', unit: 'per_unit', currency: 'USD', state: 'published', suspendedAt: null, suspendedReason: null,
  delistedAt: null, cessationFallback: null, createdAt: '2026-01-01T00:00:00.000Z',
}
vi.mock('@/lib/queries/index/read', () => ({
  seriesByIdOrCode: async (_tx: unknown, key: string) => (s.reads.push(`series:${key}`), SERIES),
  dbNow: async () => (s.reads.push('dbNow'), { now: '2026-09-14T09:00:00.000Z', today: '2026-09-14' }),
  seriesPoints: async () => (s.reads.push('points'), []),
  entityRecords: async () => (s.reads.push('entities'), []),
  openPublicationHalt: async () => (s.reads.push('halt'), null),
  pendingOverrides: async () => (s.reads.push('overrides'), []),
  consecutiveFlagged: () => 0,
  gov1Satisfied: () => true,
}))
vi.mock('@/lib/queries/index/sql', () => ({ asReader: async (_s: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}) }))
vi.mock('@/lib/queries/index/write', () => ({
  computeWindow: async () => (
    s.reads.push('computeWindow'),
    {
      asOf: '2026-09-14',
      assessment: { draft: { nTx: 0, nPairs: 0, maxPairShare: '0', maxContributorShare: '0', flagged: true, flagReason: ['n_tx'], value: '0' }, counterparties: 0, decisions: [] },
      params: { version: 'ref-v0', windowDays: 30 },
      candidates: 0,
    }
  ),
}))
vi.mock('@/lib/index/assessment', () => ({ decStr: (v: unknown) => String(v) }))
vi.mock('@/lib/charts/entitlement', () => ({ viewerOf: async () => ({ kind: 'index', userId: 'u-index', role: 'index_admin' }) }))
vi.mock('@/lib/charts/for', () => ({
  chartFor: async (_v: unknown, req: { id: string; key: string }) => (s.reads.push(`chart:${req.id}:${req.key}`), s.chart),
  indexOverlaysFor: async () => (s.reads.push('overlays'), { staff: { ok: false, refused: 'not_found' }, sample: { ok: false, refused: 'not_found' } }),
  capabilitiesFor: (_v: unknown, chart: ChartResult<FixingPoint>, o: { surface: string; band?: boolean }): ChartCapabilities => ({
    technical: chart.ok && chart.payload.points.length >= 6,
    snapshot: false,
    stamp: null,
    viewerKey: null,
    band: o.surface === 'index' && o.band === true,
  }),
  comparableFor: async () => (s.reads.push('comparable'), []),
  compareFor: async () => (s.reads.push('compare'), []),
}))
vi.mock('@/components/charts/series-chart', () => ({
  SeriesChart: (p: { mode: string; surface: string; overlays?: { staff?: unknown } }) => h('section', { 'data-series-chart': p.mode, 'data-surface': p.surface, 'data-staff': String(!!p.overlays?.staff) }),
}))
// The day sheet (W6-L4) opens only on `?sheet=day`; its reads and its revise action are its own.
vi.mock('@/app/[locale]/(index)/index/_sheets/day', () => ({ DaySheet: () => h('aside', { 'data-day-sheet': '' }) }))
vi.mock('@/components/figure/figure', () => ({ Figure: (p: { where: string }) => h('span', { 'data-figure': p.where }) }))
vi.mock('@/components/figure/stamp', () => ({ Stamp: (p: { iso: string }) => h('time', null, p.iso) }))
vi.mock('@/components/figure/state-chip', () => ({ StateChip: (p: { code: string }) => h('span', { 'data-code': p.code }) }))

const { default: IndexSeriesPage } = await import('@/app/[locale]/(index)/index/series/[id]/page')

function payload(points: FixingPoint[]) {
  return {
    ok: true,
    payload: {
      id: 'index.fixing', code: SERIES.code, name: SERIES.displayName, instrument: 'openai_gc', region: 'us-east', provider: 'openai',
      audience: 'index', unit: 'per_unit', decimals: 4, currency: 'USD', method: '#ref-v0', windowDaysByVersion: {},
      observedAt: points[points.length - 1]?.publishedAt ?? '2026-01-01T00:00:00.000Z', grain: 'day', points, events: [], spans: [], truncated: false,
    },
  }
}

async function render(search: Record<string, string> = {}): Promise<string> {
  const el = await (IndexSeriesPage as unknown as (p: unknown) => Promise<unknown>)({ params: Promise.resolve({ locale: 'en', id: SERIES.code }), searchParams: Promise.resolve(search) })
  return renderServer(el as never)
}

beforeEach(() => {
  s.allowed = true
  s.cookiesRead = 0
  s.chart = payload(every('2026-09-13', 30, 1))
  s.reads = []
})

describe('/index/series/[id] with the price chart', () => {
  it('simple by default: the chart on the Index surface with the band layer, the mode link, and the whole console', async () => {
    const html = await render()
    expect(html).toContain('data-fit="false"')
    expect(html).toContain('data-series-chart="simple"')
    expect(html).toContain('data-surface="index"')
    expect(html).toContain('data-staff="true"')
    expect(html).toContain(`href="/index/series/${SERIES.code}?chart=technical"`)
    expect(html).toContain('data-series-chart-region')
    // Round 4 · A4: the act is the header's; Part 2 #65: it is ONE act, "Publish today's value…".
    expect(html).toMatch(/data-page-actions=""><form data-index-form="publish"/)
    expect(html.match(/data-index-form="publish"/g)).toHaveLength(1)
    expect(html).not.toContain('data-index-form="compute"')
    expect(html).toContain('data-threshold')
    expect(s.reads).toContain(`chart:index.fixing:${SERIES.id}`)
    expect(s.reads).toContain('computeWindow')
  })

  it('technical: the workspace alone, in IndexFrame fit, and none of the console\'s reads', async () => {
    const html = await render({ chart: 'technical' })
    expect(html).toContain('data-fit="true"')
    expect(html).toContain('data-series-chart="technical"')
    expect(html).not.toContain('data-index-form')
    expect(html).not.toContain('data-threshold')
    expect(html).not.toContain('data-index-table')
    for (const r of ['computeWindow', 'points', 'entities', 'halt', 'overrides', 'dbNow']) expect(s.reads, r).not.toContain(r)
  })

  it('never reads the device\'s remembered mode: the console opens with its forms', async () => {
    const html = await render()
    expect(html).toContain('data-series-chart="simple"')
    expect(s.cookiesRead).toBe(0)
  })

  it('thin series: the chart\'s list, and no mode link; no published day: no chart region at all', async () => {
    s.chart = payload(every('2026-09-13', 3, 1))
    let html = await render({ chart: 'technical' })
    expect(html).toContain('data-fit="false"')
    expect(html).toContain('data-series-chart="simple"')
    expect(html).not.toContain('data-chart-mode-link')
    s.chart = payload([])
    html = await render()
    expect(html).not.toContain('data-series-chart')
    expect(html).not.toContain('data-series-chart-region')
  })

  it('a seat the frame refuses reads nothing', async () => {
    s.allowed = false
    await render({ chart: 'technical' })
    expect(s.reads).toEqual([])
  })
})
