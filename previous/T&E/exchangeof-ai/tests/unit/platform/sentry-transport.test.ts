/* The Sentry SDK's transport through the one network path (SEAMS item 12; lib/sentry-transport.ts): an envelope is
   POSTed by `vendorFetch` under the 'sentry' rule — to the accepted DSN's ingest host only — and the SDK's rate-limit
   headers come back to it. The network is the test transport (adapters/shared/http.ts `setTransportForTests`). */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { setTransportForTests, type Transport } from '@/adapters/shared/http'
import { sendEnvelope, vendorTransport } from '@/lib/sentry-transport'

const DSN = 'https://abc123@o123456.ingest.de.sentry.io/4507'
const URL_OK = 'https://o123456.ingest.de.sentry.io/api/4507/envelope/?sentry_version=7&sentry_key=abc123'
const seen: { url: string; method: string; headers: Record<string, string>; body: unknown }[] = []

beforeEach(() => {
  process.env.SENTRY_DSN = DSN
  seen.length = 0
  const t: Transport = async (url, init) => {
    seen.push({ url, method: init.method, headers: init.headers, body: init.body })
    return new Response('{}', { status: 200, headers: { 'x-sentry-rate-limits': '60:error:key', 'retry-after': '' } })
  }
  setTransportForTests(t)
})
afterEach(() => {
  setTransportForTests(null)
  delete process.env.SENTRY_DSN
})

describe('the Sentry envelope goes through vendorFetch', () => {
  it('posts the envelope to the DSN\'s ingest host and hands the rate limits back', async () => {
    const res = await sendEnvelope({ url: URL_OK, headers: { 'x-extra': '1' } }, { body: 'envelope-bytes' })
    expect(res).toEqual({ statusCode: 200, headers: { 'x-sentry-rate-limits': '60:error:key', 'retry-after': '' } })
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ url: URL_OK, method: 'POST', body: 'envelope-bytes' })
    expect(seen[0]!.headers['content-type']).toBe('application/x-sentry-envelope')
  })

  it('refuses a host the DSN does not name, before the network', async () => {
    await expect(sendEnvelope({ url: 'https://o999.ingest.us.sentry.io/api/4507/envelope/' }, { body: 'x' })).rejects.toThrow(/egress refused for sentry: host/)
    delete process.env.SENTRY_DSN
    await expect(sendEnvelope({ url: URL_OK }, { body: 'x' })).rejects.toThrow(/egress refused for sentry: host/)
    expect(seen).toHaveLength(0)
  })

  it('vendorTransport hands the SDK\'s createTransport a request executor bound to the options', async () => {
    const made = vendorTransport((options: { recordDroppedEvent: () => void }, makeRequest) => ({ options, makeRequest }))
    const t = made({ url: URL_OK, recordDroppedEvent: () => {} })
    await expect(t.makeRequest({ body: 'e' })).resolves.toMatchObject({ statusCode: 200 })
    expect(seen[0]!.url).toBe(URL_OK)
  })
})
