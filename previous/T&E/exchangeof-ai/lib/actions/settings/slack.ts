/* Settings › Connections › Slack notifications (Round 4 · Part 3 · Stage A, the SEAMS lane, item 9; CONNECT LIST row 9;
   ADR-0017 §3 decision 4; lane L2's hand-over).

   Two actions, `settings.org.write` (owner, admin — who keeps the organisation's record keeps where its alerts go):

     · `saveSlackWebhookAction` — the organisation's Slack INCOMING WEBHOOK URL, checked for Slack's shape and put in the
       secret store under `te/<tenant slug>/slack_webhook` (lib/settings/slack.ts), the name the real mailer reads it by
       inside `secrets.withSecret`. The URL is a bearer secret: it is never stored elsewhere, never written to a log or
       an audit row (the row says `saved` / `replaced`), never shown again. Saving again replaces it.
     · `sendSlackTestAction` — "Send a test message": reads the stored webhook THROUGH `withSecret` (so a `secret_reads`
       halt refuses it, as it refuses the transport) only to confirm one is on file and in Slack's shape — the value
       never leaves that callback — then QUEUES one chat message to `slack:<slug>-alerts` (lib/mail/outbox.ts
       `queueChatNotice`), once per organisation per day. Nothing goes on the network in stage A: the real chat
       transport is stage D's, and the mock's marks the row sent. */
'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'

import { adapters } from '@/adapters'
import { failed, invalid, ok, type ActionState } from '@/components/auth/action-state'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { queueChatNotice } from '@/lib/mail/outbox'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'
import { SLACK_WEBHOOK_URL, slackRecipient, slackTestKey, slackWebhookSecretName } from '@/lib/settings/slack'

const SaveSlackInput = z.object({
  url: z.string().trim().max(400),
  idempotencyKey: z.string().min(8),
})
const TestSlackInput = z.object({ idempotencyKey: z.string().min(8) })

async function tenantFacts(tenantId: string, userId: string): Promise<{ slug: string; name: string; day: string } | null> {
  const found = await asStaff(userId, (tx) =>
    rows<{ slug: string; name: string; day: string }>(
      tx,
      raw`select slug, display_name as name, to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD') as day from core.tenant where id = ${tenantId}::uuid`,
    ),
  )
  return found[0] ?? null
}

export async function saveSlackWebhookAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.slack_webhook.save', permission: 'settings.org.write', schema: SaveSlackInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      if (!SLACK_WEBHOOK_URL.test(input.url)) return invalid({ url: 'slack_url_invalid' })
      const t = await tenantFacts(tenantId, session.userId)
      if (!t) return failed('not_found')
      const a = await adapters()
      const name = slackWebhookSecretName(t.slug)
      const replaced = await a.secrets.exists(name)
      await a.secrets.put(name, input.url)
      // That a webhook is on file, never the URL.
      await audit('settings.slack_webhook.save', `tenant:${tenantId}`, { outcome: replaced ? 'replaced' : 'saved' })
      revalidatePath(routes.settings.root)
      return ok('slack_saved')
    },
  )
}

export async function sendSlackTestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.slack_webhook.test', permission: 'settings.org.write', schema: TestSlackInput, form },
    async ({ session, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      const t = await tenantFacts(tenantId, session.userId)
      if (!t) return failed('not_found')
      const a = await adapters()
      const name = slackWebhookSecretName(t.slug)
      if (!(await a.secrets.exists(name))) return failed('not_found')
      // Through withSecret, as the transport reads it: refused under a `secret_reads` halt; the value stays inside.
      const usable = await a.secrets.withSecret(name, async (url) => SLACK_WEBHOOK_URL.test(url))
      if (!usable) return failed('not_found')
      const s = await getTranslations({ locale: session.locale, namespace: 'settings' })
      await queueChatNotice({
        to: slackRecipient(t.slug),
        locale: session.locale,
        subject: s('connections.slack.testSubject'),
        body: s('connections.slack.testBody', { org: t.name }),
        idempotencyKey: slackTestKey(tenantId, t.day),
      })
      await audit('settings.slack_webhook.test', `tenant:${tenantId}`, { outcome: 'queued' })
      return ok('slack_test_queued')
    },
  )
}
