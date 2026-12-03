import { chromium } from '@playwright/test'
// pnpm exec tsx element-shot.ts <outPng> <selector> ; env VW VH LOCALE THEME
const [out, selector] = process.argv.slice(2)
const VW = Number(process.env.VW ?? 1440), VH = Number(process.env.VH ?? 900)
const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, colorScheme: (process.env.THEME ?? 'dark') === 'light' ? 'light' : 'dark', locale: process.env.LOCALE === 'tr' ? 'tr-TR' : 'en-US', isMobile: VW < 500, hasTouch: VW < 500 })
  await ctx.addCookies([{ name: 'te-theme', value: process.env.THEME ?? 'dark', domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
  await page.goto(`http://localhost:3000/${process.env.LOCALE ?? 'en'}`, { waitUntil: 'networkidle' })
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < total; y += 400) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), y); await page.waitForTimeout(80) }
  const el = page.locator(selector!).first()
  await el.scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, -80))
  await page.waitForTimeout(2200)
  const box = await el.boundingBox()
  const inner = await el.evaluate((root) => {
    const r = root.getBoundingClientRect()
    const kids = Array.from(root.querySelectorAll('[data-landing-desk-ticket], [data-landing-frame-progress], [data-landing-frame-progress-step], [data-landing-provider], [data-landing-provider-mark]')).slice(0, 12)
    return kids.map((k) => { const b = k.getBoundingClientRect(); return `${k.tagName.toLowerCase()}${k.getAttribute('data-landing-frame-progress-step') ? '#' + k.getAttribute('data-landing-frame-progress-step') : ''} @${Math.round(b.left - r.left)},${Math.round(b.top - r.top)} ${Math.round(b.width)}×${Math.round(b.height)} fs=${getComputedStyle(k).fontSize}` })
  })
  await el.screenshot({ path: out! })
  console.log(JSON.stringify({ out, VW, VH, box: box && { w: Math.round(box.width), h: Math.round(box.height) }, inner, errors }))
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
