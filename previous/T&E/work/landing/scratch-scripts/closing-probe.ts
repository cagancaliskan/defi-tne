import { chromium } from '@playwright/test'
// pnpm exec tsx closing-probe.ts <outPng> <width> <height>
const [out, w, h] = process.argv.slice(2)
const run = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: Number(w), height: Number(h) }, colorScheme: 'dark', locale: 'en-US' })).newPage()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 200)}`) })
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 300)}`))
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto('http://localhost:3000/en', { waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)
  const top = await page.evaluate(() => (document.querySelector('[data-landing-section="closing"]') as HTMLElement).getBoundingClientRect().top + window.scrollY)
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), top)
  await page.waitForTimeout(3500)
  const info = await page.evaluate(() => {
    const s = document.querySelector('[data-landing-section="closing"]') as HTMLElement
    const c = s.querySelector('canvas') as HTMLCanvasElement | null
    const band = s.querySelector('[data-landing-closing-figure]') as HTMLElement | null
    const cw = s.querySelector('[data-landing-closing-canvas]') as HTMLElement | null
    const r = (el: Element | null) => el ? JSON.stringify(el.getBoundingClientRect().toJSON()) : 'none'
    let painted = 0
    try { if (c) { const ctx = c.getContext('2d')!; const d = ctx.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) painted++ } } catch (e) { painted = -1 }
    return {
      sectionH: s.getBoundingClientRect().height, attrs: Array.from(s.attributes).map((a) => `${a.name}=${a.value.slice(0, 40)}`).join(' '),
      band: r(band), bandClass: band?.className.slice(0, 160), canvas: c ? `${c.width}x${c.height} css ${c.clientWidth}x${c.clientHeight}` : 'none', canvasRect: r(c), wrapper: cw ? Array.from(cw.attributes).map((a) => `${a.name}=${a.value}`).join(' ') : 'none', painted,
      innerH: innerHeight, innerW: innerWidth, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
    }
  })
  console.log(JSON.stringify(info, null, 1)); console.log('errors:', errors.slice(0, 8))
  await page.screenshot({ path: out })
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
