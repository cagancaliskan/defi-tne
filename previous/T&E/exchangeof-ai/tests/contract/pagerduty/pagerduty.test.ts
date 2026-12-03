/* The PagerDuty contract (Round 4 · Part 3 · Stage A, lane L2; CONNECT LIST row 10; ADR-0017 §3 decision 4).

   Stage A builds the Events API v2 `trigger` body (lib/mail/pager.ts `pagerDutyEvent`) and leaves the call as
   `AdapterNotBuiltError` in adapters/real/pager.ts, so every Sev-1 and Sev-2 under `ADAPTER_PAGER=real` takes the email
   fallback to OPS_ALERT_TO (tests/db/outbox-sealed.test.ts). Stage D records `enqueue-trigger` against the founder's test
   service (F19) — the routing key scrubbed — and replaces the pending scenario with the replay (mapping: 202 `success` →
   paged with its dedup key; 400 → the body is wrong; 429 → back off, then the fallback). */
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.stubEnv('DATABASE_URL', 'postgres://placeholder@127.0.0.1:1/none')
vi.stubEnv('DATABASE_AUTH_URL', 'postgres://placeholder@127.0.0.1:1/none')

let pager: typeof import('@/lib/mail/pager')
beforeAll(async () => {
  pager = await import('@/lib/mail/pager')
})

describe('pagerduty — stage A', () => {
  it('builds the Events v2 trigger the stage-D call will post to /v2/enqueue', () => {
    const alert = { severity: 'sev1' as const, code: 'halt.opened', summary: 'all payouts halted', ref: 'halt:1' }
    const body = pager.pagerDutyEvent(alert, 'alert-id', 'routing-key')
    expect(body).toMatchObject({ routing_key: 'routing-key', event_action: 'trigger', dedup_key: 'alert-id', payload: { severity: 'critical', source: 'exchangeof-ai' } })
  })

  it.skip('enqueue-trigger replays a recording against the test service (stage D, F19)', () => {})
})
