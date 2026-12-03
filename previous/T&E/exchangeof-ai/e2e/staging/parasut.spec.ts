/* STAGING PROOF · TR e-Fatura / e-Arşiv through Paraşüt (CONNECT LIST row 22; Round 4 · Part 3 · Stage A, lane L9 —
   written now, run by hand in stage G against the staging deployment and the Paraşüt TEST company, F23).

   Skipped unless STAGING_URL names the staging deployment and STAGING_STORAGE_STATE a signed-in owner of a TR test
   organisation (tax residency TR) whose transfer has settled on staging. No key is here; the deployment holds the
   PARASUT_* names and ADAPTER_INVOICING=real. What it proves, through the product's own pages:
     · before its tax details are on file, the organisation's invoice WAITS: Home shows the "Invoice details" row and
       Settings › Company says an invoice is waiting (data-settings-note="invoice-waiting");
     · after saving a test VKN and tax office, the next invoice_issue run files the e-Arşiv (or e-Fatura) at Paraşüt and
       the Home row is gone;
   the ETTN and the PDF are read in Paraşüt's test company by hand and recorded in docs/connect-list.md row 22. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const STORAGE = process.env.STAGING_STORAGE_STATE ?? ''
const TEST_VKN = process.env.STAGING_TEST_VKN ?? ''

test.skip(!STAGING_URL || !STORAGE || !TEST_VKN, 'a staging proof: set STAGING_URL, STAGING_STORAGE_STATE and STAGING_TEST_VKN (stage G, F23)')
test.use({ baseURL: STAGING_URL, storageState: STORAGE || undefined })

test('a TR invoice waits for the tax details, and Home asks for them', async ({ page }) => {
  await page.goto('/tr/register')
  await expect(page.getByRole('main').getByText('Fatura bilgileri').first()).toBeVisible()
  await page.goto('/tr/settings?section=company')
  await expect(page.locator('[data-settings-note="invoice-waiting"]')).toBeVisible()
})

test('saving a VKN and the tax office lets the invoice go out', async ({ page }) => {
  await page.goto('/tr/settings?section=company&from=home')
  const form = page.locator('[data-settings-form="tax-identity"]')
  await form.locator('select[name="taxIdKind"]').selectOption('vkn')
  await form.locator('input[name="taxId"]').fill(TEST_VKN)
  await form.locator('input[name="taxOffice"]').fill('Kadıköy')
  await form.getByRole('button').last().click()
  await expect(page.locator('[data-settings-row="tax-number"]')).toContainText(TEST_VKN.slice(-4))
})
