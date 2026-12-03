/* What scripts/record-vendor.ts runs to record the OpenAI fixtures (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST
   row 26). AN OPERATOR ACT in stage H (F24), against T&E's own OpenAI organisation, its admin key handed to the recording
   process only (the tooling variable CONTRACT_OPENAI_ADMIN_KEY, never a runtime name, never written to a file):

     RECORD_VENDOR=1 APP_ENV=staging CONTRACT_OPENAI_ADMIN_KEY=… pnpm tsx scripts/record-vendor.ts openai usage-costs-day --source "T&E's own OpenAI org"

   Until then the fixtures beside this file are HAND-WRITTEN (`source` SYNTHETIC) and replayed by openai.test.ts. */
import { createOpenAiConnector } from '@/adapters/real/connectors/openai'
import { vendorSend } from '@/adapters/real/connectors/shared'
import { contractSecrets } from '../anthropic/scenarios'

export const CONTRACT_DAY = '2026-10-01'
export const CONTRACT_SECRET_NAME = 'te/contract/openai_admin_api'

const connector = () => createOpenAiConnector({ secrets: contractSecrets(process.env.CONTRACT_OPENAI_ADMIN_KEY ?? ''), today: () => '2026-10-02', send: vendorSend })

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'usage-costs-day': async () => {
    await connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY)
  },
  unauthorised: async () => {
    await connector().fetchWindow(CONTRACT_SECRET_NAME, CONTRACT_DAY, CONTRACT_DAY).catch(() => undefined)
  },
}
