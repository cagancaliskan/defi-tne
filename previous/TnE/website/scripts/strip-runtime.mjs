#!/usr/bin/env node
/* Removes Next's React hydration runtime from the exported HTML.

   WHY THIS EXISTS, because it is unusual and a future session will want to delete it:

   Next.js App Router ships ~150 KB (brotli) of client JS and two INLINE <script> tags
   carrying the RSC flight payload on every page — verified against a tree with zero
   client components, so it is unconditional. That costs BUILD.md four stated gates:

     · §16's "homepage ≤ 60 KB transferred including fonts"  — measured 196 KB
     · §12's nonce-free strict CSP, because script-src 'self' forbids inline script
     · §16's "LCP < 1.0s on Slow 4G"
     · §16's Lighthouse ≥ 99 on mobile

   Nothing on this site needs React after the build. The theme switch, the hero cursor,
   the plot draw and the form are ~2 KB of vanilla same-origin script in public/. So React
   runs at build time — as a very good static templating layer, which is what BUILD.md §3
   actually asks for ("static, every route") — and the runtime is removed here.

   Result: 46.8 KB, zero inline scripts, and the strict CSP §12 wanted.

   The guard that keeps this honest is scripts/guard-no-client.mjs: a Client Component
   would be server-rendered once and never hydrate, so none may exist.
--------------------------------------------------------------------------------------- */
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'out')

const files = []
;(function walk(d) {
  for (const e of readdirSync(d)) {
    const p = join(d, e)
    if (statSync(p).isDirectory()) walk(p)
    else if (e.endsWith('.html')) files.push(p)
  }
})(outDir)

let strippedTotal = 0
const rows = []

for (const f of files) {
  const before = readFileSync(f, 'utf8')
  let s = before
  // 1. every Next chunk <script src>
  s = s.replace(/<script[^>]*\ssrc="\/_next\/[^"]*"[^>]*><\/script>/g, '')
  // 2. the two inline flight-payload scripts.
  //    JSON-LD is deliberately preserved: type="application/ld+json" is a DATA block, not
  //    executable script. Browsers do not run it and CSP script-src does not block it, but
  //    a crawler will not find structured data anywhere else. Removing it would delete the
  //    only machine-readable description of who publishes this site.
  s = s.replace(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g, (m, attrs) =>
    /application\/ld\+json/.test(attrs) ? m : '',
  )
  // 3. script preloads that now point at nothing we load
  s = s.replace(/<link[^>]+as="script"[^>]*>/g, '')
  s = s.replace(/<link[^>]+rel="preload"[^>]+href="\/_next\/static\/chunks\/[^"]*"[^>]*>/g, '')

  if (s !== before) {
    writeFileSync(f, s)
    const saved = Buffer.byteLength(before) - Buffer.byteLength(s)
    strippedTotal += saved
    rows.push([relative(outDir, f), saved])
  }

  /* An inline style= attribute is silently DROPPED by §12's CSP: style-src is 'self', so
     the browser refuses the declaration and the page renders without it. Six border radii
     were being lost exactly this way and nothing surfaced it until Lighthouse read the
     console. Failing the build is the only way this stays fixed. */
  const styleAttrs = [...s.matchAll(/<[^>]+\sstyle="[^"]*"/g)].map((m) => m[0].slice(0, 80))
  if (styleAttrs.length) {
    console.error(
      `\n  strip-runtime: ${relative(outDir, f)} has ${styleAttrs.length} inline style attribute(s).\n` +
        `  style-src 'self' blocks these — the declaration is dropped and the page renders wrong.\n` +
        `  Use a class (see .r in globals.css) or a data attribute.\n`,
    )
    for (const a of styleAttrs.slice(0, 5)) console.error(`    ${a}`)
    process.exit(1)
  }

  const leftInline = (s.match(/<script(?![^>]*(?:\bsrc=|application\/ld\+json))/g) || []).length
  const leftNext = (s.match(/src="\/_next\/static\/chunks/g) || []).length
  if (leftInline || leftNext) {
    console.error(
      `\n  strip-runtime: ${relative(outDir, f)} still has ${leftInline} inline script(s) ` +
        `and ${leftNext} Next chunk(s).\n  The strict CSP in §12 would block them. Failing rather than shipping a broken page.\n`,
    )
    process.exit(1)
  }
}

console.log(`  strip-runtime: ${files.length} pages, React runtime removed`)
for (const [f, n] of rows.slice(0, 8)) console.log(`     ${f.padEnd(34)} -${(n / 1024).toFixed(1)} KB markup`)
console.log(`  strip-runtime: zero inline scripts, zero Next chunks referenced\n`)
