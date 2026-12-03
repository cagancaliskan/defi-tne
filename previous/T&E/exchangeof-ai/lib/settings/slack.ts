/* Settings › Connections › Slack notifications (Round 4 · Part 3 · Stage A, the SEAMS lane, item 9; CONNECT LIST row 9;
   lane L2's hand-over). Pure.

   An organisation's alerts can go to its own Slack channel through an INCOMING WEBHOOK it creates in Slack. The URL is
   a bearer secret (whoever holds it posts into the channel), so it is kept only in the secret store, under the name the
   real mailer reads it by — `te/<tenant slug>/slack_webhook` (adapters/real/mailer.ts `slackSecretNameFor`, from the
   alert plan's recipient `slack:<slug>-alerts`, lib/report/alert-plan.ts) — never in a table, a log line, an audit row
   or the page. The page shows only whether one is on file. */
import { secretNameFor } from '@/adapters/shared/providers'

/** Slack's incoming-webhook URL: `https://hooks.slack.com/services/<team>/<bot>/<secret>`. */
export const SLACK_WEBHOOK_URL = /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9]{1,64}\/[A-Za-z0-9]{1,64}\/[A-Za-z0-9]{1,128}$/

/** The secret name of an organisation's webhook (`te/<slug>/slack_webhook`). */
export function slackWebhookSecretName(tenantSlug: string): string {
  return secretNameFor(tenantSlug, 'slack_webhook')
}

/** The chat recipient the alert plan and the dispatcher use for an organisation (`slack:<slug>-alerts`). */
export function slackRecipient(tenantSlug: string): string {
  return `slack:${tenantSlug}-alerts`
}

/** The outbox key of one test message: once per organisation per UTC day (`YYYY-MM-DD`). */
export function slackTestKey(tenantId: string, day: string): string {
  return `slack_test:${tenantId}:${day}`
}
