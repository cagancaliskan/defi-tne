/* The Azure connector and PTU attestation contract (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows 27 and 30;
   deviation 3). Hand-written fixtures (`source` SYNTHETIC) from the public Entra, Cost Management and Capacity
   references, replayed through adapters/shared/http.ts with `vendorSend`:
     · REQUEST SHAPE: client credentials INTO the customer's directory (T&E's app id and secret, the ARM scope), the cost
       query as a POST read with its body, the nextLink followed on the same path, the reservation GET;
     · MAPPING: a token meter → tokens with its side; a provisioned-unit meter → usd with no class; the reservation →
       strong, active, PTU remaining;
     · ERROR MAPPING: 403 on the cost query → VendorHttpError; REPLAY SAMENESS. */
import { describe, expect, it } from 'vitest'

import { VendorHttpError } from '@/adapters/errors'
import { createRealAttestation } from '@/adapters/real/attestation'
import { createAzureConnector } from '@/adapters/real/connectors/azure'
import { vendorSend } from '@/adapters/real/connectors/shared'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'
import { CONTRACT_COMMITMENT, CONTRACT_DAY, contractEntra, contractReservation } from './scenarios'

const ENV = { AZURE_CONNECTOR_CLIENT_ID: 'te-app-contract', AZURE_CONNECTOR_CLIENT_SECRET: 'te-app-secret-contract' }
const connector = () => createAzureConnector({ env: ENV, today: () => '2026-10-02', send: vendorSend })

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('azure', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

describe('azure — the hand-written replay (stage A; recorded in stage H)', () => {
  it('one day of Cost Management through the Entra grant, both pages; token meters classed, unit meters as usd', async () => {
    const { out, sent } = await replay('cost-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractEntra()))
    const token = Object.fromEntries(new URLSearchParams(sent[0]!.body ?? ''))
    expect(token).toEqual({ client_id: 'te-app-contract', client_secret: 'te-app-secret-contract', scope: 'https://management.azure.com/.default', grant_type: 'client_credentials' })
    expect(sent[1]!.headers.authorization).toBe('Bearer eyJ.contract.token')
    expect(JSON.parse(sent[1]!.body ?? '{}')).toMatchObject({ type: 'ActualCost', dataset: { granularity: 'Daily' } })
    expect(new URL(sent[2]!.url).searchParams.get('$skiptoken')).toBe('contract2')
    expect(out.rows.map((r) => [r.billingClass, r.quantityUnit, r.quantity.toString(), r.cost.toString(), r.occurredAt])).toEqual([
      ['input_uncached', 'token', '300000', '0.75', '2026-10-01T00:00:00Z'],
      [null, 'usd', '240', '240', '2026-10-01T00:00:00Z'],
    ])
  })

  it('the PTU reservation is a strong attestation: active, PTU remaining, the provider\'s word', async () => {
    const a = createRealAttestation({
      env: ENV,
      send: vendorSend,
      now: () => '2026-10-12T09:00:00.000Z',
      read: async () => ({
        id: CONTRACT_COMMITMENT, provider: 'azure_foundry', instrument: 'azure_ptu', amount: '0', endsOn: '2027-12-31', committedRate: null, committedRateUnit: null,
        providerRef: contractReservation(), providerKind: 'azure_reservation', connection: contractEntra(), hasReceipt: false,
      }),
    })
    const { out, sent } = await replay('reservation', () => a.poll(CONTRACT_COMMITMENT, null))
    expect(sent[1]!.method).toBe('GET')
    expect(out).toMatchObject({ commitmentRef: CONTRACT_COMMITMENT, status: 'active', strength: 'strong', result: 'ok', remainingUnit: 'PTU', raw: { source: 'provider', kind: 'azure_reservation' } })
    expect(out.remaining?.toString()).toBe('100')
  })

  it('a grant without Cost Management Reader: 403 → VendorHttpError, not retryable', async () => {
    const { out } = await replay('unauthorised', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractEntra()).then(() => null, (e: unknown) => e))
    expect(out).toBeInstanceOf(VendorHttpError)
    expect(out).toMatchObject({ status: 403, retryable: false })
  })

  it('replays the same answer twice', async () => {
    const a = await replay('cost-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractEntra()))
    const b = await replay('cost-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractEntra()))
    expect(b.out).toEqual(a.out)
  })
})
