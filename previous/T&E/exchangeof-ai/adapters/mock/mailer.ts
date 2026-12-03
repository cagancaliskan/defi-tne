/* The mailer and the internal pager (critic C26), mocked.

   Nothing leaves the machine. `send` queues into `ops.outbox_message` — P1's real table, not a mock one — through the
   platform's own queue (lib/mail/outbox.ts, Round 4 · Part 3 · Stage A, lane L2), because the outbox IS the product
   surface: Admin › Test tools shows it, the alert delivery rows point at it, and the walkthrough reads a consent request
   there. A mock that swallowed mail would delete the evidence that the alert fired.

   MASKED ON WRITE, SEALED UNTIL SENT (debt register #79, closed in dev by lane L2). `send` receives the TRUE link — the
   reset, invitation, email confirmation, prices subscribe/unsubscribe and recovery-cancel links (adapters/types.ts
   `Mailer`). The queue renders the row from the MASKED variables (lib/queries/auth/redact-links.ts) and seals the true
   ones in `sealed_vars` with the dev envelope key; the dispatcher (lib/mail/dispatch.ts) opens them, hands the true
   message to `deliver` — which, for this mock, delivers nowhere — and nulls them. The row never holds a token.

   Bodies come from `messages/{en,tr}/mail.json`, installed by the adapter factory (`setMailBundles`). A mock built without
   them (a test that constructs it directly) renders a PLACEHOLDER body that names the template and lists the (masked)
   variables, rather than sending an empty message — the row is still there and the missing body is visible.

   Idempotent by the caller's key: a retried Server Action queues one message. */
import type { InternalPager, Mailer, MailMessage } from '@/adapters/types'
import { queueMail, type MailRenderer } from '@/lib/mail/outbox'
import { interpolate as interpolateSafe, missingVarPolicy, renderTemplate, sanitizeVar } from '@/lib/mail/render'
import { recordInternalAlert } from '@/lib/mail/pager'

/** The merged message bundles the factory installs (`{ mail: { <template id>: { subject, body } } }` per locale). */
type MessageBundle = Record<string, unknown>

let bundles: Partial<Record<'en' | 'tr', MessageBundle>> = {}

/** The adapter factory (or a test) installs the message bundles; without them the mock renders placeholders. */
export function setMailBundles(next: Partial<Record<'en' | 'tr', MessageBundle>>): void {
  bundles = next
}

function lookup(locale: 'en' | 'tr', template: string, key: 'subject' | 'body'): string | null {
  const mail = bundles[locale]?.['mail']
  if (!mail || typeof mail !== 'object') return null
  const entry = (mail as Record<string, unknown>)[template]
  if (!entry || typeof entry !== 'object') return null
  const value = (entry as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : null
}

/** ICU-free interpolation, kept under its old name for callers; a missing value is left visible here — the queue is
 *  the path that refuses it. The rule is lib/mail/render.ts (SEC-039). */
export function interpolate(text: string, vars: Record<string, string>): string {
  return interpolateSafe(text, vars, { onMissing: 'keep' })
}

function placeholder(template: string, locale: 'en' | 'tr', vars: Readonly<Record<string, string>>): { subject: string; body: string } {
  const entries = Object.entries(vars).map(([k, v]) => `  ${k}: ${sanitizeVar(v)}`)
  return {
    subject: `[${locale}] ${template}`,
    body: [
      `Template ${template} has no body in messages/${locale}/mail.json yet (owner P5-J).`,
      'Variables supplied:',
      ...(entries.length ? entries : ['  (none)']),
    ].join('\n'),
  }
}

/** The mock's renderer: the installed bundle's body, or the placeholder. It only ever receives MASKED variables. */
const renderMock: MailRenderer = (locale, template, vars) => {
  const subject = lookup(locale, template, 'subject')
  const body = lookup(locale, template, 'body')
  // SEC-039: values sanitised, the subject one line, and a placeholder with no value refused (`mail_var_missing`)
  // rather than mailed to its reader as `{expiresAt}` — outside tests.
  return subject && body ? renderTemplate({ subject, body }, vars, { onMissing: missingVarPolicy(), template }) : placeholder(template, locale, vars)
}

/** The mock mailer is the `Mailer` contract itself since Part 3 (`sendSlack` joined it). Kept as a name for callers. */
export type MockMailer = Mailer

export function createMockMailer(): MockMailer {
  const queue = async (channel: 'email' | 'slack', msg: MailMessage) => ({ outboxId: (await queueMail(msg, { channel, render: renderMock })).outboxId })
  return {
    send: (msg) => queue('email', msg),
    sendSlack: (msg) => queue('slack', msg),
    // Delivers nowhere: the outbox row is the evidence. The dispatcher still opens the sealed values first, renders the
    // true message and nulls the envelope after this answers, exactly as it does for the real transport.
    async deliver() {
      return { providerMessageId: null }
    },
    // The mock has no provider whose suppression state could be re-fetched.
    async suppressionOf() {
      return null
    },
  }
}

/* ── the internal pager (critic C26) ─────────────────────────────────────────────────
   `alert_channel='internal_page'` is the half of PRD §2.8 that is NOT a customer email: ingest_stale, a Sev-2
   reconciliation break. It writes `ops.internal_alert` (lib/mail/pager.ts, the row the real pager writes too), which the
   staff register-ops page reads. The mock pages nobody else. */
export function createMockPager(): InternalPager {
  return {
    page: (alert) => recordInternalAlert(alert),
  }
}
