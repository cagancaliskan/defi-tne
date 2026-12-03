/* THE REAL MAILER — Postmark for email, the tenant's own Slack incoming webhook for chat (Round 4 · Part 3 · Stage A,
   lane L2; plan "PART 3", "Mail/chat/pager"; ADR-0017 §3 decision 4; CONNECT LIST rows 6, 7, 9).
   `REAL_FACTORIES.MAILER.real` (adapters/index.ts) builds it when `ADAPTER_MAILER=real`.

   QUEUE. `send` and `sendSlack` are the platform's queue (lib/mail/outbox.ts), exactly as for the mock: the masked body in
   the row, the true variables sealed. Nothing here touches the network at queue time.

   TRANSPORT (`deliver`, called only by lib/mail/dispatch.ts with the TRUE text it just opened):
     · email → Postmark `POST /email` on the stream of the mail's class (`POSTMARK_STREAM_TRANSACTIONAL` |
       `POSTMARK_STREAM_BROADCAST`), from `MAIL_FROM_ADDRESS`, reply-to `MAIL_REPLY_TO`, plain text, open and link
       tracking OFF (a tracking pixel would be a third-party request in the reader's mail client), the template id as the
       Tag, the outbox id as Metadata, and the List-Unsubscribe headers the dispatcher set on a commercial mail;
     · slack → the tenant's incoming-webhook URL, which is a SECRET (whoever holds it posts into the channel): it lives in
       the secret store under `te/<tenant slug>/slack_webhook` (adapters/shared/providers.ts `secretNameFor`), is read
       only inside `withSecret`, and travels in the URL path — http.ts's `slack` rule redacts the path in its log line.
   `suppressionOf` re-fetches Postmark's own suppression list for one address on one stream (the webhook handler's
   "re-fetch the object", lib/webhooks/handlers/postmark.ts).

   STAGE A: THE SHAPES ARE BUILT, THE NETWORK IS NOT (the kms.ts pattern). `postmarkEmailRequest`, `slackMessageRequest`
   and `postmarkSuppressionRequest` are complete and unit-tested (tests/unit/mail/transport.test.ts); the allowlist already
   admits each route (adapters/shared/http.ts: postmark `POST /email`, `GET …/suppressions/dump`; slack `POST /services/…`).
   The three calls throw `AdapterNotBuiltError` until stage D, when the founder's Postmark server and Slack test webhook
   (F18, F20) exist to prove them against — tests/contract/postmark/ and tests/contract/slack/. The stage-D change is the
   body of `send` below: `vendorFetch` with the server token (`X-Postmark-Server-Token: POSTMARK_SERVER_TOKEN`) or
   inside `secrets.withSecret`, then `vendorHttpError` on a non-2xx. No key is read before then. */
import { AdapterNotBuiltError } from '@/adapters/errors'
import { secretNameFor } from '@/adapters/shared/providers'
import type { Mailer, MailStream, OutgoingMail } from '@/adapters/types'
import { queueMail } from '@/lib/mail/outbox'

type Env = Readonly<Record<string, string | undefined>>

const POSTMARK_API = 'https://api.postmarkapp.com'

const read = (env: Env, name: string): string | null => {
  const v = (env[name] ?? '').trim()
  return v === '' ? null : v
}

/** The Postmark stream id for a stream of ours (env names; `outbound` / `broadcast` are Postmark's defaults). */
export function postmarkStream(stream: MailStream, env: Env = process.env): string {
  return stream === 'broadcast' ? (read(env, 'POSTMARK_STREAM_BROADCAST') ?? 'broadcast') : (read(env, 'POSTMARK_STREAM_TRANSACTIONAL') ?? 'outbound')
}

/** `POST /email` for one outgoing mail (pure). The server token is added by the sender, never here. */
export function postmarkEmailRequest(mail: OutgoingMail, env: Env = process.env): { method: 'POST'; url: string; headers: Record<string, string>; body: string } {
  const from = read(env, 'MAIL_FROM_ADDRESS')
  if (!from) throw new Error('postmark: MAIL_FROM_ADDRESS is not set')
  const body: Record<string, unknown> = {
    From: from,
    To: mail.to,
    Subject: mail.subject,
    TextBody: mail.body,
    MessageStream: postmarkStream(mail.stream, env),
    TrackOpens: false,
    TrackLinks: 'None',
    Metadata: { outbox_id: mail.outboxId },
  }
  const replyTo = read(env, 'MAIL_REPLY_TO')
  if (replyTo) body.ReplyTo = replyTo
  if (mail.template) body.Tag = mail.template
  const headers = Object.entries(mail.headers).map(([Name, Value]) => ({ Name, Value }))
  if (headers.length) body.Headers = headers
  return { method: 'POST', url: `${POSTMARK_API}/email`, headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(body) }
}

/** `GET /message-streams/<stream>/suppressions/dump?EmailAddress=<address>` (pure). */
export function postmarkSuppressionRequest(q: { stream: MailStream; address: string }, env: Env = process.env): { method: 'GET'; url: string; headers: Record<string, string> } {
  const stream = encodeURIComponent(postmarkStream(q.stream, env))
  return { method: 'GET', url: `${POSTMARK_API}/message-streams/${stream}/suppressions/dump?EmailAddress=${encodeURIComponent(q.address)}`, headers: { accept: 'application/json' } }
}

/** The chat leg's recipient (`slack:<tenant slug>-alerts`, lib/report/alert-plan.ts) → the secret name of the tenant's
 *  webhook URL. Null for anything else. */
export function slackSecretNameFor(recipient: string): string | null {
  const m = /^slack:([a-z0-9][a-z0-9-]*?)-alerts$/.exec(recipient)
  return m ? secretNameFor(m[1]!, 'slack_webhook') : null
}

/** The webhook post for one chat message (pure): plain text, the subject in bold, no link unfurling. */
export function slackMessageRequest(mail: Pick<OutgoingMail, 'subject' | 'body'>): { method: 'POST'; headers: Record<string, string>; body: string } {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: `*${mail.subject}*\n${mail.body}`, unfurl_links: false, unfurl_media: false }),
  }
}

/** The network half — stage D. */
async function send(vendor: 'postmark' | 'slack'): Promise<never> {
  throw new AdapterNotBuiltError('ADAPTER_MAILER', `real (${vendor} is connected in stage D)`)
}

export function createRealMailer(env: Env = process.env): Mailer {
  return {
    send: async (msg) => ({ outboxId: (await queueMail(msg, { channel: 'email' })).outboxId }),
    sendSlack: async (msg) => ({ outboxId: (await queueMail(msg, { channel: 'slack' })).outboxId }),
    async deliver(mail) {
      if (mail.channel === 'slack') {
        if (!slackSecretNameFor(mail.to)) throw new Error('slack: the recipient names no tenant webhook')
        slackMessageRequest(mail)
        return send('slack')
      }
      postmarkEmailRequest(mail, env)
      return send('postmark')
    },
    async suppressionOf(q) {
      postmarkSuppressionRequest(q, env)
      return send('postmark')
    },
  }
}
