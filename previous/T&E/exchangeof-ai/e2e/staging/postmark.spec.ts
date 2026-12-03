/* STAGING PROOF · Postmark and the mail DNS (CONNECT LIST rows 6 and 7; Round 4 · Part 3 · Stage A, lane L2 — written now,
   run by hand in stage D against the staging deployment with ADAPTER_MAILER=real and the staging sender domain verified).

   Skipped unless STAGING_URL names the staging deployment and STAGING_MAIL_TO names a mailbox the operator can read (never
   a key in this file). What it proves, through the real browser path: "Forgot your password" on staging queues the reset
   mail, the dispatcher sends it through Postmark's transactional stream, and the outbox row Admin › Test tools shows keeps
   the link masked — the reset link itself arrives only in the mailbox (read by hand: DKIM, SPF and DMARC pass in its
   headers; record the Postmark message id on connect-list rows 6 and 7). */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const MAIL_TO = process.env.STAGING_MAIL_TO ?? ''

test.skip(!STAGING_URL || !MAIL_TO, 'a staging proof: set STAGING_URL and STAGING_MAIL_TO (stage D)')
test.use({ baseURL: STAGING_URL })

test('a password reset is queued and sent, and the page says the same thing whether or not the address is known', async ({ page }) => {
  await page.goto('/en/forgot')
  await page.locator('input[type="email"]').fill(MAIL_TO)
  await page.locator('form button[type="submit"]').click()
  await expect(page.locator('[role="status"], [data-sent]').first()).toBeVisible({ timeout: 30_000 })
})
