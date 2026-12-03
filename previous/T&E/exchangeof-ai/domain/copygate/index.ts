/* domain/copygate — the copy gate and number-format gate as a pure, importable function
   pair, shared with CI (integrity.md §3.17). `scripts/copy-gate/lint-copy.ts` is the CLI
   that walks the repo and calls (effectively) the same matching logic over every file;
   this module is what a Server Action or a generated string (a spread `reason`, an
   alert's rendered detail line) can call at runtime, before the string ever reaches a
   response — `assertCleanForUi` is exactly that last-line-of-defense call.

   The deny list, its patterns, and the allowlist are NOT duplicated here — they are
   imported from `scripts/copy-gate/deny.ts` / `allowlist.ts` (P0-owned; read-only import,
   never edited by this package) so the two callers can never drift onto different lists. */
import { DENY, PATTERNS } from '@/scripts/copy-gate/deny'
import { ALLOW, isAllowed } from '@/scripts/copy-gate/allowlist'

export type CopyScope = 'default' | 'index' | 'desk'

export interface Violation {
  /** `DENY[<group>] "<string>"` or `PATTERN <source>`. */
  rule: string
  group: string
  tag?: 'EST'
  /** Character offset of the match inside the text passed in. */
  index: number
  match: string
  /** The corpus citation `deny.ts`/`PATTERNS` carries for this rule. */
  why: string
}

/** A synthetic "file path" per scope, so `scripts/copy-gate/allowlist.ts`'s file-scoped
 *  group-G rows (ADR-19: relaxed only in `messages/*\/index.json` and
 *  `messages/*\/desk.json`) resolve the same way here as they do for the CLI scan — an
 *  `en` path is enough since `ALLOW`'s group-G rows are duplicated per locale and this
 *  synthetic name only needs to satisfy `String.endsWith`. */
const SCOPE_FILE: Record<CopyScope, string> = {
  default: 'domain/copygate/runtime-text.ts',
  index: 'messages/en/index.json',
  desk: 'messages/en/desk.json',
}

/** Letters (any script), digits and `_` are word characters — `yatırımcı` is not
 *  `yatırım`; mirrors `scripts/copy-gate/lint-copy.ts`'s own `WORDY`. */
const WORDY = /[\p{L}\p{N}_]/u

/** DENY + PATTERNS over `text`, word-bounded, ALLOW-checked, with the ADR-19 group-G
 *  relaxation applied when `scope` is `'index'` or `'desk'` — the same rule
 *  `scripts/copy-gate/lint-copy.ts` applies via the file-scoped allowlist rows, expressed
 *  here directly against the scope the caller already knows (an index or desk page
 *  building copy at runtime does not have a `messages/*.json` file path to pass). */
export function checkCopy(text: string, opts: { scope?: CopyScope } = {}): Violation[] {
  const scope = opts.scope ?? 'default'
  const file = SCOPE_FILE[scope]
  const violations: Violation[] = []
  const lower = text.toLowerCase()

  for (const { s, src, group, tag } of DENY) {
    if (group === 'G' && scope !== 'default') continue // ADR-19: relaxed in index/desk scope
    const needle = s.toLowerCase()
    let at = lower.indexOf(needle)
    while (at !== -1) {
      const before = at === 0 ? ' ' : text[at - 1]!
      const after = text[at + s.length] ?? ' '
      const endsInLetter = /\p{L}$/u.test(s)
      const bounded = !WORDY.test(before) && (!WORDY.test(after) || !endsInLetter)
      if (bounded && !isAllowed(file, text, at, s)) {
        violations.push({ rule: `DENY[${group}${tag ? ' ' + tag : ''}] "${s}"`, group, tag, index: at, match: text.slice(at, at + s.length), why: src })
      }
      at = lower.indexOf(needle, at + 1)
    }
  }

  for (const { re, why } of PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
    let m: RegExpExecArray | null
    while ((m = g.exec(text))) {
      if (isAllowed(file, text, m.index, m[0])) continue
      violations.push({ rule: `PATTERN ${re.source}`, group: 'PATTERN', index: m.index, match: m[0], why })
    }
  }

  return violations
}

/** Mirrors `scripts/lint-fmt.ts`'s `EVERYWHERE`/`MONEY` regex sets (not imported directly
 *  — that script also pulls in `node:fs` and a directory walker it has no use for here).
 *  Any drift between the two is a single-file, side-by-side diff to catch. */
const NUMBER_FORMAT_PATTERNS: { re: RegExp; why: string }[] = [
  { re: /\.toFixed\(/g, why: 'float rounding — use fmt-v0 num()/money() (Decimal, ROUND_HALF_EVEN)' },
  { re: /\.toLocale(?:String|DateString|TimeString)\(/g, why: 'reads the ambient locale — the build machine is Turkish and the buyer is not (PRD §2.11.3)' },
  { re: /\bIntl\.(?:NumberFormat|DateTimeFormat|RelativeTimeFormat|PluralRules|ListFormat)\(/g, why: 'locale formatting outside lib/fmt — numbers and dates come pre-formatted from fmt-v0' },
  { re: /\bnew\s+Intl\./g, why: 'locale formatting outside lib/fmt' },
  { re: /\bparseFloat\(/g, why: 'floats money — Drizzle numeric is a string; wrap it in Decimal (domain/decimal)' },
  { re: /(?<![\w.])Number\(/g, why: 'floats money on a money path — use dec() from domain/decimal' },
]

/** Scans a snippet of source text for the number-format-gate patterns. Returns every
 *  match; the caller decides what "source" means (a file's contents, a generated code
 *  string) — this function does no file I/O of its own. */
export function checkNumberFormatSource(source: string): Violation[] {
  const violations: Violation[] = []
  for (const { re, why } of NUMBER_FORMAT_PATTERNS) {
    const g = new RegExp(re.source, re.flags)
    let m: RegExpExecArray | null
    while ((m = g.exec(source))) {
      violations.push({ rule: m[0], group: 'NUMBER_FORMAT', index: m.index, match: m[0], why })
      if (!g.global) break
    }
  }
  return violations
}

/** For a runtime-generated string that is about to be shown to a user (a spread engine's
 *  `reason`, an alert's rendered detail line) — throws rather than returning violations,
 *  because there is no reviewer downstream of this call the way there is for a file the
 *  CI gate scans before merge. */
export function assertCleanForUi(text: string): void {
  const violations = checkCopy(text, { scope: 'default' })
  if (violations.length > 0) {
    throw new Error(
      `domain/copygate: refused to render text with ${violations.length} copy-gate violation(s): ${violations.map((v) => v.rule).join('; ')}`,
    )
  }
}

export { ALLOW, DENY, PATTERNS }
export const VERSION = 'copygate-v0'
