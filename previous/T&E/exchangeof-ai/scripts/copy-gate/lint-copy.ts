#!/usr/bin/env tsx
/* The copy lint. Inherited from İşler/TnE/website/scripts/lint-copy.ts; extended with a
   JSON/ICU mode for messages/** (ADR-19). Runs in prebuild and CI. Non-zero exit fails.

   Three rules over three surfaces:
   1. DENY strings and PATTERNS over every texty file (word-bounded, comments blanked).
   2. Bare digits in JSX text, AST-walked: any digit in JSXText not inside an exempt
      element (Figure, FigureCell, Money, Rate, Stamp, StateChip, time, Cite, code…).
      Every number reaches the DOM through <Figure> or is allowlisted at the node.
   3. JSON mode for messages/**: literal digits outside `{…}` placeholders are rejected;
      the deny list and patterns apply to every string value in BOTH locales; ICU
      `{x, number|date|time|plural}` is rejected because next-intl would locale-format it.

   `--require-tr-denylist` (CI job `tr-denylist`) fails while the TR legal denylist is the
   founder's [EST] seed rather than counsel's list. */
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { DENY, PATTERNS, ICU_BANNED, TR_DENYLIST_STATUS, TR_DENYLIST_PENDING_MARKER } from './deny'
import { ALLOW, isAllowed } from './allowlist'
import { blankComments, lineOf, walk } from '../lib/blank-comments'

const root = process.cwd()
const ROOTS = ['app', 'components', 'lib', 'domain', 'adapters', 'content', 'i18n', 'messages', 'public']
const FILES = ['next.config.ts', 'proxy.ts']
const SKIP_DIRS = new Set(['node_modules', '.next', 'out', 'fixtures', 'fonts'])
const TEXTY = new Set(['.tsx', '.ts', '.mdx', '.md', '.json', '.txt', '.js', '.mjs', '.html', '.css'])
/* CATALOG CODE IS NOT OUR COPY (19 Sep 2026, CLAUDE.md rule 6, ADR-0006). `components/ui/**`
   is installed unmodified from shadcn and 21st.dev, demo strings and demo numbers included,
   and none of it is copy anyone wrote for this product. The bare-digit rule is enforced
   where it actually matters instead: `bareDigits()` in e2e/fixtures/figures.ts reads the
   RENDERED DOM of every route in the smoke sweep, in both locales, and fails on a number
   outside the figure family — so a catalog component that puts a raw number on a real page
   still fails, and one that only does it on the dev-only /dev/reference wall does not.
   Every string WE write still goes through messages/**, and every file we author is still
   scanned. The deny list (groups A–K) is unaffected: it runs over messages/** and over our
   own source, which is where the legal exposure is. */
const CATALOG = 'components/ui/'

type Finding = { file: string; line: number; col: number; rule: string; text: string; why: string }
const findings: Finding[] = []
const requireTr = process.argv.includes('--require-tr-denylist')

const PLACEHOLDER = /\{\{[A-Z][A-Z_0-9]+\}\}/
/** Letters (any script), digits and `_` are word characters: `yatırımcı` is not
 *  `yatırım`, `provision_relevant_usd` is not `provision`. */
const WORDY = /[\p{L}\p{N}_]/u

function snippet(src: string, at: number, len: number): string {
  return src.slice(Math.max(0, at - 40), at + len + 40).replace(/\s+/g, ' ').trim()
}

/* ---- 1 · denylist + patterns, over every texty file --------------------- */
function scanText(rel: string, raw: string) {
  const src = blankComments(rel, raw, PLACEHOLDER)
  const lower = src.toLowerCase()

  for (const { s, src: why, group, tag } of DENY) {
    const needle = s.toLowerCase()
    let at = lower.indexOf(needle)
    while (at !== -1) {
      const before = at === 0 ? ' ' : src[at - 1]
      const after = src[at + s.length] ?? ' '
      const endsInLetter = /\p{L}$/u.test(s)
      const bounded = !WORDY.test(before) && (!WORDY.test(after) || !endsInLetter)
      if (bounded && !isAllowed(rel, src, at, s)) {
        const { line, col } = lineOf(src, at)
        findings.push({ file: rel, line, col, rule: `DENY[${group}${tag ? ' ' + tag : ''}] "${s}"`, text: snippet(src, at, s.length), why })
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
      findings.push({ file: rel, line, col, rule: `PATTERN ${re}`, text: snippet(src, m.index, m[0].length), why })
    }
  }
}

/* ---- 2 · the bare-digit rule, AST-only ---------------------------------- */
/* The elements a digit is allowed to sit inside, because they are where a number is
   already formatted rather than typed.

   `Provenance` is deliberately NOT here, although the provenance row moved into it on
   19 Sep 2026. The popover never types a digit and cannot: <Figure> builds the facts with
   `provenanceParts()` out of fmt-v0 and hands them over as the `parts` PROP, and a prop is
   not JSX text — this rule never read them, inside <Figure> or inside the panel. So the
   exemption would buy nothing and would cost the one check that still bites here. A row
   typed by hand into the panel, `n = 11 · 87% complete`, is precisely the bare digit rule 1
   exists to catch, and the element named after provenance is the likeliest place someone
   reaches for one now that the row is no longer assembled inline.

   `StateChip` stays, and rule 10's reordering does not touch the reason. It is not a figure
   surface: its digits are enum codes — `ifrs16`, `asc842`, `delist_20bd`,
   `input_cache_write_5m` (domain/enums.ts) — the record's own word, never a measured value.
   Since 19 Sep the code travels in `title`/`data-code` and the gloss is the visible text;
   `density="full"` prints `code · gloss` for the report. Neither spelling is a number. */
const EXEMPT_ELEMENTS = new Set([
  'Figure', 'FigureCell', 'Money', 'Rate', 'Stamp', 'StateChip', 'QualityChip', 'time', 'Cite', 'CodeBlock', 'code', 'kbd',
  'DataTable', 'Corridor', 'ThresholdCard', 'Timeline', 'StateRail', 'Kanban', 'LineChart', 'StackedBars', 'Band',
])

function elementName(node: ts.Node): string | null {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText()
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText()
  return null
}

function scanJsxDigits(rel: string, src: string) {
  const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const visit = (node: ts.Node, exempt: boolean) => {
    const name = elementName(node)
    const nowExempt = exempt || (name !== null && EXEMPT_ELEMENTS.has(name))
    if (!nowExempt && ts.isJsxText(node)) {
      const text = node.getText()
      const m = /\d/.exec(text)
      if (m && text.trim() && !isAllowed(rel, src, node.getStart(), text.trim())) {
        const { line, col } = lineOf(src, node.getStart() + m.index)
        findings.push({
          file: rel, line, col, rule: 'BARE DIGIT in JSX text', text: text.replace(/\s+/g, ' ').trim().slice(0, 90),
          why: 'every number reaches the DOM through <Figure> (or a listed data component), or is allowlisted at the node with a reason (Invariant 17)',
        })
      }
    }
    node.forEachChild((c) => visit(c, nowExempt))
  }
  visit(sf, false)
}

/* ---- 3 · JSON mode for messages/** -------------------------------------- */
type Tree = { [k: string]: string | Tree }

function scanMessages(rel: string, raw: string) {
  let tree: Tree
  try {
    tree = JSON.parse(raw) as Tree
  } catch (e) {
    findings.push({ file: rel, line: 1, col: 1, rule: 'JSON PARSE', text: String(e), why: 'message files must be valid JSON' })
    return
  }
  const visit = (t: Tree, path: string) => {
    for (const [k, v] of Object.entries(t)) {
      const p = path ? `${path}.${k}` : k
      if (typeof v !== 'string') {
        visit(v, p)
        continue
      }
      const at = raw.indexOf(JSON.stringify(v))
      const { line, col } = at === -1 ? { line: 0, col: 0 } : lineOf(raw, at)
      const push = (rule: string, why: string) => findings.push({ file: `${rel} → ${p}`, line, col, rule, text: v.slice(0, 90), why })

      // digits outside {…}
      const stripped = v.replace(/\{[^}]*\}/g, '')
      if (/\d/.test(stripped)) {
        push('LITERAL DIGIT in message', 'numbers enter copy only as {value} placeholders fed from content/facts.ts through fmt-v0 (ADR-19)')
      }
      if (ICU_BANNED.test(v)) {
        push('ICU FORMATTING in message', 'next-intl would locale-format this; pass a pre-formatted string from fmt-v0 instead (ADR-19; Invariant 9)')
      }
      // deny + patterns on the value, with the file-scoped allowlist
      const lower = v.toLowerCase()
      for (const { s, src: why, group, tag } of DENY) {
        const needle = s.toLowerCase()
        let i = lower.indexOf(needle)
        while (i !== -1) {
          const before = i === 0 ? ' ' : v[i - 1]
          const after = v[i + s.length] ?? ' '
          const endsInLetter = /\p{L}$/u.test(s)
          const bounded = !WORDY.test(before) && (!WORDY.test(after) || !endsInLetter)
          if (bounded && !isAllowed(rel, v, i, s)) push(`DENY[${group}${tag ? ' ' + tag : ''}] "${s}"`, why)
          i = lower.indexOf(needle, i + 1)
        }
      }
      for (const { re, why } of PATTERNS) {
        const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
        let m: RegExpExecArray | null
        while ((m = g.exec(v))) if (!isAllowed(rel, v, m.index, m[0])) push(`PATTERN ${re}`, why)
      }
    }
  }
  visit(tree, '')
}

/* ---- run ---------------------------------------------------------------- */
const targets = [
  ...ROOTS.flatMap((r) => walk(join(root, r), { skipDirs: SKIP_DIRS, exts: TEXTY })),
  ...FILES.map((f) => join(root, f)),
]

for (const f of targets) {
  const rel = relative(root, f)
  let src: string
  try {
    src = readFileSync(f, 'utf8')
  } catch {
    continue
  }
  if (rel.startsWith(CATALOG)) continue
  if (rel.startsWith('messages/') && rel.endsWith('.json')) {
    scanMessages(rel, src)
    continue
  }
  scanText(rel, src)
  if (rel.endsWith('.tsx')) scanJsxDigits(rel, src)
}

if (requireTr && TR_DENYLIST_STATUS === 'pending') {
  findings.push({
    file: 'scripts/copy-gate/deny.ts', line: 1, col: 1, rule: `TR DENYLIST ${TR_DENYLIST_PENDING_MARKER.replace(/[{}]/g, '')}`,
    text: 'TR_DENYLIST_STATUS = pending',
    why: 'ADR-19: the Turkish legal denylist is a founder/counsel input; the [EST] seed set ships until it arrives. This check is the reminder.',
  })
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
      '  either change the copy, or add an entry to scripts/copy-gate/allowlist.ts WITH the\n' +
      '  corpus line that authorises it.\n',
  )
  process.exit(1)
}

console.log(
  `  lint:copy: clean — ${targets.length} files, ${DENY.length} strings, ${PATTERNS.length} patterns, ${ALLOW.length} allowlist rows, TR denylist ${TR_DENYLIST_STATUS}`,
)
