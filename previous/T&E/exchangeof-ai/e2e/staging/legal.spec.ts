/* STAGING PROOF · the legal pages (CONNECT LIST row 38; Round 4 · Part 3 · Stage A, lane L11 — written now, run by hand
   against the staging deployment once it serves pages).

   Skipped unless STAGING_URL names the staging deployment. No sign-in is needed: the four texts are public, so there is no
   storage state and no key in this file. What it proves, through the real browser path:
     · /en|tr/legal/{privacy,terms,cookies,kvkk} each answer 200 with one h1 and a contents rail;
     · every section counsel has not supplied says so (a "pending" chip, data-legal-pending-chip) — and the chips are the
       ones the page's sections declare, so a text counsel approves is a deliberate change, never a quiet one;
     · the signed-out footer, on the sign-in page, links all four texts in both languages. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''

test.skip(!STAGING_URL, 'a staging proof: set STAGING_URL (stage B onward)')
test.use({ baseURL: STAGING_URL })

const KINDS = ['privacy', 'terms', 'cookies', 'kvkk'] as const
const LOCALES = ['en', 'tr'] as const

for (const locale of LOCALES) {
  for (const kind of KINDS) {
    test(`${locale} · /legal/${kind} renders and marks what counsel has not supplied`, async ({ page }) => {
      const res = await page.goto(`/${locale}/legal/${kind}`)
      expect(res?.status()).toBe(200)
      await expect(page.locator('main h1')).toHaveCount(1)
      await expect(page.locator(`[data-legal-document="${kind}"]`)).toBeVisible()
      const sections = await page.locator('[data-legal-section]').count()
      const pending = await page.locator('[data-legal-section][data-legal-pending]').count()
      expect(sections, 'a document has sections').toBeGreaterThan(0)
      expect(pending, 'a pending section is marked, so the count of chips equals the count of pending sections').toBe(
        await page.locator('[data-legal-pending-chip]').count(),
      )
      // Every text still waits for counsel on at least one section until the record in docs/connect-list.md row 38 says otherwise.
      expect(pending).toBeGreaterThan(0)
    })
  }

  test(`${locale} · the signed-out footer links all four legal texts`, async ({ page }) => {
    await page.goto(`/${locale}/login`)
    const footer = page.getByRole('contentinfo')
    for (const kind of KINDS) {
      await expect(footer.locator(`[data-footer-legal="${kind}"]`)).toHaveAttribute('href', `/${locale}/legal/${kind}`)
    }
  })
}
