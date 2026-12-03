import { robotsFor, isNoindexAlways, NOINDEX_ALWAYS, PUBLIC_ROUTES, disallowedPrefixes, alternatesFor, siteUrl, indexable, sitePath } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/site/metadata'
const off = {} as Record<string, string | undefined>
const on = { SITE_INDEXING: 'on' } as Record<string, string | undefined>
console.log('NOINDEX_ALWAYS', JSON.stringify(NOINDEX_ALWAYS))
console.log('PUBLIC_ROUTES', JSON.stringify(PUBLIC_ROUTES))
console.log('disallowed', JSON.stringify(disallowedPrefixes()))
const probes = ['/', '/method', '/series', '/series/abc', '/contact', '/contact?about=waitlist', '/legal/privacy', '/legal/kvkk', '/login', '/signup', '/en/method', '/tr/series/x', '/reset', '/reset/tok', '/verify/t', '/invite/t', '/subscribe/t', '/unsubscribe/t', '/waitlist', '/mfa', '/forgot', '/account/security', '/dev/components', '/r/abc', '/api/health', '/market', '/desk', '/index', '/index/series/x', '/provider', '/admin', '/regulator', '/compliance', '/register', '/settings']
for (const p of probes) console.log(p.padEnd(28), 'off', JSON.stringify(robotsFor(p, off)), 'on', JSON.stringify(robotsFor(p, on)), 'always', isNoindexAlways(p))
for (const v of ['on', 'ON', 'true', '1', ' on', '']) console.log('switch', JSON.stringify(v), indexable({ SITE_INDEXING: v }))
console.log(JSON.stringify(alternatesFor('/contact?about=waitlist', 'tr', { BETTER_AUTH_URL: 'http://example.com', APP_ENV: 'staging' })))
console.log(siteUrl({ BETTER_AUTH_URL: 'http://example.com/x?y', APP_ENV: 'staging' }), siteUrl({ BETTER_AUTH_URL: 'http://example.com' }), siteUrl({}))
