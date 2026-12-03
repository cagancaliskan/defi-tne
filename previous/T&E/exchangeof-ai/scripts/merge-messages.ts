#!/usr/bin/env tsx
/* Merge `messages/<locale>/<area>.json` into `.generated/messages/<locale>.json`.

   One file per package, one namespace per file (`common.json` → the `common` namespace),
   so ten parallel packages never edit one shared JSON. The merge FAILS when the Turkish
   tree is missing a key the English tree has, or carries a key English does not: an
   untranslated string is a build error, not a fallback (plan "i18n"). Runs before dev,
   build and typecheck; `.generated/` is gitignored.

   `--dev` (used only by `pnpm dev`, never by build/typecheck/CI): the same problems are
   printed as warnings and a missing key is filled from English so the live preview keeps
   rendering while packages write one locale before the other. Strict mode is unchanged. */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, basename } from 'node:path'

const root = process.cwd()
const DEV = process.argv.includes('--dev')
const LOCALES = ['en', 'tr'] as const
const SRC = join(root, 'messages')
const OUT = join(root, '.generated', 'messages')

type Tree = { [k: string]: string | Tree }

function load(locale: string): Tree {
  const dir = join(SRC, locale)
  if (!existsSync(dir)) throw new Error(`merge-messages: missing directory ${dir}`)
  const tree: Tree = {}
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const ns = basename(f, '.json')
    if (ns in tree) throw new Error(`merge-messages: duplicate namespace ${ns} in ${locale}`)
    const parsed = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Tree
    tree[ns] = parsed
  }
  return tree
}

function keys(t: Tree, prefix = ''): string[] {
  const out: string[] = []
  for (const [k, v] of Object.entries(t)) {
    const p = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out.push(p)
    else out.push(...keys(v, p))
  }
  return out
}

/** ICU placeholders `{name}` must agree between locales, or a `{value}` fed from fmt-v0
 *  in English silently renders nothing in Turkish. */
function placeholders(s: string): string[] {
  return Array.from(s.matchAll(/\{\s*([A-Za-z0-9_]+)\s*\}/g), (m) => m[1]).sort()
}

function leaf(t: Tree, path: string): string {
  let cur: string | Tree = t
  for (const part of path.split('.')) cur = (cur as Tree)[part]
  return cur as string
}

const trees = Object.fromEntries(LOCALES.map((l) => [l, load(l)])) as Record<(typeof LOCALES)[number], Tree>
const base = new Set(keys(trees.en))
const problems: string[] = []

for (const l of LOCALES) {
  if (l === 'en') continue
  const have = new Set(keys(trees[l]))
  for (const k of base) if (!have.has(k)) problems.push(`${l}: missing key ${k}`)
  for (const k of have) if (!base.has(k)) problems.push(`${l}: extra key ${k} (not in en)`)
  for (const k of base) {
    if (!have.has(k)) continue
    const a = placeholders(leaf(trees.en, k)).join(',')
    const b = placeholders(leaf(trees[l], k)).join(',')
    if (a !== b) problems.push(`${l}: placeholders differ at ${k} — en {${a}} vs ${l} {${b}}`)
  }
}

/** Fill keys missing from `target` with the English value (dev preview only). */
function fillFrom(src: Tree, target: Tree): Tree {
  const out: Tree = { ...target }
  for (const [k, v] of Object.entries(src)) {
    if (!(k in out)) out[k] = v
    else if (typeof v !== 'string' && typeof out[k] !== 'string') out[k] = fillFrom(v, out[k] as Tree)
  }
  return out
}

if (problems.length && DEV) {
  console.warn(`\n  merge-messages --dev — ${problems.length} problem${problems.length > 1 ? 's' : ''} (warnings; strict mode fails on these)`)
  for (const p of problems.slice(0, 8)) console.warn(`  ${p}`)
  if (problems.length > 8) console.warn(`  … and ${problems.length - 8} more`)
  for (const l of LOCALES) if (l !== 'en') trees[l] = fillFrom(trees.en, trees[l])
} else if (problems.length) {
  console.error(`\n  merge-messages — ${problems.length} problem${problems.length > 1 ? 's' : ''}\n`)
  for (const p of problems) console.error(`  ${p}`)
  console.error('\n  Every key must exist in every locale with the same {placeholders}. Translate, do not fall back.\n')
  process.exit(1)
}

mkdirSync(OUT, { recursive: true })
for (const l of LOCALES) {
  writeFileSync(join(OUT, `${l}.json`), JSON.stringify(trees[l], null, 2) + '\n')
}
console.log(`  merge-messages: ${LOCALES.join(', ')} — ${base.size} keys, ${Object.keys(trees.en).length} namespaces → .generated/messages/`)
