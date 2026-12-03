import { chromium } from '@playwright/test'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1280, height: 900 } })
await p.goto('http://127.0.0.1:4321/', { waitUntil: 'networkidle' })
await p.waitForTimeout(6000)
const r = await p.evaluate(() => new Promise((res) => {
  const shifts = []
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      if (e.hadRecentInput) continue
      shifts.push({
        value: +e.value.toFixed(5),
        at: Math.round(e.startTime),
        sources: (e.sources || []).map((s) => ({
          node: s.node ? (s.node.nodeName + (s.node.className ? '.' + String(s.node.className).slice(0,50) : '')) : '?',
          from: s.previousRect ? `${Math.round(s.previousRect.y)}` : '',
          to: s.currentRect ? `${Math.round(s.currentRect.y)}` : '',
        })),
      })
    }
  }).observe({ type: 'layout-shift', buffered: true })
  setTimeout(() => res({ total: shifts.reduce((a, s) => a + s.value, 0), shifts: shifts.slice(0, 6) }), 400)
}))
console.log(JSON.stringify(r, null, 1))
await b.close()
