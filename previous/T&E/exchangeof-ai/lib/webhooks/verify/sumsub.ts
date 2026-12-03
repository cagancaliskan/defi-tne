/* Sumsub — `X-Payload-Digest: <hex>` with `X-Payload-Digest-Alg: HMAC_SHA1_HEX | HMAC_SHA256_HEX | HMAC_SHA512_HEX`,
   the HMAC of the raw body keyed by the webhook secret (SUMSUB_WEBHOOK_SECRET; Sumsub's "Verify webhook sender"). A
   missing algorithm header is read as SHA-256; an unknown one is refused, never guessed. Sumsub signs no timestamp, so
   replay protection is the inbox's unique (provider, event id): the id is the event's type, applicant and creation
   instant (`createdAtMs`), which a retry repeats and a new event does not. Pure (types.ts). First draft against
   Sumsub's documentation, to be confirmed with the sandbox in stage E (F21). */
import { createHmac, timingSafeEqual } from 'node:crypto'

import { parseObject, refuse, secretOf, sha256Hex, str, type VerifyInput, type VerifyResult } from './types'

const ALGORITHMS = { HMAC_SHA1_HEX: 'sha1', HMAC_SHA256_HEX: 'sha256', HMAC_SHA512_HEX: 'sha512' } as const

/** The digest Sumsub sends for a body (tests sign with it too). Pure. */
export function sumsubDigest(secret: string, raw: Uint8Array, alg: keyof typeof ALGORITHMS = 'HMAC_SHA256_HEX'): string {
  return createHmac(ALGORITHMS[alg], secret).update(raw).digest('hex')
}

export function verify(input: VerifyInput): VerifyResult {
  const secret = secretOf(input.env, 'SUMSUB_WEBHOOK_SECRET')
  if (!secret) return refuse('webhook_unconfigured')
  const digest = (input.headers.get('x-payload-digest') ?? '').trim().toLowerCase()
  if (!digest) return refuse('webhook_signature_missing')
  const alg = (input.headers.get('x-payload-digest-alg') ?? 'HMAC_SHA256_HEX').trim().toUpperCase()
  if (!(alg in ALGORITHMS) || !/^[0-9a-f]+$/.test(digest)) return refuse('webhook_signature_invalid')
  const expected = Buffer.from(sumsubDigest(secret, input.raw, alg as keyof typeof ALGORITHMS), 'hex')
  const given = Buffer.from(digest, 'hex')
  if (given.length !== expected.length || !timingSafeEqual(expected, given)) return refuse('webhook_signature_invalid')

  const payload = parseObject(input.raw)
  const type = payload ? str(payload, 'type') : null
  if (!payload || !type) return refuse('webhook_malformed')
  const applicant = str(payload, 'applicantId')
  const created = str(payload, 'createdAtMs') ?? str(payload, 'createdAt')
  const eventId = applicant && created ? `${type}:${applicant}:${created}` : `${type}:sha256:${sha256Hex(input.raw)}`
  return { ok: true, eventId, eventType: type, scope: null, payload }
}
