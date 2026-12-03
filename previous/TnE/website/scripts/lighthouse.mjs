#!/usr/bin/env node
/* Lighthouse across every route, mobile throttling. §16's Definition of Done asks for
   >= 99/100/100/100 on ALL SIX routes, "not just the homepage" — so all six. */
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const ROUTES = ['/', '/method', '/security', '/legal', '/notes', '/notes/h100-posted-rates-2026-08']
const dir = mkdtempSync(join(tmpdir(), 'lh-'))
const rows = []
let worst = 100

for (const r of ROUTES) {
  const out = join(dir, r.replace(/\W+/g, '_') + '.json')
  execFileSync(
    'pnpm',
    ['exec', 'lighthouse', `http://127.0.0.1:4321${r}`,
      '--quiet', '--output=json', `--output-path=${out}`,
      '--only-categories=performance,accessibility,best-practices,seo',
      '--chrome-flags=--headless=new --no-sandbox',
      '--form-factor=mobile', '--screenEmulation.mobile'],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  )
  const j = JSON.parse(readFileSync(out, 'utf8'))
  const c = j.categories
  const s = (k) => Math.round(c[k].score * 100)
  const a = j.audits
  const row = {
    route: r,
    perf: s('performance'),
    a11y: s('accessibility'),
    bp: s('best-practices'),
    seo: s('seo'),
    lcp: a['largest-contentful-paint']?.numericValue ?? 0,
    cls: a['cumulative-layout-shift']?.numericValue ?? 0,
    tbt: a['total-blocking-time']?.numericValue ?? 0,
  }
  rows.push(row)
  worst = Math.min(worst, row.perf, row.a11y, row.bp, row.seo)
}

console.log('\n  Lighthouse — mobile throttling')
console.log('  ' + '-'.repeat(78))
console.log(`  ${'route'.padEnd(34)} ${'perf'.padStart(5)} ${'a11y'.padStart(5)} ${'bp'.padStart(4)} ${'seo'.padStart(4)}  ${'LCP'.padStart(7)} ${'CLS'.padStart(6)} ${'TBT'.padStart(6)}`)
console.log('  ' + '-'.repeat(78))
for (const r of rows) {
  console.log(
    `  ${r.route.padEnd(34)} ${String(r.perf).padStart(5)} ${String(r.a11y).padStart(5)} ` +
      `${String(r.bp).padStart(4)} ${String(r.seo).padStart(4)}  ` +
      `${(r.lcp / 1000).toFixed(2).padStart(6)}s ${r.cls.toFixed(3).padStart(6)} ${Math.round(r.tbt).toString().padStart(5)}ms`,
  )
}
console.log('  ' + '-'.repeat(78))
console.log(`  lowest category score across all routes: ${worst}\n`)
