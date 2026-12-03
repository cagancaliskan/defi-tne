#!/usr/bin/env tsx
/* The density gate. CLAUDE.md rule 1, "Density" (19 Sep 2026): `density="quiet"` is the
   default, and `density="full"` is allowed ONCE PER DETAIL PAGE — on the one figure that
   page is about.

   WHY THE RULE EXISTS. Provenance is required data and, since 19 Sep, no longer required
   ink. Every number used to carry up to eleven facts underneath it at one weight, so there
   was no such thing as a plain number anywhere in the product; the facts moved into
   <Provenance>, a popover, and nothing was dropped. `density="full"` is the deliberate
   exception — the escape hatch that draws the row inline again. An escape hatch that can be
   taken twice on a page is not an exception, it is the old default coming back one figure
   at a time, and it comes back silently: each call site looks locally reasonable, and only
   the assembled page shows the wall of grey facts returning. Nothing else can catch that —
   TypeScript sees a legal prop and the copy gate sees a formatted number. So this counts.

   What it does NOT do: it never argues that a page should have zero full figures. A detail
   page is entitled to exactly one, and which one is a judgement no linter can make.

   Scope: app/**.tsx, the pages. The report and the PDF are exempt by ALLOW below — paper
   cannot be hovered, so `density="full"` is unconditional there and
   `components/report/**` (which is outside this scan's root) is where that lives. */
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'

import { blankComments, lineOf, walk } from './lib/blank-comments'

const root = process.cwd()
const ROOTS = ['app']
const SKIP_DIRS = new Set(['node_modules', '.next', 'fixtures'])
const EXTS = new Set(['.tsx'])

/* Deliberate exemptions, in the spirit of scripts/copy-gate/allowlist.ts: a written row
   carrying the reason it is not a violation, never a silent skip. (The shape differs — that
   file matches a path SUFFIX plus the exempt phrase, because it exempts a string; a whole
   route subtree is a path PREFIX.) The rule for adding one is the same: it is for a surface
   where more than one full figure is CORRECT, never for "the linter is annoying". If you
   cannot name the reason, make the page quiet instead. */
type Allow = {
  /** Path prefix, relative to the repository root. */
  path: string
  /** Why unlimited `density="full"` is right here. */
  why: string
}

const ALLOW: Allow[] = [
  {
    path: 'app/r/',
    why: 'The report route (`/r/[id]`) renders components/report/document.tsx, which prints EVERY figure at density="full" — CLAUDE.md rule 1 exempts the report and the PDF by name. A printed page cannot be hovered: a popover that printed closed would take n, completeness and the methodology version off a document a regulator reads, which is the opposite of the point. components/report/** is outside this scan’s root for the same reason.',
  },
]

function exempt(rel: string): boolean {
  return ALLOW.some((a) => rel.startsWith(a.path))
}

type Finding = { file: string; line: number; col: number; rule: string; text: string }
const findings: Finding[] = []

/** `density="full"` or `density={'full'}` — the two spellings that reach the DOM as full. */
function isFullDensity(attr: ts.JsxAttribute): boolean {
  const init = attr.initializer
  if (!init) return false
  if (ts.isStringLiteral(init)) return init.text === 'full'
  if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)) return init.expression.text === 'full'
  return false
}

function attributesOf(node: ts.Node): ts.JsxAttributes | null {
  if (ts.isJsxElement(node)) return node.openingElement.attributes
  if (ts.isJsxSelfClosingElement(node)) return node.attributes
  return null
}

function tagOf(node: ts.Node): string | null {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText()
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText()
  return null
}

/* Comments are blanked before the parse, offsets preserved. The AST would ignore them
   anyway; blanking says so out loud, so the worked `density="full"` example in a file
   header can never be counted as a call site. */
function scanFile(rel: string, raw: string): void {
  const src = blankComments(rel, raw)
  const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const lines = src.split('\n')
  const hits: { line: number; col: number; text: string }[] = []

  const visit = (node: ts.Node): void => {
    /* <Figure> only. `density` is an overloaded prop name in this repo — DataTable,
       DeskTable, IndexTable and the register table all take 'compact' | 'default' |
       'relaxed', and <StateChip density="full"> is the report's `code · gloss` chip, which
       rule 10 governs, not rule 1. Matching on the tag is what keeps those out. */
    if (tagOf(node) === 'Figure') {
      const attrs = attributesOf(node)
      const hit = attrs?.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === 'density' && isFullDensity(p))
      if (hit) {
        const { line, col } = lineOf(src, hit.getStart(sf))
        hits.push({ line, col, text: (lines[line - 1] ?? '').trim().slice(0, 100) })
      }
    }
    node.forEachChild(visit)
  }
  visit(sf)

  if (hits.length < 2) return
  /* The first one is the figure the page is about; everything after it is the finding. */
  const [first, ...rest] = hits
  for (const h of rest) {
    findings.push({
      file: rel,
      line: h.line,
      col: h.col,
      rule: `second <Figure density="full"> on this page (first at line ${first.line}) — CLAUDE.md rule 1: full is allowed once per detail page; the rest are density="quiet"`,
      text: h.text,
    })
  }
}

const files = ROOTS.flatMap((r) => walk(join(root, r), { skipDirs: SKIP_DIRS, exts: EXTS }))
for (const f of files) {
  const rel = relative(root, f)
  if (exempt(rel)) continue
  scanFile(rel, readFileSync(f, 'utf8'))
}

if (findings.length) {
  console.error(`\n  lint:density — ${findings.length} violation${findings.length > 1 ? 's' : ''}\n`)
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line}:${f.col}  ${f.rule}`)
    console.error(`    … ${f.text}\n`)
  }
  console.error(
    '  Provenance is required data, not required ink. Pick the one figure the page is about,\n' +
      '  leave it density="full", and let the others carry their provenance in the popover —\n' +
      '  nothing is lost, the facts are in the accessibility tree either way.\n',
  )
  process.exit(1)
}
console.log(`  lint:density: clean — ${files.length} files`)
