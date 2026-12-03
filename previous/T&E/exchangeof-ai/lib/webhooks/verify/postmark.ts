/* Postmark — Postmark does not sign its webhooks. It offers HTTP Basic credentials in the webhook URL and a published
   list of the addresses it posts from (https://postmarkapp.com/support/article/800-ips-for-firewalls, "Webhooks"), so
   both are required here: the `Authorization: Basic` pair must equal POSTMARK_WEBHOOK_USER : POSTMARK_WEBHOOK_PASSWORD
   (compared in constant time), and the caller's address (lib/auth/client-ip.ts, the route's `clientIp(...)`) must be in
   POSTMARK_IPS. No timestamp is signed, so replay protection is the inbox's unique (provider, event id): the record
   type, Postmark's own id for the record (a bounce's `ID`, else the `MessageID`) and its instant. The address list is a
   first draft from Postmark's page, to be re-read in stage D (F18). Pure (types.ts). */
import { timingSafeEqual } from 'node:crypto'

import { parseObject, refuse, sameText, secretOf, str, type VerifyInput, type VerifyResult } from './types'

/** The addresses Postmark posts webhooks from (its "IPs for firewalls" page, Webhooks section). */
export const POSTMARK_IPS: readonly string[] = ['3.134.147.250', '50.31.156.6', '50.31.156.77', '18.217.206.57']

/** Is the caller one of Postmark's webhook addresses? Pure. */
export function ipAllowed(ip: string | null | undefined): boolean {
  return !!ip && POSTMARK_IPS.includes(ip)
}

/** The Basic credentials of an Authorization header, or null. Pure. */
export function basicCredentials(header: string | null): { user: string; password: string } | null {
  const m = /^basic\s+([A-Za-z0-9+/=]+)$/i.exec((header ?? '').trim())
  if (!m) return null
  const text = Buffer.from(m[1]!, 'base64').toString('utf8')
  const i = text.indexOf(':')
  return i < 0 ? null : { user: text.slice(0, i), password: text.slice(i + 1) }
}

export function verify(input: VerifyInput): VerifyResult {
  const user = secretOf(input.env, 'POSTMARK_WEBHOOK_USER')
  const password = secretOf(input.env, 'POSTMARK_WEBHOOK_PASSWORD')
  if (!user || !password) return refuse('webhook_unconfigured')
  const given = basicCredentials(input.headers.get('authorization'))
  if (!given) return refuse('webhook_signature_missing')
  // Both halves are compared, whatever the first answered.
  const userOk = sameText(given.user, user)
  const passwordOk = sameText(given.password, password)
  if (!timingSafeEqual(Buffer.from([userOk && passwordOk ? 1 : 0]), Buffer.from([1]))) return refuse('webhook_credentials_invalid')
  if (!ipAllowed(input.ip)) return refuse('webhook_ip_refused')

  const payload = parseObject(input.raw)
  const type = payload ? str(payload, 'RecordType') : null
  const ref = payload ? (str(payload, 'ID') ?? str(payload, 'MessageID')) : null
  if (!payload || !type || !ref) return refuse('webhook_malformed')
  const at = str(payload, 'BouncedAt') ?? str(payload, 'ChangedAt') ?? str(payload, 'DeliveredAt') ?? str(payload, 'ReceivedAt') ?? ''
  return { ok: true, eventId: `${type}:${ref}:${at}`, eventType: type, scope: null, payload }
}
