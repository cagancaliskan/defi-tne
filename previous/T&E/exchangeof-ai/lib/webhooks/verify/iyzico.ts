/* iyzico — `X-IYZ-SIGNATURE-V3: <hex>`, HMAC-SHA256 keyed by the merchant secret key (IYZICO_SECRET_KEY) over the
   concatenation iyzico documents for its webhook notifications: the secret key, then `iyziEventType`, then for a direct
   payment `paymentId` + `paymentConversationId` + `status`, and for the hosted checkout form `iyziPaymentId` + `token` +
   `paymentConversationId` + `status` (iyzico "Webhook" documentation, signature V3). iyzico signs no timestamp, so
   replay protection is the inbox's unique (provider, event id): `iyziReferenceCode`, iyzico's id for the notification.
   Pure (types.ts). First draft against iyzico's documentation, to be confirmed with the sandbox in stage F (F22). */
import { createHmac, timingSafeEqual } from 'node:crypto'

import { parseObject, refuse, secretOf, str, type VerifyInput, type VerifyResult } from './types'

/** The string iyzico signs for a notification, or null when the fields it needs are missing. Pure. */
export function iyzicoSignedText(secret: string, p: Record<string, unknown>): string | null {
  const event = str(p, 'iyziEventType')
  const conversation = str(p, 'paymentConversationId')
  const status = str(p, 'status')
  if (!event || !conversation || !status) return null
  const token = str(p, 'token')
  if (token) {
    const paymentId = str(p, 'iyziPaymentId') ?? str(p, 'paymentId')
    return paymentId ? `${secret}${event}${paymentId}${token}${conversation}${status}` : null
  }
  const paymentId = str(p, 'paymentId') ?? str(p, 'iyziPaymentId')
  return paymentId ? `${secret}${event}${paymentId}${conversation}${status}` : null
}

/** The V3 signature for a notification (tests sign with it too). Pure. */
export function iyzicoSignature(secret: string, p: Record<string, unknown>): string | null {
  const text = iyzicoSignedText(secret, p)
  return text === null ? null : createHmac('sha256', secret).update(text, 'utf8').digest('hex')
}

export function verify(input: VerifyInput): VerifyResult {
  const secret = secretOf(input.env, 'IYZICO_SECRET_KEY')
  if (!secret) return refuse('webhook_unconfigured')
  const given = (input.headers.get('x-iyz-signature-v3') ?? '').trim().toLowerCase()
  if (!given) return refuse('webhook_signature_missing')
  if (!/^[0-9a-f]{64}$/.test(given)) return refuse('webhook_signature_invalid')
  // The signed fields live in the body, so the body is read to rebuild the signed text — and nothing else is done with
  // it until the signature matched.
  const fields = parseObject(input.raw)
  const expected = fields ? iyzicoSignature(secret, fields) : null
  if (!fields || !expected) return refuse('webhook_malformed')
  if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(given, 'hex'))) return refuse('webhook_signature_invalid')

  const eventType = str(fields, 'iyziEventType') as string
  const eventId = str(fields, 'iyziReferenceCode') ?? `${eventType}:${str(fields, 'paymentId') ?? str(fields, 'iyziPaymentId')}:${str(fields, 'status')}`
  return { ok: true, eventId, eventType, scope: null, payload: fields }
}
