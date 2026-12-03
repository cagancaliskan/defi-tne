import { chromium } from '@playwright/test'
// pnpm exec tsx buttons-shot.ts <outDir> <theme>
const [out, theme] = process.argv.slice(2)
const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: theme === 'light' ? 'light' : 'dark', locale: 'en-US' })
  await ctx.addCookies([{ name: 'te-theme', value: theme ?? 'dark', domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto('http://localhost:3000/en', { waitUntil: 'networkidle' })
  await page.waitForTimeout(2500)
  // scroll the whole page so every lit/entrance state has happened
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < total; y += 400) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), y); await page.waitForTimeout(150) }
  await page.waitForTimeout(1500)
  const sel = 'header a, header button, main a[data-slot="button"], main button, main [data-landing-fake-button], main a[data-landing-link], main a[data-landing-cta]'
  const n = await page.locator(sel).count()
  console.log('elements', n)
  for (let i = 0; i < n; i++) {
    const el = page.locator(sel).nth(i)
    const info = await el.evaluate((e) => ({ tag: e.tagName, text: (e.textContent ?? '').trim().slice(0, 40), slot: e.getAttribute('data-slot'), variant: e.getAttribute('data-variant'), cls: (e.getAttribute('class') ?? '').slice(0, 200), section: e.closest('section')?.getAttribute('data-landing-section') ?? (e.closest('header') ? 'header' : '?'), cs: (() => { const c = getComputedStyle(e); return { bg: c.backgroundColor, border: `${c.borderWidth} ${c.borderStyle} ${c.borderColor}`, shadow: c.boxShadow, color: c.color, radius: c.borderRadius, h: e.getBoundingClientRect().height } })() }))
    const name = `${String(i).padStart(2, '0')}-${info.section}-${info.text.replace(/[^a-z0-9]+/gi, '-').slice(0, 24)}`
    if (info.section === 'how') {
      // the step-4 door opens only at the end of the pinned track: scroll the track to its end first
      await page.evaluate(() => { const s = document.querySelector('[data-landing-section="how"]') as HTMLElement; window.scrollTo({ top: s.getBoundingClientRect().top + window.scrollY + s.offsetHeight - window.innerHeight, behavior: 'instant' as ScrollBehavior }) })
      await page.waitForTimeout(900)
    } else { await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(400) }
    const box = await el.boundingBox(); if (!box) continue
    const clip = { x: Math.max(0, box.x - 24), y: Math.max(0, box.y - 24), width: box.width + 48, height: box.height + 48 }
    await page.screenshot({ path: `${out}/${theme}-${name}.png`, clip })
    try { await el.hover({ timeout: 1500 }); await page.waitForTimeout(350) } catch { console.log('  (hover unreachable)') }
    await page.screenshot({ path: `${out}/${theme}-${name}-hover.png`, clip })
    await page.mouse.move(0, 0)
    console.log(name, JSON.stringify(info.cs), '|', info.variant, '|', info.cls.slice(0, 120))
  }
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
