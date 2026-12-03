/* The AWS connector and Bedrock attestation contract (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows 28 and 31;
   deviation 3). Hand-written fixtures (`source` SYNTHETIC) from the public STS, Cost Explorer and Bedrock references,
   replayed through adapters/shared/http.ts with `vendorSend` and a fixed signing identity (T&E's own OIDC credentials
   are lane L7's and need a deployment):
     · REQUEST SHAPE: STS AssumeRole with the ExternalId signed by T&E's credentials; Cost Explorer and Bedrock signed by
       the ASSUMED role's credentials; the provisioned-model ARN as one encoded label;
     · MAPPING: a token usage type → tokens with its side, a model-unit line → usd; the throughput → strong, MU remaining;
     · ERROR MAPPING: an AssumeRole the trust refuses → VendorHttpError 403; REPLAY SAMENESS. */
import { describe, expect, it } from 'vitest'

import { VendorHttpError } from '@/adapters/errors'
import { createRealAttestation } from '@/adapters/real/attestation'
import { createAwsConnector, type AwsSigning } from '@/adapters/real/connectors/aws'
import { vendorSend } from '@/adapters/real/connectors/shared'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'
import { CONTRACT_COMMITMENT, CONTRACT_DAY, contractRole, contractThroughput } from './scenarios'

const SIGNING: AwsSigning = {
  own: async () => ({ accessKeyId: 'ASIACONTRACTTEOWN', secretAccessKey: 'own-secret-contract', sessionToken: 'own-session-contract' }),
  now: () => new Date('2026-10-12T09:00:00Z'),
}
const connector = () => createAwsConnector({ today: () => '2026-10-02', send: vendorSend, signing: SIGNING })

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('aws', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

describe('aws — the hand-written replay (stage A; recorded in stage H)', () => {
  it('assume the quick-create role, then one day of Cost Explorer as that role', async () => {
    const { out, sent } = await replay('cost-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractRole()))
    const assume = Object.fromEntries(new URLSearchParams(sent[0]!.body ?? ''))
    expect(assume).toMatchObject({ Action: 'AssumeRole', RoleArn: 'arn:aws:iam::123456789012:role/te-connector', ExternalId: 'te-ext-contract-0001' })
    expect(sent[0]!.headers.authorization).toContain('Credential=ASIACONTRACTTEOWN/20261012/us-east-1/sts/aws4_request')
    expect(sent[1]!.headers.authorization).toContain('Credential=ASIACONTRACTCUSTOMER/20261012/us-east-1/ce/aws4_request')
    expect(sent[1]!.headers['x-amz-target']).toBe('AWSInsightsIndexService.GetCostAndUsage')
    expect(out.rows.map((r) => [r.model, r.billingClass, r.quantityUnit, r.quantity.toString(), r.cost.toString()])).toEqual([
      ['Claude3.5Sonnet', 'input_uncached', 'token', '1200000', '3.6'],
      ['ProvisionedThroughput-ModelUnits', null, 'usd', '960', '960'],
    ])
  })

  it('GetProvisionedModelThroughput is a strong attestation: in service, model units remaining', async () => {
    const a = createRealAttestation({
      send: vendorSend,
      signing: SIGNING,
      now: () => '2026-10-12T09:00:00.000Z',
      read: async () => ({
        id: CONTRACT_COMMITMENT, provider: 'aws_bedrock', instrument: 'bedrock_pt', amount: '0', endsOn: '2027-12-31', committedRate: null, committedRateUnit: null,
        providerRef: contractThroughput(), providerKind: 'bedrock_provisioned_model', connection: contractRole(), hasReceipt: false,
      }),
    })
    const { out, sent } = await replay('throughput', () => a.poll(CONTRACT_COMMITMENT, null))
    expect(new URL(sent[1]!.url).pathname).toBe('/provisioned-model-throughput/arn%3Aaws%3Abedrock%3Aus-east-1%3A123456789012%3Aprovisioned-model%2Fabc123def456')
    expect(sent[1]!.headers.authorization).toContain('/us-east-1/bedrock/aws4_request')
    expect(out).toMatchObject({ status: 'active', strength: 'strong', result: 'ok', remainingUnit: 'MU' })
    expect(out.remaining?.toString()).toBe('2')
  })

  it('a role that does not trust T&E: 403 on AssumeRole → VendorHttpError', async () => {
    const { out } = await replay('assume-refused', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractRole()).then(() => null, (e: unknown) => e))
    expect(out).toBeInstanceOf(VendorHttpError)
    expect(out).toMatchObject({ status: 403, retryable: false })
  })

  it('replays the same answer twice', async () => {
    const a = await replay('cost-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractRole()))
    const b = await replay('cost-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractRole()))
    expect(b.out).toEqual(a.out)
  })
})
