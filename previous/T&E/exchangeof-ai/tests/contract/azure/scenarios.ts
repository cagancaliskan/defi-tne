/* What scripts/record-vendor.ts runs to record the Azure fixtures (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows
   27 and 30). AN OPERATOR ACT in stage H (F24): T&E's multi-tenant Entra app (AZURE_CONNECTOR_CLIENT_ID / _SECRET in the
   staging environment) consented into T&E's OWN subscription; the directory, subscription and reservation are named by
   the tooling variables CONTRACT_AZURE_TENANT, CONTRACT_AZURE_SUBSCRIPTION and CONTRACT_AZURE_RESERVATION (ids, never a
   secret):

     RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts azure cost-day --source "T&E's own subscription"

   The strong-attestation fixture (`reservation`) comes from a pilot customer's PTU reservation (plan: "no sandbox for
   provisioned-throughput attestation (pilot fixtures)"). Until then every fixture here is HAND-WRITTEN (SYNTHETIC). */
import { createRealAttestation } from '@/adapters/real/attestation'
import { createAzureConnector } from '@/adapters/real/connectors/azure'
import { vendorSend } from '@/adapters/real/connectors/shared'
import type { ProviderConnection } from '@/adapters/types'

export const CONTRACT_DAY = '2026-10-01'
export const CONTRACT_COMMITMENT = '0b5f3c1e-7a2d-4c11-9e0f-2a6b8c4d1e01'

export const contractEntra = (): Extract<ProviderConnection, { mode: 'entra_consent' }> => ({
  mode: 'entra_consent',
  tenantId: process.env.CONTRACT_AZURE_TENANT ?? '11111111-2222-4333-8444-555555555555',
  subscriptionIds: [process.env.CONTRACT_AZURE_SUBSCRIPTION ?? 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'],
})
export const contractReservation = () =>
  process.env.CONTRACT_AZURE_RESERVATION ?? '/providers/Microsoft.Capacity/reservationOrders/0b5f3c1e-7a2d-4c11-9e0f-2a6b8c4d1e02/reservations/0b5f3c1e-7a2d-4c11-9e0f-2a6b8c4d1e03'

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'cost-day': async () => {
    await createAzureConnector({ today: () => '2026-10-02', send: vendorSend }).fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractEntra())
  },
  reservation: async () => {
    const a = createRealAttestation({
      send: vendorSend,
      read: async () => ({
        id: CONTRACT_COMMITMENT, provider: 'azure_foundry', instrument: 'azure_ptu', amount: '0', endsOn: '2027-12-31', committedRate: null, committedRateUnit: null,
        providerRef: contractReservation(), providerKind: 'azure_reservation', connection: contractEntra(), hasReceipt: false,
      }),
    })
    await a.poll(CONTRACT_COMMITMENT, null)
  },
  unauthorised: async () => {
    await createAzureConnector({ today: () => '2026-10-02', send: vendorSend }).fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractEntra()).catch(() => undefined)
  },
}
