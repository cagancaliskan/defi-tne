/* THE DISPATCHER — from `ops.outbox_message` to the transport (Round 4 · Part 3 · Stage A, lane L2; plan "PART 3",
   "Mail/chat/pager": "`lib/mail/dispatch.ts` (SKIP LOCKED claim, unseal, suppression list, İYS hold for commercial mail
   to TR recipients, Postmark streams, List-Unsubscribe one-click, sets sent_at and nulls sealed_vars) inline via
   `after()` + job `outbox_dispatch` every minute"; ADR-0017 §3 decision 4; debt register #79).

   One run, per due row (unsent, not given up, not held, its back-off passed, nobody's lease on it):

     1. CLAIM in one short transaction: `FOR UPDATE SKIP LOCKED`, `attempts + 1` and a two-minute lease. Two workers —
        the `after()` of the request that queued it and the minute's job — never take the same row, and a worker that
        dies leaves a lease that runs out. Nothing is sent inside a transaction (the house checklist: a vendor call
        happens outside one).
     2. SUPPRESSION. An email to an address on `ops.mail_suppression` (its sha256, for the mail's stream or all streams)
        is HELD `suppressed` for good, and its sealed values are nulled — it will never be sent.
     3. İYS. A COMMERCIAL mail (lib/mail/catalogue.ts) to a recipient in Türkiye — the message's locale is Turkish or the
        address ends in `.tr` — is HELD `iys_pending` until the İYS registration exists (connect-list row 8; Turkish law
        6563 requires the recipient's consent to be on the İYS register before a commercial message). Which recipients
        count as Turkish is a first reading, pending counsel (F31).
     4. UNSEAL. A row with `sealed_vars` is opened in memory (lib/crypto/envelope.ts, context {purpose: outbox, name: id})
        and the TRUE subject and body are rendered from the catalogue; nothing true is written anywhere. A row without
        one — no secret in it, or stored masked because sealing was not available (`unsealed_reason`) — is sent as stored:
        the masked body only.
     5. HEADERS. A commercial mail carries `List-Unsubscribe: <one-click URL>` and `List-Unsubscribe-Post:
        List-Unsubscribe=One-Click` (RFC 2369, RFC 8058) — the one-click URL is the handler
        app/api/mail/unsubscribe/[token] derived from the true unsubscribe link (lib/mail/rules.ts
        oneClickUnsubscribeUrl; a link that is not the unsubscribe page goes in the header as it is, with no `-Post`) —
        and leaves on the broadcast stream; every other mail on the transactional stream.
     6. DELIVER through the mailer adapter's transport (`Mailer.deliver`: the mock delivers nowhere; the real one is
        Postmark or the tenant's Slack webhook).
     7. SENT: `sent_at`, the provider's message id, and `sealed_vars` NULL in the same statement (the CHECK
        outbox_sent_nulls_sealed holds it). FAILED: a short code in `last_error` and a back-off; after eight attempts the
        row is given up (`failed_at`, sealed values nulled) and pages Sev-3.

   A transport that REALLY delivers (the real mailer; the mock delivers nowhere) never carries a broken mail. A row stored
   masked because it could not be sealed (`unsealed_reason`) holds a link that opens nothing, and a commercial mail
   without a working List-Unsubscribe breaks RFC 8058, İYS and law 6563: either is given up at once as
   `sealed_unavailable` / `unsubscribe_unavailable` (the Sev-3 page names it) instead of sent. The mock keeps sending
   masked, which is what the walkthrough and the tests read.

   The database work runs as app_staff (`asStaff`), the outbox's owner among the runtime roles; only the send itself
   leaves the process. */
import type { InternalPager, Mailer, MailStream, OutgoingMail } from '@/adapters/types'
import { clock } from '@/lib/clock'
import { selectAdapter } from '@/adapters/select'
import { withOpenedString, type KeyWrapper } from '@/lib/crypto/envelope'
import { log } from '@/lib/log'
import { asStaff, raw, rows, toIso } from '@/lib/queries/auth/sql'

import { mailTemplate, type MailClass } from './catalogue'
import { outboxSealContext, renderFromCatalogue } from './outbox'
import { addressSha256, backoffMinutes, errorCode, isTrRecipient, MAX_SEND_ATTEMPTS, ONE_CLICK_BODY, oneClickUnsubscribeUrl, streamOf } from './rules'

export { addressSha256, backoffMinutes, errorCode, isTrRecipient, MAX_SEND_ATTEMPTS, SEND_BACKOFF_MINUTES, streamOf } from './rules'

/** One run claims at most this many batches (of `limit` rows) — the job's five-minute ceiling is far away. */
const MAX_BATCHES = 20

type Claimed = {
  id: string
  channel: 'email' | 'slack'
  to_address: string
  locale: string
  template: string | null
  subject: string
  body: string
  sealed_vars: string | null
  mail_class: MailClass
  unsealed_reason: string | null
  attempts: number
}

/** A mail the real transport must not carry; terminal, because no later run can seal or unsubscribe-link it. */
class UndeliverableError extends Error {
  constructor(readonly code: 'sealed_unavailable' | 'unsubscribe_unavailable') {
    super(code)
    this.name = 'UndeliverableError'
  }
}

export type DispatchDeps = {
  /** The transport (the adapter's mailer by default). */
  mailer?: Pick<Mailer, 'deliver'>
  /** Where a given-up mail pages (the adapter's pager by default). */
  pager?: InternalPager
  /** The KEK wrapper that opens the sealed values (the envelope's own choice by default). */
  wrapper?: KeyWrapper
  /** True when the transport really delivers. Default: the selected mailer adapter is `real`; an injected `mailer` is
   *  taken for a stand-in unless this says otherwise. */
  realTransport?: boolean
}

export type DispatchSummary = {
  kind: 'outbox_dispatch'
  at: string
  examined: number
  changed: number
  detail: { sent: number; suppressed: number; heldIys: number; retried: number; failed: number; asStored: number; lastError: string | null }
}

async function claim(opts: { ids?: readonly string[]; limit: number }): Promise<Claimed[]> {
  const only = opts.ids && opts.ids.length ? raw`and m.id::text in ${[...opts.ids]}` : raw``
  return asStaff(null, (tx) =>
    rows<Claimed>(
      tx,
      raw`update ops.outbox_message o
             set attempts = o.attempts + 1, claimed_until = ops.now() + interval '2 minutes'
           where o.id in (
                 select m.id from ops.outbox_message m
                  where m.sent_at is null and m.failed_at is null and m.held_reason is null
                    and (m.next_attempt_at is null or m.next_attempt_at <= ops.now())
                    and (m.claimed_until is null or m.claimed_until < ops.now())
                    ${only}
                  order by m.queued_at
                  limit ${opts.limit}
                  for update skip locked)
       returning o.id::text as id, o.channel::text as channel, o.to_address, o.locale, o.template, o.subject, o.body,
                 o.sealed_vars, o.mail_class, o.unsealed_reason, o.attempts`,
    ),
  )
}

async function suppressed(address: string, stream: MailStream): Promise<boolean> {
  const r = await asStaff(null, (tx) =>
    rows<{ hit: boolean }>(tx, raw`select exists (select 1 from ops.mail_suppression where address_sha256 = ${addressSha256(address)} and stream in (${stream}, 'all')) as hit`),
  )
  return r[0]?.hit === true
}

async function hold(id: string, reason: 'suppressed' | 'iys_pending'): Promise<void> {
  await asStaff(null, (tx) =>
    tx.execute(raw`update ops.outbox_message
                      set held_reason = ${reason}, held_at = ops.now(), claimed_until = null,
                          sealed_vars = case when ${reason} = 'suppressed' then null else sealed_vars end
                    where id = ${id}::uuid`),
  )
}

async function markSent(id: string, providerMessageId: string | null): Promise<void> {
  await asStaff(null, (tx) =>
    tx.execute(raw`update ops.outbox_message
                      set sent_at = ops.now(), sealed_vars = null, provider_message_id = ${providerMessageId},
                          claimed_until = null, last_error = null
                    where id = ${id}::uuid`),
  )
}

async function markFailed(row: Claimed, code: string, terminal = false): Promise<'retried' | 'failed'> {
  const giveUp = terminal || row.attempts >= MAX_SEND_ATTEMPTS
  await asStaff(null, (tx) =>
    giveUp
      ? tx.execute(raw`update ops.outbox_message
                          set failed_at = ops.now(), sealed_vars = null, last_error = ${code}, claimed_until = null
                        where id = ${row.id}::uuid`)
      : tx.execute(raw`update ops.outbox_message
                          set last_error = ${code}, claimed_until = null,
                              next_attempt_at = ops.now() + make_interval(mins => ${backoffMinutes(row.attempts)})
                        where id = ${row.id}::uuid`),
  )
  return giveUp ? 'failed' : 'retried'
}

/** The true message for a claimed row (step 4 and 5). */
async function compose(row: Claimed, wrapper: KeyWrapper | undefined): Promise<OutgoingMail> {
  const tpl = row.template ? mailTemplate(row.template) : undefined
  const mailClass: MailClass = tpl?.class ?? row.mail_class
  const locale = row.locale === 'tr' ? 'tr' : 'en'
  const base: OutgoingMail = {
    outboxId: row.id,
    channel: row.channel,
    to: row.to_address,
    subject: row.subject,
    body: row.body,
    stream: streamOf(mailClass),
    template: row.template,
    headers: {},
  }
  if (!row.sealed_vars || !tpl) return base
  return withOpenedString(
    row.sealed_vars,
    outboxSealContext(row.id),
    async (json) => {
      const vars = JSON.parse(json) as Record<string, string>
      const rendered = renderFromCatalogue(locale, tpl.id, vars)
      const headers: Record<string, string> = {}
      const unsubscribe = tpl.unsubscribe ? vars[tpl.unsubscribe] : undefined
      if (tpl.class === 'commercial' && unsubscribe) {
        const oneClick = oneClickUnsubscribeUrl(unsubscribe)
        headers['List-Unsubscribe'] = `<${oneClick ?? unsubscribe}>`
        if (oneClick) headers['List-Unsubscribe-Post'] = ONE_CLICK_BODY
      }
      return { ...base, subject: rendered.subject, body: rendered.body, headers }
    },
    wrapper,
  )
}

/** True when the mailer adapter of this environment is the real one (a refused or mock selection delivers nowhere). */
function isRealMailer(): boolean {
  const s = selectAdapter('MAILER')
  return !('refused' in s) && s.mode === 'real'
}

/** Send what is due (see the header). `ids` narrows the run to rows a request just queued (the inline path). */
export async function dispatchOutbox(opts: { ids?: readonly string[]; limit?: number } = {}, deps: DispatchDeps = {}): Promise<DispatchSummary> {
  const at = clock().iso()
  const detail: DispatchSummary['detail'] = { sent: 0, suppressed: 0, heldIys: 0, retried: 0, failed: 0, asStored: 0, lastError: null }
  let mailer = deps.mailer
  const realTransport = deps.realTransport ?? (deps.mailer ? false : isRealMailer())
  let examined = 0

  for (let n = 0; n < MAX_BATCHES; n++) {
    const batch = await claim({ ids: opts.ids, limit: opts.limit ?? 50 })
    if (batch.length === 0) break
    for (const row of batch) {
      examined++
      const tpl = row.template ? mailTemplate(row.template) : undefined
      const mailClass: MailClass = tpl?.class ?? row.mail_class
      try {
        if (row.channel === 'email' && (await suppressed(row.to_address, streamOf(mailClass)))) {
          await hold(row.id, 'suppressed')
          detail.suppressed++
          continue
        }
        if (mailClass === 'commercial' && isTrRecipient({ locale: row.locale, to: row.to_address })) {
          await hold(row.id, 'iys_pending')
          detail.heldIys++
          continue
        }
        if (realTransport && row.channel === 'email' && row.unsealed_reason && !row.sealed_vars) throw new UndeliverableError('sealed_unavailable')
        const mail = await compose(row, deps.wrapper)
        if (realTransport && row.channel === 'email' && mailClass === 'commercial' && !mail.headers['List-Unsubscribe']) throw new UndeliverableError('unsubscribe_unavailable')
        if (!row.sealed_vars) detail.asStored++ // no secret in it, or stored masked because sealing was unavailable
        mailer ??= (await (await import('@/adapters')).adapters()).mailer
        const receipt = await mailer.deliver(mail)
        await markSent(row.id, receipt.providerMessageId)
        detail.sent++
      } catch (e) {
        const code = errorCode(e)
        detail.lastError = code
        const outcome = await markFailed(row, code, e instanceof UndeliverableError)
        detail[outcome]++
        log.warn('mail.dispatch.failed', { outboxId: row.id, code, attempt: row.attempts })
        if (outcome === 'failed') {
          const pager = deps.pager ?? (await (await import('@/adapters')).adapters()).pager
          await pager.page({ severity: 'sev3', code: 'mail.dead_letter', summary: `outbox ${row.id} given up after ${row.attempts} attempts: ${code}`, ref: `outbox:${row.id}` })
        }
      }
    }
    if (opts.ids) break // the inline path sends what it queued and nothing else
  }

  const changed = detail.sent + detail.suppressed + detail.heldIys + detail.failed
  return { kind: 'outbox_dispatch', at, examined, changed, detail }
}

/** The outbox's own view of one row, for tests and the operator: no subject, no body, no sealed value. */
export async function outboxState(id: string): Promise<{ sealed: boolean; sentAt: string | null; heldReason: string | null; attempts: number; lastError: string | null; failedAt: string | null } | null> {
  const r = await asStaff(null, (tx) =>
    rows<{ sealed: boolean; sent_at: string | null; held_reason: string | null; attempts: number; last_error: string | null; failed_at: string | null }>(
      tx,
      raw`select sealed_vars is not null as sealed, sent_at, held_reason, attempts, last_error, failed_at from ops.outbox_message where id = ${id}::uuid`,
    ),
  )
  const x = r[0]
  return x ? { sealed: x.sealed, sentAt: toIso(x.sent_at), heldReason: x.held_reason, attempts: x.attempts, lastError: x.last_error, failedAt: toIso(x.failed_at) } : null
}
