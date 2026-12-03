/* Whether a mock hosted page may answer (Round 4 · Part 3 · Stage A, lane L1). The page at
   app/[locale]/dev/mock-hosted/[purpose] stands in for a vendor's own page, so it exists exactly where the mock vendor
   does: never in production (no mock schema), and only while the adapter behind the purpose is the mock — with the
   real adapter chosen, the person is sent to the real vendor and this page answers 404. Staging with an explicit mock
   keeps it, which is how a staging walkthrough rehearses the round trip before a vendor is connected. */
import { isMock, type AdapterName } from '@/adapters/select'
import { isLive } from '@/lib/env/app-env'
import { isVendorPurpose, type VendorPurpose } from '@/lib/routes'

/** The adapter whose vendor page each purpose stands for. */
export const ADAPTER_OF_PURPOSE: Readonly<Record<VendorPurpose, AdapterName>> = {
  verify: 'KYB',
  liveness: 'LIVENESS',
  'payout-account': 'PAYMENTS',
  'payment-method': 'PAYMENTS',
  'payment-action': 'PAYMENTS',
}

export function mockHostedAllowed(purpose: string, env: Readonly<Record<string, string | undefined>> = process.env): purpose is VendorPurpose {
  return isVendorPurpose(purpose) && !isLive(env) && isMock(ADAPTER_OF_PURPOSE[purpose], env)
}
