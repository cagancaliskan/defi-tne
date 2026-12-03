#!/usr/bin/env node
/* Fails the build if any component opts into client-side React.

   This site ships NO React runtime. scripts/strip-runtime.mjs removes Next's hydration
   bundle after the export, which is what buys three of BUILD.md's gates at once: the
   60 KB homepage budget, the nonce-free strict CSP in §12 (Next's flight payload is
   inline script, and inline script is exactly what strict CSP forbids), and LCP under a
   second on Slow 4G.

   The trade is that a Client Component would be silently dead — server-rendered once and
   never hydrated. So it is not allowed to exist. Interactive behaviour goes in
   public/*.js as plain same-origin script that binds by data attribute.

   If you genuinely need React on the client, you are changing the architecture, not
   adding a component. Read the build report first. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const roots = ['app', 'components', 'lib']
const offenders = []

function walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e)
    if (statSync(p).isDirectory()) {
      if (e === 'node_modules' || e.startsWith('.')) continue
      walk(p)
    } else if (/\.(tsx?|jsx?|mdx)$/.test(e)) {
      const head = readFileSync(p, 'utf8').slice(0, 400)
      if (/^\s*['"]use client['"]/m.test(head)) offenders.push(relative(root, p))
    }
  }
}

for (const r of roots) {
  try {
    walk(join(root, r))
  } catch {}
}

if (offenders.length) {
  console.error('\n  guard-no-client: this site ships no React runtime.\n')
  for (const f of offenders) console.error(`    'use client'  ${f}`)
  console.error(
    '\n  A Client Component here would render once and never hydrate — dead code that\n' +
      '  looks alive. Put the behaviour in public/*.js and bind it by data attribute.\n' +
      '  See scripts/strip-runtime.mjs for why.\n',
  )
  process.exit(1)
}
console.log('  guard-no-client: clean — no client components')
