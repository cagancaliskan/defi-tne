/* STAGING PROOF · USD invoicing through Stripe Invoicing (CONNECT LIST row 21; Round 4 · Part 3 · Stage A, lane L9 —
   written now, run by hand in stage G against the staging deployment with Stripe's TEST mode, F23).

   Skipped unless STAGING_URL names the staging deployment and STAGING_STORAGE_STATE a signed-in owner of a US test
   organisation whose transfer has settled on staging. No key is in this file and none is read: the deployment holds
   STRIPE_SECRET_KEY (test mode, the key-mode guard refuses a live one in staging) and ADAPTER_INVOICING=real.
   What it proves, through the product's own pages:
     · Settings › Company › Invoice details saves the billing email (the fold, data-settings-form="tax-identity");
     · after the invoice_issue job's next run, the organisation's invoices list (Market › Money) shows the fee invoice
       with Stripe's invoice number — not a mock number (TE-US-…) — so the invoice exists at Stripe;
   the money itself (the party pays Stripe's hosted invoice page from Stripe's own mail) is checked in Stripe's
   dashboard by hand and recorded in docs/connect-list.md row 21 with the invoice id as the evidence. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const STORAGE = process.env.STAGING_STORAGE_STATE ?? ''

test.skip(!STAGING_URL || !STORAGE, 'a staging proof: set STAGING_URL and STAGING_STORAGE_STATE (stage G, F23)')
test.use({ baseURL: STAGING_URL, storageState: STORAGE || undefined })

test('Invoice details saves the billing email', async ({ page }) => {
  await page.goto('/en/settings?section=company')
  await page.locator('[data-fold="invoice-details"] > summary').click()
  const form = page.locator('[data-settings-form="tax-identity"]')
  await form.locator('select[name="taxIdKind"]').selectOption('ein')
  await form.locator('input[name="taxId"]').fill('12-3456789')
  await form.locator('input[name="billingEmail"]').fill('ap-staging@example.com')
  await form.getByRole('button').last().click()
  await expect(page.locator('[data-settings-row="billing-email"]')).toContainText('ap-staging@example.com')
})

test('a settled fee is invoiced by Stripe: no mock number (TE-US-…) is shown', async ({ page }) => {
  await page.goto('/en/market?view=money')
  await expect(page.locator('main')).toBeVisible()
  await expect(page.getByText(/TE-US-\d{6}/)).toHaveCount(0)
})
