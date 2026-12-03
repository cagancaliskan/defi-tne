import { test, expect } from '@playwright/test'

/* §15. The buyer is a finance signatory who prints things and carries them into meetings
   in a folder, and the reference set — Platts, the Baltic Exchange, LBMA — all produce
   documents designed to be printed. Cheapest institutional signal on the list, and the
   easiest to break without noticing, because nobody prints a page during development. */
test.describe('print', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('drops the chrome and keeps the document', async ({ page }) => {
    await page.goto('/')
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('nav')).toBeHidden()
    await expect(page.locator('[data-ask]')).toBeHidden()
    await expect(page.locator('.doc-masthead')).toBeHidden()
  })

  test('prints the rates as a table, and drops the bars', async ({ page }) => {
    // The plot and the hidden observations table were two artefacts that had to agree; the
    // market table is one. On paper it keeps every row and loses the depth bars, which
    // carry no information the printed rate does not.
    await page.goto('/')
    await page.emulateMedia({ media: 'print' })
    const table = page.locator('table.mkt').first()
    await expect(table).toBeVisible()
    await expect(table).toContainText('Hyperstack')
    await expect(table).toContainText('Google Cloud')
    await expect(page.locator('table.mkt .mkt-bar').first()).toBeHidden()
  })

  test('forces light tokens whatever the screen theme is', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await page.locator('[data-theme-set="dark"]').click()
    await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(bg, 'a dark page prints as a black rectangle and wastes the reader').toBe('rgb(255, 255, 255)')
  })

  test('expands links to their destination so a printed page stays checkable', async ({ page }) => {
    await page.goto('/method')
    await page.emulateMedia({ media: 'print' })
    const content = await page.evaluate(() => {
      const a = document.querySelector('main a[href^="http"]') as HTMLElement | null
      return a ? getComputedStyle(a, '::after').content : ''
    })
    expect(content).toContain('http')
  })
})
