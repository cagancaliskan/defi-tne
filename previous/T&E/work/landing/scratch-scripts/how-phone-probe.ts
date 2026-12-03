import { chromium } from '@playwright/test'
const run = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true })).newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto('http://localhost:3000/en', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.querySelector('[data-landing-section="how"]')!.scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(3000)
  const r = await page.evaluate(() => {
    const sec = document.querySelector('[data-landing-section="how"]')!
    const q = (s: string) => sec.querySelector(s) as HTMLElement | null
    const info = (el: HTMLElement | null) => el ? { opacity: getComputedStyle(el).opacity, vis: getComputedStyle(el).visibility, top: Math.round(el.getBoundingClientRect().top), h: Math.round(el.getBoundingClientRect().height), cls: el.className.toString().slice(0, 80) } : null
    const lit = sec.querySelector('[data-landing-how-lit]') as HTMLElement | null
    return {
      tree: sec.getAttribute('data-landing-how'), step: sec.getAttribute('data-landing-how-step'),
      litWrapper: lit ? { hasDataLit: lit.hasAttribute('data-lit'), ...info(lit) } : 'none',
      h2: info(q('h2')), firstStep: info(q('[data-landing-step]')), frames: Array.from(sec.querySelectorAll('[data-landing-how-frame]')).map((f) => info(f as HTMLElement)),
      enterEls: Array.from(sec.querySelectorAll('.landing-enter')).map((e) => ({ op: getComputedStyle(e).opacity, cls: (e as HTMLElement).className.toString().slice(0, 60) })),
    }
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
