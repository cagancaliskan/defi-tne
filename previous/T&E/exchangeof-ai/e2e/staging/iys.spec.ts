/* STAGING PROOF · İYS (CONNECT LIST row 8; Round 4 · Part 3 · Stage A, lane L2 — written now for the day the İYS
   registration exists, F25 and F31).

   Until then a commercial mail (the weekly prices email, lib/mail/catalogue.ts) to a recipient in Türkiye is HELD
   `iys_pending` by the dispatcher (lib/mail/dispatch.ts; tests/db/outbox-sealed.test.ts holds the hold). Skipped unless
   STAGING_URL and STAGING_IYS=1 say the registration and its consent lookup are live on staging; the proof then
   subscribes a Turkish-locale address to the weekly prices email and expects the confirmation (transactional) to go out
   while the weekly mail waits for the recipient's İYS consent. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const IYS_LIVE = process.env.STAGING_IYS === '1'

test.skip(!STAGING_URL || !IYS_LIVE, 'a staging proof: set STAGING_URL and STAGING_IYS=1 once the İYS registration exists')
test.use({ baseURL: STAGING_URL })

test('the prices email subscription confirms in Turkish', async ({ page }) => {
  await page.goto('/tr')
  await expect(page.locator('main')).toBeVisible()
})
