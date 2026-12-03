/* The pages' own metadata, called as Next calls it (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts).

   DEFAULT-DENY, proved two ways:
     · CALLED — the root layout's `generateMetadata` says `noindex` with the switch on or off; every public page's own
       `generateMetadata` says `index` only with the switch on, and always carries its bare canonical (`?about=` on
       /contact, the id form of /series/[id]) and its hreflang set; a series key that names nothing keeps `noindex`;
     · READ — of every page.tsx under app/[locale]/, exactly the public ones opt in (call `publicPageMetadata`,
       `legalMetadata` or `robotsFor`), none of them under an always-noindex prefix, and no page anywhere writes
       `index: true` by hand. The token pages, /waitlist, /mfa, /forgot, the account pages and every signed-in area keep
       the layout's `noindex` because they say nothing — which is the point.

   Every read and every component is stubbed: this file asks for metadata, never for a render. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isNoindexAlways, NOINDEX } from '@/lib/site/metadata'

const s = vi.hoisted(() => ({ headline: null as null | { code: string; displayName: string } }))

/** A translator that answers `<locale>:<namespace>.<key>`, so every string says where it came from. */
function tr(locale: string, ns: string) {
  const at = (key: string) => `${locale}:${ns ? `${ns}.` : ''}${key}`
  return Object.assign((key: string, values?: Record<string, unknown>) => `${at(key)}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: at, rich: at })
}

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async (arg?: string | { locale?: string; namespace?: string }) => (typeof arg === 'object' ? tr(arg.locale ?? 'en', arg.namespace ?? '') : tr('en', arg ?? '')),
  getMessages: async () => ({}),
  getTimeZone: async () => 'UTC',
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, has: () => false }) }))
vi.mock('@/app/fonts', () => ({ fontVariables: '', body: {}, data: {} }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => h('a', { href }, children),
  redirect: () => {
    throw new Error('redirect')
  },
}))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => null, NotSignedIn: class extends Error {}, NotPermitted: class extends Error {} }))
vi.mock('@/lib/auth/landing', () => ({ landingFor: () => '/register' }))
vi.mock('@/lib/auth/step-up', () => ({ safeNextPath: (x: unknown) => x }))
vi.mock('@/lib/queries/auth/shell', () => ({ authedShellData: async () => ({}) }))
vi.mock('@/lib/queries/index/public', () => ({ currentHeadline: async () => s.headline, publishedSeries: async () => [] }))
vi.mock('@/lib/charts/entitlement', () => ({ viewerOf: async () => ({}), audienceFor: () => ({}), isRefused: () => false, accessLine: () => null }))
vi.mock('@/lib/charts/for', () => ({ activityFor: async () => null, capabilitiesFor: () => ({}), chartFor: async () => ({ ok: false }), comparableFor: async () => [], compareFor: async () => null }))
const Stub = ({ children }: { children?: ReactNode }) => h('div', null, children)
vi.mock('@/components/app/shell', () => ({ Shell: Stub }))
vi.mock('@/components/auth/auth-card', () => ({ AuthCard: Stub, SignedOutFrame: Stub, JoinWaitlistLine: Stub }))
vi.mock('@/components/auth/login-form', () => ({ LoginForm: Stub }))
vi.mock('@/components/auth/signup-form', () => ({ SignupForm: Stub }))
vi.mock('@/components/auth/lead-form', () => ({ LeadForm: Stub }))
vi.mock('@/components/auth/password-field', () => ({ PasswordFieldProvider: Stub }))
vi.mock('@/components/index/published-table', () => ({ PublishedTable: Stub, publishedTableLabels: async () => ({}), latestAsOf: () => null }))
vi.mock('@/components/charts/series-chart', () => ({ SeriesChart: Stub }))
vi.mock('@/components/charts/chart-link', () => ({ ChartLink: Stub }))
vi.mock('@/components/charts/technical/panel/facts', () => ({ Facts: Stub, PanelHeading: Stub }))
for (const m of ['hero-scene', 'how-scene', 'who-for', 'closing', 'beacon', 'landing-frame', 'hero-tiles/providers', 'how-frames/buy', 'how-frames/consent', 'how-frames/offer', 'how-frames/paid']) {
  vi.doMock(`@/components/landing/${m}`, () => ({ HeroScene: Stub, HowScene: Stub, WhoFor: Stub, Closing: Stub, Beacon: Stub, LandingFrame: Stub, ProvidersTile: Stub, BuyFrame: Stub, ConsentFrame: Stub, OfferFrame: Stub, PaidFrame: Stub }))
}

type Meta = { robots?: unknown; title?: unknown; description?: unknown; alternates?: { canonical?: unknown; languages?: Record<string, unknown> } | null; openGraph?: unknown }
type Gen = (p: { params: Promise<Record<string, string>>; searchParams?: Promise<Record<string, string>> }) => Promise<Meta>
const gen = async (file: string): Promise<Gen> => ((await import(file)) as { generateMetadata: Gen }).generateMetadata

const call = (g: Gen, params: Record<string, string>, searchParams: Record<string, string> = {}) => g({ params: Promise.resolve(params), searchParams: Promise.resolve(searchParams) })

beforeEach(() => {
  vi.stubEnv('BETTER_AUTH_URL', 'https://exchangeof.ai')
  vi.stubEnv('SITE_INDEXING', '')
  s.headline = null
})
afterEach(() => vi.unstubAllEnvs())

describe('the root layout: noindex whatever the switch says', () => {
  it('says noindex with the switch on or off, and describes the site with the hero line in the page locale', async () => {
    const g = await gen('@/app/[locale]/layout')
    for (const v of ['', 'on']) {
      vi.stubEnv('SITE_INDEXING', v)
      const m = await call(g, { locale: 'tr' })
      expect(m.robots, `SITE_INDEXING=${v}`).toEqual(NOINDEX)
      expect(m.description).toBe('tr:landing.hero.lede')
      expect(m.openGraph).toMatchObject({ locale: 'tr_TR', images: [{ url: '/og/landing.png', alt: 'tr:landing.meta.ogAlt' }] })
    }
  })
})

/** Each public page: its module, its params, the bare path its canonical must carry, and its title. */
const PUBLIC: { name: string; file: string; params?: Record<string, string>; search?: Record<string, string>; path: string; title: unknown }[] = [
  { name: '/', file: '@/app/[locale]/(landing)/page', path: '', title: { absolute: 'tr:landing.title' } },
  { name: '/method', file: '@/app/[locale]/method/page', path: '/method', title: 'tr:method.title' },
  { name: '/series', file: '@/app/[locale]/series/page', path: '/series', title: 'tr:index.prices.title' },
  { name: '/contact', file: '@/app/[locale]/(auth)/contact/page', path: '/contact', title: 'tr:auth.contact.titleContact' },
  { name: '/contact?about=waitlist', file: '@/app/[locale]/(auth)/contact/page', search: { about: 'waitlist' }, path: '/contact', title: 'tr:auth.contact.titleWaitlist' },
  { name: '/contact?about=provider', file: '@/app/[locale]/(auth)/contact/page', search: { about: 'provider' }, path: '/contact', title: 'tr:auth.contact.titleProvider' },
  { name: '/login', file: '@/app/[locale]/(auth)/login/page', path: '/login', title: 'tr:auth.login.title' },
  { name: '/signup', file: '@/app/[locale]/(auth)/signup/page', path: '/signup', title: 'tr:auth.signup.title' },
  { name: '/legal/privacy', file: '@/app/[locale]/legal/privacy/page', path: '/legal/privacy', title: 'tr:legal.privacy.title' },
  { name: '/legal/terms', file: '@/app/[locale]/legal/terms/page', path: '/legal/terms', title: 'tr:legal.terms.title' },
  { name: '/legal/cookies', file: '@/app/[locale]/legal/cookies/page', path: '/legal/cookies', title: 'tr:legal.cookies.title' },
  { name: '/legal/kvkk', file: '@/app/[locale]/legal/kvkk/page', path: '/legal/kvkk', title: 'tr:legal.kvkk.title' },
]

describe('a public page lifts noindex only with the switch on, and canonicalises to its bare path', () => {
  it.each(PUBLIC)('$name', async ({ file, params, search, path, title }) => {
    const g = await gen(file)
    const off = await call(g, { locale: 'tr', ...params }, search)
    expect(off.robots).toEqual({ index: false, follow: false })
    vi.stubEnv('SITE_INDEXING', 'on')
    const on = await call(g, { locale: 'tr', ...params }, search)
    expect(on.robots).toEqual({ index: true, follow: true })
    expect(on.title).toEqual(title)
    expect(on.alternates?.canonical).toBe(`https://exchangeof.ai/tr${path}`)
    expect(on.alternates?.languages).toEqual({ en: `https://exchangeof.ai/en${path}`, tr: `https://exchangeof.ai/tr${path}`, 'x-default': `https://exchangeof.ai/en${path}` })
    expect(typeof on.description).toBe('string')
    expect(on.openGraph).toMatchObject({ url: `https://exchangeof.ai/tr${path}`, images: [{ url: '/og/landing.png', alt: 'tr:landing.meta.ogAlt' }] })
  })

  it('the legal pages read their one-line description from legal.meta, beside the documents', async () => {
    for (const kind of ['privacy', 'terms', 'cookies', 'kvkk']) {
      const m = await call(await gen(`@/app/[locale]/legal/${kind}/page`), { locale: 'en' })
      expect(m.description).toBe(`en:legal.meta.${kind}`)
    }
  })
})

describe('/series/[id]', () => {
  it('a published series: its name, its description, and the code as the canonical, whatever key opened it', async () => {
    vi.stubEnv('SITE_INDEXING', 'on')
    s.headline = { code: 'TE.openai_gc.us-east.D2.6-12', displayName: 'OpenAI committed capacity' }
    const g = await gen('@/app/[locale]/series/[id]/page')
    const m = await call(g, { locale: 'en', id: '0b6f2a52-5d3e-4d0e-9a51-0f1a2b3c4d5e' })
    expect(m.title).toBe('OpenAI committed capacity')
    expect(m.description).toBe('en:index.meta.series{"name":"OpenAI committed capacity"}')
    expect(m.alternates?.canonical).toBe('https://exchangeof.ai/en/series/TE.openai_gc.us-east.D2.6-12')
    expect(m.robots).toEqual({ index: true, follow: true })
  })

  it('a key that names no published series keeps noindex, switch on or not', async () => {
    vi.stubEnv('SITE_INDEXING', 'on')
    const m = await call(await gen('@/app/[locale]/series/[id]/page'), { locale: 'en', id: 'nothing' })
    expect(m.robots).toEqual(NOINDEX)
    expect(m.alternates).toBeUndefined()
  })
})

/* ── READ: which pages opt in ────────────────────────────────────────────────────────────── */

const ROOT = process.cwd()
const BASE = 'app/[locale]/'

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p).split(sep).join('/'))
  }
  return out
}

/** A page file's URL: route groups dropped, `[x]` → `:x` (tests/perimeter/page-census.test.ts `urlOf`). */
function urlOf(file: string): string {
  const segs = file
    .slice(BASE.length)
    .replace(/\/?page\.tsx$/, '')
    .split('/')
    .filter((x) => x !== '' && !/^\(.*\)$/.test(x))
    .map((x) => (/^\[.+\]$/.test(x) ? `:${x.slice(1, -1)}` : x))
  return `/${segs.join('/')}`
}

const PAGES = walk(join(ROOT, 'app', '[locale]')).filter((f) => f.endsWith('/page.tsx'))
const code = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const OPTS_IN = /\b(publicPageMetadata|legalMetadata|robotsFor)\(/

describe('default-deny, read from the tree', () => {
  it('finds the page tree (not vacuous)', () => {
    expect(PAGES.length).toBeGreaterThan(45)
  })

  it('exactly the public pages opt in, and none of them is under an always-noindex prefix', () => {
    const optIn = PAGES.filter((f) => OPTS_IN.test(code(f))).map(urlOf).sort()
    expect(optIn).toEqual(['/', '/contact', '/legal/cookies', '/legal/kvkk', '/legal/privacy', '/legal/terms', '/login', '/method', '/series', '/series/:id', '/signup'])
    for (const u of optIn) expect(isNoindexAlways(u), u).toBe(false)
  })

  it('the always-noindex pages say nothing, so they keep the layout noindex', () => {
    const quiet = PAGES.filter((f) => isNoindexAlways(urlOf(f)))
    expect(quiet.map(urlOf)).toEqual(expect.arrayContaining(['/waitlist', '/mfa', '/forgot', '/reset/:token', '/verify/:token', '/invite/:token', '/account/security', '/market']))
    for (const f of quiet) expect(code(f), f).not.toMatch(OPTS_IN)
  })

  it('no page writes index: true by hand', () => {
    for (const f of [...PAGES, ...walk(join(ROOT, 'app', '[locale]')).filter((x) => x.endsWith('/layout.tsx'))]) expect(code(f), f).not.toMatch(/\bindex\s*:\s*true\b/)
  })
})
