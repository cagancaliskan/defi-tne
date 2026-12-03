#!/usr/bin/env tsx
/* The number-format gate. Invariant 9 / 17: every figure is formatted by fmt-v0 and
   nowhere else. ESLint bans `new Date()`, `Date.now()`, `toLocaleString` and `Intl.*`
   by AST; this script is the belt to that brace — a plain text scan that also catches
   `.toFixed(` (float rounding), and, on the money paths, `parseFloat(` and `Number(`
   (a stray Number() on a Drizzle numeric string silently floats money), plus a hard-coded
   dollar figure in a string in the rendering code.

   Scope: app/ components/ lib/ domain/ adapters/ db/ — everything except lib/fmt/**
   (which is the one place these calls are legitimate). Plus, since 22 Sep 2026, a
   `setInterval(` fence in app/ and components/{app,charts} (LIVE below), and since W7 a
   `toISOString(` fence in app/ and components/ (SCREEN_DATES below). */
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { blankComments, lineOf, stringLiterals, walk } from './lib/blank-comments'

const root = process.cwd()
const ROOTS = ['app', 'components', 'lib', 'domain', 'adapters', 'db']
const MONEY_PATHS = ['domain/', 'lib/queries/', 'lib/actions/', 'lib/report/', 'lib/jobs/', 'db/', 'adapters/']
const EXEMPT = ['lib/fmt/']
/* CATALOG CODE IS NOT OUR AUTHORING (19 Sep 2026, CLAUDE.md rule 6, ADR-0006).

   `components/ui/**` is what `shadcn add` and `21st add` write. Since the founder's reskin
   those components are installed UNMODIFIED — markup, classes and their own demo data — and
   a source gate that failed the build over an author's `toFixed` in a demo constant would
   force exactly the editing rule 6 forbids.

   NOTHING IS WEAKENED, because the guarantee moves to a stronger place: `bareDigits()` in
   e2e/fixtures/figures.ts walks the RENDERED DOM of every route in the smoke sweep and
   fails on any number outside the figure family. A catalog component that prints a raw
   number onto a real page still fails, on the page, in both locales. One that prints demo
   numbers only on the dev-only /dev/reference wall does not, and should not.

   Our own code — app/**, lib/**, domain/**, adapters/**, db/** and components/{app,figure,
   charts,auth,...} — is unchanged and still fully scanned. */
const CATALOG = 'components/ui/'

const SKIP_DIRS = new Set(['node_modules', '.next', 'fixtures'])
const EXTS = new Set(['.ts', '.tsx'])

const EVERYWHERE: { re: RegExp; why: string }[] = [
  { re: /\.toFixed\(/g, why: 'float rounding — use fmt-v0 num()/money() (Decimal, ROUND_HALF_EVEN)' },
  { re: /\.toLocale(?:String|DateString|TimeString)\(/g, why: 'reads the ambient locale — the build machine is Turkish and the buyer is not (PRD §2.11.3)' },
  { re: /\bIntl\.(?:NumberFormat|DateTimeFormat|RelativeTimeFormat|PluralRules|ListFormat)\(/g, why: 'locale formatting outside lib/fmt — numbers and dates come pre-formatted from fmt-v0' },
  /* THE TURKISH DOTTED I (20 Sep 2026). `'INDEX'.toLocaleLowerCase()` is `'ındex'` under
     LC_ALL=tr_TR.UTF-8 — the second golden run, and every Turkish reader's browser. None of
     these was banned before, so a case-folded search or a sorted result list would have
     passed lint, typecheck and the golden run and been wrong in production. `localeCompare`
     is the same hazard on the sort: with no locale argument it reads the ambient one. Sort
     machine strings with `<`/`>`; case-fold with `toLowerCase()`, which is locale-invariant. */
  { re: /\.toLocale(?:Lower|Upper)Case\(/g, why: 'folds case in the AMBIENT locale — Turkish maps I→ı and i→İ; use toLowerCase()/toUpperCase()' },
  { re: /\.localeCompare\(/g, why: 'sorts in the AMBIENT locale — the build machine is Turkish; compare machine strings with < and >' },
  { re: /\bnew\s+Intl\./g, why: 'locale formatting outside lib/fmt' },
]
const MONEY: { re: RegExp; why: string }[] = [
  { re: /\bparseFloat\(/g, why: 'floats money — Drizzle numeric is a string; wrap it in Decimal (domain/decimal)' },
  { re: /(?<![\w.])Number\(/g, why: 'floats money on a money path — use dec() from domain/decimal' },
]
const RENDER_DOLLAR = /\$\d[\d,]*(?:\.\d+)?/g
/* NOTHING IS LIVE (22 Sep 2026, plan §0.2 fact 11 and §3.5). There is no SSE, no socket and no
   polling in this product: freshness is `router.refresh()` and the business clock is
   lib/clock.ts. A value that ticks on a timer in the rendering code is an observation the
   server never made — a fabricated one (rule 4) — and it is how a catalog "market tape"
   would smuggle a moving price onto a page that has no price series. Fenced in the
   rendering roots, where a reader would see it tick. */
const LIVE_ROOTS = ['app/', 'components/app/', 'components/charts/']
const LIVE: { re: RegExp; why: string }[] = [
  { re: /\bsetInterval\(/g, why: 'nothing is live; a ticking value is a fabricated observation — rule 4. Freshness is router.refresh(), time is lib/clock.ts' },
]

/* DATES ONLY THROUGH lib/fmt, ON A SCREEN (W7-L1, 26 Sep 2026; w7-hold-line.md §6.4 item 10).
   `toLocaleDateString` and `toLocaleTimeString` are EVERYWHERE's already. `toISOString()` in the
   rendering code is a date printed in UTC's machine shape instead of the reader's — or a stamp
   read at render time. Screen code gets its dates as `<Stamp>` / fmt-v0 strings from the server. */
const SCREEN_ROOTS = ['app/', 'components/']
const SCREEN_DATES: { re: RegExp; why: string }[] = [
  { re: /\.toISOString\(/g, why: 'a date formatted in the rendering code — dates reach a screen through lib/fmt (<Stamp>, fmt-v0)' },
]

type Finding = { file: string; line: number; col: number; rule: string; text: string; why: string }
const findings: Finding[] = []

const files = ROOTS.flatMap((r) => walk(join(root, r), { skipDirs: SKIP_DIRS, exts: EXTS }))
for (const f of files) {
  const rel = relative(root, f)
  if (EXEMPT.some((e) => rel.startsWith(e))) continue
  if (rel.startsWith(CATALOG)) continue
  const raw = readFileSync(f, 'utf8')
  if (/lint-fmt-allow-file/.test(raw)) continue
  const src = blankComments(rel, raw)
  const run = (rules: { re: RegExp; why: string }[]) => {
    for (const { re, why } of rules) {
      re.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = re.exec(src))) {
        const { line, col } = lineOf(src, m.index)
        const lineText = src.split('\n')[line - 1] ?? ''
        if (/lint-fmt-allow/.test(raw.split('\n')[line - 2] ?? '') || /lint-fmt-allow/.test(raw.split('\n')[line - 1] ?? '')) continue
        findings.push({ file: rel, line, col, rule: m[0], text: lineText.trim().slice(0, 100), why })
      }
    }
  }
  run(EVERYWHERE)
  if (MONEY_PATHS.some((p) => rel.startsWith(p))) run(MONEY)
  if (LIVE_ROOTS.some((p) => rel.startsWith(p))) run(LIVE)
  if (SCREEN_ROOTS.some((p) => rel.startsWith(p))) run(SCREEN_DATES)
  if (rel.startsWith('app/') || rel.startsWith('components/')) {
    for (const lit of stringLiterals(src)) {
      RENDER_DOLLAR.lastIndex = 0
      const m = RENDER_DOLLAR.exec(lit.text)
      if (m) {
        const { line, col } = lineOf(src, lit.start)
        if (/lint-fmt-allow/.test(raw.split('\n')[line - 2] ?? '') || /lint-fmt-allow/.test(raw.split('\n')[line - 1] ?? '')) continue
        findings.push({ file: rel, line, col, rule: `hard-coded money "${m[0]}"`, text: lit.text.slice(0, 100), why: 'a dollar figure typed into rendering code — feed it from data through fmt-v0' })
      }
    }
  }
}

if (findings.length) {
  console.error(`\n  lint:fmt — ${findings.length} violation${findings.length > 1 ? 's' : ''}\n`)
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line}:${f.col}  ${f.rule}`)
    console.error(`    … ${f.text}`)
    console.error(`    why: ${f.why}\n`)
  }
  process.exit(1)
}
console.log(`  lint:fmt: clean — ${files.length} files`)
