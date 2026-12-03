/* EVERY WEBHOOK IS VERIFIED BEFORE IT IS STORED (Round 4 · Part 3 · Stage A; ADR-0017 §3 decision 3). The SKELETON is
   lane L1's; the table is filled by lane L2 with its inbox (`app/api/webhooks/[provider]`, migration 1300).

   The contract L2 builds to:
     · one verifier per provider at `lib/webhooks/verify/<provider>.ts`, exporting `verify` — a pure function of the RAW
       request bytes, the headers and the instant (no database, no network), answering `{ ok: true, eventId }` or
       `{ ok: false, reason }`;
     · each compares a signature or credential in constant time (`timingSafeEqual`), never with `===`;
     · Stripe: the `Stripe-Signature` v1 HMAC-SHA256 over `t.payload`, a five-minute tolerance (300 s), both endpoint
       secrets (platform and Connect); Sumsub: the `X-Payload-Digest` HMAC with its declared algorithm; iyzico: its
       HMAC over the documented fields; Postmark: HTTP Basic (it does not sign) AND its published source IPs;
     · the route verifies FIRST — before it parses JSON, before the insert into `ops.webhook_event` — reads at most 1 MB
       of raw bytes, and answers 200 only after `insert … on conflict do nothing`.
   Until the inbox exists, the per-provider and route checks are SKIPPED and say so; the table itself is checked now,
   so L2 starts from the list of providers the plan names, each tied to the env names that hold its secret.

   FILLED (lane L2, 12 Oct 2026): the four verifiers and the route exist, so the source checks run; and the last block
   runs each verifier for real — PASS (a correctly signed delivery), TAMPER (one byte of the body changed, and a wrong
   secret), EXPIRED (Stripe's only signed timestamp, outside 300 s either way) and REPLAY (the same delivery twice answers
   the same event id, which the inbox's unique (provider, event id) turns into a no-op — tests/db/webhook-inbox.test.ts
   proves the insert). Every secret below is a test value made up here. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { createHmac } from 'node:crypto'

import { iyzicoSignature } from '@/lib/webhooks/verify/iyzico'
import { POSTMARK_IPS } from '@/lib/webhooks/verify/postmark'
import { STRIPE_TOLERANCE_SEC, stripeSignature } from '@/lib/webhooks/verify/stripe'
import { sumsubDigest } from '@/lib/webhooks/verify/sumsub'
import { verifyWebhook } from '@/lib/webhooks/verify'
import type { VerifyInput, VerifyResult } from '@/lib/webhooks/verify/types'
import { ALL_NAMES } from '../../scripts/env-check'
import { ROOT, code } from '../helpers/perimeter'

type Verifier = {
  /** lib/webhooks/verify/<provider>.ts */
  file: string
  /** The env names that hold the secret (scripts/env-check.ts ENV_GROUPS). */
  secrets: readonly string[]
  /** What the verifier's source must show, beyond the constant-time compare. */
  must: readonly { what: string; re: RegExp }[]
}

/** THE TABLE (L2 fills `must` as it builds; a provider is added only with its CONNECT LIST row). */
export const WEBHOOK_VERIFIERS: Readonly<Record<'stripe' | 'sumsub' | 'iyzico' | 'postmark', Verifier>> = {
  stripe: {
    file: 'lib/webhooks/verify/stripe.ts',
    secrets: ['STRIPE_WEBHOOK_SECRET_PLATFORM', 'STRIPE_WEBHOOK_SECRET_CONNECT'],
    must: [
      { what: 'HMAC-SHA256', re: /createHmac\(\s*['"]sha256['"]/ },
      { what: 'a five-minute tolerance', re: /\b300\b/ },
    ],
  },
  sumsub: {
    file: 'lib/webhooks/verify/sumsub.ts',
    secrets: ['SUMSUB_WEBHOOK_SECRET'],
    must: [{ what: 'the payload digest header', re: /x-payload-digest/i }],
  },
  iyzico: {
    file: 'lib/webhooks/verify/iyzico.ts',
    secrets: ['IYZICO_SECRET_KEY'],
    must: [{ what: 'an HMAC', re: /createHmac\(/ }],
  },
  postmark: {
    file: 'lib/webhooks/verify/postmark.ts',
    secrets: ['POSTMARK_WEBHOOK_USER', 'POSTMARK_WEBHOOK_PASSWORD'],
    must: [
      { what: 'HTTP Basic', re: /basic/i },
      { what: 'the source-IP allowlist', re: /clientIp\(|POSTMARK_IPS|ipAllow/i },
    ],
  },
}

const ROUTE = 'app/api/webhooks/[provider]/route.ts'
const exists = (f: string) => existsSync(join(ROOT, f))

describe('webhook verifiers', () => {
  it('the table names the four signing schemes the plan names, each with secrets env-check knows', () => {
    expect(Object.keys(WEBHOOK_VERIFIERS).sort()).toEqual(['iyzico', 'postmark', 'stripe', 'sumsub'])
    for (const [p, v] of Object.entries(WEBHOOK_VERIFIERS)) {
      expect(v.file, p).toBe(`lib/webhooks/verify/${p}.ts`)
      for (const s of v.secrets) expect(ALL_NAMES, `${p}: ${s}`).toContain(s)
    }
  })

  it.each(Object.entries(WEBHOOK_VERIFIERS).map(([p, v]) => [p, v] as const))('%s: verifies in constant time, with its scheme', (p, v) => {
    if (!exists(v.file)) {
      console.info(`webhook-verifiers: ${v.file} does not exist yet — lane L2 builds it (skipped)`)
      return
    }
    const src = code(v.file)
    expect(src, `${p}: constant-time compare`).toMatch(/timingSafeEqual\(/)
    for (const m of v.must) expect(src, `${p}: ${m.what}`).toMatch(m.re)
    expect(src, `${p}: pure — no database, no network`).not.toMatch(/withSession|asStaff|runtimeSql|vendorFetch|fetch\(/)
  })

  it('the inbox route verifies before it parses or stores, and caps the raw body', () => {
    if (!exists(ROUTE)) {
      console.info(`webhook-verifiers: ${ROUTE} does not exist yet — lane L2 builds it (skipped)`)
      return
    }
    const src = code(ROUTE)
    const verifyAt = src.search(/\bverify\w*\(/)
    expect(verifyAt, 'the route calls a verifier').toBeGreaterThan(-1)
    const parseAt = src.search(/JSON\.parse\(|\.json\(\)/)
    const insertAt = src.search(/storeWebhookEvent\(/)
    const processAt = src.search(/processWebhookEvents\(/)
    expect(insertAt, 'the route stores the verified event').toBeGreaterThan(-1)
    expect(processAt, 'the route processes the stored event').toBeGreaterThan(-1)
    if (parseAt > -1) expect(verifyAt, 'verify before JSON.parse').toBeLessThan(parseAt)
    expect(verifyAt, 'verify before the insert').toBeLessThan(insertAt)
    expect(verifyAt, 'verify before processing').toBeLessThan(processAt)
    expect(src, 'a raw-body cap of 1 MB').toMatch(/1024\s*\*\s*1024|1_048_576|1048576/)
  })
})

/* ── each verifier, run: pass · tamper · expired · replay ──────────────────────────────────────────────────────── */

const NOW = 1_791_820_800 // 2026-10-12T16:00:00Z, the wall clock the verifier is handed
const ENV = {
  STRIPE_WEBHOOK_SECRET_PLATFORM: 'whsec_test_platform_0123456789abcdef',
  STRIPE_WEBHOOK_SECRET_CONNECT: 'whsec_test_connect_0123456789abcdef',
  SUMSUB_WEBHOOK_SECRET: 'sumsub-test-webhook-secret',
  IYZICO_SECRET_KEY: 'sandbox-iyzico-test-secret',
  POSTMARK_WEBHOOK_USER: 'pm-hook',
  POSTMARK_WEBHOOK_PASSWORD: 'pm-hook-test-password',
}
const bytes = (o: unknown) => new Uint8Array(Buffer.from(JSON.stringify(o), 'utf8'))
const headers = (h: Record<string, string>) => new Headers(h)
const input = (raw: Uint8Array, h: Record<string, string>, over: Partial<VerifyInput> = {}): VerifyInput => ({ raw, headers: headers(h), nowSec: NOW, env: ENV, ...over })
const tamper = (raw: Uint8Array) => {
  const out = new Uint8Array(raw)
  out[out.length - 2] = out[out.length - 2]! ^ 0x01
  return out
}
const reason = (r: VerifyResult) => (r.ok ? 'ok' : r.reason)

describe('stripe: pass · tamper · expired · replay', () => {
  const raw = bytes({ id: 'evt_1TestStripeEvent', type: 'payment_intent.succeeded', data: { object: { id: 'pi_1' } } })
  const signed = (secret: string, t = NOW, body = raw) => ({ 'stripe-signature': `t=${t},v1=${stripeSignature(secret, t, body)}` })

  it('passes a delivery signed with either endpoint secret, and says which', () => {
    const p = verifyWebhook('stripe', input(raw, signed(ENV.STRIPE_WEBHOOK_SECRET_PLATFORM)))
    expect(p).toMatchObject({ ok: true, eventId: 'evt_1TestStripeEvent', eventType: 'payment_intent.succeeded', scope: 'platform' })
    const c = verifyWebhook('stripe', input(raw, signed(ENV.STRIPE_WEBHOOK_SECRET_CONNECT)))
    expect(c).toMatchObject({ ok: true, scope: 'connect' })
    // The signature is HMAC-SHA256 over `<t>.<raw body>`, as Stripe documents it.
    expect(stripeSignature('k', 1, new Uint8Array(Buffer.from('{}')))).toBe(createHmac('sha256', 'k').update('1.{}').digest('hex'))
  })

  it('refuses a changed body, a wrong secret, a missing header and an unconfigured endpoint', () => {
    expect(reason(verifyWebhook('stripe', input(tamper(raw), signed(ENV.STRIPE_WEBHOOK_SECRET_PLATFORM))))).toBe('webhook_signature_invalid')
    expect(reason(verifyWebhook('stripe', input(raw, signed('whsec_someone_else'))))).toBe('webhook_signature_invalid')
    expect(reason(verifyWebhook('stripe', input(raw, {})))).toBe('webhook_signature_missing')
    expect(reason(verifyWebhook('stripe', input(raw, signed(ENV.STRIPE_WEBHOOK_SECRET_PLATFORM), { env: {} })))).toBe('webhook_unconfigured')
  })

  it('refuses a signature older or newer than five minutes, and keeps one at the edge', () => {
    expect(STRIPE_TOLERANCE_SEC).toBe(300)
    const at = (t: number) => reason(verifyWebhook('stripe', input(raw, signed(ENV.STRIPE_WEBHOOK_SECRET_PLATFORM, t))))
    expect(at(NOW - 300)).toBe('ok')
    expect(at(NOW - 301)).toBe('webhook_expired')
    expect(at(NOW + 301)).toBe('webhook_expired')
  })

  it('answers the same event id for a replayed delivery (the inbox stores it once)', () => {
    const h = signed(ENV.STRIPE_WEBHOOK_SECRET_PLATFORM)
    const a = verifyWebhook('stripe', input(raw, h))
    const b = verifyWebhook('stripe', input(raw, h, { nowSec: NOW + 120 }))
    expect(a.ok && b.ok && a.eventId === b.eventId).toBe(true)
  })
})

describe('sumsub: pass · tamper · expired · replay', () => {
  const event = { type: 'applicantReviewed', applicantId: '5f0c6a2e7b1d', reviewResult: { reviewAnswer: 'GREEN' }, createdAtMs: '2026-10-12 16:00:00.000' }
  const raw = bytes(event)
  const signed = (body = raw, secret = ENV.SUMSUB_WEBHOOK_SECRET, alg: 'HMAC_SHA256_HEX' | 'HMAC_SHA512_HEX' | 'HMAC_SHA1_HEX' = 'HMAC_SHA256_HEX') => ({ 'x-payload-digest': sumsubDigest(secret, body, alg), 'x-payload-digest-alg': alg })

  it('passes a delivery with its digest, in each algorithm Sumsub names', () => {
    for (const alg of ['HMAC_SHA256_HEX', 'HMAC_SHA512_HEX', 'HMAC_SHA1_HEX'] as const) {
      expect(verifyWebhook('sumsub', input(raw, signed(raw, ENV.SUMSUB_WEBHOOK_SECRET, alg))), alg).toMatchObject({ ok: true, eventType: 'applicantReviewed', eventId: `applicantReviewed:5f0c6a2e7b1d:${event.createdAtMs}` })
    }
  })

  it('refuses a changed body, a wrong secret, an unknown algorithm and a missing digest', () => {
    expect(reason(verifyWebhook('sumsub', input(tamper(raw), signed())))).toBe('webhook_signature_invalid')
    expect(reason(verifyWebhook('sumsub', input(raw, signed(raw, 'not-the-secret'))))).toBe('webhook_signature_invalid')
    expect(reason(verifyWebhook('sumsub', input(raw, { ...signed(), 'x-payload-digest-alg': 'HMAC_MD5_HEX' })))).toBe('webhook_signature_invalid')
    expect(reason(verifyWebhook('sumsub', input(raw, {})))).toBe('webhook_signature_missing')
  })

  it('signs no timestamp, so there is nothing to expire: a late delivery passes and dedupes on its event id', () => {
    const late = verifyWebhook('sumsub', input(raw, signed(), { nowSec: NOW + 86_400 }))
    const first = verifyWebhook('sumsub', input(raw, signed()))
    expect(late.ok && first.ok && late.eventId === first.eventId).toBe(true)
  })
})

describe('iyzico: pass · tamper · expired · replay', () => {
  const event = { iyziEventType: 'CHECKOUT_FORM_AUTH', iyziPaymentId: '22416000', token: 'tok-1', paymentConversationId: 'conv-1', status: 'SUCCESS', iyziReferenceCode: 'ref-0001' }
  const raw = bytes(event)
  const signed = (secret = ENV.IYZICO_SECRET_KEY, fields: Record<string, unknown> = event) => ({ 'x-iyz-signature-v3': iyzicoSignature(secret, fields)! })

  it('passes a hosted-form notification and a direct-payment one, signed over the documented fields', () => {
    expect(verifyWebhook('iyzico', input(raw, signed()))).toMatchObject({ ok: true, eventId: 'ref-0001', eventType: 'CHECKOUT_FORM_AUTH' })
    const direct = { iyziEventType: 'API_AUTH', paymentId: '22416001', paymentConversationId: 'conv-2', status: 'SUCCESS', iyziReferenceCode: 'ref-0002' }
    expect(verifyWebhook('iyzico', input(bytes(direct), signed(ENV.IYZICO_SECRET_KEY, direct)))).toMatchObject({ ok: true, eventId: 'ref-0002' })
    expect(iyzicoSignature('s', direct)).toBe(createHmac('sha256', 's').update('sAPI_AUTH22416001conv-2SUCCESS').digest('hex'))
  })

  it('refuses a changed signed field, a wrong secret and a missing signature', () => {
    const changed = bytes({ ...event, status: 'FAILURE' })
    expect(reason(verifyWebhook('iyzico', input(changed, signed())))).toBe('webhook_signature_invalid')
    expect(reason(verifyWebhook('iyzico', input(raw, signed('another-secret'))))).toBe('webhook_signature_invalid')
    expect(reason(verifyWebhook('iyzico', input(raw, {})))).toBe('webhook_signature_missing')
  })

  it('signs no timestamp: a late or repeated notification answers the same reference code', () => {
    const a = verifyWebhook('iyzico', input(raw, signed(), { nowSec: NOW + 86_400 }))
    const b = verifyWebhook('iyzico', input(raw, signed()))
    expect(a.ok && b.ok && a.eventId === b.eventId).toBe(true)
  })
})

describe('postmark: pass · tamper · expired · replay', () => {
  const event = { RecordType: 'Bounce', ID: 1234567890, Type: 'HardBounce', Email: 'gone@example.test', MessageStream: 'outbound', BouncedAt: '2026-10-12T16:00:00Z' }
  const raw = bytes(event)
  const basic = (user = ENV.POSTMARK_WEBHOOK_USER, password = ENV.POSTMARK_WEBHOOK_PASSWORD) => ({ authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` })
  const from = POSTMARK_IPS[0]!

  it('passes Postmark\'s own credentials from one of its addresses', () => {
    expect(verifyWebhook('postmark', input(raw, basic(), { ip: from }))).toMatchObject({ ok: true, eventType: 'Bounce', eventId: `Bounce:${event.ID}:${event.BouncedAt}` })
  })

  it('refuses a wrong password, a wrong user, no credentials, and the right credentials from anywhere else', () => {
    expect(reason(verifyWebhook('postmark', input(raw, basic(ENV.POSTMARK_WEBHOOK_USER, 'guess'), { ip: from })))).toBe('webhook_credentials_invalid')
    expect(reason(verifyWebhook('postmark', input(raw, basic('someone', ENV.POSTMARK_WEBHOOK_PASSWORD), { ip: from })))).toBe('webhook_credentials_invalid')
    expect(reason(verifyWebhook('postmark', input(raw, {}, { ip: from })))).toBe('webhook_signature_missing')
    expect(reason(verifyWebhook('postmark', input(raw, basic(), { ip: '203.0.113.9' })))).toBe('webhook_ip_refused')
    expect(reason(verifyWebhook('postmark', input(raw, basic(), { ip: null })))).toBe('webhook_ip_refused')
  })

  it('does not sign the body (Postmark cannot): the body is checked by shape, and a record without its id is refused', () => {
    expect(reason(verifyWebhook('postmark', input(bytes({ RecordType: 'Bounce' }), basic(), { ip: from })))).toBe('webhook_malformed')
    expect(reason(verifyWebhook('postmark', input(tamper(raw), basic(), { ip: from })))).toBe('webhook_malformed')
  })

  it('signs no timestamp: a repeated record answers the same event id', () => {
    const a = verifyWebhook('postmark', input(raw, basic(), { ip: from, nowSec: NOW + 86_400 }))
    const b = verifyWebhook('postmark', input(raw, basic(), { ip: from }))
    expect(a.ok && b.ok && a.eventId === b.eventId).toBe(true)
  })
})
