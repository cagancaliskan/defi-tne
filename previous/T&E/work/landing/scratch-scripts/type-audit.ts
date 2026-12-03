import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
// pnpm exec tsx type-audit.ts <outDir> ; env VW VH LOCALE THEME — screenshots every section (the hero at its start and
// its end, the how track at its four steps) and dumps the computed type of every visible text element per section.
const out = process.argv[2]!
const VW = Number(process.env.VW ?? 1440), VH = Number(process.env.VH ?? 900)
const tag = `${VW}x${VH}`
type Row = { tag: string; role: string; text: string; px: number; lh: number; weight: string; w: number; h: number; x: number; y: number }
const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, colorScheme: (process.env.THEME ?? 'dark') === 'light' ? 'light' : 'dark', locale: process.env.LOCALE === 'tr' ? 'tr-TR' : 'en-US', isMobile: VW < 500, hasTouch: VW < 500 })
  await ctx.addCookies([{ name: 'te-theme', value: process.env.THEME ?? 'dark', domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto(`http://localhost:3000/${process.env.LOCALE ?? 'en'}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  const dump = (scope: string) => page.evaluate((sel) => {
    const root = sel === 'header' ? document.querySelector('header') : sel === 'footer' ? document.querySelector('footer') : document.querySelector(`[data-landing-section="${sel}"]`)
    if (!root) return null
    const r = root.getBoundingClientRect()
    const vis = (el: Element) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05 && b.bottom > 0 && b.top < innerHeight }
    const rows: unknown[] = []
    const seen = new Set<Element>()
    for (const el of Array.from(root.querySelectorAll('h1,h2,h3,h4,p,li,a,button,span,dt,dd,label,small,figcaption'))) {
      if (!vis(el)) continue
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('').replace(/\s+/g, ' ').trim()
      if (!own) continue
      if (seen.has(el)) continue
      seen.add(el)
      const b = el.getBoundingClientRect(); const cs = getComputedStyle(el)
      const roleAttr = Array.from(el.attributes).map((a) => a.name).filter((n) => n.startsWith('data-landing')).join(',')
      rows.push({ tag: el.tagName.toLowerCase(), role: roleAttr, text: own.slice(0, 48), px: Math.round(parseFloat(cs.fontSize) * 10) / 10, lh: Math.round(parseFloat(cs.lineHeight) * 10) / 10, weight: cs.fontWeight, w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.left), y: Math.round(b.top) })
    }
    const boxes = Array.from(root.querySelectorAll('[data-landing-tile],[data-landing-who-screen],[data-landing-frame-screen],[data-landing-how-frame],[data-chart],[data-landing-closing-lockup],img,canvas,[data-landing-door],a[data-landing-cta],a[data-landing-link]')).filter(vis).map((el) => { const b = el.getBoundingClientRect(); return { what: el.tagName.toLowerCase() + ' ' + Array.from(el.attributes).map((a) => a.name.startsWith('data-landing') ? `${a.name}=${a.value}` : '').filter(Boolean).join(' '), x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) } })
    return { section: sel, box: { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }, vh: innerHeight, vw: innerWidth, rows, boxes }
  }, scope)
  const result: Record<string, unknown> = { tag, VW, VH }
  const shot = async (name: string) => { await page.waitForTimeout(1600); await page.screenshot({ path: `${out}/${tag}-${name}.png` }) }
  const scrollTo = async (y: number) => { for (let v = Math.max(0, y - 1200); v <= y; v += 300) { await page.evaluate((t) => window.scrollTo({ top: t, behavior: 'instant' as ScrollBehavior }), v); await page.waitForTimeout(40) } await page.evaluate((t) => window.scrollTo({ top: t, behavior: 'instant' as ScrollBehavior }), y) }
  // header + hero start
  await scrollTo(0); await shot('hero-start'); result['header'] = await dump('header'); result['hero-start'] = await dump('hero')
  // hero end (the bento)
  const heroGeo = await page.evaluate(() => { const el = document.querySelector('[data-landing-section="hero"]') as HTMLElement; const st = el.querySelector('[data-landing-stage]') as HTMLElement; return { top: el.getBoundingClientRect().top + scrollY, travel: el.offsetHeight - st.offsetHeight } })
  await scrollTo(heroGeo.top + heroGeo.travel); await shot('hero-end'); result['hero-end'] = await dump('hero')
  // how: the four steps along its track
  const howGeo = await page.evaluate(() => { const el = document.querySelector('[data-landing-section="how"]') as HTMLElement; const st = el.querySelector('[data-landing-stage], .sticky, [class*="sticky"]') as HTMLElement | null; return { top: el.getBoundingClientRect().top + scrollY, height: el.offsetHeight, stage: st?.offsetHeight ?? innerHeight } })
  const travel = Math.max(0, howGeo.height - howGeo.stage)
  for (const [i, f] of [0.05, 0.3, 0.52, 0.75].entries()) { await scrollTo(howGeo.top + travel * f); await shot(`how-step${i + 1}`); result[`how-step${i + 1}`] = await dump('how') }
  // who, closing, footer: scrolled into view by their top, then a full-section shot
  for (const s of ['who', 'closing']) {
    const g = await page.evaluate((sel) => { const el = document.querySelector(`[data-landing-section="${sel}"]`) as HTMLElement; return { top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight } }, s)
    await scrollTo(g.top - 40); await page.waitForTimeout(2200); result[s] = await dump(s)
    await page.locator(`[data-landing-section="${s}"]`).screenshot({ path: `${out}/${tag}-${s}.png` })
  }
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' as ScrollBehavior })); await page.waitForTimeout(1200)
  result['footer'] = await dump('footer'); await page.locator('footer').screenshot({ path: `${out}/${tag}-footer.png` })
  writeFileSync(`${out}/${tag}.json`, JSON.stringify(result, null, 1))
  console.log('written', `${out}/${tag}.json`)
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
