/* Postmark's bounce, spam-complaint and subscription-change records → `ops.mail_suppression` (Round 4 · Part 3 ·
   Stage A, lane L2; ADR-0017 §3 decision 4; CONNECT LIST row 6).

   WHICH WAY IS SAFE. Adding a suppression only ever STOPS mail to an address, so a record that says "suppress" is
   applied from the authenticated webhook itself (Basic + Postmark's addresses, lib/webhooks/verify/postmark.ts) — the
   one narrow exception to the registry's re-fetch rule, taken because the cost of being wrong is a mail not sent. LIFTING
   a suppression (a SubscriptionChange with SuppressSending false) would start mail again, so it happens only when a
   re-fetch of Postmark's own suppression list for that address and stream (`mailer.suppressionOf`) confirms it is gone;
   when the transport cannot tell (the mock) or cannot be reached (stage D's stub), the handler throws and the inbox
   retries. Idempotent: an upsert, and a delete of a row that may already be gone.

   Which bounces suppress: a hard bounce (`Type` HardBounce, BadEmailAddress, SpamNotification, ManuallyDeactivated) —
   Postmark itself deactivates those; a soft bounce is Postmark's to retry and changes nothing here. */
import type { Mailer, MailStream } from '@/adapters/types'
import { addressSha256 } from '@/lib/mail/rules'
import { asStaff, raw } from '@/lib/queries/auth/sql'

import type { StoredWebhookEvent, WebhookHandler } from '../registry'

type Env = Readonly<Record<string, string | undefined>>

const HARD_BOUNCE_TYPES = new Set(['HardBounce', 'BadEmailAddress', 'SpamNotification', 'ManuallyDeactivated'])

/** Our stream for a Postmark `MessageStream` id; an unknown stream suppresses on every stream (fail closed). Pure. */
export function streamOfPostmark(messageStream: unknown, env: Env = process.env): MailStream | 'all' {
  const id = typeof messageStream === 'string' ? messageStream : ''
  const transactional = (env.POSTMARK_STREAM_TRANSACTIONAL ?? '').trim() || 'outbound'
  const broadcast = (env.POSTMARK_STREAM_BROADCAST ?? '').trim() || 'broadcast'
  if (id === transactional) return 'transactional'
  if (id === broadcast) return 'broadcast'
  return 'all'
}

export type SuppressionChange =
  | { action: 'suppress'; address: string; stream: MailStream | 'all'; reason: 'hard_bounce' | 'spam_complaint' | 'manual_suppression' | 'unsubscribed' }
  | { action: 'lift'; address: string; stream: MailStream | 'all' }
  | { action: 'none' }

/** What a Postmark record asks of the suppression list. Pure. */
export function suppressionChangeOf(type: string, p: Record<string, unknown> | null, env: Env = process.env): SuppressionChange {
  if (!p) return { action: 'none' }
  const address = typeof p.Email === 'string' ? p.Email : typeof p.Recipient === 'string' ? p.Recipient : ''
  if (!address.includes('@')) return { action: 'none' }
  const stream = streamOfPostmark(p.MessageStream, env)
  if (type === 'Bounce') {
    return typeof p.Type === 'string' && HARD_BOUNCE_TYPES.has(p.Type) ? { action: 'suppress', address, stream, reason: 'hard_bounce' } : { action: 'none' }
  }
  if (type === 'SpamComplaint') return { action: 'suppress', address, stream, reason: 'spam_complaint' }
  if (type === 'SubscriptionChange') {
    if (p.SuppressSending === true) {
      const reason = p.SuppressionReason === 'HardBounce' ? 'hard_bounce' : p.SuppressionReason === 'SpamComplaint' ? 'spam_complaint' : p.SuppressionReason === 'ManualSuppression' ? 'manual_suppression' : 'unsubscribed'
      return { action: 'suppress', address, stream, reason }
    }
    if (p.SuppressSending === false) return { action: 'lift', address, stream }
  }
  return { action: 'none' }
}

/** The handler, with its transport injectable (tests). */
export function postmarkSuppressionHandler(deps: { mailer?: () => Promise<Pick<Mailer, 'suppressionOf'>>; env?: Env } = {}): WebhookHandler {
  const mailerOf = deps.mailer ?? (async () => (await (await import('@/adapters')).adapters()).mailer)
  return {
    provider: 'postmark',
    types: ['Bounce', 'SpamComplaint', 'SubscriptionChange'],
    async handle(event: StoredWebhookEvent) {
      const change = suppressionChangeOf(event.eventType, event.payload, deps.env ?? process.env)
      if (change.action === 'none') return
      const hash = addressSha256(change.address)
      if (change.action === 'suppress') {
        await asStaff(null, (tx) =>
          tx.execute(raw`insert into ops.mail_suppression (address_sha256, stream, reason, source, webhook_event_id)
                         values (${hash}, ${change.stream}, ${change.reason}, 'postmark_webhook', ${event.id}::uuid)
                         on conflict (address_sha256, stream) do update set reason = excluded.reason, webhook_event_id = excluded.webhook_event_id`),
        )
        return
      }
      // Lifting: only on the provider's own word, re-fetched.
      const mailer = await mailerOf()
      const streams: MailStream[] = change.stream === 'all' ? ['transactional', 'broadcast'] : [change.stream]
      for (const stream of streams) {
        const still = await mailer.suppressionOf({ stream, address: change.address })
        if (still === null) throw Object.assign(new Error('postmark: the transport cannot confirm a lifted suppression'), { code: 'refetch_unavailable' })
        if (still) return // Postmark still suppresses it: nothing to lift
      }
      await asStaff(null, (tx) =>
        tx.execute(raw`delete from ops.mail_suppression where address_sha256 = ${hash} and (stream = ${change.stream} or ${change.stream} = 'all')`),
      )
    },
  }
}

export const POSTMARK_HANDLERS: readonly WebhookHandler[] = [postmarkSuppressionHandler()]
