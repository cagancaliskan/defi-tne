/* adapters/shared/** (Round 4 · Part 3 · Stage A, lane L1): the one network path and its allowlist, the key-mode
   guard, the provider facts and the free-mail list. No database, no network: vendorFetch runs on a test transport. */
import { afterEach, describe, expect, it } from 'vitest'

import { EgressRefusedError, KeyModeError, VendorHttpError, VendorUnreachableError } from '@/adapters/errors'
import { FREE_MAIL_DOMAINS as SHARED_FREE_MAIL, isFreeMailDomain } from '@/adapters/shared/free-mail'
import { ALLOWLIST, VENDOR_HOSTS, VENDORS, egressRefusal, setTransportForTests, vendorFetch, type Transport, type VendorRule } from '@/adapters/shared/http'
import { assertKeyMode, keyModeOf, tierAccepts } from '@/adapters/shared/key-mode'
import { CONNECTED_PROVIDERS, PROVIDER_ADAPTERS, READ_ONLY_SCOPES, parseSecretName, secretNameFor, secretPrefix } from '@/adapters/shared/providers'
import { addSecondsToIsoZ } from '@/adapters/shared/time'
import { completeScreen } from '@/adapters/shared/screen'
import { ScreenPendingError } from '@/adapters/errors'
import * as rules from '@/adapters/mock/rules'
import { FREE_MAIL_DOMAINS as SIGNUP_FREE_MAIL } from '@/components/auth/refusals'
import { setLogSink } from '@/lib/log'

afterEach(() => {
  setTransportForTests(null)
})

describe('the allowlist (adapters/shared/http.ts)', () => {
  it('names a vendor for every CONNECT LIST network vendor, each with hosts, routes, a timeout and a retry budget', () => {
    expect(VENDORS).toEqual(expect.arrayContaining(['stripe', 'iyzico', 'sumsub', 'postmark', 'pagerduty', 'slack', 'parasut', 'tcmb', 'ecb', 'anthropic', 'openai', 'azure', 'aws', 's3', 'gcp', 'csl']))
    for (const v of VENDORS) {
      const r = ALLOWLIST[v] as VendorRule
      // Exact hosts, listed — or, for Sentry alone, the one host its accepted DSN names (SEAMS item 12).
      expect(r.hosts.length > 0 || (v === 'sentry' && typeof r.hostsFromEnv === 'function'), v).toBe(true)
      expect(r.routes.length, v).toBeGreaterThan(0)
      expect(r.timeoutMs, v).toBeGreaterThan(0)
      expect(r.timeoutMs, v).toBeLessThanOrEqual(60_000)
      for (const h of r.hosts) expect(h, `${v}: a bare host`).toMatch(/^[a-z0-9.-]+$/)
      for (const route of r.routes) expect(route.path.source.startsWith('^') && route.path.source.endsWith('$'), `${v} ${route.path}: anchored`).toBe(true)
    }
  })

  it('the read-only vendors may only read (Invariant 16, F5: GET-only usage and cost paths)', () => {
    for (const v of ['anthropic', 'openai', 'tcmb', 'ecb', 'csl'] as const) {
      expect((ALLOWLIST[v] as VendorRule).routes.every((r) => r.method === 'GET'), v).toBe(true)
    }
  })

  it('admits a listed host, method and path, and refuses everything else before the network', () => {
    expect(egressRefusal('stripe', 'POST', 'https://api.stripe.com/v1/payment_intents')).toBeNull()
    expect(egressRefusal('stripe', 'GET', 'https://api.stripe.com/v1/balance_transactions?limit=100')).toBeNull()
    expect(egressRefusal('stripe', 'DELETE', 'https://api.stripe.com/v1/customers/cus_1')?.reason).toBe('method')
    expect(egressRefusal('stripe', 'POST', 'https://api.stripe.com/v1/transfers')?.reason).toBe('path')
    expect(egressRefusal('stripe', 'POST', 'https://evil.example/v1/payment_intents')?.reason).toBe('host')
    expect(egressRefusal('stripe', 'POST', 'http://api.stripe.com/v1/payment_intents')?.reason).toBe('scheme')
    expect(egressRefusal('stripe', 'POST', 'https://user:pw@api.stripe.com/v1/payment_intents')?.reason).toBe('scheme')
    expect(egressRefusal('stripe', 'POST', 'https://api.stripe.com:8443/v1/payment_intents')?.reason).toBe('host')
    expect(egressRefusal('nobody', 'GET', 'https://example.com/')?.reason).toBe('unknown_vendor')
    expect(egressRefusal('anthropic', 'POST', 'https://api.anthropic.com/v1/messages')?.reason).toBe('method')
    expect(egressRefusal('anthropic', 'GET', 'https://api.anthropic.com/v1/messages')?.reason).toBe('path')
  })

  it('admits MinIO on loopback for S3 in the dev tier only', () => {
    expect(egressRefusal('s3', 'PUT', 'http://localhost:9000/te-docs/a/b', { APP_ENV: 'dev' })).toBeNull()
    expect(egressRefusal('s3', 'PUT', 'http://localhost:9000/te-docs/a/b', { APP_ENV: 'staging' })?.reason).toBe('scheme')
    expect(egressRefusal('stripe', 'GET', 'http://localhost:9000/v1/customers', { APP_ENV: 'dev' })?.reason).toBe('scheme')
  })

  it('VENDOR_HOSTS is every allowlisted host once', () => {
    expect(new Set(VENDOR_HOSTS).size).toBe(VENDOR_HOSTS.length)
    expect(VENDOR_HOSTS).toContain('api.stripe.com')
  })
})

describe('vendorFetch', () => {
  const ok = (body = '{"ok":true}', headers: Record<string, string> = {}) => new Response(body, { status: 200, headers })

  it('sends the idempotency key in the vendor\'s header, and refuses a keyless write to such a vendor', async () => {
    const seen: Record<string, string>[] = []
    setTransportForTests(async (_u, init) => {
      seen.push(init.headers)
      return ok('{"id":"pi_1"}', { 'request-id': 'req_1' })
    })
    const res = await vendorFetch({ vendor: 'stripe', method: 'POST', url: 'https://api.stripe.com/v1/payment_intents', idempotencyKey: 'collect:slice-1', body: 'amount=100' })
    expect(res.json()).toEqual({ id: 'pi_1' })
    expect(res.requestId).toBe('req_1')
    expect(seen[0]!['Idempotency-Key']).toBe('collect:slice-1')
    await expect(vendorFetch({ vendor: 'stripe', method: 'POST', url: 'https://api.stripe.com/v1/payment_intents' })).rejects.toBeInstanceOf(EgressRefusedError)
  })

  it('never reaches the transport for a refused URL', async () => {
    let calls = 0
    setTransportForTests(async () => {
      calls++
      return ok()
    })
    await expect(vendorFetch({ vendor: 'openai', method: 'GET', url: 'https://api.openai.com/v1/chat/completions' })).rejects.toBeInstanceOf(EgressRefusedError)
    expect(calls).toBe(0)
  })

  it('retries a safe request on 503, honouring Retry-After, and returns the final status to the adapter', async () => {
    let calls = 0
    setTransportForTests(async () => {
      calls++
      return calls < 2 ? new Response('busy', { status: 503, headers: { 'retry-after': '0' } }) : ok()
    })
    const res = await vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml' })
    expect(res.status).toBe(200)
    expect(res.attempts).toBe(2)
  })

  it('does not retry a write without an idempotency key (a retry could double the effect)', async () => {
    let calls = 0
    setTransportForTests(async () => {
      calls++
      return new Response('busy', { status: 503 })
    })
    const res = await vendorFetch({ vendor: 'pagerduty', method: 'POST', url: 'https://events.pagerduty.com/v2/enqueue', body: '{}' })
    expect(res.status).toBe(503)
    expect(calls).toBe(1)
  })

  it('gives up with VendorUnreachableError after the retry budget on network failure', async () => {
    let calls = 0
    setTransportForTests(async () => {
      calls++
      throw new TypeError('fetch failed')
    })
    const err = await vendorFetch({ vendor: 'tcmb', method: 'GET', url: 'https://www.tcmb.gov.tr/kurlar/today.xml' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(VendorUnreachableError)
    expect(calls).toBe(1 + (ALLOWLIST.tcmb as VendorRule).retries)
  }, 20_000)

  it('aborts an attempt at its timeout', async () => {
    const hang: Transport = (_u, init) =>
      new Promise((_res, rej) => {
        init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
      })
    setTransportForTests(hang)
    const err = await vendorFetch({ vendor: 'pagerduty', method: 'POST', url: 'https://events.pagerduty.com/v2/enqueue', timeoutMs: 20 }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(VendorUnreachableError)
    expect(err).toMatchObject({ why: 'timeout', attempts: 1 })
  })

  it('refuses an answer over the response cap without buffering it', async () => {
    setTransportForTests(async () => new Response('x', { status: 200, headers: { 'content-length': String(9 * 1024 * 1024) } }))
    await expect(vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml' })).rejects.toBeInstanceOf(VendorHttpError)
  })

  it('ends a stalled response body at the attempt timeout, on a transport that never ties the stream to the signal', async () => {
    setTransportForTests(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(c) {
              c.enqueue(new TextEncoder().encode('<partial'))
            }, // one chunk, never closed
          }),
          { status: 200 },
        ),
    )
    const t0 = performance.now()
    const err = await vendorFetch({ vendor: 'pagerduty', method: 'POST', url: 'https://events.pagerduty.com/v2/enqueue', timeoutMs: 50 }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(VendorUnreachableError)
    expect(err).toMatchObject({ why: 'timeout', attempts: 1 })
    expect(performance.now() - t0).toBeLessThan(2000)
  })

  it('retries a stalled body when the request is retry-safe, then gives the next attempt\'s answer', async () => {
    let calls = 0
    setTransportForTests(async () => {
      calls++
      if (calls > 1) return ok('<ok/>')
      return new Response(new ReadableStream<Uint8Array>({ start() {} }), { status: 200 })
    })
    const res = await vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', timeoutMs: 50 })
    expect(res.text()).toBe('<ok/>')
    expect(res.attempts).toBe(2)
  })

  it('cuts a chunked answer with no content-length off at the cap, not after it has all arrived', async () => {
    let pulled = 0
    setTransportForTests(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(c) {
              pulled++
              if (pulled > 20) return c.close()
              c.enqueue(new Uint8Array(1024 * 1024))
            },
          }),
          { status: 200 },
        ),
    )
    const err = await vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(VendorHttpError)
    expect(err).toMatchObject({ status: 413 })
    expect(pulled).toBeLessThan(14)
  })

  it('logs no body, no query string and no secret path segment', async () => {
    const lines: string[] = []
    setLogSink((l) => lines.push(l))
    setTransportForTests(async () => ok('{"secret":"zz-response-body-value"}'))
    await vendorFetch({ vendor: 'slack', method: 'POST', url: 'https://hooks.slack.com/services/T0001/B0001/zzWebhookSecretPart', body: '{"text":"zz-request-body-value"}' })
    await vendorFetch({ vendor: 'stripe', method: 'GET', url: 'https://api.stripe.com/v1/customers/cus_1?expand=zz-query-value' })
    const text = lines.join('\n')
    expect(text).toContain('vendor.http')
    for (const secret of ['zz-response-body-value', 'zz-request-body-value', 'zzWebhookSecretPart', 'zz-query-value']) expect(text).not.toContain(secret)
  })

  it('the transport is replaceable in a test process only', () => {
    const saved = { VITEST: process.env.VITEST, NODE_ENV: process.env.NODE_ENV }
    delete process.env.VITEST
    ;(process.env as Record<string, string>).NODE_ENV = 'production'
    try {
      expect(() => setTransportForTests(async () => ok())).toThrow(/test process only/)
    } finally {
      process.env.VITEST = saved.VITEST
      ;(process.env as Record<string, string | undefined>).NODE_ENV = saved.NODE_ENV
    }
  })
})

describe('the key-mode guard (adapters/shared/key-mode.ts)', () => {
  it('classifies by the vendor\'s own marks', () => {
    expect(keyModeOf('STRIPE_SECRET_KEY', 'sk_live_abc')).toBe('live')
    expect(keyModeOf('STRIPE_SECRET_KEY', 'rk_test_abc')).toBe('test')
    expect(keyModeOf('STRIPE_SECRET_KEY', 'whatever')).toBe('unknown')
    expect(keyModeOf('SUMSUB_APP_TOKEN', 'sbx:abc')).toBe('test')
    expect(keyModeOf('SUMSUB_APP_TOKEN', 'prd:abc')).toBe('live')
    expect(keyModeOf('IYZICO_API_KEY', 'sandbox-abc')).toBe('test')
    expect(keyModeOf('POSTMARK_SERVER_TOKEN', 'abc')).toBe('unknown')
  })

  it('staging refuses live keys, production refuses test keys, dev never holds a live key', () => {
    expect(() => assertKeyMode('STRIPE_SECRET_KEY', 'sk_live_x', { APP_ENV: 'staging' })).toThrow(KeyModeError)
    expect(() => assertKeyMode('STRIPE_SECRET_KEY', 'sk_test_x', { APP_ENV: 'staging' })).not.toThrow()
    expect(() => assertKeyMode('STRIPE_SECRET_KEY', 'sk_test_x', { APP_ENV: 'production' })).toThrow(KeyModeError)
    expect(() => assertKeyMode('STRIPE_SECRET_KEY', 'sk_live_x', { APP_ENV: 'production' })).not.toThrow()
    expect(() => assertKeyMode('STRIPE_SECRET_KEY', 'sk_live_x', { APP_ENV: 'dev' })).toThrow(KeyModeError)
    // a marked vendor's unreadable key fails closed in both hardened tiers; an unmarked vendor has no mark to read
    expect(() => assertKeyMode('STRIPE_SECRET_KEY', 'garbage', { APP_ENV: 'production' })).toThrow(KeyModeError)
    expect(() => assertKeyMode('POSTMARK_SERVER_TOKEN', 'abc', { APP_ENV: 'production' })).not.toThrow()
    expect(tierAccepts('staging', 'unknown', true)).toBe(false)
  })

  it('names the variable, the tier and the mode — never the value', () => {
    const e = (() => {
      try {
        assertKeyMode('STRIPE_SECRET_KEY', 'sk_live_zzSECRETzz', { APP_ENV: 'staging' })
      } catch (x) {
        return x as KeyModeError
      }
      return null
    })()
    expect(e?.message).toContain('STRIPE_SECRET_KEY')
    expect(e?.message).not.toContain('zzSECRETzz')
  })
})

describe('the provider facts and the free-mail list moved unchanged', () => {
  it('the mock re-exports the very same objects under its old names', () => {
    expect(rules.MOCK_ADAPTERS).toBe(PROVIDER_ADAPTERS)
    expect(rules.MOCK_PROVIDERS).toBe(CONNECTED_PROVIDERS)
    expect(rules.READ_ONLY_SCOPES).toBe(READ_ONLY_SCOPES)
    expect(rules.secretPrefix).toBe(secretPrefix)
    expect(rules.secretNameFor).toBe(secretNameFor)
    expect(rules.parseSecretName).toBe(parseSecretName)
    expect(rules.isFreeMailDomain).toBe(isFreeMailDomain)
  })

  it('the free-mail list is the sign-up guard\'s list (components/auth/refusals.ts), one list', () => {
    expect([...SHARED_FREE_MAIL].sort()).toEqual([...SIGNUP_FREE_MAIL].sort())
    expect(isFreeMailDomain(' Gmail.com ')).toBe(true)
    expect(isFreeMailDomain('northwind.example')).toBe(false)
  })

  it('a pending screen is not a complete one', () => {
    expect(() => completeScreen({ status: 'pending', caseRef: 'scr_1' })).toThrow(ScreenPendingError)
    expect(completeScreen({ status: 'complete', hits: [], screenedAt: '2026-09-14T09:00:00.000Z', listVersion: 'v' }).status).toBe('complete')
  })

  it('seconds on an instant cross midnight on the calendar', () => {
    expect(addSecondsToIsoZ('2026-09-14T23:59:30.000Z', 45)).toBe('2026-09-15T00:00:15.000Z')
    expect(addSecondsToIsoZ('2026-12-31T23:00:00Z', 3600)).toBe('2027-01-01T00:00:00.000Z')
  })
})

describe('the sentry rule (SEAMS item 12): the accepted DSN\'s ingest host and the envelope path only', () => {
  const env = { APP_ENV: 'dev', SENTRY_DSN: 'https://abc123@o123456.ingest.de.sentry.io/4507' }
  it('admits the envelope POST to the DSN\'s host, the key in the query', () => {
    expect(egressRefusal('sentry', 'POST', 'https://o123456.ingest.de.sentry.io/api/4507/envelope/?sentry_version=7&sentry_key=abc123', env)).toBeNull()
  })
  it('refuses any other host, path or method, and everything without an accepted DSN', () => {
    expect(egressRefusal('sentry', 'POST', 'https://o999.ingest.us.sentry.io/api/4507/envelope/', env)?.reason).toBe('host')
    expect(egressRefusal('sentry', 'POST', 'https://o123456.ingest.de.sentry.io/api/4507/store/', env)?.reason).toBe('path')
    expect(egressRefusal('sentry', 'GET', 'https://o123456.ingest.de.sentry.io/api/4507/envelope/', env)?.reason).toBe('method')
    expect(egressRefusal('sentry', 'POST', 'https://o123456.ingest.de.sentry.io/api/4507/envelope/', { APP_ENV: 'dev' })?.reason).toBe('host')
    expect(egressRefusal('sentry', 'POST', 'https://collector.example.com/api/4507/envelope/', { APP_ENV: 'dev', SENTRY_DSN: 'https://abc@collector.example.com/4507' })?.reason).toBe('host')
  })
})

describe('READ_ONLY_SCOPES.aws_bedrock (SEAMS item 13): what the real AWS connector and attestation exercise, and no more', () => {
  it('names Cost Explorer and the two Bedrock provisioned-throughput reads, and no CUR bucket scope', () => {
    expect([...READ_ONLY_SCOPES.aws_bedrock]).toEqual(['ce:GetCostAndUsage', 'bedrock:ListProvisionedModelThroughputs', 'bedrock:GetProvisionedModelThroughput'])
    expect(READ_ONLY_SCOPES.aws_bedrock.some((s) => s.startsWith('s3:'))).toBe(false)
    for (const s of READ_ONLY_SCOPES.aws_bedrock) expect(s, 'a read').toMatch(/:(Get|List)[A-Za-z]+$/)
  })
})
