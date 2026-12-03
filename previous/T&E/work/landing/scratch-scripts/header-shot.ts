import { chromium } from '@playwright/test'
const run = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })).newPage()
  await page.goto('http://localhost:3000/en', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  const m = await page.evaluate(() => {
    const nav = document.querySelector('[data-landing-nav]')!.getBoundingClientRect()
    return { navCentre: (nav.left + nav.right) / 2, viewportCentre: document.documentElement.clientWidth / 2 }
  })
  console.log(JSON.stringify(m))
  await page.screenshot({ path: process.argv[2], clip: { x: 0, y: 0, width: 1440, height: 56 } })
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
