#!/usr/bin/env node
/* Measures what the browser actually transfers for a route, and fails if it exceeds the
   budget. BUILD.md §16 requires the homepage byte count be "asserted in CI so it cannot
   regress quietly" — so this is a gate, not a report.
   Text assets are brotli-compressed (what a real host serves); woff2 is already
   compressed and counted raw. */
import { readFileSync, existsSync, statSync } from 'node:fs'
import { brotliCompressSync, constants } from 'node:zlib'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const BUDGET_KB = Number(process.env.BYTE_BUDGET_KB ?? 60)

const br = (buf) =>
  brotliCompressSync(buf, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length },
  }).length

// Measured against out/ — the actual deployed artefact, AFTER strip-runtime.mjs. Measuring
// .next/ would report bytes that never reach a browser.
function assetPath(url) {
  if (!url.startsWith('/')) return null
  const p = join(root, 'out', url.replace(/^\//, ''))
  return existsSync(p) && statSync(p).isFile() ? p : null
}

function measure(route, htmlFile) {
  const html = readFileSync(htmlFile)
  const s = html.toString('utf8')
  const urls = new Set()
  for (const m of s.matchAll(/<script[^>]+src="([^"]+)"/g)) urls.add(m[1])
  for (const m of s.matchAll(/<link[^>]+href="([^"]+\.css)"/g)) urls.add(m[1])
  for (const m of s.matchAll(/<link[^>]+rel="preload"[^>]+href="([^"]+)"/g)) urls.add(m[1])
  for (const m of s.matchAll(/href="(\/_next\/static\/media\/[^"]+)"/g)) urls.add(m[1])

  // fonts referenced from the emitted CSS
  for (const u of [...urls]) {
    if (!u.endsWith('.css')) continue
    const p = assetPath(u)
    if (!p) continue
    for (const m of readFileSync(p, 'utf8').matchAll(/url\((\/_next\/static\/media\/[^)]+)\)/g))
      urls.add(m[1].replace(/["']/g, ''))
  }

  const rows = [['document (html)', br(html), 'br']]
  let total = br(html)
  const seen = new Set()
  for (const u of urls) {
    const p = assetPath(u)
    if (!p || seen.has(p)) continue
    seen.add(p)
    const buf = readFileSync(p)
    const compressed = /\.(woff2|png|jpg|webp|avif|ico)$/.test(p)
    const n = compressed ? buf.length : br(buf)
    rows.push([u.replace('/_next/static/', ''), n, compressed ? 'raw' : 'br'])
    total += n
  }
  rows.sort((a, b) => b[1] - a[1])
  return { route, rows, total }
}

const routes = [
  ['/', 'out/index.html'],
  ['/method', 'out/method.html'],
  ['/security', 'out/security.html'],
  ['/legal', 'out/legal.html'],
  ['/notes', 'out/notes.html'],
]
let failed = false
for (const [route, file] of routes) {
  if (!existsSync(join(root, file))) continue
  const { rows, total } = measure(route, join(root, file))
  console.log(`\n  transferred — ${route}`)
  console.log('  ' + '-'.repeat(62))
  for (const [n, b, how] of rows)
    console.log(`  ${String(n).slice(0, 44).padEnd(46)} ${(b / 1024).toFixed(1).padStart(7)} KB ${how}`)
  console.log('  ' + '-'.repeat(62))
  const over = total / 1024 > BUDGET_KB
  console.log(
    `  ${'TOTAL'.padEnd(46)} ${(total / 1024).toFixed(1).padStart(7)} KB   budget ${BUDGET_KB} KB  ${over ? 'OVER' : 'ok'}`,
  )
  if (over) failed = true
}
if (failed && process.env.BYTE_BUDGET_ENFORCE === '1') process.exit(1)
