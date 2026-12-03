/* Stripe — `Stripe-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>…]`, where each v1 is HMAC-SHA256 over `<t>.<raw body>`
   keyed by the endpoint's signing secret (https://docs.stripe.com/webhooks#verify-manually). Two endpoints, two secrets:
   the platform account (STRIPE_WEBHOOK_SECRET_PLATFORM) and Connect (STRIPE_WEBHOOK_SECRET_CONNECT); a signature that
   either opens is accepted and says which. A timestamp more than 300 seconds (five minutes, Stripe's own default) from
   the wall clock, either way, is refused as expired — that is the replay window; inside it, the inbox's unique
   (provider, event id) makes a replayed delivery a no-op. Pure (types.ts). */
import { createHmac, timingSafeEqual } from 'node:crypto'

import { parseObject, refuse, secretOf, str, type VerifyInput, type VerifyResult } from './types'

/** Seconds a signature's timestamp may sit from the wall clock. */
export const STRIPE_TOLERANCE_SEC = 300

/** The `t` and every `v1` of a Stripe-Signature header. Pure. */
export function parseStripeSignature(header: string): { t: number; v1: string[] } | null {
  let t: number | null = null
  const v1: string[] = []
  for (const part of header.split(',')) {
    const i = part.indexOf('=')
    if (i < 1) continue
    const k = part.slice(0, i).trim()
    const v = part.slice(i + 1).trim()
    if (k === 't' && /^\d{1,12}$/.test(v)) t = Number.parseInt(v, 10)
    else if (k === 'v1' && /^[0-9a-f]{64}$/.test(v)) v1.push(v)
  }
  return t === null || v1.length === 0 ? null : { t, v1 }
}

/** The v1 signature for a timestamp and body under a secret (tests sign with it too). Pure. */
export function stripeSignature(secret: string, t: number, raw: Uint8Array): string {
  return createHmac('sha256', secret).update(`${t}.`, 'utf8').update(raw).digest('hex')
}

function matches(expected: string, candidates: readonly string[]): boolean {
  const e = Buffer.from(expected, 'hex')
  let ok = false
  // Every candidate is compared, so the time taken does not say which one matched.
  for (const c of candidates) ok = timingSafeEqual(e, Buffer.from(c, 'hex')) || ok
  return ok
}

export function verify(input: VerifyInput): VerifyResult {
  const secrets = (
    [
      ['platform', secretOf(input.env, 'STRIPE_WEBHOOK_SECRET_PLATFORM')],
      ['connect', secretOf(input.env, 'STRIPE_WEBHOOK_SECRET_CONNECT')],
    ] as const
  ).filter((s): s is readonly ['platform' | 'connect', string] => s[1] !== null)
  if (secrets.length === 0) return refuse('webhook_unconfigured')
  const header = input.headers.get('stripe-signature')
  if (!header) return refuse('webhook_signature_missing')
  const sig = parseStripeSignature(header)
  if (!sig) return refuse('webhook_signature_invalid')

  let scope: 'platform' | 'connect' | null = null
  for (const [name, secret] of secrets) {
    if (matches(stripeSignature(secret, sig.t, input.raw), sig.v1) && scope === null) scope = name
  }
  if (scope === null) return refuse('webhook_signature_invalid')
  if (Math.abs(input.nowSec - sig.t) > STRIPE_TOLERANCE_SEC) return refuse('webhook_expired')

  const payload = parseObject(input.raw)
  const eventId = payload ? str(payload, 'id') : null
  const eventType = payload ? str(payload, 'type') : null
  if (!payload || !eventId || !/^evt_[A-Za-z0-9_]+$/.test(eventId) || !eventType) return refuse('webhook_malformed')
  return { ok: true, eventId, eventType, scope, payload }
}
