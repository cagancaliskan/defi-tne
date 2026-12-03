/* app/robots.ts and app/sitemap.ts (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts).

     · robots.txt: switch off disallows everything; switch on allows everything else; either way every always-noindex
       prefix is disallowed by name and the sitemap is named on the site's URL;
     · the sitemap: every public page in both locales with its hreflang set, then `/series/<code>` per published
       series from the stranger's reader (a delisted one is left out); `lastModified` is the series' published day,
       Prices carries the newest of them, and a page with no dated content carries none — never the clock. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ series: [] as { code: string; asOf: string; delistedAt: string | null }[], reads: 0 }))

vi.mock('@/lib/queries/index/public', () => ({
  publishedSeries: async () => {
    s.reads++
    return s.series
  },
}))

const { default: robots } = await import('@/app/robots')
const { default: sitemap } = await import('@/app/sitemap')

beforeEach(() => {
  vi.stubEnv('BETTER_AUTH_URL', 'https://exchangeof.ai')
  s.series = []
  s.reads = 0
})
afterEach(() => vi.unstubAllEnvs())

describe('robots.txt', () => {
  it('switch off (the default): disallow everything, the always-noindex prefixes named too, the sitemap named', () => {
    vi.stubEnv('SITE_INDEXING', '')
    const r = robots()
    const rules = [r.rules].flat()
    expect(rules).toHaveLength(1)
    expect(rules[0]?.userAgent).toBe('*')
    expect(rules[0]?.allow).toBeUndefined()
    const disallow = [rules[0]?.disallow].flat()
    expect(disallow[0]).toBe('/')
    for (const p of ['/en/reset', '/tr/verify', '/en/register', '/r/', '/api/']) expect(disallow, p).toContain(p)
    expect(r.sitemap).toBe('https://exchangeof.ai/sitemap.xml')
  })

  it('switch on: allow the rest, never the always-noindex prefixes', () => {
    vi.stubEnv('SITE_INDEXING', 'on')
    const rules = [robots().rules].flat()
    expect(rules[0]?.allow).toBe('/')
    const disallow = [rules[0]?.disallow].flat()
    expect(disallow).not.toContain('/')
    for (const p of ['/en/reset', '/tr/waitlist', '/en/mfa', '/en/account', '/tr/market', '/en/dev', '/r/', '/api/']) expect(disallow, p).toContain(p)
  })
})

describe('the sitemap', () => {
  it('lists every public page in both locales, each with en, tr and x-default', async () => {
    const map = await sitemap()
    const urls = map.map((e) => e.url)
    for (const path of ['', '/method', '/series', '/contact', '/legal/privacy', '/legal/terms', '/legal/cookies', '/legal/kvkk']) {
      for (const l of ['en', 'tr']) expect(urls, `${l}${path}`).toContain(`https://exchangeof.ai/${l}${path}`)
    }
    expect(map).toHaveLength(16)
    const method = map.find((e) => e.url === 'https://exchangeof.ai/tr/method')
    expect(method?.alternates?.languages).toEqual({ en: 'https://exchangeof.ai/en/method', tr: 'https://exchangeof.ai/tr/method', 'x-default': 'https://exchangeof.ai/en/method' })
    // Nothing dated, nothing invented: no published series, no lastModified anywhere.
    expect(map.filter((e) => 'lastModified' in e)).toEqual([])
    expect(urls.some((u) => /\/(login|signup|waitlist|reset|register|market)\b/.test(u))).toBe(false)
  })

  it('adds /series/<code> per published series, dated by its published day; Prices takes the newest; delisted is left out', async () => {
    s.series = [
      { code: 'TE.b', asOf: '2026-10-16', delistedAt: null },
      { code: 'TE.a', asOf: '2026-10-17', delistedAt: null },
      { code: 'TE.gone', asOf: '2026-10-18', delistedAt: '2026-10-18T09:00:00.000Z' },
    ]
    const map = await sitemap()
    expect(s.reads).toBe(1)
    expect(map).toHaveLength(16 + 4)
    expect(map.find((e) => e.url === 'https://exchangeof.ai/en/series/TE.a')?.lastModified).toBe('2026-10-17')
    expect(map.find((e) => e.url === 'https://exchangeof.ai/tr/series/TE.b')?.lastModified).toBe('2026-10-16')
    expect(map.find((e) => e.url === 'https://exchangeof.ai/en/series')?.lastModified).toBe('2026-10-17')
    expect(map.some((e) => e.url.includes('TE.gone'))).toBe(false)
    expect(map.find((e) => e.url === 'https://exchangeof.ai/en/method')).not.toHaveProperty('lastModified')
    expect(map.find((e) => e.url === 'https://exchangeof.ai/tr/series/TE.b')?.alternates?.languages?.['x-default']).toBe('https://exchangeof.ai/en/series/TE.b')
  })
})
