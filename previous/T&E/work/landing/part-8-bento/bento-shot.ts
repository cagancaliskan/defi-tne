import { chromium } from '@playwright/test'
// pnpm exec tsx bento-shot.ts <outPng> ; env: VW VH THEME(light|dark) LOCALE(en|tr) RM(reduce|no-preference) FRAC(default 1 = the end of the hero's track)
const out = process.argv[2]
const VW = Number(process.env.VW ?? 1440), VH = Number(process.env.VH ?? 900)
const theme = process.env.THEME ?? 'dark', locale = process.env.LOCALE ?? 'en'
const rm = (process.env.RM ?? 'no-preference') as 'reduce' | 'no-preference'
const frac = Number(process.env.FRAC ?? 1)
const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, colorScheme: theme === 'light' ? 'light' : 'dark', locale: locale === 'tr' ? 'tr-TR' : 'en-US', reducedMotion: rm, isMobile: VW < 500, hasTouch: VW < 500 })
  await ctx.addCookies([{ name: 'te-theme', value: theme, domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 200)))
  const offOrigin: string[] = []
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:3000')) offOrigin.push(r.url()) })
  await page.goto(`http://localhost:3000/${locale}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)
  const geo = await page.evaluate(() => {
    const el = document.querySelector('[data-landing-section="hero"]') as HTMLElement
    const r = el.getBoundingClientRect()
    return { top: r.top + window.scrollY, height: r.height, vh: innerHeight }
  })
  const travel = Math.max(0, geo.height - geo.vh)
  const y = Math.round(geo.top + travel * frac)
  // Walk there so the scroll-progress hook sees the motion, then settle.
  for (let v = 0; v <= y; v += Math.max(120, Math.round(y / 12))) { await page.evaluate((t) => window.scrollTo({ top: t, behavior: 'instant' as ScrollBehavior }), v); await page.waitForTimeout(60) }
  await page.evaluate((t) => window.scrollTo({ top: t, behavior: 'instant' as ScrollBehavior }), y)
  await page.waitForTimeout(2600)
  const tiles = await page.evaluate(() => {
    const vis = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none' }
    const box = (el: Element | null) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } }
    const all = Array.from(document.querySelectorAll('[data-landing-tile]'))
    return {
      tiles: all.map((t) => ({ slug: t.getAttribute('data-landing-tile'), layout: t.getAttribute('data-layout'), visible: vis(t), box: box(t) })),
      bands: Array.from(document.querySelectorAll('[data-landing-band]')).map((b) => ({ visible: vis(b), box: box(b), cols: getComputedStyle(b).gridTemplateColumns })),
      chart: box(document.querySelector('[data-chart]')),
      chartCanvas: box(document.querySelector('[data-chart] canvas')),
      p: getComputedStyle(document.querySelector('[data-landing-section="hero"]') as HTMLElement).getPropertyValue('--p'),
      providers: Array.from(document.querySelectorAll('[data-landing-provider]')).map((li) => ({ key: li.getAttribute('data-landing-provider'), text: li.textContent?.trim(), box: box(li), visible: vis(li) })),
      filled: document.querySelectorAll('main button[data-variant="default"], main a[data-variant="default"]').length,
      charts: document.querySelectorAll('[data-chart]').length,
      hydrated: 'hydrated' in document.documentElement.dataset,
    }
  })
  await page.screenshot({ path: out })
  console.log(JSON.stringify({ out, VW, VH, theme, locale, rm, y, geo, tiles, errors, offOrigin }, null, 1))
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
