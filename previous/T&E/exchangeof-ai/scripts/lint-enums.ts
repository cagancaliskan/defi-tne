#!/usr/bin/env tsx
/* Invariant 13: three enums, never a bare "phase". A provider's position is
   `integration_depth` × `price_mode` × `market_form` (domain/enums.ts); the corpus's
   own "Phase A/B/C" wording is allowed only in that exact qualified form.

   Also: no `float`, `double precision` or `real` column in db/migrations — money and
   rates are numeric(20,6) / numeric(20,10). */
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { blankComments, lineOf, walk } from './lib/blank-comments'

const root = process.cwd()
const ROOTS = ['app', 'components', 'lib', 'domain', 'adapters', 'content', 'db', 'messages', 'i18n']
const SKIP_DIRS = new Set(['node_modules', '.next', 'fixtures'])
const EXTS = new Set(['.ts', '.tsx', '.sql', '.json'])

type Finding = { file: string; line: number; col: number; rule: string; text: string }
const findings: Finding[] = []

const PHASE = /\bphases?\b/giu
const QUALIFIED = /\bphase\s+[abc]\b/i
const FLOAT_TYPES = /\b(float[48]?|double\s+precision|real)\b/gi

const files = ROOTS.flatMap((r) => walk(join(root, r), { skipDirs: SKIP_DIRS, exts: EXTS }))
for (const f of files) {
  const rel = relative(root, f)
  const raw = readFileSync(f, 'utf8')
  const src = blankComments(rel, raw)
  const lines = src.split('\n')

  let m: RegExpExecArray | null
  PHASE.lastIndex = 0
  while ((m = PHASE.exec(src))) {
    const { line, col } = lineOf(src, m.index)
    const text = lines[line - 1] ?? ''
    const window = src.slice(m.index, m.index + 8)
    if (QUALIFIED.test(window)) continue
    if (/lint-enums-allow/.test(raw.split('\n')[line - 2] ?? '') || /lint-enums-allow/.test(raw.split('\n')[line - 1] ?? '')) continue
    findings.push({ file: rel, line, col, rule: `bare "${m[0]}" — use integration_depth / price_mode / market_form`, text: text.trim().slice(0, 100) })
  }

  if (rel.startsWith('db/migrations/') && rel.endsWith('.sql')) {
    FLOAT_TYPES.lastIndex = 0
    while ((m = FLOAT_TYPES.exec(src))) {
      const { line, col } = lineOf(src, m.index)
      findings.push({ file: rel, line, col, rule: `floating-point column type "${m[0]}" — money is numeric(20,6), rates numeric(20,10)`, text: (lines[line - 1] ?? '').trim().slice(0, 100) })
    }
  }
}

if (findings.length) {
  console.error(`\n  lint:enums — ${findings.length} violation${findings.length > 1 ? 's' : ''}\n`)
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line}:${f.col}  ${f.rule}`)
    console.error(`    … ${f.text}\n`)
  }
  process.exit(1)
}
console.log(`  lint:enums: clean — ${files.length} files`)
