import { chromium } from '@playwright/test'
const run = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true, locale: 'tr-TR' })).newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto('http://localhost:3000/tr', { waitUntil: 'networkidle' })
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < total; y += 300) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), y); await page.waitForTimeout(120) }
  await page.waitForTimeout(1200)
  await page.locator('[data-landing-section="closing"]').screenshot({ path: process.argv[2] })
  console.log('written', process.argv[2])
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
