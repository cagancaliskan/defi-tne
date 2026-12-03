/* What scripts/record-vendor.ts runs to record the GCP fixtures (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST row
   29). AN OPERATOR ACT in stage H (F24), from a staging deployment's environment (the Vercel OIDC token and the
   GCP_WORKLOAD_IDENTITY_PROVIDER / GCP_CONNECTOR_SERVICE_ACCOUNT / GCP_BILLING_QUERY_PROJECT names), against T&E's OWN
   billing export, named by the tooling variables CONTRACT_GCP_PROJECT, CONTRACT_GCP_DATASET and CONTRACT_GCP_TABLE:

     RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts gcp export-day --source "T&E's own billing export"

   Until then every fixture here is HAND-WRITTEN (SYNTHETIC). Vertex attestation has no read surface (row 32): no
   scenario. */
import { createGcpConnector } from '@/adapters/real/connectors/gcp'
import { vendorSend } from '@/adapters/real/connectors/shared'
import type { ProviderConnection } from '@/adapters/types'

export const CONTRACT_DAY = '2026-10-01'

export const contractExport = (): Extract<ProviderConnection, { mode: 'gcp_wif' }> => ({
  mode: 'gcp_wif',
  projectId: process.env.CONTRACT_GCP_PROJECT ?? 'acme-billing',
  datasetId: process.env.CONTRACT_GCP_DATASET ?? 'billing_export',
  tableId: process.env.CONTRACT_GCP_TABLE ?? 'gcp_billing_export_resource_v1_0A1B2C',
})

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'export-day': async () => {
    await createGcpConnector({ today: () => '2026-10-02', send: vendorSend }).fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractExport())
  },
  'dataset-denied': async () => {
    await createGcpConnector({ today: () => '2026-10-02', send: vendorSend }).fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractExport()).catch(() => undefined)
  },
}
