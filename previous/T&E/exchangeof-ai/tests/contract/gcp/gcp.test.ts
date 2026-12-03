/* The GCP billing-export connector contract (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST row 29; deviation 3).
   Hand-written fixtures (`source` SYNTHETIC) from the public STS, IAM Credentials and BigQuery references, replayed
   through adapters/shared/http.ts with `vendorSend` and a fixed OIDC token:
     · REQUEST SHAPE: the token exchange for T&E's pool, the read-only impersonation of the connector account, the query
       in T&E's project with two DATE parameters, the page read of a job not complete on its first answer;
     · MAPPING: a SKU side with a countable unit → tokens; anything else → usd with no class; the export's first
       partition as `earliestAvailable` (no backfill);
     · ERROR MAPPING: a dataset the grant does not cover → VendorHttpError 403; REPLAY SAMENESS. */
import { describe, expect, it } from 'vitest'

import { VendorHttpError } from '@/adapters/errors'
import { createGcpConnector } from '@/adapters/real/connectors/gcp'
import { vendorSend } from '@/adapters/real/connectors/shared'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'
import { CONTRACT_DAY, contractExport } from './scenarios'

const ENV = {
  GCP_WORKLOAD_IDENTITY_PROVIDER: 'projects/123456789/locations/global/workloadIdentityPools/te-pool/providers/vercel',
  GCP_CONNECTOR_SERVICE_ACCOUNT: 'te-connector@te-platform.iam.gserviceaccount.com',
  GCP_BILLING_QUERY_PROJECT: 'te-platform',
}
const connector = () => createGcpConnector({ env: ENV, today: () => '2026-10-02', send: vendorSend, oidcToken: () => 'oidc.contract.jwt' })

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('gcp', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

describe('gcp — the hand-written replay (stage A; recorded in stage H)', () => {
  it('exchange, impersonate, query (paged), and the first partition', async () => {
    const { out, sent } = await replay('export-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractExport()))
    expect(JSON.parse(sent[0]!.body ?? '{}')).toMatchObject({ audience: `//iam.googleapis.com/${ENV.GCP_WORKLOAD_IDENTITY_PROVIDER}`, subjectToken: 'oidc.contract.jwt' })
    expect(sent[1]!.headers.authorization).toBe('Bearer ya29.contract-federated')
    expect(sent[2]!.headers.authorization).toBe('Bearer ya29.contract-bq')
    const q = JSON.parse(sent[2]!.body ?? '{}') as { query: string; queryParameters: { name: string }[] }
    expect(q.query).toContain('`acme-billing.billing_export.gcp_billing_export_resource_v1_0A1B2C`')
    expect(q.queryParameters.map((p) => p.name)).toEqual(['from', 'to'])
    expect(sent[3]!.method).toBe('GET')
    expect(out.earliestAvailable).toBe('2026-08-20')
    expect(out.rows.map((r) => [r.provider, r.model, r.billingClass, r.quantityUnit, r.quantity.toString(), r.cost.toString()])).toEqual([
      ['google_vertex', 'Gemini 2.5 Pro Input Text', 'input_uncached', 'token', '3000000', '3.75'],
      ['google_vertex', 'Vertex AI Online Prediction n1-standard-4', null, 'usd', '4.56', '4.56'],
    ])
  })

  it('a dataset the grant does not cover: 403 → VendorHttpError', async () => {
    const { out } = await replay('dataset-denied', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractExport()).then(() => null, (e: unknown) => e))
    expect(out).toBeInstanceOf(VendorHttpError)
    expect(out).toMatchObject({ status: 403, retryable: false })
  })

  it('replays the same answer twice', async () => {
    const a = await replay('export-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractExport()))
    const b = await replay('export-day', () => connector().fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractExport()))
    expect(b.out).toEqual(a.out)
  })
})
