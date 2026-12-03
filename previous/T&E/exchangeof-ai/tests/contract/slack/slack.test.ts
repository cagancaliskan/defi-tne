/* The Slack contract (Round 4 · Part 3 · Stage A, lane L2; CONNECT LIST row 9; ADR-0017 §3 decision 4).

   The chat leg posts to the tenant's own incoming webhook, whose URL is a secret kept in the secret store under
   `te/<tenant slug>/slack_webhook` (adapters/real/mailer.ts). Stage A builds the post (`slackMessageRequest`) and leaves
   the call as `AdapterNotBuiltError`; stage D records `post-message` against T&E's test webhook (F20) — the URL scrubbed,
   it is the credential — and replaces the pending scenario with the replay (mapping: `ok` → sent; 404 `no_service` → the
   tenant's webhook is gone, a Home row; 429 → back off). Until then: nothing reaches Slack. */
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { setTransportForTests } from '@/adapters/shared/http'

vi.stubEnv('DATABASE_URL', 'postgres://placeholder@127.0.0.1:1/none')
vi.stubEnv('DATABASE_AUTH_URL', 'postgres://placeholder@127.0.0.1:1/none')

let real: typeof import('@/adapters/real/mailer')
beforeAll(async () => {
  real = await import('@/adapters/real/mailer')
})

describe('slack — stage A', () => {
  it('refuses before the network until stage D proves it', async () => {
    let called = false
    setTransportForTests(async () => {
      called = true
      return new Response('ok')
    })
    try {
      const mail = { outboxId: 'o', channel: 'slack' as const, to: 'slack:northwind-alerts', subject: 's', body: 'b', stream: 'transactional' as const, template: 'alert.ingest_stale', headers: {} }
      await expect(real.createRealMailer({}).deliver(mail)).rejects.toBeInstanceOf(AdapterNotBuiltError)
      expect(called).toBe(false)
    } finally {
      setTransportForTests(null)
    }
  })

  it.skip('post-message replays a recording against the test webhook (stage D, F20)', () => {})
})
