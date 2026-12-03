/* Whether an organisation's Slack incoming webhook is on file (Round 4 · Part 3 · Stage A, the SEAMS lane, item 9;
   CONNECT LIST row 9) — Settings › Connections' "Slack notifications" line. It asks the secret store `exists` for the
   name the real mailer reads (`te/<tenant slug>/slack_webhook`, lib/settings/slack.ts) and never reads the value. A
   store that cannot answer is NULL — "could not be checked", said as such on the page, never "not on file" — and is
   logged with its event code (no swallowed read: tests/perimeter/swallowed-reads.test.ts's rule). */
import { adapters } from '@/adapters'
import { log } from '@/lib/log'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { slackWebhookSecretName } from '@/lib/settings/slack'

export async function slackWebhookOn(tenantId: string, userId: string): Promise<boolean | null> {
  try {
    const found = await asStaff(userId, (tx) => rows<{ slug: string }>(tx, raw`select slug from core.tenant where id = ${tenantId}::uuid`))
    const slug = found[0]?.slug
    if (!slug) return false
    return await (await adapters()).secrets.exists(slackWebhookSecretName(slug))
  } catch (e) {
    log.warn('settings.slack.status_unavailable', { error: e instanceof Error ? e.name : 'unknown' })
    return null
  }
}
