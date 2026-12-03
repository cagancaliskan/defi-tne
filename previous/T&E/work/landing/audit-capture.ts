import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
// VW VH THEME LOCALE env; <outPrefix>
const [out] = process.argv.slice(2)
const run = async () => {
  const browser = await chromium.launch()
  const theme = process.env.THEME ?? 'dark'; const locale = process.env.LOCALE ?? 'en'
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.VW ?? 1440), height: Number(process.env.VH ?? 900) }, colorScheme: theme === 'light' ? 'light' : 'dark', locale: locale === 'tr' ? 'tr-TR' : 'en-US', reducedMotion: process.env.REDUCE ? 'reduce' : 'no-preference' })
  await ctx.addCookies([{ name: 'te-theme', value: theme, domain: 'localhost', path: '/' }])
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 200)}`) })
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 300)}`))
  await page.addInitScript(() => { ;(globalThis as unknown as { __name: (fn: unknown) => unknown }).__name = (fn: unknown) => fn })
  await page.goto(`http://localhost:3000/${locale}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${out}-first-screen.png` })
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < total; y += 300) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' as ScrollBehavior }), y); await page.waitForTimeout(120) }
  await page.waitForTimeout(1500)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })); await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}-full.png`, fullPage: true })
  const structure = await page.evaluate(() => {
    const lines: string[] = []
    const vh = innerHeight
    document.querySelectorAll('header, main > section, footer').forEach((s) => { const r = s.getBoundingClientRect(); lines.push(`${s.tagName.toLowerCase()}${s.getAttribute('data-landing-section') ? '[' + s.getAttribute('data-landing-section') + ']' : ''}: top ${Math.round(r.top + scrollY)} height ${Math.round(r.height)} (${(r.height / vh).toFixed(2)} screens)`) })
    lines.push('--- headings ---')
    document.querySelectorAll('h1,h2,h3').forEach((h) => lines.push(`${h.tagName} "${(h.textContent ?? '').trim().slice(0, 70)}"`))
    lines.push('--- links & buttons in order ---')
    document.querySelectorAll('a[href], button').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width === 0) return; lines.push(`${e.tagName.toLowerCase()} "${(e.textContent ?? e.getAttribute('aria-label') ?? '').trim().slice(0, 40)}" → ${e.getAttribute('href') ?? ''} [${e.getAttribute('data-variant') ?? ''}] y=${Math.round(r.top + scrollY)}`) })
    lines.push('--- prose per section (words) ---')
    document.querySelectorAll('main > section').forEach((s) => { const t = (s.textContent ?? '').replace(/\s+/g, ' ').trim(); lines.push(`${s.getAttribute('data-landing-section')}: ${t.split(' ').length} words: "${t.slice(0, 220)}…"`) })
    lines.push(`--- totals --- scrollHeight ${document.documentElement.scrollHeight} (${(document.documentElement.scrollHeight / vh).toFixed(1)} screens), nodes ${document.querySelectorAll('*').length}, images ${document.images.length}, canvases ${document.querySelectorAll('canvas').length}`)
    return lines.join('\n')
  })
  writeFileSync(`${out}-structure.txt`, structure + '\nconsole: ' + (errors.length ? errors.join('\n') : 'clean') + '\n')
  console.log(out, 'total', total, 'errors', errors.length)
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
