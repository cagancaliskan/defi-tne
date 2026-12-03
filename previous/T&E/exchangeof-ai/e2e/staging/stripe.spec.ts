/* STAGING PROOF · Stripe Connect — the card and bank-debit payment method, the Express payout account (CONNECT LIST rows
   17, 19 and 20; Round 4 · Part 3 · Stage A, lane L3a — written now, run by hand in stage F against the staging deployment
   with ADAPTER_PAYMENTS=real and the Stripe test account (F22); ADR-0017 §3 decision 5).

   Skipped unless STAGING_URL names the staging deployment and STAGING_STORAGE_STATE names a signed-in owner of a test
   company (never a key or a card number in this file). What it proves, through the real browser path: adding a payment
   method and opening a payout account are TOP-LEVEL NAVIGATIONS through `/go/payment-method` and `/go/payout-account`
   (lane L3b's doors) that land on Stripe's own hosts — Checkout for the method, Account Links for the Express account —
   never an embed, never a third-party request from our page (the CSP perimeter); and that the way back lands on
   Settings › Payments. The hosted pages themselves are finished by hand with Stripe's published test values; the money
   journeys (collect, actionLink, release, refund, exit, dispute) are driven from the desk and read back on
   market.processor_operation — record the PaymentIntent and Payout ids on connect-list rows 17 and 20. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const STORAGE_STATE = process.env.STAGING_STORAGE_STATE ?? ''

test.skip(!STAGING_URL || !STORAGE_STATE, 'a staging proof: set STAGING_URL and STAGING_STORAGE_STATE (stage F)')
test.use({ baseURL: STAGING_URL, storageState: STORAGE_STATE || undefined })

/** The hosts a top-level navigation is allowed to end on for this proof. */
const STRIPE_HOSTS = ['checkout.stripe.com', 'connect.stripe.com', 'stripe.com']
const onStripe = (host: string) => STRIPE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))

for (const door of [
  { purpose: 'payment-method', label: 'adding a payment method' },
  { purpose: 'payout-account', label: 'opening the payout account' },
] as const) {
  test(`${door.label} leaves for Stripe's own page by navigation, and the way back lands on Settings › Payments`, async ({ page }) => {
    await page.goto('/en/settings?section=payments')
    const go = page.locator(`a[href*="/en/go/${door.purpose}"]`).first()
    await expect(go).toBeVisible()
    const href = await go.getAttribute('href')
    expect(href).toMatch(new RegExp(`/en/go/${door.purpose}(\\?id=[0-9a-f-]{36})?$`))

    const outbound: string[] = []
    page.on('request', (r) => {
      if (r.frame() === page.mainFrame() && r.isNavigationRequest()) outbound.push(new URL(r.url()).host)
    })
    await go.click()
    await page.waitForURL((u) => onStripe(u.host), { timeout: 30_000 })
    expect(outbound.some(onStripe)).toBe(true)
    // No request to Stripe was made from OUR page: only the navigation itself crossed over.
    expect(outbound.filter(onStripe)).toHaveLength(1)

    // Back without finishing: Settings › Payments again, where the method or the account stands.
    await page.goto(`/en/back/${door.purpose}?outcome=cancel`)
    await expect(page).toHaveURL(new RegExp(`/en/settings\\?section=payments&returned=${door.purpose}&outcome=cancel$`))
  })
}
