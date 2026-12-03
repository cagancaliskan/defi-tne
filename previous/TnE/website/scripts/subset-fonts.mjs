#!/usr/bin/env node
// Subsets the three faces to the glyph set the six routes actually use.
// BUILD.md §16 budgets the homepage at <=60 KB transferred INCLUDING fonts; the five
// unsubsetted cuts alone are ~380 KB. This step is not an optimisation, it is a gate.
//
// Reads scripts/glyphs.json. Writes public/fonts/*.woff2. Requires pyftsubset (fontTools).
import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const man = JSON.parse(readFileSync(join(root, 'scripts/glyphs.json'), 'utf8'))
const outDir = join(root, 'public/fonts')
const tmpDir = join(root, '.next/cache/fontsubset')
const ogDir = join(root, 'scripts/.og-fonts')
mkdirSync(outDir, { recursive: true })
mkdirSync(tmpDir, { recursive: true })
mkdirSync(ogDir, { recursive: true })

// Retained OpenType features. `tnum` is load-bearing: BUILD.md §1.4 puts
// font-variant-numeric: tabular-nums globally on body, and dropping the feature would
// silently disable it — a price table in proportional figures, which doc 18 calls the
// fastest way to look amateur to a market participant.
const FEATURES = 'kern,liga,clig,calt,ccmp,locl,mark,mkmk,rlig,tnum,lnum,zero'

let total = 0
const rows = []
for (const [name, face] of Object.entries(man.faces)) {
  const src = join(root, face.src)
  if (!existsSync(src)) {
    console.error(`\n  subset-fonts: source missing for ${name}\n    ${face.src}\n  Run pnpm install first.\n`)
    process.exit(1)
  }
  const unicodes = face.sets.map((s) => man.sets[s]).join(' ').split(/\s+/).filter(Boolean).join(',')
  const out = join(outDir, face.out)

  // A variable font must be instanced BEFORE subsetting: pyftsubset keeps the gvar deltas
  // for every retained glyph across the whole designspace, so a two-axis face barely shrinks.
  let input = src
  if (face.instance) {
    input = join(tmpDir, `${name}.ttf`)
    execFileSync('fonttools', ['varLib.instancer', src, ...face.instance, '-o', input],
      { stdio: ['ignore', 'ignore', 'inherit'] })
  }

  execFileSync('pyftsubset', [
    input,
    `--output-file=${out}`,
    '--flavor=woff2',
    `--unicodes=${unicodes}`,
    `--layout-features=${FEATURES}`,
    '--no-hinting',
    '--notdef-outline',
    '--name-IDs=0,1,2,3,4,5,6',
  ], { stdio: ['ignore', 'ignore', 'inherit'] })
  /* satori (which renders the OG cards) cannot read woff2 — "Unsupported OpenType
     signature wOF2". So the two faces the OG template uses are ALSO emitted as TTF, into
     a build-only directory outside public/ so no browser ever downloads them. Same subset,
     same source, so the card and the page cannot drift apart. */
  if (face.og) {
    execFileSync('pyftsubset', [
      input,
      `--output-file=${join(ogDir, face.out.replace(/\.woff2$/, '.ttf'))}`,
      `--unicodes=${unicodes}`,
      `--layout-features=${FEATURES}`,
      '--no-hinting',
      '--notdef-outline',
      '--name-IDs=0,1,2,3,4,5,6',
    ], { stdio: ['ignore', 'ignore', 'inherit'] })
  }

  const before = statSync(src).size
  const after = statSync(out).size
  total += after
  rows.push([face.out, before, after])
}

const kb = (n) => (n / 1024).toFixed(1).padStart(6) + ' KB'
console.log('\n  font subset')
console.log('  ' + '-'.repeat(52))
for (const [f, b, a] of rows) {
  console.log(`  ${f.padEnd(22)} ${kb(b)} -> ${kb(a)}  ${((1 - a / b) * 100).toFixed(0).padStart(3)}% off`)
}
console.log('  ' + '-'.repeat(52))
console.log(`  ${'total shipped'.padEnd(22)} ${' '.repeat(9)}${kb(total)}\n`)
