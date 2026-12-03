import { chromium } from '@playwright/test'
// pnpm exec tsx section-frames.ts <outDir> <section> <theme> <fractions e.g. 0,0.05,0.2,0.45,0.7,0.95,1.05>
const [out, section, theme, fracs] = process.argv.slice(2)
const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.VW ?? 1440), height: Number(process.env.VH ?? 900) }, colorScheme: theme === 'light' ? 'light' : 'dark', locale: 'en-US' })
  await ctx.addCookies([{ name: 'te-theme', value: theme ?? 'dark', domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto('http://localhost:3000/en', { waitUntil: 'networkidle' })
  await page.waitForTimeout(2500)
  const geo = await page.evaluate((sel) => {
    const el = document.querySelector(`[data-landing-section="${sel}"]`) as HTMLElement
    const r = el.getBoundingClientRect()
    return { top: r.top + window.scrollY, height: r.height, vh: innerHeight }
  }, section)
  console.log(JSON.stringify({ section, ...geo }))
  for (const f of (fracs ?? '0,0.5,1').split(',').map(Number)) {
    const travel = Math.max(0, geo.height - geo.vh)
    const y = Math.round(geo.top + travel * f)
    await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), y)
    await page.waitForTimeout(3200)
    const attr = await page.evaluate((sel) => document.querySelector(`[data-landing-section="${sel}"]`)?.getAttribute('data-landing-how-step'), section)
    const file = `${out}/${section}-${theme}-${String(Math.round(f * 100)).padStart(3, '0')}.png`
    await page.screenshot({ path: file })
    console.log(file, 'step', attr)
  }
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
