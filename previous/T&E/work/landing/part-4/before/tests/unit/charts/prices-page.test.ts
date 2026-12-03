/* /[locale]/series — Prices (Round 3 · Stage 2, 9 Oct 2026; plan Part 1), with every read stubbed.

     · every published series is one row that opens `routes.series(code)`, its name the row's link
       (`data-row-link`), its value a <FigureCell> outside that link;
     · an entitled viewer (a verified customer, a licensee, the index, the regulator) sees the table
       and no access line — `data-prices-access="ok"`;
     · a refused viewer sees the same table plus EXACTLY ONE access line, with its link only when
       the reader can act on it (the same `accessLine` /series/[id] prints);
     · nothing published → the one empty sentence, no table and no access line;
     · the page is a T2 table (`data-template="table"`, stamped exactly once — the budget gate's
       "measuring air", e2e/fixtures/measure.ts): by the content root inside the Shell, current at
       `routes.prices`, for a signed-in seat; by the front door's <SignedOutFrame> (header and
       public footer) for a stranger — the Shell data is not read then;
     · its one sentence is the <PageHeader> lede (quiet-pass ALLOW, reason '/series'), drawn only
       when there is a row to open;
     · the front door draws the same rows — since Round 3 · Stage 10 (10 Oct 2026) as the landing's
       published band, one link a series with its <FigureCell> inside (`where="landing:band:<code>"`),
       dated by the newest `asOf`; the table itself moved off `/`.

   The table component is stubbed to its rows and cells; components/app tests cover what it draws. */
import { createElement as h, Fragment, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { routes } from '@/lib/routes'
import { renderServer } from '../components/account/render'

const s = vi.hoisted(() => ({
  viewer: { kind: 'public' } as Record<string, unknown>,
  entitlement: { refused: 'customers_only' } as unknown,
  series: [] as unknown[],
  shellCurrent: null as string | null,
  session: null as unknown,
}))

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, string>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, {
    has: () => true,
    raw: (key: string) => `${ns}.${key}`,
    // `l.rich('published', { date: () => <Stamp/> })`: the key, then every tag rendered once.
    rich: (key: string, tags?: Record<string, () => ReactNode>) => h(Fragment, null, `${ns}.${key} `, ...Object.values(tags ?? {}).map((tag) => tag())),
  })

vi.mock('next-intl/server', () => ({ setRequestLocale: () => {}, getTranslations: async (ns: string) => t(ns) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  redirect: ({ href }: { href: string }) => {
    throw new Error(`redirect:${href}`)
  },
}))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => s.session }))
vi.mock('@/lib/auth/landing', () => ({ landingFor: () => '/register' }))
vi.mock('@/lib/clock', () => ({ clock: () => ({ today: () => '2026-10-09', iso: () => '2026-10-09T09:00:00.000Z' }) }))
vi.mock('@/lib/queries/auth/shell', () => ({
  authedShellData: async (_s: unknown, _l: string, current: string) => {
    s.shellCurrent = current
    return {}
  },
}))
vi.mock('@/components/app/shell', () => ({ Shell: ({ children }: { children?: ReactNode }) => h('main', null, children) }))
// The real frame stamps the page's `data-template` on its root (components/auth/auth-card.tsx).
vi.mock('@/components/auth/auth-card', () => ({
  SignedOutFrame: ({ template, children }: { template: string; children?: ReactNode }) => h('main', { 'data-signed-out': '', 'data-template': template }, children),
}))
vi.mock('@/lib/queries/index/public', () => ({ publishedSeries: async () => s.series }))
vi.mock('@/lib/charts/entitlement', () => ({
  viewerOf: async () => s.viewer,
  audienceFor: () => s.entitlement,
  isRefused: (e: unknown) => typeof e === 'object',
  // lib/charts/entitlement.ts `accessLine`, in shape (tests/unit/charts/entitlement.test.ts pins the real one).
  accessLine: (refused: string, v: { canVerify?: boolean }) =>
    ({
      customers_only: { key: 'access.customersOnly', link: null },
      verification_required: { key: 'access.verify', link: v.canVerify ? { key: 'access.verifyLink', href: '/settings?section=company&sheet=verify' } : null },
      two_step_required: { key: 'access.twoStep', link: { key: 'access.twoStepLink', href: '/account/security' } },
      acting: { key: 'access.acting', link: null },
    })[refused] ?? null,
}))
vi.mock('@/components/auth/simple-table', () => ({
  SimpleTable: (p: { rows: { key: string; href?: string; cells: Record<string, ReactNode> }[]; columns: { id: string; width?: string }[]; where: string }) =>
    h(
      'table',
      { 'data-where': p.where, 'data-widths': p.columns.map((c) => `${c.id}:${c.width ?? ''}`).join(' ') },
      h(
        'tbody',
        null,
        p.rows.map((r) => h('tr', { key: r.key, 'data-href': r.href }, p.columns.map((c) => h('td', { key: c.id, 'data-col': c.id }, r.cells[c.id])))),
      ),
    ),
}))
vi.mock('@/components/figure/figure-cell', () => ({ FigureCell: (p: { where: string }) => h('span', { 'data-figure-cell': p.where }) }))
vi.mock('@/components/figure/stamp', () => ({ Stamp: (p: { iso: string }) => h('time', null, p.iso) }))
vi.mock('@/components/figure/state-chip', () => ({ StateChip: (p: { code: string; gloss: string }) => h('span', { 'data-state-chip': '', 'data-code': p.code }, p.gloss) }))

const { default: PricesPage } = await import('@/app/[locale]/series/page')
const { default: HomePage } = await import('@/app/[locale]/page')

const point = (code: string, asOf: string, flagged = false) => ({
  id: `id-${code}`,
  code,
  displayName: `Name of ${code}`,
  unit: 'per_unit',
  asOf,
  revisionNo: 0,
  value: '0.6253562500',
  currency: 'USD',
  nTx: 7,
  nPairs: 5,
  counterparties: 12,
  flagged,
  methodologyVersion: 'ref-v0',
  publishedAt: `${asOf}T16:00:00.000Z`,
})

const B = 'TE.openai_gc.us-east.D2.6-12'
const C = 'TE.neocloud_top.us-east.D2.0-3'

async function render(): Promise<string> {
  const el = await (PricesPage as unknown as (p: unknown) => Promise<unknown>)({ params: Promise.resolve({ locale: 'en' }) })
  return renderServer(el as never)
}

beforeEach(() => {
  s.viewer = { kind: 'public' }
  s.entitlement = { refused: 'customers_only' }
  s.series = [point(B, '2026-10-08'), point(C, '2026-10-07', true)]
  s.shellCurrent = null
  s.session = null
})

describe('Prices: the table', () => {
  it('one row per published series, each opening its series page; the name is the link, the value outside it', async () => {
    const html = await render()
    expect(html.match(/data-template="table"/g), 'stamped once').toHaveLength(1)
    expect(html).toContain('<h1>index.prices.title</h1>')
    expect(html).toMatch(/<p data-page-lede[^>]*>index\.prices\.note<\/p>/)
    for (const code of [B, C]) {
      expect(html).toContain(`data-href="${routes.series(code)}"`)
      expect(html).toMatch(new RegExp(`<a href="${routes.series(code).replace(/\./g, '\\.')}"[^>]*data-row-link=""`))
      expect(html).toContain(`data-figure-cell="prices:series:${code}"`)
    }
    // A <FigureCell> is never inside a link.
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*data-figure-cell/)
    // The older row says its own day; the heading's day is the newest.
    expect(html).toContain('landing.colAsOf <time>2026-10-07</time>')
    expect(html).toContain('data-where="prices:published"')
  })

  it('Round 4: every column declares its width (the table hugs its columns), and the ticker line is sans — no mono', async () => {
    const html = await render()
    const widths = /data-widths="([^"]*)"/.exec(html)?.[1] ?? ''
    expect(widths.split(' ').map((w) => w.split(':')[0])).toEqual(['series', 'value', 'status'])
    for (const w of widths.split(' ')) expect(w, w).toMatch(/:\d+ch$/)
    expect(html).not.toContain('font-mono')
    for (const code of [B, C]) expect(html).toContain(`<span translate="no" data-ticker="">${code}</span>`)
  })

  it('nothing published: the one empty sentence, no table, no lede and no access line', async () => {
    s.series = []
    const html = await render()
    expect(html).toContain('index.prices.empty')
    expect(html).not.toContain('<table')
    expect(html).not.toContain('data-page-lede')
    expect(html).not.toContain('index.prices.note')
    expect(html).not.toContain('data-prices-access-line')
  })
})

describe('Prices: the frame follows the reader', () => {
  it('a signed-in seat: the Shell, current at routes.prices', async () => {
    s.session = { user: { id: 'u1' } }
    s.viewer = { kind: 'tenant', canVerify: true }
    s.entitlement = 'customer'
    const html = await render()
    expect(s.shellCurrent).toBe(routes.prices)
    expect(html).not.toContain('data-signed-out')
    expect(html).toContain('data-template="table"')
  })

  it('a stranger: the front door\'s frame (header and public footer), and no Shell read', async () => {
    const html = await render()
    expect(s.shellCurrent).toBeNull()
    expect(html).toContain('data-signed-out')
    expect(html.match(/data-template="table"/g), 'the frame\'s stamp, and no second one inside it').toHaveLength(1)
    expect(html).toContain('<main data-signed-out="" data-template="table">')
  })
})

describe('Prices: who is told what', () => {
  it('an entitled viewer: the table and no access line', async () => {
    s.session = { user: { id: 'u1' } }
    s.viewer = { kind: 'tenant', canVerify: true }
    s.entitlement = 'customer'
    const html = await render()
    expect(html).toContain('data-prices-access="ok"')
    expect(html).not.toContain('data-prices-access-line')
    expect(html).not.toContain('charts.access.')
  })

  it('signed out: the table plus exactly one access line, with nothing to act on (the header carries "Sign in")', async () => {
    const html = await render()
    expect(html).toContain('data-prices-access="customers_only"')
    expect(html.match(/data-prices-access-line=/g)).toHaveLength(1)
    expect(html).toContain('charts.access.customersOnly')
    expect(html).toContain('<table')
  })

  it('a customer below T1: one line, and the verify link only for a seat that may finish verification', async () => {
    s.viewer = { kind: 'tenant', canVerify: true }
    s.entitlement = { refused: 'verification_required' }
    let html = await render()
    expect(html).toContain('data-prices-access="verification_required"')
    expect(html.match(/data-prices-access-line=/g)).toHaveLength(1)
    expect(html).toContain('charts.access.verifyLink')
    s.viewer = { kind: 'tenant', canVerify: false }
    html = await render()
    expect(html).toContain('charts.access.verify')
    expect(html).not.toContain('charts.access.verifyLink')
  })

  it('held for two-step: one line and the link to the person\'s own security page; acting: one line, no link', async () => {
    s.viewer = { kind: 'held' }
    s.entitlement = { refused: 'two_step_required' }
    let html = await render()
    expect(html).toContain('data-prices-access="two_step_required"')
    expect(html).toContain(`href="${'/account/security'}"`)
    s.viewer = { kind: 'acting' }
    s.entitlement = { refused: 'acting' }
    html = await render()
    expect(html).toContain('data-prices-access="acting"')
    expect(html.match(/data-prices-access-line=/g)).toHaveLength(1)
    expect(html).toContain('charts.access.acting')
  })
})

describe('the front door draws the same rows', () => {
  it('as the published band: one link a series holding its <FigureCell> (`where="landing:band:<code>"`), dated by the newest day', async () => {
    const el = await (HomePage as unknown as (p: unknown) => Promise<unknown>)({ params: Promise.resolve({ locale: 'en' }) })
    const html = await renderServer(el as never)
    expect(html).toContain('data-landing-section="published"')
    for (const code of [B, C]) {
      expect(html).toContain(`data-figure-cell="landing:band:${code}"`)
      expect(html).toMatch(new RegExp(`<a href="${routes.series(code).replace(/\./g, '\\.')}"[^>]*data-landing-series="${code.replace(/\./g, '\\.')}"`))
    }
    // The heading names the newest publication day, through the house date formatter.
    expect(html).toContain('landing.published <time>2026-10-08</time>')
    // No table on `/` any more: Prices draws it.
    expect(html).not.toContain('<table')
    expect(html).not.toContain('data-where="landing:published"')
  })
})
