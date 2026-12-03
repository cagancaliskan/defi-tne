import { chromium } from '@playwright/test'
const run = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', locale: 'en-US' })).newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto('http://localhost:3000/en', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  // how: the track's end
  await page.evaluate(() => { const s = document.querySelector('[data-landing-section="how"]') as HTMLElement; window.scrollTo({ top: s.getBoundingClientRect().top + window.scrollY + s.offsetHeight - window.innerHeight, behavior: 'instant' as ScrollBehavior }) })
  await page.waitForTimeout(1200)
  const probe = async (sel: string) => {
    const el = page.locator(sel).first()
    const box = await el.boundingBox()
    const hit = box ? await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} [${Array.from(e.attributes).filter((a) => a.name.startsWith('data-')).map((a) => a.name).join(' ')}] class="${(e.getAttribute('class') ?? '').slice(0, 80)}"` : 'none' }, [box.x + box.width / 2, box.y + box.height / 2]) : 'no box'
    const pe = await el.evaluate((e) => { const chain: string[] = []; let n: Element | null = e; while (n && chain.length < 8) { const cs = getComputedStyle(n); if (cs.pointerEvents !== 'auto') chain.push(`${n.tagName.toLowerCase()}:${cs.pointerEvents}`); n = n.parentElement } return chain })
    let err = 'ok'
    try { await el.hover({ timeout: 1500 }) } catch (e) { err = String((e as Error).message).split('\n').filter((l) => /intercepts|retrying|pointer/.test(l)).slice(0, 2).join(' | ').slice(0, 220) }
    console.log(sel, '\n  box', box && JSON.stringify({ x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) }), '\n  elementFromPoint:', hit, '\n  pointer-events chain:', JSON.stringify(pe), '\n  hover:', err)
  }
  await probe('[data-landing-section="how"] a[data-landing-cta="request-access-outline"]')
  // who rows
  await page.locator('[data-landing-section="who"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(2500)
  await probe('[data-landing-section="who"] a[data-landing-link="signup"]')
  await probe('[data-landing-section="who"] a[data-landing-link="provider"]')
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
