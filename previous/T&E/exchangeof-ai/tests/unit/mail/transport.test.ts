/* The mail transport's shapes and the dispatcher's pure rules (Round 4 · Part 3 · Stage A, lane L2; ADR-0017 §3
   decision 4; CONNECT LIST rows 6–10).

   Stage A builds every vendor request and calls none (the kms.ts pattern): this file holds the shapes the stage-D change
   will send — Postmark `POST /email` on the class's stream with tracking off and the List-Unsubscribe headers, the
   suppression re-fetch, the tenant's Slack post, the PagerDuty Events v2 trigger and its email fallback — and proves the
   real transports refuse with `AdapterNotBuiltError` rather than reaching a network. Then the dispatcher's rules: which
   recipient is held for İYS, which stream a class uses, the back-off, the suppression key, the error codes a row may keep,
   and what a Postmark record asks of the suppression list. No database: the modules that open one are imported with a
   placeholder URL and never queried. */
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import type { OutgoingMail } from '@/adapters/types'
import { EnvelopeError } from '@/lib/crypto/envelope'
import { addressSha256, backoffMinutes, errorCode, isOneClickBody, isTrRecipient, MAX_SEND_ATTEMPTS, oneClickUnsubscribeUrl, outboxIdFor, streamOf, unsealedReasonOf } from '@/lib/mail/rules'

vi.stubEnv('DATABASE_URL', 'postgres://placeholder@127.0.0.1:1/none')
vi.stubEnv('DATABASE_AUTH_URL', 'postgres://placeholder@127.0.0.1:1/none')

let real: typeof import('@/adapters/real/mailer')
let pm: typeof import('@/lib/webhooks/handlers/postmark')
let pager: typeof import('@/lib/mail/pager')
beforeAll(async () => {
  real = await import('@/adapters/real/mailer')
  pm = await import('@/lib/webhooks/handlers/postmark')
  pager = await import('@/lib/mail/pager')
})

const ENV = { MAIL_FROM_ADDRESS: 'Exchange of AI <mail@exchangeof.test>', MAIL_REPLY_TO: 'desk@exchangeof.test', POSTMARK_STREAM_TRANSACTIONAL: 'outbound', POSTMARK_STREAM_BROADCAST: 'prices-weekly' }
const mail = (over: Partial<OutgoingMail> = {}): OutgoingMail => ({
  outboxId: '7c2e1f0a-1111-4222-8333-944445555666',
  channel: 'email',
  to: 'dana@example.test',
  subject: 'Reset your password',
  body: 'Open http://localhost:3000/en/reset/TRUE-TOKEN',
  stream: 'transactional',
  template: 'password.reset',
  headers: {},
  ...over,
})

describe('Postmark (connect-list rows 6 and 7)', () => {
  it('sends plain text on the class\'s stream, tracking off, the template as the tag, the outbox id as metadata', () => {
    const r = real.postmarkEmailRequest(mail(), ENV)
    expect(r.method).toBe('POST')
    expect(r.url).toBe('https://api.postmarkapp.com/email')
    expect(r.headers).toEqual({ accept: 'application/json', 'content-type': 'application/json' })
    expect(JSON.parse(r.body)).toEqual({
      From: ENV.MAIL_FROM_ADDRESS,
      To: 'dana@example.test',
      ReplyTo: ENV.MAIL_REPLY_TO,
      Subject: 'Reset your password',
      TextBody: 'Open http://localhost:3000/en/reset/TRUE-TOKEN',
      MessageStream: 'outbound',
      TrackOpens: false,
      TrackLinks: 'None',
      Tag: 'password.reset',
      Metadata: { outbox_id: '7c2e1f0a-1111-4222-8333-944445555666' },
    })
  })

  it('puts a commercial mail on the broadcast stream with its one-click unsubscribe headers', () => {
    const headers = { 'List-Unsubscribe': '<http://localhost:3000/api/mail/unsubscribe/T>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
    const body = JSON.parse(real.postmarkEmailRequest(mail({ stream: 'broadcast', template: 'prices.weekly', headers }), ENV).body) as Record<string, unknown>
    expect(body.MessageStream).toBe('prices-weekly')
    expect(body.Headers).toEqual([{ Name: 'List-Unsubscribe', Value: '<http://localhost:3000/api/mail/unsubscribe/T>' }, { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }])
  })

  it('carries no server token in the shape (the sender adds it in stage D), and refuses without a sender address', () => {
    const r = real.postmarkEmailRequest(mail(), ENV)
    expect(JSON.stringify(r).toLowerCase()).not.toContain('x-postmark-server-token')
    expect(() => real.postmarkEmailRequest(mail(), {})).toThrow(/MAIL_FROM_ADDRESS/)
    expect(real.postmarkStream('transactional', {})).toBe('outbound')
    expect(real.postmarkStream('broadcast', {})).toBe('broadcast')
  })

  it('re-fetches one address\'s suppression on one stream', () => {
    expect(real.postmarkSuppressionRequest({ stream: 'broadcast', address: 'a+b@example.test' }, ENV)).toEqual({
      method: 'GET',
      url: 'https://api.postmarkapp.com/message-streams/prices-weekly/suppressions/dump?EmailAddress=a%2Bb%40example.test',
      headers: { accept: 'application/json' },
    })
  })
})

describe('Slack (connect-list row 9)', () => {
  it('reads the tenant\'s webhook from the secret store by the alert plan\'s recipient, never from the environment', () => {
    expect(real.slackSecretNameFor('slack:northwind-systems-alerts')).toBe('te/northwind-systems/slack_webhook')
    expect(real.slackSecretNameFor('dana@example.test')).toBeNull()
    expect(real.slackSecretNameFor('slack:-alerts')).toBeNull()
  })

  it('posts plain text without unfurling a link', () => {
    expect(JSON.parse(real.slackMessageRequest({ subject: 'Ingest stale', body: 'Azure has not reported.' }).body)).toEqual({ text: '*Ingest stale*\nAzure has not reported.', unfurl_links: false, unfurl_media: false })
  })
})

describe('the real transports reach no network in stage A', () => {
  it('deliver and suppressionOf refuse with AdapterNotBuiltError (stage D builds the calls)', async () => {
    const m = real.createRealMailer(ENV)
    await expect(m.deliver(mail())).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(m.deliver(mail({ channel: 'slack', to: 'slack:northwind-alerts' }))).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(m.suppressionOf({ stream: 'transactional', address: 'dana@example.test' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(m.deliver(mail({ channel: 'slack', to: 'not-a-slack-recipient' }))).rejects.toThrow(/names no tenant webhook/)
  })
})

describe('PagerDuty (connect-list row 10)', () => {
  const alert = { severity: 'sev2' as const, code: 'recon.break', summary: 'three-way break over $0.01', ref: 'slice-1' }

  it('pages Sev-1 and Sev-2 only; Sev-3 is the row alone', () => {
    expect([pager.pagesSomeone('sev1'), pager.pagesSomeone('sev2'), pager.pagesSomeone('sev3')]).toEqual([true, true, false])
  })

  it('builds the Events v2 trigger, deduplicated on the internal alert\'s id', () => {
    const id = pager.internalAlertIdFor(alert)
    expect(id).toBe(pager.internalAlertIdFor({ ...alert }))
    expect(pager.pagerDutyEvent(alert, id, 'routing-key')).toEqual({
      routing_key: 'routing-key',
      event_action: 'trigger',
      dedup_key: id,
      payload: { summary: 'recon.break: three-way break over $0.01', source: 'exchangeof-ai', severity: 'error', component: 'recon', custom_details: { code: 'recon.break', ref: 'slice-1', internal_alert_id: id } },
    })
    expect((pager.pagerDutyEvent({ ...alert, severity: 'sev1' }, id, 'k').payload as { severity: string }).severity).toBe('critical')
  })

  it('writes the email fallback as plain operator text that names the page and why PagerDuty did not take it', () => {
    const m = pager.fallbackMail(alert, 'abc', 'adapter_not_built')
    expect(m.subject).toBe('Sev-2 recon.break')
    expect(m.body).toContain('three-way break over $0.01')
    expect(m.body).toContain('Reference: slice-1')
    expect(m.body).toContain('adapter_not_built')
  })
})

describe('the dispatcher\'s rules', () => {
  it('names the one-click handler for the unsubscribe page link, and nothing for any other link (RFC 8058)', () => {
    expect(oneClickUnsubscribeUrl('https://app.example.com/tr/unsubscribe/abc_DEF-123')).toBe('https://app.example.com/api/mail/unsubscribe/abc_DEF-123')
    expect(oneClickUnsubscribeUrl('http://localhost:3000/en/unsubscribe/T')).toBe('http://localhost:3000/api/mail/unsubscribe/T')
    expect(oneClickUnsubscribeUrl('https://app.example.com/en/unsubscribe/T/extra')).toBeNull()
    expect(oneClickUnsubscribeUrl('https://app.example.com/en/subscribe/T')).toBeNull()
    expect(oneClickUnsubscribeUrl('https://app.example.com/en/unsubscribe/a%2Fb')).toBeNull()
    expect(oneClickUnsubscribeUrl('/en/unsubscribe/T')).toBeNull()
    expect(oneClickUnsubscribeUrl('••••••')).toBeNull()
  })

  it('accepts exactly the RFC 8058 body and nothing else', () => {
    expect(isOneClickBody('List-Unsubscribe=One-Click')).toBe(true)
    expect(isOneClickBody('')).toBe(false)
    expect(isOneClickBody('List-Unsubscribe=One-Click&x=1')).toBe(false)
    expect(isOneClickBody('list-unsubscribe=one-click')).toBe(false)
    expect(isOneClickBody('token=T')).toBe(false)
  })

  it('holds a commercial mail for İYS when the recipient reads Turkish or has a .tr address', () => {
    expect(isTrRecipient({ locale: 'tr', to: 'a@example.com' })).toBe(true)
    expect(isTrRecipient({ locale: 'en', to: 'a@firma.com.tr' })).toBe(true)
    expect(isTrRecipient({ locale: 'en', to: 'a@TR' })).toBe(true)
    expect(isTrRecipient({ locale: 'en', to: 'a@example.com' })).toBe(false)
    expect(isTrRecipient({ locale: 'en', to: 'a@trade.com' })).toBe(false)
  })

  it('sends a commercial mail on the broadcast stream, everything else on the transactional one', () => {
    expect(streamOf('commercial')).toBe('broadcast')
    expect(streamOf('transactional')).toBe('transactional')
  })

  it('backs off, and gives up at the eighth attempt', () => {
    expect(MAX_SEND_ATTEMPTS).toBe(8)
    expect([1, 2, 3, 4, 5, 6, 7].map(backoffMinutes)).toEqual([1, 5, 15, 60, 180, 360, 720])
    expect(backoffMinutes(0)).toBe(1)
    expect(backoffMinutes(99)).toBe(720)
  })

  it('keys the suppression list by the sha256 of the trimmed, lower-cased address', () => {
    expect(addressSha256(' Dana@Example.TEST ')).toBe(addressSha256('dana@example.test'))
    expect(addressSha256('dana@example.test')).toMatch(/^[0-9a-f]{64}$/)
  })

  it('keeps a short code in last_error, never a message', () => {
    expect(errorCode(new AdapterNotBuiltError('ADAPTER_MAILER', 'real'))).toBe('adapter_not_built')
    expect(errorCode(Object.assign(new Error('Recipient dana@example.test said: no'), { code: 'Has Spaces' }))).toBe('send_failed')
    expect(errorCode(new Error('anything at all'))).toBe('send_failed')
  })

  it('names why a seal failed, by code', () => {
    expect(unsealedReasonOf(new EnvelopeError('envelope_mode_refused', 'x'))).toBe('seal_mode_refused')
    expect(unsealedReasonOf(new AdapterNotBuiltError('KMS', 'real'))).toBe('seal_not_built')
    expect(unsealedReasonOf(new Error('x'))).toBe('seal_failed')
  })

  it('derives the row id the mock always derived, per channel and key', () => {
    expect(outboxIdFor('email', 'k')).toBe(outboxIdFor('email', 'k'))
    expect(outboxIdFor('email', 'k')).not.toBe(outboxIdFor('slack', 'k'))
  })
})

describe('what a Postmark record asks of the suppression list', () => {
  const env = { POSTMARK_STREAM_TRANSACTIONAL: 'outbound', POSTMARK_STREAM_BROADCAST: 'prices-weekly' }
  it('suppresses on a hard bounce or a spam complaint, on the record\'s own stream; ignores a soft bounce', () => {
    expect(pm.suppressionChangeOf('Bounce', { Type: 'HardBounce', Email: 'a@x.test', MessageStream: 'outbound' }, env)).toEqual({ action: 'suppress', address: 'a@x.test', stream: 'transactional', reason: 'hard_bounce' })
    expect(pm.suppressionChangeOf('Bounce', { Type: 'SoftBounce', Email: 'a@x.test', MessageStream: 'outbound' }, env)).toEqual({ action: 'none' })
    expect(pm.suppressionChangeOf('SpamComplaint', { Email: 'a@x.test', MessageStream: 'prices-weekly' }, env)).toEqual({ action: 'suppress', address: 'a@x.test', stream: 'broadcast', reason: 'spam_complaint' })
  })

  it('reads a subscription change both ways, and an unknown stream as every stream (fail closed)', () => {
    expect(pm.suppressionChangeOf('SubscriptionChange', { Recipient: 'a@x.test', SuppressSending: true, SuppressionReason: 'ManualSuppression', MessageStream: 'other' }, env)).toEqual({ action: 'suppress', address: 'a@x.test', stream: 'all', reason: 'manual_suppression' })
    expect(pm.suppressionChangeOf('SubscriptionChange', { Recipient: 'a@x.test', SuppressSending: false, MessageStream: 'outbound' }, env)).toEqual({ action: 'lift', address: 'a@x.test', stream: 'transactional' })
    expect(pm.suppressionChangeOf('Delivery', { Recipient: 'a@x.test' }, env)).toEqual({ action: 'none' })
    expect(pm.suppressionChangeOf('Bounce', null, env)).toEqual({ action: 'none' })
  })
})
