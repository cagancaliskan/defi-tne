/* lib/log.ts learns the vendors' credential shapes (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 14;
   CLAUDE.md rule 14): Stripe, Sumsub, the OpenAI admin key, Slack and a PEM private key — each keeps only its
   recognisable prefix, idempotently — and `redactEvent`, Sentry's `beforeSend`, which also drops what an error report
   never needs. The fixtures below are made-up shapes, not keys. */
import { afterEach, describe, expect, it } from 'vitest'

import { acceptedSentryDsn, log, redact, redactEvent, setLogSink } from '@/lib/log'

const PEM = ['-----BEGIN RSA PRIVATE KEY-----', 'MIIEowIBAAKCAQEAFIXTUREFIXTUREFIXTURE', 'AbCdEfFIXTUREFIXTURE==', '-----END RSA PRIVATE KEY-----'].join('\n')

describe('the vendor shapes', () => {
  afterEach(() => setLogSink((l) => process.stdout.write(l + '\n')))

  const cases: [string, string, string][] = [
    ['Stripe secret key', 'charge failed for sk_live_FIXTURE51Habcdef0123456789', 'sk_live_[REDACTED]'],
    ['Stripe test key', 'key sk_test_FIXTURE51Habcdef0123456789 refused', 'sk_test_[REDACTED]'],
    ['Stripe restricted key', 'rk_live_FIXTURE51Habcdef0123456789', 'rk_live_[REDACTED]'],
    ['Stripe webhook secret', 'secret whsec_FIXTUREabcdef0123456789abcdef', 'whsec_[REDACTED]'],
    ['Sumsub sandbox token', 'token sbx:FIXTUREuFRGs0Jr1rWj4VZVr.abcDEF0123', 'sbx:[REDACTED]'],
    ['Sumsub production token', 'prd:FIXTUREuFRGs0Jr1rWj4VZVr', 'prd:[REDACTED]'],
    ['Sumsub signed header', 'x-app-access-sig: FIXTUREabcdef0123456789', 'x-app-access-sig: [REDACTED]'],
    ['Sumsub token header', '"X-App-Token":"FIXTUREabcdef0123456789"', '"X-App-Token":"[REDACTED]'],
    ['OpenAI admin key', 'admin sk-admin-FIXTUREabcdefghij0123456789', 'sk-admin-[REDACTED]'],
    ['Slack webhook URL', 'post to https://hooks.slack.com/services/TFIXTURE0/BFIXTURE1/FIXTUREabcdefghij0123', 'https://hooks.slack.com/services/[REDACTED]'],
    ['Slack bot token', 'xoxb-1234567890-FIXTURE-abcdefghij', 'xoxb-[REDACTED]'],
    ['Slack app token', 'xapp-1-FIXTURE-0123456789-abcdef', 'xapp-[REDACTED]'],
  ]

  it.each(cases)('%s keeps its prefix and loses the secret', (_name, input, expected) => {
    const out = redact(input)
    expect(out).toContain(expected)
    expect(out).not.toMatch(/FIXTURE/)
  })

  it('a PEM private key goes whole, with its line breaks raw or escaped, and the text around it stays', () => {
    const out = redact(`before ${PEM} after`)
    expect(out).toBe('before -----BEGIN RSA PRIVATE KEY-----[REDACTED] after')
    const escaped = redact(JSON.stringify({ key: `x ${PEM} y` }))
    expect(escaped).not.toMatch(/FIXTURE/)
    expect(escaped).toContain('-----BEGIN RSA PRIVATE KEY-----[REDACTED]')
    const cut = redact('-----BEGIN PRIVATE KEY-----\nMIIEvFIXTURE')
    expect(cut).toBe('-----BEGIN PRIVATE KEY-----[REDACTED]')
  })

  it('is idempotent on every new shape', () => {
    for (const [, input] of cases) {
      const once = redact(input)
      expect(redact(once), input).toBe(once)
    }
    const pem = redact(`a ${PEM} b`)
    expect(redact(pem)).toBe(pem)
  })

  it('a log line carries none of them, in the message or in the fields', () => {
    const lines: string[] = []
    setLogSink((l) => lines.push(l))
    log.error('vendor.call.failed', { detail: `sk_live_FIXTURE51Habcdef0123456789 ${PEM}`, privateKey: 'anything', nested: { hook: 'https://hooks.slack.com/services/TFIXTURE0/BFIXTURE1/FIXTUREabc' } })
    expect(lines).toHaveLength(1)
    expect(lines[0]).not.toMatch(/FIXTURE/)
    expect(lines[0]).toMatch(/"privateKey":"\[REDACTED\]"/)
  })
})

describe('redactEvent — Sentry\'s beforeSend', () => {
  it('drops the user, cookies, headers, body and query string; cuts a report link; masks addresses; redacts credentials', () => {
    const event = {
      event_id: 'abc',
      message: 'failed for ada@example.com with sk_live_FIXTURE51Habcdef0123456789',
      user: { id: 'u1', email: 'ada@example.com', ip_address: '203.0.113.9' },
      server_name: 'host-1',
      request: {
        method: 'POST',
        url: 'https://app.example.com/r/0f1e2d3c4b5a?token=FIXTURE',
        headers: { cookie: 'session=FIXTURE', authorization: 'Bearer FIXTUREFIXTURE' },
        cookies: { session: 'FIXTURE' },
        data: 'password=FIXTURE',
        query_string: 'token=FIXTURE',
      },
      breadcrumbs: [{ message: 'GET https://hooks.slack.com/services/TFIXTURE0/BFIXTURE1/FIXTURE' }],
      exception: { values: [{ type: 'Error', value: `bad key whsec_FIXTUREabcdef0123456789 ${PEM}` }] },
      extra: { apiKey: 'FIXTURE', note: 'xoxb-1234567890-FIXTURE-abcdef' },
    }
    const out = redactEvent(event)
    const text = JSON.stringify(out)
    expect(text).not.toMatch(/FIXTURE|ada@example\.com|203\.0\.113\.9|host-1|0f1e2d3c4b5a/)
    expect(out.user).toBeUndefined()
    expect(out.request).toEqual({ method: 'POST', url: 'https://app.example.com/r/[id]' })
    expect(out.breadcrumbs).toEqual([])
    expect(out.message).toBe('failed for [email] with sk_live_[REDACTED]')
    expect((out.extra as { apiKey: string }).apiKey).toBe('[REDACTED]')
    expect(event.user.email).toBe('ada@example.com') // the SDK's own object is not mutated
  })
})

describe('acceptedSentryDsn — the one host the SDK may reach', () => {
  it('accepts an https Sentry ingest DSN and nothing else', () => {
    expect(acceptedSentryDsn('https://abc123@o123456.ingest.de.sentry.io/4507')).toBe('https://abc123@o123456.ingest.de.sentry.io/4507')
    expect(acceptedSentryDsn(undefined)).toBeNull()
    expect(acceptedSentryDsn('  ')).toBeNull()
    expect(acceptedSentryDsn('http://abc123@o123456.ingest.de.sentry.io/4507')).toBeNull()
    expect(acceptedSentryDsn('https://abc123@collector.example.com/4507')).toBeNull()
    expect(acceptedSentryDsn('https://abc123@evil-sentry.io.example.com/4507')).toBeNull()
    expect(acceptedSentryDsn('https://o123456.ingest.de.sentry.io/4507')).toBeNull()
    expect(acceptedSentryDsn('https://abc123@o123456.ingest.de.sentry.io/tunnel')).toBeNull()
  })
})
