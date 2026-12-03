/* scripts/record-vendor.ts (Round 4 · Part 3 · Stage A, lane L1): it refuses before anything runs, and nothing
   unscrubbed survives `toInteraction`. No network: the recording itself needs a sandbox and an operator. */
import { describe, expect, it } from 'vitest'

import { parseArgs, refusal, toInteraction } from '../../../scripts/record-vendor'

describe('record-vendor', () => {
  it('takes a vendor, a scenario and an optional source', () => {
    expect(parseArgs(['stripe', 'collect-off-session'])).toEqual({ vendor: 'stripe', scenario: 'collect-off-session', source: '' })
    expect(parseArgs(['stripe', 'x', '--source', 'test mode'])).toEqual({ vendor: 'stripe', scenario: 'x', source: 'test mode' })
    expect(() => parseArgs(['stripe'])).toThrow(/usage/)
  })

  it('refuses without RECORD_VENDOR=1, in production, for an unknown vendor and for a live key in staging', () => {
    expect(refusal({ APP_ENV: 'staging' }, 'stripe')).toMatch(/RECORD_VENDOR=1/)
    expect(refusal({ RECORD_VENDOR: '1', APP_ENV: 'production' }, 'stripe')).toMatch(/production/)
    expect(refusal({ RECORD_VENDOR: '1', APP_ENV: 'staging' }, 'nobody')).toMatch(/unknown vendor/)
    expect(refusal({ RECORD_VENDOR: '1', APP_ENV: 'staging', STRIPE_SECRET_KEY: 'sk_live_zzzzzzzz' }, 'stripe')).toBe('STRIPE_SECRET_KEY holds a key of the wrong mode for the staging tier')
    expect(refusal({ RECORD_VENDOR: '1', APP_ENV: 'staging', STRIPE_SECRET_KEY: 'sk_test_zzzzzzzz' }, 'stripe')).toBeNull()
  })

  it('scrubs an exchange before it is kept', () => {
    const i = toInteraction({
      vendor: 'stripe',
      method: 'POST',
      url: 'https://api.stripe.com/v1/customers?email=a%40b.example',
      requestHeaders: { Authorization: 'Bearer sk_test_zzzzzzzzzz', 'Idempotency-Key': 'k1', 'Content-Type': 'application/x-www-form-urlencoded' },
      requestBody: 'email=a%40b.example&name=Ada',
      status: 200,
      responseHeaders: new Headers({ 'content-type': 'application/json', 'set-cookie': 'x=1', 'request-id': 'req_1' }),
      responseBody: new TextEncoder().encode('{"id":"cus_1","email":"a@b.example","name":"Ada"}'),
    })
    const text = JSON.stringify(i)
    for (const s of ['a@b.example', 'a%40b.example', 'Ada', 'sk_test_zzzzzzzzzz', 'set-cookie']) expect(text).not.toContain(s)
    expect(i.request.headers['idempotency-key']).toBe('k1')
    expect(i.response.headers['request-id']).toBe('req_1')
    expect(text).toContain('cus_1')
  })
})
