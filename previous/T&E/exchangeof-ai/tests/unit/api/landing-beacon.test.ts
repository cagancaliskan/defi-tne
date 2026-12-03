/* POST /api/v1/landing/beacon, the handler alone (Round 3 · Stage 10, lane C; landing plan §6). The
   database half is tests/db/landing-beacon.test.ts; here the throttle and the write are stood in
   for, so every refusal can be seen to write nothing:

     · a good body (`text/plain` or `application/json`) answers 204, is counted once, and takes one
       token from `landing.beacon:<coarse network>` (120 an hour) — never the raw address;
     · a bad body — not JSON, an extra key, an unknown event or locale, over the size cap, the
       wrong type, another site's post — answers 204 and writes nothing, not even a token;
     · a spent throttle and a database failure answer 204 too; nothing throws;
     · GET and OPTIONS answer 405; no answer sets a cookie, and every one says `private, no-store`. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const takeToken = vi.fn(async (_key: string, limit: number, windowMinutes: number) => ({ allowed: true, remaining: limit - 1, retryAfterMinutes: windowMinutes }))
const countLandingHit = vi.fn(async (hit: { event: string; locale: string }): Promise<void> => void hit)

vi.mock('@/lib/queries/auth/rate-limit', () => ({ takeToken: (...a: Parameters<typeof takeToken>) => takeToken(...a) }))
vi.mock('@/lib/landing/record', () => ({ countLandingHit: (...a: Parameters<typeof countLandingHit>) => countLandingHit(...a) }))

const { GET, OPTIONS, POST } = await import('@/app/api/v1/landing/beacon/route')
const { BEACON_BODY_LIMIT, LANDING_BEACON_PATH, beaconBody, parseBeacon } = await import('@/lib/landing/contract')

const URL_ = `http://localhost:3000${LANDING_BEACON_PATH}`
const SAME_ORIGIN = { host: 'localhost:3000', origin: 'http://localhost:3000', 'sec-fetch-site': 'same-origin', 'x-forwarded-for': '198.51.100.23' }

function post(body: string | Blob, headers: Record<string, string> = {}): Request {
  const type: Record<string, string> = typeof body === 'string' ? { 'content-type': 'text/plain;charset=UTF-8' } : {}
  return new Request(URL_, { method: 'POST', headers: { ...type, ...SAME_ORIGIN, ...headers }, body })
}

function expectBeaconAnswer(res: Response, status = 204) {
  expect(res.status).toBe(status)
  expect(res.headers.get('set-cookie')).toBeNull()
  expect(res.headers.get('cache-control')).toBe('private, no-store')
  expect(res.headers.get('vary')).toBe('Cookie')
}

beforeEach(() => {
  takeToken.mockClear()
  countLandingHit.mockClear()
})

describe('a good beacon', () => {
  it('as text/plain (a string sendBeacon): 204, one count, one token from the coarse network', async () => {
    const res = await POST(post('{"event":"view","locale":"en"}'))
    expectBeaconAnswer(res)
    expect(await res.text()).toBe('')
    expect(countLandingHit).toHaveBeenCalledTimes(1)
    expect(countLandingHit).toHaveBeenCalledWith({ event: 'view', locale: 'en' })
    expect(takeToken).toHaveBeenCalledTimes(1)
    expect(takeToken).toHaveBeenCalledWith('landing.beacon:198.51.100.0', 120, 60)
  })

  it('as application/json (a typed Blob): the band, in Turkish', async () => {
    const blob = new Blob([beaconBody({ event: 'band', locale: 'tr' })], { type: 'application/json' })
    expectBeaconAnswer(await POST(post(blob)))
    expect(countLandingHit).toHaveBeenCalledWith({ event: 'band', locale: 'tr' })
  })

  it('without Origin or Sec-Fetch-Site (no browser cross-site post): counted, left to the throttle', async () => {
    const req = new Request(URL_, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{"locale":"tr","event":"view"}' })
    expectBeaconAnswer(await POST(req))
    expect(countLandingHit).toHaveBeenCalledWith({ event: 'view', locale: 'tr' })
    expect(takeToken).toHaveBeenCalledWith('landing.beacon:unknown', 120, 60)
  })
})

describe('a bad beacon answers 204 and writes nothing', () => {
  const BAD: [string, () => Request][] = [
    ['not JSON', () => post('event=view&locale=en')],
    ['an empty body', () => post('')],
    ['a JSON array', () => post('["view","en"]')],
    ['an extra key (an identifier)', () => post('{"event":"view","locale":"en","id":"abc"}')],
    ['a missing key', () => post('{"event":"view"}')],
    ['an unknown event', () => post('{"event":"click","locale":"en"}')],
    ['an unknown locale', () => post('{"event":"view","locale":"de"}')],
    ['over the size cap', () => post(`{"event":"view","locale":"en","p":"${'x'.repeat(BEACON_BODY_LIMIT)}"}`)],
    ['a declared length over the cap', () => post('{"event":"view","locale":"en"}', { 'content-length': String(BEACON_BODY_LIMIT + 1) })],
    ['a form type', () => post('{"event":"view","locale":"en"}', { 'content-type': 'application/x-www-form-urlencoded' })],
    ['a multipart type', () => post('{"event":"view","locale":"en"}', { 'content-type': 'multipart/form-data; boundary=x' })],
    ['no type', () => new Request(URL_, { method: 'POST', headers: SAME_ORIGIN, body: new Uint8Array(new TextEncoder().encode('{"event":"view","locale":"en"}')) })],
    ['another site (Sec-Fetch-Site)', () => post('{"event":"view","locale":"en"}', { 'sec-fetch-site': 'cross-site' })],
    ['a sibling site (Sec-Fetch-Site)', () => post('{"event":"view","locale":"en"}', { 'sec-fetch-site': 'same-site' })],
    ['another Origin', () => post('{"event":"view","locale":"en"}', { origin: 'https://elsewhere.example', 'sec-fetch-site': '' })],
    ['an opaque Origin from a sandboxed frame', () => post('{"event":"view","locale":"en"}', { origin: 'null', 'sec-fetch-site': 'cross-site' })],
  ]

  it.each(BAD)('%s', async (_name, make) => {
    expectBeaconAnswer(await POST(make()))
    expect(countLandingHit).not.toHaveBeenCalled()
    expect(takeToken).not.toHaveBeenCalled()
  })
})

describe('a beacon that cannot be counted still answers 204 and never throws', () => {
  it('a spent throttle: no count', async () => {
    takeToken.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterMinutes: 60 })
    expectBeaconAnswer(await POST(post('{"event":"view","locale":"en"}')))
    expect(countLandingHit).not.toHaveBeenCalled()
  })

  it('the database failing (the throttle, or the count)', async () => {
    takeToken.mockRejectedValueOnce(Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' }))
    expectBeaconAnswer(await POST(post('{"event":"view","locale":"en"}')))
    countLandingHit.mockRejectedValueOnce(Object.assign(new Error('function missing'), { code: '42883' }))
    expectBeaconAnswer(await POST(post('{"event":"band","locale":"en"}')))
  })
})

describe('any other method', () => {
  it('GET and OPTIONS answer 405, no-store, no cookie', async () => {
    for (const res of [await GET(), await OPTIONS()]) {
      expectBeaconAnswer(res, 405)
      expect(await res.json()).toEqual({ error: 'method_not_allowed' })
    }
    expect(countLandingHit).not.toHaveBeenCalled()
  })
})

describe('the contract (lib/landing/contract.ts)', () => {
  it('round-trips what the page sends, and nothing else', () => {
    for (const event of ['view', 'band'] as const) {
      for (const locale of ['en', 'tr'] as const) expect(parseBeacon(beaconBody({ event, locale }))).toEqual({ event, locale })
    }
    expect(parseBeacon('null')).toBeNull()
    expect(parseBeacon('{"event":"view","locale":"en","event2":"band"}')).toBeNull()
    expect(beaconBody({ event: 'view', locale: 'en' }).length).toBeLessThanOrEqual(BEACON_BODY_LIMIT)
  })

  it('posts same-origin, outside the locale', () => {
    expect(LANDING_BEACON_PATH).toBe('/api/v1/landing/beacon')
  })
})
