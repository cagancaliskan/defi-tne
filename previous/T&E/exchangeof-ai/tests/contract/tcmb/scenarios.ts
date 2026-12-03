/* What scripts/record-vendor.ts runs to record the TCMB fixtures (Round 4 · Part 3 · Stage A, lane L6). A public XML
   document, no account and no key, so there is no sandbox: the recording is the real bulletin, fetched ONCE on the day
   recorded (the fixture's `recordedOn`), through adapters/shared/http.ts like every other call.

     RECORD_VENDOR=1 pnpm tsx scripts/record-vendor.ts tcmb today --source "www.tcmb.gov.tr/kurlar/today.xml, public"

   The contract test (tcmb.test.ts) never calls the bank; it replays tests/contract/tcmb/fixtures/today.json. */
import { fetchTcmbToday } from '@/adapters/real/fx/tcmb'

export const SCENARIOS: Record<string, () => Promise<void>> = {
  today: async () => {
    await fetchTcmbToday()
  },
}
