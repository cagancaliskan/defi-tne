/* landing-perf — how heavy is the landing's first screen and first scroll?

   pnpm exec tsx scripts/landing-perf.ts --base http://localhost:3000 [--locale en] [--theme dark] [--json <file>]

   Headless Chromium at 1440×900 (software rendering: the numbers compare one build with another on the same
   machine, they are not a user's frame rate). It reports, for the page as loaded: DOM nodes in the hero, SVG
   elements, elements with a CSS or SVG filter, canvases; the main-thread CPU time (CDP Performance.TaskDuration)
   spent in the first 6 s after load (the entrance animations); and, while scrolling the first 2000 px in 40 steps,
   the frame intervals seen by requestAnimationFrame (average, p95, frames over 34 ms) plus CPU time. Starts no
   server; reads nothing but the page. */
import { chromium } from '@playwright/test'

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}
const base = arg('--base', '').replace(/\/$/, '')
const locale = arg('--locale', 'en')
const theme = arg('--theme', 'dark')
const jsonOut = arg('--json', '')
if (!base) {
  console.error('usage: pnpm exec tsx scripts/landing-perf.ts --base http://localhost:3000 [--locale en] [--theme dark] [--json out.json]')
  process.exit(2)
}

type Metrics = Record<string, number>
const metricsOf = async (cdp: { send: (m: 'Performance.getMetrics') => Promise<{ metrics: { name: string; value: number }[] }> }): Promise<Metrics> => {
  const { metrics } = await cdp.send('Performance.getMetrics')
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]))
}

const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme === 'dark' ? 'dark' : 'light', locale: locale === 'tr' ? 'tr-TR' : 'en-US' })
  await ctx.addCookies([{ name: 'te-theme', value: theme, domain: new URL(base).hostname, path: '/' }])
  const page = await ctx.newPage()
  // tsx/esbuild wraps functions with a __name helper that page.evaluate's closures cannot see (sweep.ts does the same).
  await page.addInitScript(() => {
    ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn
  })
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Performance.enable')
  await page.goto(`${base}/${locale}`, { waitUntil: 'networkidle' })
  const m0 = await metricsOf(cdp)
  await page.waitForTimeout(6000)
  const m1 = await metricsOf(cdp)
  const dom = await page.evaluate(() => {
    const hero = document.querySelector('[data-landing-section="hero"]')
    const all = hero ? hero.querySelectorAll('*') : []
    let filtered = 0
    for (const el of Array.from(all)) {
      const f = getComputedStyle(el as Element).filter
      if ((f && f !== 'none') || (el as Element).getAttribute('filter')) filtered++
    }
    return {
      heroNodes: all.length,
      svgElements: hero ? hero.querySelectorAll('svg *').length : 0,
      filtered,
      canvases: hero ? hero.querySelectorAll('canvas').length : 0,
      pageNodes: document.querySelectorAll('*').length,
    }
  })
  // Scroll the first 2000 px in 40 steps, 60 ms apart, and watch rAF intervals meanwhile.
  const m2 = await metricsOf(cdp)
  const frames = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const gaps: number[] = []
        let last = performance.now()
        let on = true
        const tick = (t: number) => {
          gaps.push(t - last)
          last = t
          if (on) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
        let step = 0
        const id = setInterval(() => {
          step++
          window.scrollTo({ top: step * 50, behavior: 'instant' as ScrollBehavior })
          if (step >= 40) {
            clearInterval(id)
            setTimeout(() => {
              on = false
              resolve(gaps.slice(1))
            }, 300)
          }
        }, 60)
      }),
  )
  const m3 = await metricsOf(cdp)
  const sorted = [...frames].sort((a, b) => a - b)
  const p = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
  const avg = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length)
  const result = {
    base, locale, theme, ...dom,
    loadCpuMs: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000),
    loadLayouts: m1.LayoutCount - m0.LayoutCount,
    loadStyleRecalcs: m1.RecalcStyleCount - m0.RecalcStyleCount,
    scrollCpuMs: Math.round((m3.TaskDuration - m2.TaskDuration) * 1000),
    scrollLayouts: m3.LayoutCount - m2.LayoutCount,
    frames: frames.length,
    frameAvgMs: +avg.toFixed(1),
    frameP95Ms: +p(0.95).toFixed(1),
    framesOver34ms: frames.filter((g) => g > 34).length,
    heapMB: Math.round(m3.JSHeapUsedSize / 1048576),
  }
  console.table(result)
  if (jsonOut) await import('node:fs').then((fs) => fs.writeFileSync(jsonOut, JSON.stringify(result, null, 2)))
  await browser.close()
}
run().catch((e) => {
  console.error(e)
  process.exit(1)
})
