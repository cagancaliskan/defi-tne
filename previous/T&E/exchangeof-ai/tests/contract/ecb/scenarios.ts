/* What scripts/record-vendor.ts runs to record the ECB fixtures (Round 4 · Part 3 · Stage A, lane L6). A public XML
   document, no account and no key, so there is no sandbox: the recording is the real file, fetched ONCE on the day
   recorded (the fixture's `recordedOn`), through adapters/shared/http.ts like every other call.

     RECORD_VENDOR=1 pnpm tsx scripts/record-vendor.ts ecb daily --source "www.ecb.europa.eu eurofxref-daily.xml, public"

   The contract test (ecb.test.ts) never calls the ECB; it replays tests/contract/ecb/fixtures/daily.json. */
import { fetchEcb } from '@/adapters/real/fx/ecb'

export const SCENARIOS: Record<string, () => Promise<void>> = {
  daily: async () => {
    await fetchEcb('daily')
  },
}
