/* The OpenAI connector contract (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST row 26; founder F5, pending).
   Hand-written fixtures (`source` SYNTHETIC) from the public Usage and Costs API reference, replayed through
   adapters/shared/http.ts with `vendorSend` — what stage H switches on:
     · REQUEST SHAPE: GET only, Bearer admin key, unix-second window with an exclusive end, grouped by model and project
       (usage) and by line item and project (costs);
     · MAPPING: a cost line per side with the usage tokens (uncached input = input − cached), dollars as decimals;
     · ERROR MAPPING: 401 → VendorHttpError; REPLAY SAMENESS. */
import { describe, expect, it } from 'vitest'

import { VendorHttpError } from '@/adapters/errors'
import { createOpenAiConnector } from '@/adapters/real/connectors/openai'
import { vendorSend } from '@/adapters/real/connectors/shared'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'
import { contractSecrets } from '../anthropic/scenarios'
import { CONTRACT_DAY, CONTRACT_SECRET_NAME } from './scenarios'

const KEY = 'sk-admin-contract'
const connector = () => createOpenAiConnector({ secrets: contractSecrets(KEY), today: () => '2026-10-02', send: vendorSend })

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('openai', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

describe('openai — the hand-written replay (stage A; recorded in stage H)', () => {
  it('one day: usage then costs, GET with the admin key; one row per side, tokens beside the cost', async () => {
    const { out, sent } = await replay('usage-costs-day', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY))
    expect(sent.map((s) => [s.method, new URL(s.url).pathname, s.headers.authorization])).toEqual([
      ['GET', '/v1/organization/usage/completions', `Bearer ${KEY}`],
      ['GET', '/v1/organization/costs', `Bearer ${KEY}`],
    ])
    expect(new URL(sent[1]!.url).searchParams.getAll('group_by')).toEqual(['line_item', 'project_id'])
    expect(out.rows.map((r) => [r.model, r.billingClass, r.quantity.toString(), r.cost.toString(), r.currency])).toEqual([
      ['gpt-4o-2024-08-06', 'input_uncached', '150000', '0.375', 'USD'],
      ['gpt-4o-2024-08-06', 'input_cache_read', '50000', '0.0625', 'USD'],
      ['gpt-4o-2024-08-06', 'output_visible', '20000', '0.2', 'USD'],
    ])
  })

  it('a refused key: 401 → VendorHttpError, not retryable', async () => {
    const { out } = await replay('unauthorised', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY).then(() => null, (e: unknown) => e))
    expect(out).toBeInstanceOf(VendorHttpError)
    expect(out).toMatchObject({ status: 401, retryable: false, requestId: 'req_contract' })
  })

  it('replays the same answer twice', async () => {
    const a = await replay('usage-costs-day', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY))
    const b = await replay('usage-costs-day', () => connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY))
    expect(b.out).toEqual(a.out)
  })
})
