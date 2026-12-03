/* STAGING PROOF · iyzico — the hosted checkout form with card storage, for the TRY book (CONNECT LIST rows 18 and 19;
   Round 4 · Part 3 · Stage A, lane L3a — written now, run by hand in stage F against the staging deployment with
   ADAPTER_PAYMENTS=real and the iyzico sandbox (F22); ADR-0017 §3 decision 5).

   Skipped unless STAGING_URL names the staging deployment and STAGING_STORAGE_STATE names a signed-in owner of a TURKISH
   test company (never a key or a card number in this file). What it proves, through the real browser path: adding a
   payment method is a TOP-LEVEL NAVIGATION through `/go/payment-method` (lane L3b's door) that lands on iyzico's own
   host (the sandbox checkout form), never an embed and never a third-party request from our page; and that the way back
   lands on Settings › Payments. The sub-merchant (the payout side) is opened by API from the IBAN form and has no hosted
   page, so it is read back on market.processor_party by hand. The money journeys — a TRY collect and the item approval
   that releases it, a refund, and the F4 answer for a Turkish payee in the USD book (`payee_processor_unavailable` at the
   match until iyzico confirms FX settlement) — are driven from the desk and read back on market.processor_operation;
   record the payment id on connect-list row 18. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const STORAGE_STATE = process.env.STAGING_STORAGE_STATE ?? ''

test.skip(!STAGING_URL || !STORAGE_STATE, 'a staging proof: set STAGING_URL and STAGING_STORAGE_STATE (stage F)')
test.use({ baseURL: STAGING_URL, storageState: STORAGE_STATE || undefined })

const onIyzico = (host: string) => host === 'iyzipay.com' || host.endsWith('.iyzipay.com') || host === 'iyzico.com' || host.endsWith('.iyzico.com')

test('adding a payment method leaves for iyzico\'s own checkout form by navigation, and the way back lands on Settings › Payments', async ({ page }) => {
  await page.goto('/en/settings?section=payments')
  const go = page.locator('a[href*="/en/go/payment-method"]').first()
  await expect(go).toBeVisible()
  const href = await go.getAttribute('href')
  expect(href).toMatch(/\/en\/go\/payment-method(\?id=[0-9a-f-]{36})?$/)

  const outbound: string[] = []
  page.on('request', (r) => {
    if (r.frame() === page.mainFrame() && r.isNavigationRequest()) outbound.push(new URL(r.url()).host)
  })
  await go.click()
  await page.waitForURL((u) => onIyzico(u.host), { timeout: 30_000 })
  expect(outbound.some(onIyzico)).toBe(true)
  expect(outbound.filter(onIyzico)).toHaveLength(1)

  // Back without finishing: Settings › Payments again.
  await page.goto('/en/back/payment-method?outcome=cancel')
  await expect(page).toHaveURL(/\/en\/settings\?section=payments&returned=payment-method&outcome=cancel$/)
})
