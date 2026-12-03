/* The proxy's perimeter, round 2 (SECURITY-R2 SEC2-021, SEC2-020). tests/unit/lib/action-body-cap.test.ts
   holds round 1 (SEC-061): a signed-out Server Action post over 2 MB, or with no declared length,
   is refused unless a server-signed session cookie comes with it.

   SEC2-021 found three doors round that cap, and this file holds each one shut:
     · no `Next-Action` header — Next parses ANY multipart POST to a page as a possible action,
       so the cap weighs a multipart POST whether or not it names one (a urlencoded one Next never
       reads, and nor does the cap);
     · a chunked body — `transfer-encoding` means no length to trust, whatever `content-length`
       also says;
     · `/r/*` and dotted paths — proxy.ts's matcher now reaches them for an action-shaped POST,
       the proxy refuses the big signed-out one there, and hands anything else on WITHOUT the
       locale redirect those paths never had.
   And SEC2-020: no admin page sends a Referer (next.config.ts). */
import { createHmac } from 'node:crypto'
import { unstable_doesMiddlewareMatch, unstable_getResponseFromNextConfig } from 'next/experimental/testing/server'
import { NextRequest } from 'next/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { isActionShapedPost, isLocalisedPagePath, oversizedSignedOutAction, SIGNED_OUT_ACTION_BODY_LIMIT } from '@/lib/http/action-body-cap'

/* next-intl's ESM build imports `next/server` bare, which plain Node resolution refuses here. The
   locale router is not what is under test — only that the proxy never hands it a path it does not
   route — so it is stood in for by one that redirects, which the assertions below would see. */
vi.mock('next-intl/middleware', () => ({
  default: () => () => new Response(null, { status: 307, headers: { location: 'http://localhost:3000/en/intl-was-called' } }),
}))

const SECRET = 'a'.repeat(64)
const signed = (token: string) => encodeURIComponent(`${token}.${createHmac('sha256', SECRET).update(token).digest('base64')}`)
const req = (h: Record<string, string>, method = 'POST') => ({ method, headers: new Headers(h) })
const BIG = String(26 * 1024 * 1024)
const SMALL = '1024'
const MULTIPART = 'multipart/form-data; boundary=----WebKitFormBoundaryAbCdEf'

describe('SEC2-021: which posts the cap weighs', () => {
  it('a POST naming an action, or any multipart POST; nothing else', () => {
    expect(isActionShapedPost(req({ 'next-action': 'x' }))).toBe(true)
    expect(isActionShapedPost(req({ 'content-type': MULTIPART }))).toBe(true)
    expect(isActionShapedPost(req({ 'content-type': 'application/x-www-form-urlencoded' }))).toBe(false)
    expect(isActionShapedPost(req({ 'content-type': 'application/json' }))).toBe(false)
    expect(isActionShapedPost(req({ 'content-type': MULTIPART }, 'GET'))).toBe(false)
  })
})

describe('SEC2-021: door one — a multipart POST with no Next-Action header', () => {
  it('26 MB, signed out → 413', () => {
    const r = oversizedSignedOutAction(req({ 'content-type': MULTIPART, 'content-length': BIG }), SECRET)
    expect(r?.status).toBe(413)
    expect(r?.headers.get('cache-control')).toBe('no-store')
  })

  it('small, signed out → through (a no-JavaScript sign-in form still posts)', () => {
    expect(oversizedSignedOutAction(req({ 'content-type': MULTIPART, 'content-length': SMALL }), SECRET)).toBeNull()
  })

  it('26 MB with a server-signed session cookie → through (the signed-in uploads)', () => {
    expect(oversizedSignedOutAction(req({ 'content-type': MULTIPART, 'content-length': BIG, cookie: `better-auth.session_token=${signed('tok123')}` }), SECRET)).toBeNull()
  })

  it('a urlencoded POST is not an action Next reads, so the cap leaves it alone', () => {
    expect(oversizedSignedOutAction(req({ 'content-type': 'application/x-www-form-urlencoded', 'content-length': BIG }), SECRET)).toBeNull()
  })
})

describe('SEC2-021: door two — a chunked body', () => {
  it('chunked with no length, signed out → 413, with or without Next-Action', () => {
    expect(oversizedSignedOutAction(req({ 'content-type': MULTIPART, 'transfer-encoding': 'chunked' }), SECRET)?.status).toBe(413)
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'transfer-encoding': 'chunked' }), SECRET)?.status).toBe(413)
  })

  it('chunked beside a small content-length is still no length to trust → 413', () => {
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'transfer-encoding': 'chunked', 'content-length': SMALL }), SECRET)?.status).toBe(413)
  })

  it('the limit itself is unchanged: 2 MB passes, one byte more does not', () => {
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': String(SIGNED_OUT_ACTION_BODY_LIMIT) }), SECRET)).toBeNull()
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': String(SIGNED_OUT_ACTION_BODY_LIMIT + 1) }), SECRET)?.status).toBe(413)
  })
})

describe('SEC2-021: door three — /r/* and dotted paths meet the cap', () => {
  let config: typeof import('@/proxy')['config']
  let proxy: typeof import('@/proxy')['default']
  beforeAll(async () => {
    const m = await import('@/proxy')
    config = m.config
    proxy = m.default
    process.env.BETTER_AUTH_SECRET ??= SECRET
  })
  const matches = (url: string, headers: Record<string, string> = {}) => unstable_doesMiddlewareMatch({ config, url, headers })

  it('the matcher reaches an action-shaped POST on /r/x and on /en/a.b', () => {
    expect(matches('/r/x', { 'next-action': 'abc' })).toBe(true)
    expect(matches('/r/x', { 'content-type': MULTIPART })).toBe(true)
    expect(matches('/en/a.b', { 'next-action': 'abc' })).toBe(true)
    expect(matches('/en/a.b', { 'content-type': MULTIPART })).toBe(true)
  })

  it('and nothing else new: a plain request to those paths, /api and /_next stay outside', () => {
    expect(matches('/r/x')).toBe(false)
    expect(matches('/en/a.b')).toBe(false)
    expect(matches('/favicon.ico')).toBe(false)
    expect(matches('/api/auth/sign-in/email', { 'next-action': 'abc' })).toBe(false)
    expect(matches('/_next/static/chunk.js', { 'content-type': MULTIPART })).toBe(false)
    // The locale branch is as it was.
    expect(matches('/')).toBe(true)
    expect(matches('/en/register')).toBe(true)
  })

  it('the locale-router test mirrors the first branch', () => {
    for (const p of ['/', '/en', '/en/register', '/tr/market/listings/new']) expect(isLocalisedPagePath(p), p).toBe(true)
    for (const p of ['/r/x', '/en/a.b', '/api/x', '/_next/x', '/_vercel/x', '/robots.txt']) expect(isLocalisedPagePath(p), p).toBe(false)
  })

  const post = (path: string, h: Record<string, string>) => new NextRequest(new URL(path, 'http://localhost:3000'), { method: 'POST', headers: h })

  it('the proxy refuses a 26 MB signed-out multipart POST to /r/x and /en/a.b with 413', async () => {
    for (const path of ['/r/x', '/en/a.b']) {
      const res = await proxy(post(path, { 'content-type': MULTIPART, 'content-length': BIG }))
      expect(res.status, path).toBe(413)
    }
  })

  it('a small action post there goes on untouched — no locale redirect for a path that never had one', async () => {
    for (const path of ['/r/x', '/en/a.b']) {
      const res = await proxy(post(path, { 'content-type': MULTIPART, 'content-length': SMALL }))
      expect(res.status, path).toBe(200)
      expect(res.headers.get('location'), path).toBeNull()
      expect(res.headers.get('x-middleware-next'), path).toBe('1')
    }
  })

  it('a localised page still goes to the locale router, after the cap', async () => {
    const res = await proxy(post('/register', { 'content-type': MULTIPART, 'content-length': SMALL }))
    expect(res.headers.get('location')).toBe('http://localhost:3000/en/intl-was-called')
    expect((await proxy(post('/en/login', { 'next-action': 'abc', 'content-length': BIG }))).status).toBe(413)
  })
})

describe('SEC2-020: no Referer leaves an admin page', () => {
  let nextConfig: Parameters<typeof unstable_getResponseFromNextConfig>[0]['nextConfig']
  beforeAll(async () => {
    nextConfig = (await import('@/next.config')).default
  })
  const policy = async (url: string) => (await unstable_getResponseFromNextConfig({ url, nextConfig })).headers.get('referrer-policy')

  it.each(['/en/admin', '/tr/admin/users?q=someone%40example.com', '/en/admin/orgs/x', '/admin/users?q=a'])('%s → no-referrer', async (path) => {
    expect(await policy(`https://app.example${path}`)).toBe('no-referrer')
  })

  it.each(['/en/register', '/tr/desk', '/en/administration'])('%s keeps the global policy', async (path) => {
    expect(await policy(`https://app.example${path}`)).toBe('strict-origin-when-cross-origin')
  })
})
