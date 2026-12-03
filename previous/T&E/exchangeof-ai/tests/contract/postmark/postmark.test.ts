/* The Postmark contract (Round 4 · Part 3 · Stage A, lane L2; CONNECT LIST rows 6 and 7; ADR-0017 §3 decision 4).

   Stage A builds Postmark's request shapes (adapters/real/mailer.ts `postmarkEmailRequest`, `postmarkSuppressionRequest`;
   tests/unit/mail/transport.test.ts) and leaves the network half as `AdapterNotBuiltError`: there is no server to record
   against until the founder's Postmark account (F18). Stage D records `send-transactional`, `send-broadcast` and
   `suppression-dump` against the staging server with scripts/record-vendor.ts and replaces the pending scenarios with the
   replay (request shape: `X-Postmark-Server-Token`, the JSON body, the stream; mapping: MessageID → provider_message_id;
   error mapping: 401, 406 inactive recipient → a suppression, 422). Until then this file holds the one promise that must
   not regress: nothing reaches Postmark. The module opens a database handle lazily, so a placeholder URL is enough here. */
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { setTransportForTests } from '@/adapters/shared/http'

vi.stubEnv('DATABASE_URL', 'postgres://placeholder@127.0.0.1:1/none')
vi.stubEnv('DATABASE_AUTH_URL', 'postgres://placeholder@127.0.0.1:1/none')

let real: typeof import('@/adapters/real/mailer')
beforeAll(async () => {
  real = await import('@/adapters/real/mailer')
})

describe('postmark — stage A', () => {
  it('refuses before the network until stage D proves it', async () => {
    let called = false
    setTransportForTests(async () => {
      called = true
      return new Response('{}')
    })
    try {
      const m = real.createRealMailer({ MAIL_FROM_ADDRESS: 'mail@exchangeof.test' })
      const mail = { outboxId: 'o', channel: 'email' as const, to: 'a@example.test', subject: 's', body: 'b', stream: 'transactional' as const, template: 'password.reset', headers: {} }
      await expect(m.deliver(mail)).rejects.toBeInstanceOf(AdapterNotBuiltError)
      await expect(m.suppressionOf({ stream: 'broadcast', address: 'a@example.test' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
      expect(called).toBe(false)
    } finally {
      setTransportForTests(null)
    }
  })

  it.skip('send-transactional, send-broadcast and suppression-dump replay a staging recording (stage D, F18)', () => {})
})
