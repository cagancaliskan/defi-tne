/* The Anthropic connector contract (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST row 25; founder F5, pending).

   Stage A has no Anthropic organisation to record from (F24), so the fixtures are HAND-WRITTEN from Anthropic's public
   Admin API reference (`source` SYNTHETIC) and replayed through adapters/shared/http.ts exactly as a recording would be:
   the allowlist applies (GET on the usage and cost paths only), nothing reaches the network, an unrecorded request
   throws. The connector is built with `vendorSend` — the send stage H wires in place of `notBuiltSend` — so what is held
   here is what stage H switches on:
     · REQUEST SHAPE: GET only, `x-api-key` + `anthropic-version`, the window as RFC 3339 with an exclusive end, grouped
       by model and workspace (usage) and by workspace and description (cost);
     · MAPPING: cost cents → dollars, the usage tokens beside each cost line, one row per day × workspace × model × side;
     · ERROR MAPPING: 401 → VendorHttpError, not retryable, with the request id;
     · REPLAY SAMENESS. */
import { describe, expect, it } from 'vitest'

import { VendorHttpError } from '@/adapters/errors'
import { createAnthropicConnector } from '@/adapters/real/connectors/anthropic'
import { vendorSend } from '@/adapters/real/connectors/shared'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'
import { CONTRACT_DAY, CONTRACT_SECRET_NAME, contractSecrets } from './scenarios'

const KEY = 'sk-ant-admin01-contract'
const connector = () => createAnthropicConnector({ secrets: contractSecrets(KEY), today: () => '2026-10-02', send: vendorSend })

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('anthropic', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

describe('anthropic — the hand-written replay (stage A; recorded in stage H)', () => {
  it('one day: usage then cost, GET only, the admin key and the version; rows in dollars with their tokens', async () => {
    const { out, sent } = await replay('usage-cost-day', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY))
    expect(sent.map((s) => [s.method, new URL(s.url).pathname])).toEqual([
      ['GET', '/v1/organizations/usage_report/messages'],
      ['GET', '/v1/organizations/cost_report'],
    ])
    for (const s of sent) {
      expect(s.headers['x-api-key']).toBe(KEY)
      expect(s.headers['anthropic-version']).toBe('2023-06-01')
      expect(s.body).toBeNull()
    }
    expect(new URL(sent[0]!.url).searchParams.get('ending_at')).toBe('2026-10-02T00:00:00Z')
    expect(out.rows.map((r) => [r.model, r.billingClass, r.quantity.toString(), r.cost.toString(), r.currency, r.occurredAt])).toEqual([
      ['claude-sonnet-4-20250514', 'input_uncached', '120000', '0.36', 'USD', '2026-10-01T00:00:00Z'],
      ['claude-sonnet-4-20250514', 'output_visible', '30000', '0.45', 'USD', '2026-10-01T00:00:00Z'],
      ['claude-sonnet-4-20250514', 'input_cache_read', '40000', '0.012', 'USD', '2026-10-01T00:00:00Z'],
    ])
    expect(out.statementVersion).toBe(1)
  })

  it('a refused key: 401 → VendorHttpError, not retryable, carrying the request id', async () => {
    const { out } = await replay('unauthorised', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY).then(() => null, (e: unknown) => e))
    expect(out).toBeInstanceOf(VendorHttpError)
    expect(out).toMatchObject({ status: 401, retryable: false, requestId: 'req_contract' })
  })

  it('replays the same answer twice', async () => {
    const a = await replay('usage-cost-day', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY))
    const b = await replay('usage-cost-day', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY))
    expect(b.out).toEqual(a.out)
  })
})
