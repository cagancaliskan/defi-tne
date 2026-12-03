/* Settings › Connections › Slack notifications (SEAMS item 9; lib/settings/slack.ts): the webhook's secret name is the
   one the real mailer reads it by, the recipient the alert plan addresses, and only Slack's own URL shape is kept.
   `dotenv/config`: the real mailer's module builds its (lazy) database handle from DATABASE_URL at import; no query. */
import 'dotenv/config'
import { describe, expect, it } from 'vitest'

import { slackSecretNameFor } from '@/adapters/real/mailer'
import { SLACK_WEBHOOK_URL, slackRecipient, slackTestKey, slackWebhookSecretName } from '@/lib/settings/slack'

describe('the Slack webhook seam', () => {
  it('is stored under the name the real mailer reads for the alert plan’s recipient', () => {
    expect(slackWebhookSecretName('northwind')).toBe('te/northwind/slack_webhook')
    expect(slackRecipient('northwind')).toBe('slack:northwind-alerts')
    expect(slackSecretNameFor(slackRecipient('northwind'))).toBe(slackWebhookSecretName('northwind'))
  })

  it('keeps only a Slack incoming-webhook URL', () => {
    expect(SLACK_WEBHOOK_URL.test('https://hooks.slack.com/services/T0000/B0000/XXXXXXXXXXXXXXXX')).toBe(true)
    for (const bad of ['http://hooks.slack.com/services/T0/B0/X', 'https://hooks.slack.com.evil.example/services/T0/B0/X', 'https://hooks.slack.com/services/T0/B0', 'https://example.com/hook', 'https://hooks.slack.com/services/T0/B0/X?x=1']) {
      expect(SLACK_WEBHOOK_URL.test(bad), bad).toBe(false)
    }
  })

  it('queues one test message per organisation per day', () => {
    expect(slackTestKey('t1', '2026-10-12')).toBe('slack_test:t1:2026-10-12')
  })
})
