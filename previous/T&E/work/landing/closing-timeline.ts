import { chromium } from '@playwright/test'
// VW=1440 VH=900 pnpm exec tsx closing-timeline.ts <outDir> <theme> <msList e.g. 400,2000,3400,5200>
const [out, theme, msList] = process.argv.slice(2)
const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.VW ?? 1440), height: Number(process.env.VH ?? 900) }, colorScheme: theme === 'light' ? 'light' : 'dark', locale: process.env.LOCALE ?? 'en-US' })
  await ctx.addCookies([{ name: 'te-theme', value: theme ?? 'dark', domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto(`http://localhost:3000/${(process.env.LOCALE ?? 'en').slice(0, 2)}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  const top = await page.evaluate(() => (document.querySelector('[data-landing-section="closing"]') as HTMLElement).getBoundingClientRect().top + window.scrollY)
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), top)
  const t0 = Date.now()
  for (const ms of (msList ?? '400,2000,3400,5200').split(',').map(Number)) {
    const wait = ms - (Date.now() - t0); if (wait > 0) await page.waitForTimeout(wait)
    const phase = await page.evaluate(() => document.querySelector('[data-landing-section="closing"]')?.getAttribute('data-landing-closing-phase'))
    const file = `${out}/closing-${theme}-${String(ms).padStart(4, '0')}ms.png`
    await page.screenshot({ path: file }); console.log(file, 'phase', phase)
  }
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
