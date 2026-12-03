import { chromium } from '@playwright/test'
const out = process.argv[2]
const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', locale: 'en-US' })
  await ctx.addCookies([{ name: 'te-theme', value: 'dark', domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  const t0 = Date.now()
  await page.goto('http://localhost:3000/en', { waitUntil: 'commit' })
  for (const ms of [150, 400, 700, 1000, 1300, 1700, 2200, 2800]) {
    const wait = ms - (Date.now() - t0)
    if (wait > 0) await page.waitForTimeout(wait)
    await page.screenshot({ path: `${out}/entrance-${String(ms).padStart(4, '0')}.png` })
    console.log(`${out}/entrance-${String(ms).padStart(4, '0')}.png`)
  }
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
