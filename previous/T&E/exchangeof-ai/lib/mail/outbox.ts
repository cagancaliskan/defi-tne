/* THE QUEUE — one `ops.outbox_message` row per message, the same for the mock and the real mailer (Round 4 · Part 3 ·
   Stage A, lane L2; plan "PART 3", "Mail/chat/pager"; ADR-0017 §3 decision 4; debt register #79).

   `Mailer.send` receives the TRUE variables — a reset, invitation, confirmation, unsubscribe or recovery-cancel link
   included — because a real mailer must deliver a link that opens something. The row is readable by people who are not
   the addressee (an ops_admin on /admin/tools, the regulator), so it never holds one:

     1. MASK. Every variable goes through the link mask (lib/queries/auth/redact-links.ts: the link keeps its shape and
        loses its key), and a variable the catalogue declares sealed (lib/mail/catalogue.ts `sealedVars`) that the link
        mask did not change is masked whole — a secret in a shape the mask does not know is still not written down.
     2. RENDER the subject and body from the MASKED variables. That is the row's `subject` and `body`, for ever.
     3. SEAL. When masking changed anything, the TRUE variables are sealed into `sealed_vars` (lib/crypto/envelope.ts,
        context {purpose: outbox, name: <row id>}): KMS in the hardened tiers, the local dev key in dev. The dispatcher
        (lib/mail/dispatch.ts) opens them in memory, renders the true message, sends it, and nulls them.
     4. NEVER FAIL ON SEALING (the binding rule from batch 1; ADR-0017 §3 decision 9). A hardened tier seals only with
        KMS, which arrives in stage C, so a staging deploy before then cannot seal. The message is still queued: masked
        body, `sealed_vars` NULL, and `unsealed_reason` saying why (seal_mode_refused | seal_not_built | seal_failed); the
        dispatcher then sends the masked body only. Nothing of the true values is stored, logged or carried in an error.
     5. DISPATCH after the response when a request is in flight (`after()`), and every minute by the `outbox_dispatch`
        job for everything else (a job, a seed, a test, a mail whose first try failed).

   Idempotent by the caller's key: the row id is uuid v5 of `<channel>:<key>`, the same derivation the mock mailer used
   before Part 3, so a retried action queues one message and a row queued before the change is the same row after it.

   The row is written on the adapters' login connection (adapters/shared/db.ts), OUTSIDE the caller's transaction — a mail
   queued by an action that later rolls back is still queued, exactly as it was when the mock wrote it. */
import { UnknownTemplateError } from '@/adapters/errors'
import { adapterSql } from '@/adapters/shared/db'
import type { MailMessage } from '@/adapters/types'
import { clock } from '@/lib/clock'
import { defaultKeyWrapper, sealToString, type KeyWrapper } from '@/lib/crypto/envelope'
import { log } from '@/lib/log'

import { mailTemplate, type MailClass } from './catalogue'
import { mailBody, missingVarPolicy, renderTemplate, type MailBody } from './render'
import { carriesSecret, maskVars, outboxIdFor, outboxSealContext, unsealedReasonOf, type OutboxChannel, type UnsealedReason } from './rules'

export { carriesSecret, maskVars, outboxIdFor, outboxSealContext, unsealedReasonOf, type OutboxChannel, type UnsealedReason }

type Env = Readonly<Record<string, string | undefined>>

/** How a subject and body are rendered from the (masked or true) variables. */
export type MailRenderer = (locale: 'en' | 'tr', template: string, vars: Readonly<Record<string, string>>) => MailBody

/** The platform's renderer: the body in messages/<locale>/mail.json, the interpolation rule of lib/mail/render.ts. A
 *  template with no body throws (the golden test keeps every id covered in both locales). */
export const renderFromCatalogue: MailRenderer = (locale, template, vars) => {
  const body = mailBody(locale, template)
  if (!body) throw new Error(`mail: messages/${locale}/mail.json has no body for ${template}`)
  return renderTemplate(body, vars, { onMissing: missingVarPolicy(), template })
}

export type QueueOptions = {
  channel: OutboxChannel
  /** The mock keeps its own (its placeholder for a body it was not given); everyone else renders from the catalogue. */
  render?: MailRenderer
  /** The KEK wrapper (tests); the process's own by default (`defaultKeyWrapper`). */
  wrapper?: () => KeyWrapper
  env?: Env
}

export type Queued = { outboxId: string; sealed: boolean; unsealedReason: UnsealedReason | null; mailClass: MailClass }

/** Queue one message (see the header). Throws `UnknownTemplateError` for an id outside the catalogue and
 *  `MailVarMissingError` for a placeholder with no value; never for a seal. */
export async function queueMail(msg: MailMessage, opts: QueueOptions): Promise<Queued> {
  const tpl = mailTemplate(msg.template)
  if (!tpl) throw new UnknownTemplateError(msg.template)
  const render = opts.render ?? renderFromCatalogue

  // 1 + 2: mask, then render from the masked copy only.
  const masked = maskVars(tpl, msg.vars)
  const rendered = render(msg.locale, msg.template, masked)
  const outboxId = outboxIdFor(opts.channel, msg.idempotencyKey)

  // 3 + 4: seal the true variables when there is anything to hide; a failed seal never fails the message.
  let sealed: string | null = null
  let unsealedReason: UnsealedReason | null = null
  if (carriesSecret(msg.vars, masked)) {
    try {
      const wrapper = (opts.wrapper ?? (() => defaultKeyWrapper(opts.env ?? process.env)))()
      sealed = await sealToString(JSON.stringify(msg.vars), outboxSealContext(outboxId), wrapper)
    } catch (e) {
      unsealedReason = unsealedReasonOf(e)
      log.warn('mail.outbox.unsealed', { template: msg.template, reason: unsealedReason })
    }
  }

  const rows = await adapterSql()<{ id: string }[]>`
    INSERT INTO ops.outbox_message (id, channel, to_address, locale, template, subject, body, queued_at, mail_class, sealed_vars, unsealed_reason)
    VALUES (${outboxId}, ${opts.channel}::ops.outbox_channel, ${msg.to}, ${msg.locale}, ${msg.template},
            ${rendered.subject}, ${rendered.body}, ${clock().iso()}::timestamptz, ${tpl.class}, ${sealed}, ${unsealedReason})
    ON CONFLICT (id) DO UPDATE SET template = ops.outbox_message.template
    RETURNING id
  `
  const id = rows[0]!.id
  await dispatchAfterResponse(id)
  return { outboxId: id, sealed: sealed !== null, unsealedReason, mailClass: tpl.class }
}

/** Queue an internal operator mail that is not in the catalogue (the pager's email fallback to OPS_ALERT_TO): plain text
 *  written by code for T&E's own operators, no template, nothing to seal. */
export async function queueOperatorMail(m: { to: string; subject: string; body: string; idempotencyKey: string }): Promise<{ outboxId: string }> {
  const outboxId = outboxIdFor('email', `operator:${m.idempotencyKey}`)
  const rows = await adapterSql()<{ id: string }[]>`
    INSERT INTO ops.outbox_message (id, channel, to_address, locale, template, subject, body, queued_at, mail_class)
    VALUES (${outboxId}, 'email'::ops.outbox_channel, ${m.to}, 'en', NULL, ${m.subject.slice(0, 200)}, ${m.body}, ${clock().iso()}::timestamptz, 'transactional')
    ON CONFLICT (id) DO UPDATE SET template = ops.outbox_message.template
    RETURNING id
  `
  const id = rows[0]!.id
  await dispatchAfterResponse(id)
  return { outboxId: id }
}

/** A chat message outside the catalogue, to an organisation's own Slack channel (`slack:<slug>-alerts`): the Settings
 *  › Connections test message (the SEAMS lane, item 9). Template NULL like an operator mail — its words are the
 *  settings namespace's, rendered by the caller in the reader's language — on the `slack` channel; nothing in it is a
 *  secret (the webhook URL stays in the secret store and is read by the transport through `withSecret`). Queued only:
 *  the real chat transport is stage D's. */
export async function queueChatNotice(m: { to: string; locale: 'en' | 'tr'; subject: string; body: string; idempotencyKey: string }): Promise<{ outboxId: string }> {
  const outboxId = outboxIdFor('slack', `chat:${m.idempotencyKey}`)
  const rows = await adapterSql()<{ id: string }[]>`
    INSERT INTO ops.outbox_message (id, channel, to_address, locale, template, subject, body, queued_at, mail_class)
    VALUES (${outboxId}, 'slack'::ops.outbox_channel, ${m.to}, ${m.locale}, NULL, ${m.subject.slice(0, 200)}, ${m.body}, ${clock().iso()}::timestamptz, 'transactional')
    ON CONFLICT (id) DO UPDATE SET template = ops.outbox_message.template
    RETURNING id
  `
  const id = rows[0]!.id
  await dispatchAfterResponse(id)
  return { outboxId: id }
}

/** Step 5: send right after the response when a request is in flight (Next's `after`); otherwise leave it to the
 *  `outbox_dispatch` job — a seed, a test or a job has no response to wait for, and must not send inline. */
async function dispatchAfterResponse(outboxId: string): Promise<void> {
  try {
    const { after } = await import('next/server')
    after(async () => {
      try {
        const { dispatchOutbox } = await import('./dispatch')
        await dispatchOutbox({ ids: [outboxId] })
      } catch (e) {
        // The job retries it within a minute; the failure is the row's (last_error), not the request's.
        log.warn('mail.outbox.inline_dispatch_failed', { code: (e as { code?: string }).code ?? 'unknown' })
      }
    })
  } catch {
    // Outside a request scope: the job sends it.
  }
}
