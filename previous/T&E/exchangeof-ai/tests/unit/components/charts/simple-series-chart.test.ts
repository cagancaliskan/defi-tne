/* <SeriesChart> — the one entry point (charts spec §3.1) — and the mode link and its memory (§3.2,
   C9). SeriesChart is an async server component, so it is called as the function it is (with
   next-intl/server's `getTranslations` stubbed over the merged catalogue) and its element is
   rendered or inspected:

     · refused → nothing; < 6 days → thin; simple → <SimpleChart>; technical → the island, and
       Simple whenever Technical is not available here;
     · the root's data attributes (the e2e contract);
     · the band only on the Index page, with `capabilities.band`, from an index-audience payload —
       never on a customer chart (C6); Save/Copy image refused beside a staff layer (C14);
     · the mode link carries the whole view and its `data-chart-mode-link`; the cookie is written
       for a click on one, never for anything else. */
import { createElement as h, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_VIEW } from '@/lib/charts/url'
import type { ChartCapabilities, ChartPayload, ChartResult, FixingPoint, StaffPoint } from '@/lib/charts/types'
import { storyPayload, TODAY } from '../../charts/story'
import { messages } from './simple-fixtures'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
  useLinkStatus: () => ({ pending: false }),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))

vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: 'en' | 'tr'; namespace: string }) => {
    const tree = messages(locale)[namespace]
    return {
      raw: (key: string) => key.split('.').reduce<unknown>((cur, k) => (cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[k] : undefined), tree),
    }
  },
}))

const { SeriesChart } = await import('@/components/charts/series-chart')
const { ChartLink } = await import('@/components/charts/chart-link')
const { modeCookieFor } = await import('@/components/charts/chart-mode-memory')
const { TechnicalIsland } = await import('@/components/charts/technical/technical-island')
const { SimpleChart } = await import('@/components/charts/simple/simple-chart')

const CAPS: ChartCapabilities = { technical: true, snapshot: true, stamp: { licensedTo: 'Lakeshore' }, viewerKey: '0123456789abcdef', band: false }
type Props = Parameters<typeof SeriesChart>[0]
const base = (over: Partial<Props> = {}): Props => ({
  chart: { ok: true, payload: storyPayload() },
  mode: 'simple',
  view: DEFAULT_VIEW,
  surface: 'series',
  capabilities: CAPS,
  today: TODAY,
  locale: 'en',
  methodHref: '/en/method',
  hrefBase: '/series/AZ-PTU-WEU',
  ...over,
})

function staffOf(p: ChartPayload<FixingPoint>, audience: 'index' | 'licensee' = 'index'): ChartResult<StaffPoint> {
  return {
    ok: true,
    payload: {
      ...p,
      id: 'index.point.staff',
      audience,
      points: p.points.map((d) => ({ ...d, createdAt: d.publishedAt, lo: `${Number(d.v) - 1}`, hi: `${Number(d.v) + 1}` })),
    },
  }
}

/** The section's last child element: the chart itself (the first is the mode memory). */
const bodyOf = (el: ReactElement): ReactElement | null => {
  const children = [(el.props as { children?: ReactNode }).children].flat(2).filter(isValidElement)
  return (children.at(-1) as ReactElement | undefined) ?? null
}

describe('SeriesChart · precedence and markup contract', () => {
  it('draws nothing at all for a refused reader', async () => {
    expect(await SeriesChart(base({ chart: { ok: false, refused: 'customers_only' } }))).toBeNull()
  })

  it('fewer than six published days: the thin list, no mode memory', async () => {
    const thin = storyPayload()
    thin.points = thin.points.slice(-4)
    const html = renderToStaticMarkup((await SeriesChart(base({ chart: { ok: true, payload: thin }, mode: 'technical' })))!)
    expect(html).toMatch(/^<section data-chart="price" data-mode="thin" data-series="AZ-PTU-WEU" data-points="4" data-audience="licensee"/)
    expect(html).toContain('data-chart-thin')
    expect(html).not.toContain('role="slider"')
  })

  it('simple: the root carries the series, the days sent and the audience', async () => {
    const html = renderToStaticMarkup((await SeriesChart(base()))!)
    expect(html).toMatch(/^<section data-chart="price" data-mode="simple" data-series="AZ-PTU-WEU" data-points="148" data-audience="licensee"/)
    expect(html).toContain('data-chart-simple')
    expect(html).not.toContain('data-band')
  })

  it('technical: the island, with exactly its props', async () => {
    const el = (await SeriesChart(base({ mode: 'technical' })))!
    expect((el.props as Record<string, unknown>)['data-mode']).toBe('technical')
    const island = bodyOf(el)
    expect(island?.type).toBe(TechnicalIsland)
    const props = island!.props as Record<string, unknown>
    expect(Object.keys(props).sort()).toEqual(['activity', 'capabilities', 'compare', 'comparable', 'details', 'hrefBase', 'labels', 'listRate', 'locale', 'methodHref', 'primary', 'sample', 'staff', 'today', 'view'].sort())
    expect(props.staff).toBeUndefined()
    expect(props.labels).toMatchObject({ basedOn: 'Based on {n} transactions from {m} counterparties.', nTransactions: '{n} transactions', provenance: 'Provenance' })
  })

  it('technical: if the island fails, its one line points to the Simple chart and links there (Technical has no table below)', async () => {
    const el = (await SeriesChart(base({ mode: 'technical', view: { ...DEFAULT_VIEW, range: '1y' } })))!
    const boundary = TechnicalIsland(bodyOf(el)!.props as Parameters<typeof TechnicalIsland>[0])
    const fallback = (boundary.props as { fallback: ReactNode }).fallback
    for (const locale of ['en', 'tr'] as const) {
      const m = messages(locale) as { charts: { states: { failed: string }; mode: { toSimple: string } } }
      const html = renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: m as never, timeZone: 'UTC', children: fallback }))
      expect(html).toContain('data-chart-failed')
      expect(html.replaceAll('&#x27;', "'")).toContain(m.charts.states.failed)
      expect(m.charts.states.failed).not.toMatch(/below|aşağıda/i)
      expect(html).toContain('href="/series/AZ-PTU-WEU?chart=simple&amp;range=1y"')
      expect(html).toContain('data-chart-mode-link="simple"')
      expect(html).toContain(m.charts.mode.toSimple)
    }
  })

  it('technical asked for where it is not available: Simple', async () => {
    const el = (await SeriesChart(base({ mode: 'technical', capabilities: { ...CAPS, technical: false } })))!
    expect((el.props as Record<string, unknown>)['data-mode']).toBe('simple')
    expect(bodyOf(el)?.type).toBe(SimpleChart)
  })
})

describe('SeriesChart · what it never widens', () => {
  it('never draws the band on the series page, even when handed one (C6)', async () => {
    const p = storyPayload()
    const html = renderToStaticMarkup((await SeriesChart(base({ overlays: { staff: staffOf(p) }, capabilities: { ...CAPS, band: true } })))!)
    expect(html).not.toContain('data-band')
  })

  it('never draws a band from a payload not built for index staff', async () => {
    const p = storyPayload()
    const html = renderToStaticMarkup((await SeriesChart(base({ surface: 'index', overlays: { staff: staffOf(p, 'licensee') }, capabilities: { ...CAPS, band: true } })))!)
    expect(html).not.toContain('data-band')
  })

  it('draws the band on the Index page with the capability', async () => {
    const p = { ...storyPayload(), audience: 'index' as const }
    const html = renderToStaticMarkup((await SeriesChart(base({ chart: { ok: true, payload: p }, surface: 'index', overlays: { staff: staffOf(p) }, capabilities: { ...CAPS, band: true, snapshot: false, stamp: null } })))!)
    expect(html).toMatch(/^<section[^>]*data-band=""/)
    expect(html).toContain('data-band-path')
  })

  it('refuses Save/Copy image beside a staff layer (C14)', async () => {
    const p = { ...storyPayload(), audience: 'index' as const }
    const el = (await SeriesChart(base({ chart: { ok: true, payload: p }, mode: 'technical', surface: 'index', overlays: { staff: staffOf(p) }, capabilities: { ...CAPS, band: true } })))!
    const props = bodyOf(el)!.props as { capabilities: ChartCapabilities; staff?: unknown }
    expect(props.staff).toBeDefined()
    expect(props.capabilities.snapshot).toBe(false)
    expect(props.capabilities.stamp).toBeNull()
  })
})

describe('the mode link and its memory', () => {
  it('ChartLink carries the whole view, the mode, and the attribute the memory listens for', () => {
    const html = renderToStaticMarkup(h(ChartLink, { to: 'technical', hrefBase: '/series/AZ-PTU-WEU', view: { ...DEFAULT_VIEW, range: '1y' }, label: 'Technical chart' }))
    expect(html).toContain('href="/series/AZ-PTU-WEU?chart=technical&amp;range=1y"')
    expect(html).toContain('data-chart-mode-link="technical"')
    expect(html).toContain('Technical chart')
    expect(html).not.toMatch(/underline/)
  })

  it('writes te-chart only for a click inside a mode link, and only a real mode', () => {
    const el = (mode: string | null) => ({ closest: (sel: string) => (sel === '[data-chart-mode-link]' && mode !== null ? { getAttribute: () => mode } : null) }) as unknown as EventTarget
    expect(modeCookieFor(el('technical'))).toBe('te-chart=technical; path=/; max-age=31536000; samesite=lax')
    expect(modeCookieFor(el('simple'))).toBe('te-chart=simple; path=/; max-age=31536000; samesite=lax')
    expect(modeCookieFor(el('evil; domain=x'))).toBeNull()
    expect(modeCookieFor(el(null))).toBeNull()
    expect(modeCookieFor(null)).toBeNull()
    expect(modeCookieFor({} as EventTarget)).toBeNull()
  })
})
