#!/usr/bin/env tsx
/* The copy lint. Runs in prebuild and CI. Non-zero exit fails the build.

   THE PART THAT BREAKS IF IMPLEMENTED NAIVELY, and BUILD.md §11 says so itself:

   The bare-digit rule ("any digit in JSX text not inside <Figure>") is the rule that
   actually holds the line — the denylist catches yesterday's mistakes, this one catches
   tomorrow's. But §11 expresses it as a regex over source text:

       />\s*[^<]*?\$?\d[\d,.]*\s*[^<]*?</

   That fires on the 01/02/03 section markers, the four numbered hero rows, "1 February
   2027", every note date, and the whole /method observations table. A rule that cries wolf
   gets disabled at 1 a.m. — which is precisely the failure §11 exists to prevent.

   So the digits rule is an AST walk instead. Parse .tsx with the TypeScript compiler API,
   visit JSXText nodes only, and skip any node inside a <Figure> or <time> subtree —
   structural exemption, not per-node allowlisting. Everything genuinely exceptional is
   allowlisted at the node with a {/* lint-copy-allow: reason *​/} comment, never by
   loosening the rule.

   SCOPE. §1.2 says "never, on any surface, including alt text, meta descriptions, commit
   messages and OG images". §11's scope stops at app/components/content, which leaves
   public/.well-known/security.txt unscanned — where {{CONTACT_EMAIL}} lives. Widened. */
import ts from 'typescript'
import { readdirSync, statSync, readFileSync } from 'node:fs'
import { join, relative, extname } from 'node:path'
import { DENY, PATTERNS } from './deny'
import { ALLOW, isAllowed } from './allowlist'

const root = process.cwd()
const ROOTS = ['app', 'components', 'lib', 'content', 'data', 'public']
const FILES = ['next.config.ts']
const SKIP_DIRS = new Set(['node_modules', '.next', 'out', 'evidence'])
const TEXTY = new Set(['.tsx', '.ts', '.mdx', '.md', '.json', '.txt', '.js', '.html'])

type Finding = { file: string; line: number; col: number; rule: string; text: string; why: string }
const findings: Finding[] = []

function files(dir: string, acc: string[] = []): string[] {
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return acc
  }
  for (const e of entries) {
    if (SKIP_DIRS.has(e) || e.startsWith('.')) continue
    const p = join(dir, e)
    if (statSync(p).isDirectory()) files(p, acc)
    else if (TEXTY.has(extname(p))) acc.push(p)
  }
  return acc
}

const lineOf = (src: string, pos: number) => {
  const upto = src.slice(0, pos)
  const line = upto.split('\n').length
  return { line, col: pos - upto.lastIndexOf('\n') }
}

/* Blanks comment bodies in TS/TSX before the string scan, preserving offsets.

   Comments are not a surface — they are stripped from the build and no reader ever sees
   them. Scanning them fires on every line that EXPLAINS why a word is banned, which is
   exactly the exclusion BUILD.md §11 already grants to scripts/ ("the rule file
   necessarily contains the strings it bans"). A linter that flags its own rationale is a
   linter someone switches off, and §11 is explicit that this is the failure to avoid.

   The placeholder tokens are the exception and are still matched everywhere, including in
   comments: {{FOUNDER_2}} must fail the build wherever it survives. */
const PLACEHOLDERS = /\{\{[A-Z_0-9]+\}\}/
function blankComments(src: string, file: string): string {
  if (!/\.tsx?$/.test(file)) return src
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.JSX, src)
  const out = src.split('')
  let token = scanner.scan()
  while (token !== ts.SyntaxKind.EndOfFileToken) {
    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      const start = scanner.getTokenStart()
      const end = scanner.getTokenEnd()
      const body = src.slice(start, end)
      if (!PLACEHOLDERS.test(body)) {
        for (let i = start; i < end; i++) if (out[i] !== '\n') out[i] = ' '
      }
    }
    token = scanner.scan()
  }
  return out.join('')
}

/* ---- 1 · denylist + patterns, over every texty file --------------------- */
function scanText(file: string, raw: string) {
  const rel = relative(root, file)
  const src = blankComments(raw, file)
  const lower = src.toLowerCase()

  for (const { s, src: why } of DENY) {
    const needle = s.toLowerCase()
    let at = lower.indexOf(needle)
    while (at !== -1) {
      // Word-boundary matching on prose. Substring matching turns `returns` into a hit on
      // `it returns a Decimal` and `roi` into a hit on `Detroit`.
      const before = at === 0 ? ' ' : src[at - 1]
      const after = src[at + s.length] ?? ' '
      const isWordy = /[A-Za-z]/
      const bounded =
        !isWordy.test(before) && (!isWordy.test(after) || !/[a-z]$/i.test(s))
      if (bounded && !isAllowed(rel, src, at, s)) {
        const { line, col } = lineOf(src, at)
        findings.push({
          file: rel,
          line,
          col,
          rule: `DENY "${s}"`,
          text: src.slice(Math.max(0, at - 40), at + s.length + 40).replace(/\s+/g, ' ').trim(),
          why,
        })
      }
      at = lower.indexOf(needle, at + 1)
    }
  }

  for (const { re, why } of PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
    let m: RegExpExecArray | null
    while ((m = g.exec(src))) {
      if (isAllowed(rel, src, m.index, m[0])) continue
      const { line, col } = lineOf(src, m.index)
      findings.push({
        file: rel,
        line,
        col,
        rule: `PATTERN ${re}`,
        text: src.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ').trim(),
        why,
      })
    }
  }
}

/* ---- 2 · the bare-digit rule, AST-only ---------------------------------- */
/* Structurally exempt from the bare-digit rule.
   <Figure> because that IS the contract. <time> because a date is not a measurement.
   <Cite> because a statute, a standard or a SKU is an address, not an observation.
   The plot and table components because every number they render is computed from the
   capture file rather than typed. */
const EXEMPT_ELEMENTS = new Set([
  'Figure',
  'time',
  'Cite',
  // Both render observations computed from the capture by data/schema.ts helpers, never
  // typed. Same ground the dispersion plot stood on before it was replaced by the table.
  'MarketTable',
  'StatStrip',
  // The hero tape renders the same observations the plot does, computed from the capture
  // by the same helpers. Same ground as DispersionPlot: nothing here is typed.
  'Hero',
])

function elementName(node: ts.Node): string | null {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText()
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText()
  return null
}

function scanJsxDigits(file: string, src: string) {
  const rel = relative(root, file)
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

  const visit = (node: ts.Node, exempt: boolean) => {
    const name = elementName(node)
    const nowExempt = exempt || (name !== null && EXEMPT_ELEMENTS.has(name))

    if (!nowExempt && ts.isJsxText(node)) {
      const text = node.getText()
      const m = /\d/.exec(text)
      if (m && text.trim() && !isAllowed(rel, src, node.getStart(), text.trim())) {
        const { line, col } = lineOf(src, node.getStart() + m.index)
        findings.push({
          file: rel,
          line,
          col,
          rule: 'BARE DIGIT in JSX text',
          text: text.replace(/\s+/g, ' ').trim().slice(0, 90),
          why: 'every number reaches the DOM through <Figure>, or is allowlisted at the node with a reason (BUILD.md §1, rule 1)',
        })
      }
    }
    node.forEachChild((c) => visit(c, nowExempt))
  }
  visit(sf, false)
}

/* ---- run ---------------------------------------------------------------- */
const targets = [
  ...ROOTS.flatMap((r) => files(join(root, r))),
  ...FILES.map((f) => join(root, f)),
]

for (const f of targets) {
  const src = readFileSync(f, 'utf8')
  scanText(f, src)
  if (f.endsWith('.tsx')) scanJsxDigits(f, src)
}

if (findings.length) {
  console.error(`\n  lint:copy — ${findings.length} violation${findings.length > 1 ? 's' : ''}\n`)
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line}:${f.col}`)
    console.error(`    ${f.rule}`)
    console.error(`    … ${f.text}`)
    console.error(`    why: ${f.why}\n`)
  }
  console.error(
    '  These are legal constraints, not style preferences. Do not loosen a rule to pass;\n' +
      '  either change the copy, or add an entry to scripts/allowlist.ts WITH the corpus line\n' +
      '  that authorises it.\n',
  )
  process.exit(1)
}

console.log(`  lint:copy: clean — ${targets.length} files, ${DENY.length} strings, ${PATTERNS.length} patterns, ${ALLOW.length} annotated allowlists`)
