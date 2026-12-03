/* What scripts/record-vendor.ts runs to record the Anthropic fixtures (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST
   row 25). AN OPERATOR ACT in stage H (F24), against T&E's own Anthropic organisation, with its admin key handed to the
   recording process only (the tooling variable CONTRACT_ANTHROPIC_ADMIN_KEY — like RECORD_VENDOR, not a runtime name,
   never written to a file):

     RECORD_VENDOR=1 APP_ENV=staging CONTRACT_ANTHROPIC_ADMIN_KEY=… pnpm tsx scripts/record-vendor.ts anthropic usage-cost-day --source "T&E's own Anthropic org"

   Until then the fixtures beside this file are HAND-WRITTEN (their `source` says SYNTHETIC) and replayed by
   anthropic.test.ts. Stage H re-dates CONTRACT_DAY to a day the organisation has usage for. */
import { createAnthropicConnector } from '@/adapters/real/connectors/anthropic'
import { vendorSend } from '@/adapters/real/connectors/shared'
import type { SecretStore } from '@/adapters/types'

export const CONTRACT_DAY = '2026-10-01'
export const CONTRACT_SECRET_NAME = 'te/contract/anthropic_admin_api'

/** A secret store holding one value, for the contract only (the real store is KMS, lane L7). */
export function contractSecrets(value: string): SecretStore {
  return {
    async put() {},
    async exists() {
      return true
    },
    async revoke() {},
    async withSecret(_name, fn) {
      return fn(value)
    },
  }
}

const connector = () => createAnthropicConnector({ secrets: contractSecrets(process.env.CONTRACT_ANTHROPIC_ADMIN_KEY ?? ''), today: () => '2026-10-02', send: vendorSend })

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'usage-cost-day': async () => {
    await connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY)
  },
  unauthorised: async () => {
    await connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY).catch(() => undefined)
  },
}
