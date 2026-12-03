/* STAGING PROOF · Sumsub — KYC, KYB and the video check (CONNECT LIST rows 12–14; Round 4 · Part 3 · Stage A, lane L4 —
   written now, run by hand in stage E against the staging deployment with ADAPTER_KYB=real, ADAPTER_LIVENESS=real and the
   Sumsub sandbox levels set; ADR-0017 §3 decision 6).

   Skipped unless STAGING_URL names the staging deployment and STAGING_STORAGE_STATE names a signed-in owner of a test
   company with a check in review (never a key or a password in this file). What it proves, through the real browser
   path: the verify sheet's "Continue verification" is a top-level navigation through `/go/verify?id=<checkId>` that lands
   on Sumsub's own host (never an embed, never a third-party request from our page), and the way back lands on the sheet
   again. The sandbox review itself is finished by hand on Sumsub's page; the signed webhook then records the verdict —
   read it on the compliance check and record the applicant id on connect-list rows 12 and 13. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const STORAGE_STATE = process.env.STAGING_STORAGE_STATE ?? ''

test.skip(!STAGING_URL || !STORAGE_STATE, 'a staging proof: set STAGING_URL and STAGING_STORAGE_STATE (stage E)')
test.use({ baseURL: STAGING_URL, storageState: STORAGE_STATE || undefined })

test('"Continue verification" leaves for Sumsub\'s own page by navigation, and the way back lands on the sheet', async ({ page }) => {
  await page.goto('/en/settings?section=company&sheet=verify')
  const go = page.locator('[data-verify-continue]')
  await expect(go).toBeVisible()
  const href = await go.getAttribute('href')
  expect(href).toMatch(/\/en\/go\/verify\?id=[0-9a-f-]{36}$/)

  const outbound: string[] = []
  page.on('request', (r) => {
    if (r.frame() === page.mainFrame() && r.isNavigationRequest()) outbound.push(new URL(r.url()).host)
  })
  await go.click()
  await page.waitForURL((u) => u.host.endsWith('sumsub.com'), { timeout: 30_000 })
  expect(outbound.some((h) => h.endsWith('sumsub.com'))).toBe(true)

  // Back without finishing: the sheet again, where the applicant stands.
  await page.goto('/en/back/verify?outcome=cancel')
  await expect(page).toHaveURL(/\/en\/settings\?section=company&sheet=verify&returned=verify&outcome=cancel$/)
  await expect(page.locator('[data-verify-sheet]')).toBeVisible()
})
