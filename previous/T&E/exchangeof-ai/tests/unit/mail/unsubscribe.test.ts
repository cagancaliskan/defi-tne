/* POST /api/mail/unsubscribe/<token>, the handler alone (Round 4 · Part 3 · Stage A, lane L2; RFC 8058; connect-list
   row 34). The row's query (deleteByUnsubscribeToken) is the prices lane's and has its database test; here the throttle,
   the query and the audit are stood in for, so every refusal can be seen to change nothing:

     · the exact RFC 8058 body, urlencoded or multipart, answers 200 with no body, deletes the row once, takes one token
       from `mail.unsubscribe:<coarse network>` (never the raw address) and audits `public.prices.unsubscribed` with
       `source: one_click` and the address's hash;
     · a token that named no row answers 200 too (already unsubscribed), with a `link_invalid` audit row;
     · a token of the wrong shape 404; any other body — empty, a second pair, the wrong case, JSON, over the cap — 400,
       and nothing is read from or written to the database, not even a token;
     · a spent throttle 429, a database failure 500, both with a code and no row;
     · GET sends a person on to the page (303, same origin, the default language); OPTIONS 405; no answer sets a cookie
       and every answer says no-store. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const takeToken = vi.fn(async (_key: string, limit: number, windowMinutes: number) => ({ allowed: true, remaining: limit - 1, retryAfterMinutes: windowMinutes }))
const deleteByUnsubscribeToken = vi.fn(async (token: string): Promise<{ id: string; emailSha256: string } | null> => (token ? { id: 'sub-1', emailSha256: 'a'.repeat(64) } : null))
const writeAudit = vi.fn(async (input: unknown): Promise<string | null> => (input ? 'audit-1' : null))

vi.mock('@/lib/queries/auth/rate-limit', () => ({ takeToken: (...a: Parameters<typeof takeToken>) => takeToken(...a) }))
vi.mock('@/lib/jobs/prices-digest', () => ({ deleteByUnsubscribeToken: (...a: Parameters<typeof deleteByUnsubscribeToken>) => deleteByUnsubscribeToken(...a) }))
vi.mock('@/lib/queries/auth/audit', () => ({ writeAudit: (...a: Parameters<typeof writeAudit>) => writeAudit(...a) }))

const { GET, OPTIONS, POST } = await import('@/app/api/mail/unsubscribe/[token]/route')
const { ONE_CLICK_BODY, ONE_CLICK_UNSUBSCRIBE_PATH } = await import('@/lib/mail/rules')
const { ONE_CLICK_BODY_LIMIT, ONE_CLICK_NETWORK_LIMIT, ONE_CLICK_NETWORK_WINDOW_MINUTES } = await import('@/lib/mail/unsubscribe')

const TOKEN = 'A'.repeat(43)
const FROM_RECEIVER = { 'x-forwarded-for': '198.51.100.23' }

function url(token: string): string {
  return `http://localhost:3000${ONE_CLICK_UNSUBSCRIBE_PATH}/${token}`
}

function ctx(token: string) {
  return { params: Promise.resolve({ token }) }
}

function post(token: string, body: BodyInit | null, headers: Record<string, string> = {}): Promise<Response> {
  const req = new Request(url(token), { method: 'POST', headers: { ...FROM_RECEIVER, ...headers }, body })
  return POST(req, ctx(token))
}

function urlencoded(body: string, headers: Record<string, string> = {}): Promise<Response> {
  return post(TOKEN, body, { 'content-type': 'application/x-www-form-urlencoded', ...headers })
}

function expectAnswer(res: Response, status: number) {
  expect(res.status).toBe(status)
  expect(res.headers.get('set-cookie')).toBeNull()
  expect(res.headers.get('cache-control')).toBe('no-store')
}

function expectNothingTouched() {
  expect(takeToken).not.toHaveBeenCalled()
  expect(deleteByUnsubscribeToken).not.toHaveBeenCalled()
  expect(writeAudit).not.toHaveBeenCalled()
}

beforeEach(() => {
  takeToken.mockClear()
  deleteByUnsubscribeToken.mockClear()
  writeAudit.mockClear()
  takeToken.mockImplementation(async (_key, limit, windowMinutes) => ({ allowed: true, remaining: limit - 1, retryAfterMinutes: windowMinutes }))
  deleteByUnsubscribeToken.mockImplementation(async () => ({ id: 'sub-1', emailSha256: 'a'.repeat(64) }))
  writeAudit.mockImplementation(async () => 'audit-1')
})

describe('a one-click POST', () => {
  it('urlencoded: 200 with no body, the row deleted once, one token from the coarse network, one audit row with the hash', async () => {
    const res = await urlencoded(ONE_CLICK_BODY)
    expectAnswer(res, 200)
    expect(await res.text()).toBe('')
    expect(deleteByUnsubscribeToken).toHaveBeenCalledTimes(1)
    expect(deleteByUnsubscribeToken).toHaveBeenCalledWith(TOKEN)
    expect(takeToken).toHaveBeenCalledTimes(1)
    expect(takeToken).toHaveBeenCalledWith('mail.unsubscribe:198.51.100.0', ONE_CLICK_NETWORK_LIMIT, ONE_CLICK_NETWORK_WINDOW_MINUTES)
    expect(writeAudit).toHaveBeenCalledTimes(1)
    expect(writeAudit).toHaveBeenCalledWith({
      tenantId: null,
      actorUserId: null,
      action: 'public.prices.unsubscribed',
      resource: 'prices_subscriber:sub-1',
      meta: { outcome: 'unsubscribed', source: 'one_click', emailSha256: 'a'.repeat(64) },
    })
  })

  it('multipart (the other RFC 8058 encoding): the same', async () => {
    const form = new FormData()
    form.set('List-Unsubscribe', 'One-Click')
    expectAnswer(await post(TOKEN, form), 200)
    expect(deleteByUnsubscribeToken).toHaveBeenCalledWith(TOKEN)
  })

  it('a urlencoded charset parameter does not matter', async () => {
    expectAnswer(await post(TOKEN, ONE_CLICK_BODY, { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }), 200)
    expect(deleteByUnsubscribeToken).toHaveBeenCalledTimes(1)
  })

  it('a token that names no row: 200 all the same (already unsubscribed), audited as link_invalid', async () => {
    deleteByUnsubscribeToken.mockImplementation(async () => null)
    const res = await urlencoded(ONE_CLICK_BODY)
    expectAnswer(res, 200)
    expect(writeAudit).toHaveBeenCalledWith({
      tenantId: null,
      actorUserId: null,
      action: 'public.prices.unsubscribed',
      resource: undefined,
      meta: { outcome: 'link_invalid', source: 'one_click' },
    })
  })

  it('without a client address: throttled as unknown, still answered', async () => {
    const req = new Request(url(TOKEN), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: ONE_CLICK_BODY })
    expectAnswer(await POST(req, ctx(TOKEN)), 200)
    expect(takeToken).toHaveBeenCalledWith('mail.unsubscribe:unknown', ONE_CLICK_NETWORK_LIMIT, ONE_CLICK_NETWORK_WINDOW_MINUTES)
  })
})

describe('what is not a one-click', () => {
  it('a token of the wrong shape: 404, nothing touched', async () => {
    const res = await post('not a token!', ONE_CLICK_BODY, { 'content-type': 'application/x-www-form-urlencoded' })
    expectAnswer(res, 404)
    expect(await res.json()).toEqual({ refused: 'unsubscribe_token_invalid' })
    expectNothingTouched()
  })

  it.each([
    ['an empty body', ''],
    ['a second pair', `${ONE_CLICK_BODY}&confirm=1`],
    ['the wrong case', 'list-unsubscribe=one-click'],
    ['the page button\'s own field', `token=${TOKEN}`],
  ])('%s: 400, nothing touched', async (_name, body) => {
    const res = await urlencoded(body)
    expectAnswer(res, 400)
    expect(await res.json()).toEqual({ refused: 'unsubscribe_not_one_click' })
    expectNothingTouched()
  })

  it('a JSON body, or no content type: 400, nothing touched', async () => {
    expectAnswer(await post(TOKEN, JSON.stringify({ 'List-Unsubscribe': 'One-Click' }), { 'content-type': 'application/json' }), 400)
    expectAnswer(await post(TOKEN, ONE_CLICK_BODY), 400)
    expectNothingTouched()
  })

  it('a body over the cap, declared or streamed: 400, nothing touched', async () => {
    const big = `${ONE_CLICK_BODY}&pad=${'x'.repeat(ONE_CLICK_BODY_LIMIT)}`
    expectAnswer(await urlencoded(big), 400)
    expectAnswer(await urlencoded(ONE_CLICK_BODY, { 'content-length': String(ONE_CLICK_BODY_LIMIT + 1) }), 400)
    expectNothingTouched()
  })

  it('a spent throttle: 429 with a code, no row and no audit', async () => {
    takeToken.mockImplementation(async () => ({ allowed: false, remaining: 0, retryAfterMinutes: 60 }))
    const res = await urlencoded(ONE_CLICK_BODY)
    expectAnswer(res, 429)
    expect(await res.json()).toEqual({ refused: 'unsubscribe_metered' })
    expect(deleteByUnsubscribeToken).not.toHaveBeenCalled()
    expect(writeAudit).not.toHaveBeenCalled()
  })

  it('a database failure: 500 with a code and no message, so the receiver tries again', async () => {
    deleteByUnsubscribeToken.mockImplementation(async () => {
      throw Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' })
    })
    const res = await urlencoded(ONE_CLICK_BODY)
    expectAnswer(res, 500)
    expect(await res.json()).toEqual({ refused: 'unsubscribe_unavailable' })
    expect(writeAudit).not.toHaveBeenCalled()
  })
})

describe('the other methods', () => {
  it('GET sends a person on to the page with the button, on this origin, in the default language', async () => {
    const res = await GET(new Request(url(TOKEN)), ctx(TOKEN))
    expectAnswer(res, 303)
    expect(res.headers.get('location')).toBe(`/en/unsubscribe/${TOKEN}`)
    expectNothingTouched()
  })

  it('GET with a token of the wrong shape: 404, no redirect anywhere', async () => {
    const res = await GET(new Request(url('x')), ctx('../../evil'))
    expectAnswer(res, 404)
    expect(res.headers.get('location')).toBeNull()
  })

  it('OPTIONS: 405', async () => {
    expectAnswer(await OPTIONS(), 405)
  })
})
