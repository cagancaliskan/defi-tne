import { chromium } from '@playwright/test'
const out = process.argv[2]
const run = async () => {
  const browser = await chromium.launch()
  for (const theme of ['light', 'dark'] as const) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme, locale: 'en-US' })
    await ctx.addCookies([{ name: 'te-theme', value: theme, domain: 'localhost', path: '/' }])
    const page = await ctx.newPage()
    await page.goto('http://localhost:3000/en', { waitUntil: 'networkidle' })
    await page.evaluate(() => (document as any).fonts.ready)
    await page.waitForTimeout(4500)
    for (const y of [0, 300, 600, 900, 1200, 1500, 1800, 2100]) {
      await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), y)
      await page.waitForTimeout(700)
      const f = `${out}/scroll-${theme}-${String(y).padStart(4, '0')}.png`
      await page.screenshot({ path: f })
      console.log(f)
    }
    await ctx.close()
  }
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
