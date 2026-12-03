/* lib/site/metadata.ts — the public site as search engines and link previews read it (go-live phase 1, lane A,
   18 Oct 2026; work/prod/PLAN.md item A).

     · THE SWITCH: `SITE_INDEXING=on`, exactly, and nothing else turns indexing on;
     · the site's URL: the app URL, https in the hardened tiers, an origin with no path;
     · THE ALWAYS-NOINDEX LIST, by name, and what it covers (a path and everything under it, localised or not, with a
       query or without) — and what it does not (every public page);
     · robots per page: `index` only when the switch is on AND the path is not always-noindex;
     · the canonical and hreflang set: absolute, `x-default` → English, a query variant canonicalises to the bare path;
     · robots.txt's prefixes never hide a public page (a Disallow line is a raw prefix);
     · the site defaults say `noindex` whatever the switch says (DEFAULT-DENY), and carry the one Open Graph image. */
import { describe, expect, it } from 'vitest'

import { routes, withQuery } from '@/lib/routes'
import {
  NOINDEX,
  NOINDEX_ALWAYS,
  OG_IMAGE,
  PUBLIC_ROUTES,
  alternatesFor,
  disallowedPrefixes,
  indexable,
  isNoindexAlways,
  localizedPath,
  pageMetadata,
  robotsFor,
  siteMetadata,
  sitePath,
  siteUrl,
} from '@/lib/site/metadata'

const SITE = { BETTER_AUTH_URL: 'https://exchangeof.ai' }
const ON = { ...SITE, SITE_INDEXING: 'on' }

describe('the switch', () => {
  it('is on only for SITE_INDEXING=on, exactly', () => {
    expect(indexable({})).toBe(false)
    expect(indexable({ SITE_INDEXING: '' })).toBe(false)
    for (const v of ['ON', 'true', '1', 'yes', ' on', 'on ', 'off']) expect(indexable({ SITE_INDEXING: v }), v).toBe(false)
    expect(indexable({ SITE_INDEXING: 'on' })).toBe(true)
  })
})

describe('siteUrl', () => {
  it('is the app URL as an origin: BETTER_AUTH_URL, then NEXT_PUBLIC_APP_URL, then localhost', () => {
    expect(siteUrl({ BETTER_AUTH_URL: 'https://exchangeof.ai/', NEXT_PUBLIC_APP_URL: 'https://other.example' })).toBe('https://exchangeof.ai')
    expect(siteUrl({ NEXT_PUBLIC_APP_URL: 'https://app.exchangeof.ai/some/path' })).toBe('https://app.exchangeof.ai')
    expect(siteUrl({})).toBe('http://localhost:3000')
  })

  it('is https in the hardened tiers, whatever the variable says; dev keeps what it is given', () => {
    expect(siteUrl({ APP_ENV: 'staging', BETTER_AUTH_URL: 'http://exchangeof.ai' })).toBe('https://exchangeof.ai')
    expect(siteUrl({ APP_ENV: 'production', BETTER_AUTH_URL: 'http://exchangeof.ai' })).toBe('https://exchangeof.ai')
    expect(siteUrl({ APP_ENV: 'dev', BETTER_AUTH_URL: 'http://localhost:3100' })).toBe('http://localhost:3100')
  })

  it('falls back to localhost on a value that is not a URL', () => {
    expect(siteUrl({ BETTER_AUTH_URL: 'not a url', APP_ENV: 'dev' })).toBe('http://localhost:3000')
  })
})

describe('the always-noindex list', () => {
  it('names the token pages, the mid-flow steps, the own pages, every signed-in area, dev, the doors, /r and /api', () => {
    expect([...NOINDEX_ALWAYS].sort()).toEqual(
      [
        '/reset', '/verify', '/invite', '/subscribe', '/unsubscribe', '/waitlist', '/mfa', '/forgot',
        '/account', '/settings', '/register', '/market', '/desk', '/compliance', '/index', '/provider', '/admin', '/regulator',
        '/dev', '/go', '/back', '/r', '/api',
      ].sort(),
    )
  })

  it('covers a path and everything under it, localised or not, with a query or without', () => {
    for (const p of [
      routes.auth.reset('abc'), routes.auth.resetLegacy, '/en/verify/tok', '/tr/invite/tok', routes.auth.subscribe('t'), routes.auth.unsubscribe('t'),
      routes.auth.waitlist, '/tr/mfa', `${routes.auth.forgot}?x=1`, routes.account.security, routes.account.confirm, routes.settings.section('people'),
      routes.register.root, routes.market.view('money'), routes.desk.root, routes.compliance.records, routes.index.series('x'), routes.provider.root,
      routes.admin.orgs, routes.regulator, routes.dev.components, '/go/verify', '/back/verify', routes.outside.report('id'), '/api/health',
    ]) {
      expect(isNoindexAlways(p), p).toBe(true)
    }
  })

  it('covers no public page', () => {
    for (const p of [...PUBLIC_ROUTES, routes.series('TE.openai_gc.us-east.D2.6-12'), routes.auth.login, routes.auth.signup, '/en', '/tr/series']) {
      expect(isNoindexAlways(p), p).toBe(false)
    }
  })
})

describe('robots per page', () => {
  it('switch off: noindex everywhere, public pages included', () => {
    for (const p of [...PUBLIC_ROUTES, routes.auth.waitlist]) expect(robotsFor(p, SITE), p).toEqual({ index: false, follow: false })
  })

  it('switch on: index for a public page, never for an always-noindex one', () => {
    for (const p of PUBLIC_ROUTES) expect(robotsFor(p, ON), p).toEqual({ index: true, follow: true })
    expect(robotsFor(routes.series('X'), ON)).toEqual({ index: true, follow: true })
    for (const p of [routes.auth.reset('t'), routes.auth.mfa, routes.market.root, '/api/health']) expect(robotsFor(p, ON), p).toEqual({ index: false, follow: false })
  })
})

describe('canonical and hreflang', () => {
  it('reads a path without its locale, query, fragment or trailing slash', () => {
    expect(sitePath('/tr/method/')).toBe('/method')
    expect(sitePath('/en')).toBe('/')
    expect(sitePath('/contact?about=waitlist#form')).toBe('/contact')
    expect(localizedPath('tr', '/')).toBe('/tr')
    expect(localizedPath('en', routes.method)).toBe('/en/method')
  })

  it('is absolute, in the page locale, with en, tr and x-default → English', () => {
    expect(alternatesFor(routes.method, 'tr', SITE)).toEqual({
      canonical: 'https://exchangeof.ai/tr/method',
      languages: { en: 'https://exchangeof.ai/en/method', tr: 'https://exchangeof.ai/tr/method', 'x-default': 'https://exchangeof.ai/en/method' },
    })
    expect(alternatesFor(routes.home, 'en', SITE).canonical).toBe('https://exchangeof.ai/en')
    expect(alternatesFor(routes.home, 'tr', SITE).languages['x-default']).toBe('https://exchangeof.ai/en')
  })

  it('a query variant canonicalises to the bare path', () => {
    expect(alternatesFor(routes.joinWaitlist(), 'en', SITE).canonical).toBe('https://exchangeof.ai/en/contact')
    expect(alternatesFor(routes.forProviders(), 'tr', SITE).canonical).toBe('https://exchangeof.ai/tr/contact')
    expect(alternatesFor(withQuery(routes.series('X'), { chart: 'technical' }), 'en', SITE).canonical).toBe('https://exchangeof.ai/en/series/X')
    expect(alternatesFor(withQuery(routes.auth.signup, { kind: 'personal' }), 'en', SITE).languages.tr).toBe('https://exchangeof.ai/tr/signup')
  })
})

describe('robots.txt prefixes', () => {
  it('name every always-noindex prefix under each locale, and /r/ and /api/ without one', () => {
    const d = disallowedPrefixes()
    for (const p of ['/en/reset', '/tr/reset', '/en/waitlist', '/tr/market', '/en/account', '/en/dev', '/r/', '/api/']) expect(d, p).toContain(p)
    expect(d).not.toContain('/en/r')
    expect(d).not.toContain('/en/api')
  })

  it('never hide a public page (a Disallow line is a raw prefix)', () => {
    const d = disallowedPrefixes()
    const pub = ['en', 'tr'].flatMap((l) => [...PUBLIC_ROUTES, routes.series('TE.openai_gc.us-east.D2.6-12'), routes.auth.login, routes.auth.signup].map((p) => localizedPath(l as 'en' | 'tr', p)))
    for (const url of pub) expect(d.filter((prefix) => url.startsWith(prefix)), url).toEqual([])
  })
})

describe('the site defaults and a public page', () => {
  it('the defaults say noindex whatever the switch says, and carry the base, template, card and icons', () => {
    for (const env of [SITE, ON]) {
      const m = siteMetadata({ locale: 'tr', description: 'd', ogAlt: 'alt' }, env)
      expect(m.robots).toEqual(NOINDEX)
      expect(String(m.metadataBase)).toBe('https://exchangeof.ai/')
      expect(m.title).toEqual({ default: 'Exchange of AI', template: '%s — Exchange of AI' })
      expect(m.description).toBe('d')
      expect(m.openGraph).toMatchObject({ siteName: 'Exchange of AI', locale: 'tr_TR', alternateLocale: ['en_GB'], images: [{ url: '/og/landing.png', width: 1200, height: 630, alt: 'alt' }] })
      expect(m.twitter).toMatchObject({ card: 'summary_large_image', images: [{ url: OG_IMAGE.url, alt: 'alt' }] })
      expect(JSON.stringify(m.icons)).toContain('/icon.svg')
      expect(JSON.stringify(m.icons)).toContain('/apple-icon.png')
      expect(JSON.stringify(m.icons)).toContain('/favicon.ico')
    }
  })

  it('a public page lifts noindex only with the switch on, and carries its own card', () => {
    const page = { locale: 'en' as const, path: routes.method, title: 'Method', description: 'How', ogAlt: 'alt' }
    expect(pageMetadata(page, SITE).robots).toEqual({ index: false, follow: false })
    const on = pageMetadata(page, ON)
    expect(on.robots).toEqual({ index: true, follow: true })
    expect(on.title).toBe('Method')
    expect(on.alternates?.canonical).toBe('https://exchangeof.ai/en/method')
    expect(on.openGraph).toMatchObject({ title: 'Method — Exchange of AI', url: 'https://exchangeof.ai/en/method', images: [{ url: '/og/landing.png', alt: 'alt' }] })
    expect(pageMetadata({ ...page, path: routes.home, title: 'Exchange of AI', absoluteTitle: true }, ON).title).toEqual({ absolute: 'Exchange of AI' })
  })
})
