/* <DaySheet> (/index/series/[id]?sheet=day&date=…) with the REAL <Stamp>, every read stubbed.

   Round 4 · Wave 2 fix D2: the sheet's status line says "Revised {date}" from `revisedAt`, which
   is a UTC instant (lib/queries/index/read.ts prints it as YYYY-MM-DD"T"…Z). A `<Stamp
   mode="dateOnly">` throws on an instant, and a throw in a server component is React #441 in
   production — no h1, no `[data-template]`. The index page test (index-series-page.test.ts) mocks
   the whole sheet, so this file is the one that renders it as the page does:

     revised     the status line: the kind word first, then "Revised" and the instant's UTC date
                 as `<time dateTime="…Z">`; the body: `[data-template="record"]`, the revision
                 note with the full stamp, the title the day alone;
     plain       an unrevised day has no revision word and no note;
     assessment  a flagged day says so in words — never a chip;
     unread      a malformed date, or no session, reads nothing: the sheet's name is its title,
                 no status line, the one sentence in the body. */
import { createElement as h, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PointRow, SeriesRow } from '@/lib/queries/index/read'
import { renderServer } from '../components/account/render'

const s = vi.hoisted(() => ({
  points: [] as unknown[],
  reads: [] as string[],
}))

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, string>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ setRequestLocale: () => {}, getTranslations: async (ns?: string) => t(ns ?? 'root') }))
vi.mock('@/i18n/navigation', () => ({ Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children) }))
// The sheet chrome is a client component (a portal, the router): a stub that lays the title, the
// status line and the body out in order. Async, so the render helper resolves the async title
// and status components it is handed as props.
vi.mock('@/components/app/route-sheet', () => ({
  RouteSheet: async ({ kind, title, status, children }: { kind: string; title: ReactNode; status?: ReactNode; children?: ReactNode }) =>
    h('aside', { 'data-sheet': kind }, h('h2', { 'data-sheet-title': '' }, title), status ? h('p', { 'data-sheet-status': '' }, status) : null, children),
}))
vi.mock('@/components/staff/sheet-stepper', () => ({ SheetStepper: () => null }))
vi.mock('@/components/index/action-form', () => ({ IndexActionForm: (p: { id: string }) => h('form', { 'data-index-form': p.id }) }))
vi.mock('@/components/index/index-table', () => ({ IndexTable: () => h('table', { 'data-index-table': '' }) }))
vi.mock('@/components/figure/figure', () => ({ Figure: (p: { where: string }) => h('span', { 'data-figure': p.where }) }))
vi.mock('@/components/figure/figure-cell', () => ({ FigureCell: (p: { where: string }) => h('span', { 'data-figure-cell': p.where }) }))
vi.mock('@/lib/actions/index/publication', () => ({ revisePointAction: async () => null }))
vi.mock('@/lib/queries/index/sql', () => ({ asReader: async (_s: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}) }))
vi.mock('@/lib/queries/index/read', () => ({
  pointFor: async (_tx: unknown, _seriesId: string, asOf: string) => {
    s.reads.push(`point:${asOf}`)
    const latest = (s.points as PointRow[]).filter((p) => p.asOf === asOf).sort((a, b) => b.revisionNo - a.revisionNo)[0]
    return latest ?? null
  },
  dbNow: async () => (s.reads.push('dbNow'), { now: '2026-10-11T09:00:00.000Z', today: '2026-10-11' }),
  seriesPoints: async () => (s.reads.push('points'), s.points),
  inputTrail: async () => (s.reads.push('trail'), []),
}))
// <Stamp> is NOT mocked: it is pure (lib/fmt), and a stub would hide an instant handed to `dateOnly`.

const { DaySheet } = await import('@/app/[locale]/(index)/index/_sheets/day')

const SERIES = {
  id: '0b1c2d3e-0000-4000-8000-000000000002', code: 'TE.openai_gc.us-east.D2.6-12', displayName: 'OpenAI GC', instrument: 'openai_gc', region: 'us-east',
  dataClass: 'D2', tenorBucket: '6-12', unit: 'per_unit', currency: 'USD', state: 'published', suspendedAt: null, suspendedReason: null,
  delistedAt: null, cessationFallback: null, createdAt: '2026-01-01T00:00:00.000Z',
} as unknown as SeriesRow

const DAY = '2026-10-09'
const REVISED_AT = '2026-10-10T07:00:00.000Z'

const POINT: PointRow = {
  id: 'point-0', seriesId: SERIES.id, asOf: DAY, revisionNo: 0, value: '0.6253562500', currency: 'USD', nTx: 7, nPairs: 5,
  maxPairShare: '0.2', maxContributorShare: '0.3', basisComposition: { venue_print: '1' }, flagged: false, flagReason: null,
  attribution: {}, methodologyVersion: 'ref-v0', publishedAt: '2026-10-09T16:00:00.000Z', revisedAt: null, revisionReason: null,
  lockedAt: null, createdAt: '2026-10-09T15:00:00.000Z', counterparties: 12,
}
const REVISION: PointRow = { ...POINT, id: 'point-1', revisionNo: 1, value: '0.6300000000', revisedAt: REVISED_AT, revisionReason: 'A data error in one print.', publishedAt: REVISED_AT }

const session = { userId: 'u-index', role: 'index_admin', orgType: 'benchmark_admin' }
const ctx = (withSession = true) =>
  ({
    session: withSession ? session : null,
    allowed: true,
    tableLabels: {},
    figureLabels: {},
    refusalLabels: { label: '', rule: '', audited: '' },
    form: (submit: string) => ({ submit }),
    can: () => true,
  }) as never

async function render(date = DAY, withSession = true): Promise<string> {
  const el = h(DaySheet as never, { series: SERIES, date, days: [DAY], locale: 'en', ctx: ctx(withSession), closeHref: '/index/series/x' })
  return renderServer(el)
}

beforeEach(() => {
  s.points = [REVISION, POINT]
  s.reads = []
})

describe('the day sheet with the real <Stamp>', () => {
  it('revised: the kind word, then "Revised" and the instant\'s UTC date; the record, the note, the day as title', async () => {
    const html = await render()
    // The status line: the kind first, the revision after it, both words (D6).
    expect(html).toContain('data-sheet-status')
    expect(html).toContain('data-day-kind="index"')
    expect(html).toContain('index.public.indexGloss')
    expect(html).toContain('data-day-revised="1"')
    expect(html).toContain('index.public.revised')
    expect(html.indexOf('data-day-kind')).toBeLessThan(html.indexOf('data-day-revised'))
    // The revision is an instant: `mode="date"` prints its UTC date; `dateOnly` would throw here.
    expect(html).toMatch(new RegExp(`<time dateTime="${REVISED_AT.replace('.', '\\.')}"[^>]*>10 Oct 2026</time>`))
    expect(html).not.toContain('data-state-chip')
    // The title is the day alone.
    expect(html).toMatch(/<h2 data-sheet-title="">9 Oct 2026<\/h2>/)
    // The body: the record, its one number, the revision note with the full stamp and the reason.
    expect(html).toContain('data-template="record"')
    expect(html).toContain(`data-day-sheet="${REVISION.id}"`)
    expect(html).toContain('data-figure="index:sheet:day:value"')
    expect(html).toContain('data-revision="1"')
    expect(html).toContain('10 Oct 2026 07:00 UTC')
    expect(html).toContain('A data error in one print.')
    // A revised day is past its window: nothing to do, no revise form.
    expect(html).toContain('data-sheet-nothing')
    expect(html).not.toContain('data-index-form="revise"')
  })

  it('plain: an unrevised day has no revision word and no note; the window is open so the revise form is offered', async () => {
    s.points = [POINT]
    const html = await render()
    expect(html).toContain('data-day-kind="index"')
    expect(html).not.toContain('data-day-revised')
    expect(html).not.toContain('index.public.revised')
    expect(html).not.toContain('data-revision=')
    expect(html).toContain('data-template="record"')
    expect(html).toContain('data-sheet-next')
    expect(html).toContain('data-index-form="revise"')
  })

  it('assessment: a flagged day says so in words, never a chip', async () => {
    s.points = [{ ...POINT, flagged: true, flagReason: 'too_few_tx' }]
    const html = await render()
    expect(html).toContain('data-day-kind="assessment"')
    expect(html).toContain('index.public.assessmentGloss')
    expect(html).toContain('data-flag-reason="too_few_tx"')
    expect(html).toContain('index.publication.flag.too_few_tx')
    expect(html).not.toContain('data-state-chip')
  })

  it('unread: a malformed date, or no session, reads nothing — the sheet\'s name as title, no status line, the one sentence', async () => {
    let html = await render('2026-10-9')
    expect(html).toMatch(/<h2 data-sheet-title="">index\.publication\.title<\/h2>/)
    expect(html).not.toContain('data-sheet-status')
    expect(html).not.toContain('data-template="record"')
    expect(html).toContain('index.publication.notFound')
    expect(s.reads).toEqual([])
    html = await render(DAY, false)
    expect(html).not.toContain('data-sheet-status')
    expect(html).toContain('index.publication.notFound')
    expect(s.reads).toEqual([])
  })
})
