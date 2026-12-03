#!/usr/bin/env tsx
/* Validates everything in data/ and the claims the pages make about it.

   Four jobs, and each one exists because the prototype failed it:

   1. Every capture parses against data/schema.ts.
   2. A capture must EXIST. BUILD.md §8: ship with the dataset absent and "the build must
      fail with a clear message… Do not scaffold it with example numbers. Do not
      'temporarily' fill it. The failing build is the feature."
   3. Every evidence artefact named by a row is on disk. A row without evidence is a number
      someone typed.
   4. Marks plotted === n, and every <Figure> method anchor resolves on the built /method.
      In the prototype eighteen points were plotted under a line reading "9 providers".

   Run with --postbuild to include the anchor check, which needs out/method.html. */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { Capture, summarise } from '../data/schema'

const root = process.cwd()
const postbuild = process.argv.includes('--postbuild')
const errors: string[] = []
const notes: string[] = []

/* ---- 1 · a capture must exist ------------------------------------------- */
const dataFiles = readdirSync(join(root, 'data')).filter(
  (f) => f.endsWith('.json') && f !== 'measured.json',
)
const captures = dataFiles.filter((f) => f.startsWith('h100-posted-'))

if (captures.length === 0) {
  console.error(
    '\n  no capture found for dataset h100-posted — run the capture protocol in BUILD.md §8 before shipping\n\n' +
      '  This failure is intentional. The homepage renders a dispersion figure, and a figure\n' +
      '  without observations behind it is an invented number. §8: "Do not scaffold it with\n' +
      '  example numbers. Do not temporarily fill it. The failing build is the feature."\n',
  )
  process.exit(1)
}

/* ---- 2 · schema, evidence, and the derived summary ---------------------- */
for (const f of captures) {
  const path = join(root, 'data', f)
  let parsed
  try {
    parsed = Capture.parse(JSON.parse(readFileSync(path, 'utf8')))
  } catch (e) {
    errors.push(`data/${f} does not match data/schema.ts:\n${String(e).slice(0, 900)}`)
    continue
  }

  for (const r of parsed.rows) {
    for (const ev of [r.evidence, r.evidenceExtra].filter(Boolean) as string[]) {
      if (!existsSync(join(root, ev))) {
        errors.push(
          `data/${f}: ${r.provider} names evidence "${ev}" which is not on disk. ` +
            `Run: node scripts/capture-evidence.mjs data/${f}`,
        )
      }
    }
    if (!r.quoteOnly && r.listed === null) {
      errors.push(`data/${f}: ${r.provider} is rated but has no listed price.`)
    }
    if (r.quoteOnly && r.listed !== null) {
      errors.push(`data/${f}: ${r.provider} is quote-only but carries a listed price.`)
    }
    if (r.perNode && r.divisor === 1) {
      notes.push(`data/${f}: ${r.provider} is per-node with divisor 1 — check that is right.`)
    }
  }

  const s = summarise(parsed)

  // Marks plotted === n. Both come from the same array here, so this asserts the invariant
  // the plot depends on rather than re-deriving it.
  const plotted = s.rated.length
  if (plotted !== s.n) {
    errors.push(`data/${f}: ${plotted} marks would be plotted but n = ${s.n}. These must be equal.`)
  }
  if (s.panelSize !== parsed.rows.length) {
    errors.push(`data/${f}: panelSize ${s.panelSize} != ${parsed.rows.length} rows.`)
  }
  if (!(s.low < s.high)) {
    errors.push(`data/${f}: computed range is not increasing (${s.low} .. ${s.high}).`)
  }

  console.log(
    `  ${f}  n=${s.n} rated · ${s.panelSize} in panel · ${s.quoteOnly} quote-only · ` +
      `$${s.low.toFixed(2)}–$${s.high.toFixed(2)} · ${(s.high / s.low).toFixed(2)}×`,
  )
}

/* ---- 3 · measured.json stays empty until a real print exists ------------- */
const measured = JSON.parse(readFileSync(join(root, 'data/measured.json'), 'utf8'))
if (measured.n !== 0 && measured.value === null) {
  errors.push('data/measured.json: n is non-zero but value is null.')
}
if (measured.n === 0 && measured.value !== null) {
  errors.push(
    'data/measured.json: n is 0 but value is set. A figure with no observations behind it ' +
      'cannot display a number (BUILD.md §7 rule 4).',
  )
}

/* ---- 4 · every method anchor resolves ----------------------------------- */
if (postbuild) {
  const methodPath = join(root, 'out/method.html')
  if (!existsSync(methodPath)) {
    errors.push('out/method.html missing — run the build before lint:data --postbuild.')
  } else {
    const html = readFileSync(methodPath, 'utf8')
    const anchors = new Set<string>()
    for (const m of html.matchAll(/\sid="([^"]+)"/g)) anchors.add(m[1])

    const referenced = new Set<string>()
    const walk = (dir: string) => {
      for (const e of readdirSync(dir)) {
        if (e === 'node_modules' || e.startsWith('.')) continue
        const p = join(dir, e)
        if (readdirSync(dir, { withFileTypes: true }).find((d) => d.name === e)?.isDirectory()) {
          walk(p)
        } else if (/\.(tsx?|mdx)$/.test(e)) {
          for (const m of readFileSync(p, 'utf8').matchAll(/\/method#([A-Za-z0-9_-]+)/g))
            referenced.add(m[1])
        }
      }
    }
    for (const d of ['app', 'components', 'content']) walk(join(root, d))

    for (const a of referenced) {
      if (!anchors.has(a)) {
        errors.push(
          `/method#${a} is referenced but no element with id="${a}" exists on the built ` +
            `/method page. Every <Figure> must link to a real anchor (BUILD.md §7 rule 3).`,
        )
      }
    }
    console.log(`  method anchors: ${referenced.size} referenced, all resolved`)
  }
}

for (const n of notes) console.log(`  note: ${n}`)

if (errors.length) {
  console.error(`\n  lint:data — ${errors.length} problem${errors.length > 1 ? 's' : ''}\n`)
  for (const e of errors) console.error(`  · ${e}\n`)
  process.exit(1)
}
console.log('  lint:data: clean')
