/* THE MAIL RULES THAT NEED NO DATABASE (Round 4 · Part 3 · Stage A, lane L2) — the queue's mask and seal decisions
   (lib/mail/outbox.ts) and the dispatcher's holds, streams and back-off (lib/mail/dispatch.ts), kept pure so a unit test
   (tests/unit/mail/**) loads them without a connection. The two modules re-export what they use from here. */
import { createHash } from 'node:crypto'

import { AdapterNotBuiltError } from '@/adapters/errors'
import type { MailStream } from '@/adapters/types'
import { EnvelopeError } from '@/lib/crypto/envelope'
import { stableId } from '@/lib/ids'
import { redactSecretLinks, SECRET_MASK } from '@/lib/queries/auth/redact-links'

import type { MailClass, MailTemplate } from './catalogue'

export type OutboxChannel = 'email' | 'slack'
export type UnsealedReason = 'seal_mode_refused' | 'seal_not_built' | 'seal_failed'

/** The envelope context of one row's sealed variables: bound into the AAD, so an envelope copied onto another row does
 *  not open there. */
export function outboxSealContext(outboxId: string): { purpose: 'outbox'; name: string } {
  return { purpose: 'outbox', name: outboxId }
}

/** The row id for a channel and the caller's idempotency key (the namespace the mock mailer always used). */
export function outboxIdFor(channel: OutboxChannel, idempotencyKey: string): string {
  return stableId('mock_outbox', `${channel}:${idempotencyKey}`)
}

/** Step 1: the variables as the row may show them. Pure. */
export function maskVars(template: Pick<MailTemplate, 'sealedVars'>, vars: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(vars)) {
    const masked = redactSecretLinks(v)
    out[k] = template.sealedVars.includes(k) && masked === v && v !== '' ? SECRET_MASK : masked
  }
  return out
}

/** True when the masked variables differ from the true ones — there is something to seal. Pure. */
export function carriesSecret(vars: Readonly<Record<string, string>>, masked: Readonly<Record<string, string>>): boolean {
  return Object.keys(vars).some((k) => vars[k] !== masked[k])
}

/** Why a seal failed, as the row's short code. Never the error's message. */
export function unsealedReasonOf(e: unknown): UnsealedReason {
  if (e instanceof EnvelopeError && e.code === 'envelope_mode_refused') return 'seal_mode_refused'
  if (e instanceof AdapterNotBuiltError) return 'seal_not_built'
  return 'seal_failed'
}

/** Eight attempts, then the row is given up and pages Sev-3. */
export const MAX_SEND_ATTEMPTS = 8
/** Minutes to wait after the n-th failed attempt (n = 1 … 7). */
export const SEND_BACKOFF_MINUTES = [1, 5, 15, 60, 180, 360, 720] as const

/** The minutes to wait after `attempts` failed attempts. Pure. */
export function backoffMinutes(attempts: number): number {
  return SEND_BACKOFF_MINUTES[Math.min(Math.max(attempts, 1), SEND_BACKOFF_MINUTES.length) - 1]!
}

/** The suppression list's key: sha256 of the trimmed, lower-cased address. Pure. */
export function addressSha256(address: string): string {
  return createHash('sha256').update(address.trim().toLowerCase(), 'utf8').digest('hex')
}

/** The stream a mail of this class leaves on. Pure. */
export function streamOf(mailClass: MailClass): MailStream {
  return mailClass === 'commercial' ? 'broadcast' : 'transactional'
}

/** A recipient in Türkiye for the İYS hold: a Turkish-locale message, or an address under `.tr`. Pure. */
export function isTrRecipient(m: { locale: string; to: string }): boolean {
  if (m.locale === 'tr') return true
  const domain = m.to.trim().toLowerCase().split('@')[1] ?? ''
  return /(^|\.)tr$/.test(domain)
}

/* ONE-CLICK UNSUBSCRIBE (RFC 8058; connect-list row 34). The page `/<locale>/unsubscribe/<token>` is one sentence and
   one POST button, so a scanner's prefetch changes nothing — which also means a mail client's "Unsubscribe" button,
   which POSTs `List-Unsubscribe=One-Click` to the List-Unsubscribe URL with no person in the loop, cannot use it. The
   header therefore names the handler at ONE_CLICK_UNSUBSCRIBE_PATH/<token> (app/api/mail/unsubscribe/[token]), which
   acts on that exact body alone; a person who follows the same link is sent on to the page (GET → 303). */
export const ONE_CLICK_UNSUBSCRIBE_PATH = '/api/mail/unsubscribe'
/** The one body a one-click POST carries (RFC 8058 §3.1). */
export const ONE_CLICK_BODY = 'List-Unsubscribe=One-Click'
/** The shape of a token the mail carried — the prices lane mints 43 base64url characters; anything else is not one. */
export const UNSUBSCRIBE_TOKEN_SHAPE = /^[A-Za-z0-9_-]{1,256}$/
const UNSUBSCRIBE_PAGE_PATH = /^\/[a-z]{2}\/unsubscribe\/([A-Za-z0-9_-]{1,256})$/

/** The one-click URL for the page link a `prices.weekly` carries (`<origin>/<locale>/unsubscribe/<token>`), or null
 *  when the link is not that page — then the header carries the page link alone and no `-Post`. Pure. */
export function oneClickUnsubscribeUrl(pageUrl: string): string | null {
  let url: URL
  try {
    url = new URL(pageUrl)
  } catch {
    return null
  }
  const m = UNSUBSCRIBE_PAGE_PATH.exec(url.pathname)
  return m ? `${url.origin}${ONE_CLICK_UNSUBSCRIBE_PATH}/${m[1]}` : null
}

/** True for exactly the RFC 8058 body: one pair, `List-Unsubscribe=One-Click`. Pure. */
export function isOneClickBody(text: string): boolean {
  const pairs = [...new URLSearchParams(text).entries()]
  return pairs.length === 1 && pairs[0]![0] === 'List-Unsubscribe' && pairs[0]![1] === 'One-Click'
}

/** A short code for the row's `last_error`, never a message. Pure. */
export function errorCode(e: unknown): string {
  const c = (e as { code?: unknown } | null)?.code
  if (typeof c === 'string' && /^[a-z][a-z0-9_.]{0,63}$/.test(c)) return c
  const name = (e as { name?: unknown } | null)?.name
  if (name === 'MailVarMissingError') return 'mail_var_missing'
  return 'send_failed'
}
