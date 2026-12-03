/* GET|POST /api/jobs/due, the handler alone (free stack P1, 19 Oct 2026). The pass itself is stood in for (its rules
   are tests/unit/jobs/due.test.ts, its database half tests/db/jobs-due.test.ts), so what is seen here is the door:

     · no secret, a wrong one, a short one, or an unset CRON_SECRET: 401, and the pass never starts;
     · `Authorization: Bearer <CRON_SECRET>` (what Vercel's cron and the clock Worker send) or `x-cron-secret`: the pass
       runs once and its summary comes back — kind codes and statuses, never the secret;
     · a failed kind makes it 500, so the Worker's log of status codes shows it; GET is POST. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DueSummary as Summary } from '@/lib/jobs/runner'

const OK: Summary = { at: '2026-10-19T09:30:00.000Z', ran: [{ kind: 'settlement_run', status: 'done' }], skipped: [{ kind: 'outbox_dispatch', reason: 'running' }], left: ['retention'] }
const runScheduledDue = vi.fn(async (): Promise<Summary> => OK)

vi.mock('@/lib/jobs/runner', () => ({ runScheduledDue: () => runScheduledDue() }))

const { GET, POST } = await import('@/app/api/jobs/due/route')

const SECRET = 'cron-secret-for-the-route-test-0123456789'
const URL_ = 'https://exchangeof.ai/api/jobs/due'
const call = (headers: Record<string, string> = {}, method = 'POST') => new Request(URL_, { method, headers })

beforeEach(() => {
  runScheduledDue.mockClear()
  runScheduledDue.mockImplementation(async () => OK)
  vi.stubEnv('CRON_SECRET', SECRET)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('the door', () => {
  it.each([
    ['no header', {}],
    ['a wrong bearer', { authorization: 'Bearer not-the-secret-though-just-as-long-0123' }],
    ['the secret without "Bearer "', { authorization: SECRET }],
    ['a wrong x-cron-secret', { 'x-cron-secret': 'nope' }],
  ])('%s: 401, nothing runs', async (_why, headers) => {
    const res = await POST(call(headers))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorised' })
    expect(runScheduledDue).not.toHaveBeenCalled()
  })

  it('an unset or short CRON_SECRET fails closed, even when the caller sends the same value', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await POST(call({ authorization: 'Bearer ' }))).status).toBe(401)
    vi.stubEnv('CRON_SECRET', 'short')
    expect((await POST(call({ authorization: 'Bearer short' }))).status).toBe(401)
    expect(runScheduledDue).not.toHaveBeenCalled()
  })
})

describe('the pass', () => {
  it('Bearer: runs once and answers its summary, without the secret', async () => {
    const res = await POST(call({ authorization: `Bearer ${SECRET}` }))
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(JSON.parse(body)).toEqual(OK)
    expect(body).not.toContain(SECRET)
    expect(runScheduledDue).toHaveBeenCalledTimes(1)
  })

  it('x-cron-secret works too', async () => {
    expect((await POST(call({ 'x-cron-secret': SECRET }))).status).toBe(200)
  })

  it('GET is POST (Vercel\'s cron calls with GET)', async () => {
    expect(GET).toBe(POST)
    expect((await GET(call({ authorization: `Bearer ${SECRET}` }, 'GET'))).status).toBe(200)
  })

  it('a failed kind answers 500, with the summary', async () => {
    const failed: Summary = { ...OK, ran: [{ kind: 'settlement_run', status: 'done' }, { kind: 'invoice_issue', status: 'failed' }] }
    runScheduledDue.mockImplementation(async () => failed)
    const res = await POST(call({ authorization: `Bearer ${SECRET}` }))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual(failed)
  })
})
