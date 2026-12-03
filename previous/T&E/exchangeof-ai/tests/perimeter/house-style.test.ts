/* THE HOUSE STYLE, AS SCANS (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §6.4, DESIGN-DIRECTION §5
   "Wave 7").

   What the design direction asks of every screen, held in the source so it cannot grow back:

     1. No `font-mono` outside copy-verbatim use (hashes, ids, tickers, codes), `<kbd>` and the
        printed report. `<kbd>` lines and the `density === 'full'` branches of components/figure/*
        are always allowed; everything else is MONO_ALLOW, with the exact count per file: more fails
        as growth, fewer fails as "lower the count".
     2. No `framer-motion` / `motion` import in house code (only catalog files import it).
     3. No glass: `backdrop-blur`, `backdrop-filter` (but the value `none`), `bg-background/NN`,
        `supports-backdrop-filter:` in house code and app/globals.css.
     4. No added letter-spacing (`tracking-wide|wider|widest`, a positive `tracking-[0.…]`) outside
        `<kbd>` lines and TRACKING_ALLOW's counts.
     5. `--state-*` only through `<StateChip>` (components/figure/state-chip.tsx holds STATE_PAINT)
        and app/globals.css.
     6. The identity hue (`--identity-*`, `identityVar(`) only in IDENTITY_ALLOW: a dot, or a
        compared series.
     7. The 12 px floor, widened: `text-[<12px]`, `text-[<0.75rem|em]`, an inline `fontSize` under 12,
        in screen code (the printed report and the catalog aside).
     8. No breadcrumb: no house import of the stock breadcrumb or efferd's `app-breadcrumbs`.
     9. A font size is a ROLE (Round 4 · Part 1, polish §1.1; 11 Oct 2026): screen code writes
        `text-caption|footnote|body|callout|headline|title|display` (app/globals.css `@theme`) and
        never `text-[Npx]`, `text-[Nrem]` or a named size (`text-xs` … `text-9xl`). The printed
        report (components/report/**, app/r/**) and the dev gallery keep their own type, and
        `components/ui/**` is the catalog's. An override of a role's line-height is
        `text-callout/6`, written only in components/landing/** and /method; elsewhere a
        `leading-*` beside a role is not written (scripts/codemods/type-roles.ts has nothing
        to do over screen code), but for `leading-none` (box geometry), the figure row the
        printed report shares (components/figure/figure.tsx) and the auth field's label row
        (`leading-4`, written by the plan). The retired
        `.pnl`/`.dt`/`.kv` shim is pinned here too: no screen class string and no rule in
        app/globals.css names it. scripts/codemods/type-roles.ts did the rewrite, once.

   (`CONTROL_EDGES` stays empty — pinned inside no-coloured-edges.test.ts, where the constant
   lives; dates only through lib/fmt — scripts/lint-fmt.ts.) Comments are blanked before
   scanning; every allowance says why, and a stale one fails. */
import { describe, expect, it } from 'vitest'

import { read, repoFiles } from '../helpers/perimeter'
import { isScreen, keepLeading, transform } from '../../scripts/codemods/type-roles'

/** Source with comments blanked to spaces — lines kept. CSS comments too. */
function code(file: string): string {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])(\/\/.*)$/gm, (_m, a: string, b: string) => (file.endsWith('.css') ? _m : a + ' '.repeat(b.length)))
}

const ALL = repoFiles(['app', 'components', 'lib'], ['.ts', '.tsx'])
/** House code: everything but the catalog, which is installed unmodified (rule 16). */
const HOUSE = ALL.filter((f) => !f.startsWith('components/ui/'))
/** Screen code: house app/** and components/**, without the printed report and the dev pages. */
const SCREEN = HOUSE.filter((f) => (f.startsWith('app/') || f.startsWith('components/')) && !f.startsWith('components/report/') && !f.startsWith('app/r/') && !f.startsWith('app/[locale]/dev/'))
const GLOBALS = 'app/globals.css'

type Hit = { file: string; line: number; text: string }

function hits(files: readonly string[], re: RegExp, skipLine?: (line: string, file: string, i: number, lines: string[]) => boolean): Hit[] {
  const out: Hit[] = []
  for (const file of files) {
    const lines = code(file).split('\n')
    lines.forEach((l, i) => {
      const n = [...l.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))].length
      if (!n || skipLine?.(l, file, i, lines)) return
      for (let k = 0; k < n; k++) out.push({ file, line: i + 1, text: l.trim().slice(0, 100) })
    })
  }
  return out
}

const countBy = (hs: Hit[]) => hs.reduce<Record<string, number>>((a, h) => ({ ...a, [h.file]: (a[h.file] ?? 0) + 1 }), {})

/** An allowance with an exact count: more is growth, fewer is a ceiling to lower. */
function allowFindings(counts: Record<string, number>, allow: readonly { file: string; uses: number }[]): string[] {
  const out: string[] = []
  for (const [file, n] of Object.entries(counts)) {
    const a = allow.find((x) => x.file === file)
    if (!a) out.push(`${file}: ${n} use(s), not allowed`)
    else if (n > a.uses) out.push(`${file}: ${n} uses > ${a.uses} (growth)`)
    else if (n < a.uses) out.push(`${file}: ${n} uses < ${a.uses} — lower the allowance`)
  }
  for (const a of allow) if (!(a.file in counts)) out.push(`${a.file}: no use left — delete the allowance`)
  return out
}

/* ── rule 1: mono ─────────────────────────────────────────────────────────────────────────── */

const kbd = (l: string) => l.includes('<kbd')
/** components/figure/*: the `density === 'full'` branch (the line or the three above it). */
const fullBranch = (_l: string, file: string, i: number, lines: string[]) => file.startsWith('components/figure/') && lines.slice(Math.max(0, i - 3), i + 1).some((x) => /\bfull\b/.test(x))

type Allow = { file: string; uses: number; why: string }

const COPY = 'copy-verbatim: a hash, an id or a code a person copies character by character'
const TICKER = 'a ticker or series code, translate="no" (rule 7 allowed code)'

/** Written from the tree at W7 start (26 Sep 2026): 35 files, 58 uses. Only shrinks. Round 4 · Part 2
 *  (debt 76, 12 Oct 2026): the nine files held as DEBT — the skeletons' dashes, the price, unit and date
 *  inputs, an index textarea, `QualityChip` — lost their `font-mono` (or their whole component:
 *  `BidButton`, QuoteForm's page and ticket layouts), so 26 files, 45 uses remain, and every one is a
 *  copy-verbatim string, a ticker or code, or the methodology document. No `debt` row may come back. */
export const MONO_ALLOW: readonly Allow[] = [
  { file: 'app/[locale]/(customer)/market/_components/seller-table.tsx', uses: 1, why: `${COPY} (a card's last four, \`cell.mono\`)` },
  { file: 'app/[locale]/(customer)/market/_sheets/transfer.tsx', uses: 1, why: `${COPY} (the screening basis, as stored)` },
  { file: 'app/[locale]/(staff)/admin/audit/page.tsx', uses: 2, why: `${COPY} (examiner: the chain's hashes and ids)` },
  { file: 'app/[locale]/(staff)/admin/tools/page.tsx', uses: 1, why: `${COPY} (Test tools, not in production)` },
  { file: 'app/[locale]/(staff)/compliance/_views/records.tsx', uses: 1, why: `${COPY} (examiner record id, translate="no")` },
  { file: 'app/[locale]/(staff)/regulator/page.tsx', uses: 1, why: `${COPY} (examiner code, translate="no")` },
  { file: 'app/[locale]/method/page.tsx', uses: 7, why: 'the methodology document: identifiers, licences and formulas quoted verbatim' },
  { file: 'app/[locale]/series/[id]/page.tsx', uses: 1, why: TICKER },
  { file: 'components/admin/copy-hash.tsx', uses: 1, why: COPY },
  { file: 'components/app/code-block.tsx', uses: 1, why: `${COPY} (a code block)` },
  { file: 'components/charts/technical/compare.tsx', uses: 2, why: TICKER },
  { file: 'components/charts/technical/engine/theme.ts', uses: 1, why: 'the canvas reads the `--font-mono` token for its axis codes (not a class)' },
  { file: 'components/charts/technical/header-row.tsx', uses: 1, why: TICKER },
  { file: 'components/charts/technical/legend.tsx', uses: 6, why: `${TICKER}, and indicator parameters` },
  { file: 'components/charts/technical/panel/data-window.tsx', uses: 4, why: `${TICKER}, and the methodology version` },
  { file: 'components/charts/technical/panel/details.tsx', uses: 1, why: 'the methodology version, a rule-7 code' },
  { file: 'components/charts/technical/panel/tables.tsx', uses: 1, why: TICKER },
  { file: 'components/charts/technical/top-bar.tsx', uses: 2, why: TICKER },
  { file: 'components/charts/technical/words.tsx', uses: 1, why: 'an indicator code inside its sentence' },
  { file: 'components/figure/figure.tsx', uses: 1, why: 'the founder-input badge, drawn only on paper (`full`), golden-pinned' },
  { file: 'components/index/index-table.tsx', uses: 1, why: `${COPY} (an index code cell)` },
  { file: 'components/index/series-name.tsx', uses: 1, why: TICKER },
  { file: 'components/market/sell-flow.tsx', uses: 1, why: `${COPY} (the pasted provider receipt, as pasted)` },
  { file: 'components/register/order-form-drop.tsx', uses: 1, why: `${COPY} (the Order Form's fingerprint)` },
  { file: 'components/transfers/execution-checklist.tsx', uses: 1, why: `${COPY} (translate="no")` },
]

/* ── rule 4: tracking ─────────────────────────────────────────────────────────────────────── */

export const TRACKING_ALLOW: readonly Allow[] = [
  { file: 'components/app/stat-tile.tsx', uses: 1, why: 'efferd-dashboard-2\'s tile title as the author shipped it (rule 16); one strip left, provider Briefing (debt 67)' },
  { file: 'components/figure/figure.tsx', uses: 3, why: 'the printed provenance row, the tag and the founder-input badge: `print:tracking-[…]` only, golden-pinned (quiet-pass UPPER_ALLOW)' },
]

/* ── rule 6: identity ─────────────────────────────────────────────────────────────────────── */

export const IDENTITY_ALLOW: readonly { file: string; why: string }[] = [
  { file: 'components/app/identity.tsx', why: 'the provider identity dot (ADR-0010)' },
  { file: 'components/charts/technical/engine/theme.ts', why: 'a compared series\' line on the Technical canvas' },
]

const STATE_ALLOW = ['components/figure/state-chip.tsx']

/* ── the scanners, as pure functions for the negative controls ─────────────────────────────── */

const MONO = /\bfont-mono\b/
const MOTION = /from\s+['"](framer-motion|motion|motion\/react)['"]/
const GLASS = /backdrop-blur|backdrop-filter(?!\s*:\s*none)|bg-background\/\d+|supports-backdrop-filter:|supports-\[backdrop-filter/
const TRACKING = /\btracking-(wide|wider|widest)\b|\btracking-\[0?\.\d/
const STATE = /--state-/
const IDENTITY = /--identity-|\bidentityVar\(/
const BREADCRUMB = /['"]@\/components\/ui\/breadcrumb['"]|efferd-dashboard-2-utils\/app-breadcrumbs['"]/

/** Rule 7 — text under 12 px on one line. */
export function underTwelve(line: string): string[] {
  const out: string[] = []
  for (const m of line.matchAll(/\btext-\[(\d*\.?\d+)(px|rem|em)\]/g)) {
    const v = Number(m[1])
    if (m[2] === 'px' ? v < 12 : v < 0.75) out.push(m[0])
  }
  for (const m of line.matchAll(/\bfontSize(?::\s*|=\{\s*)(\d+(?:\.\d+)?)\b/g)) if (Number(m[1]) < 12) out.push(m[0])
  return out
}

/** Rule 9 — a pixel or rem size, or a named Tailwind size, on one line. `text-[0.85em]` (relative to
 *  its parent) and `text-[length:inherit]` are not sizes of their own and pass. */
export function sizeUtilities(line: string): string[] {
  return [...line.matchAll(/(?<![\w-])(?:[^\s"'`]*?:)?text-(?:\[\d*\.?\d+(?:px|rem)\]|(?:xs|sm|base|lg|xl|[2-9]xl))(?![\w-])/g)].map((m) => m[0])
}

/** The retired shim's class names, as class tokens (`.dt` as a table class, `.kv`, `.pnl*`). */
export const SHIM = /(?<![\w-])(?:pnl(?:-(?:h|b|b-flush|int))?|kv(?:-[rkv])?|dt)(?![\w-])/
/** A class string that holds one: a `class`/`className` attribute or a `cn(…)` argument. */
export function shimInClass(line: string): boolean {
  return [...line.matchAll(/(?:class(?:Name)?=|cn\(|clsx\()\s*\{?\s*(["'`])((?:\\.|(?!\1).)*)\1/g)].some((m) => SHIM.test(m[2]))
}
/** The same guard without the call-site: EVERY string literal in (comment-blanked) code that holds a shim
 *  class token. A class kept in a constant (`const BOX = 'pnl'`) or a variant map passes `shimInClass`
 *  and is caught here. Returns the 1-based line of each hit. */
export function shimInLiterals(src: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = []
  for (const m of src.matchAll(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g)) {
    if (SHIM.test(m[0].slice(1, -1))) out.push({ line: src.slice(0, m.index).split('\n').length, text: m[0].slice(0, 80) })
  }
  return out
}

describe('the house style (DESIGN-DIRECTION §5, Wave 7)', () => {
  it('1 · font-mono only for copy-verbatim strings, <kbd> and the printed report', () => {
    const counts = countBy(hits(SCREEN, MONO, (l, f, i, ls) => kbd(l) || fullBranch(l, f, i, ls)))
    expect(allowFindings(counts, MONO_ALLOW)).toEqual([])
    for (const a of MONO_ALLOW) expect(a.why.length, a.file).toBeGreaterThan(0)
    // Debt 76 is closed: a counted allowance is a reason, never a postponement.
    for (const a of MONO_ALLOW) expect(a.why, a.file).not.toMatch(/^debt\b/i)
  })

  it('2 · no framer-motion or motion import in house code', () => {
    expect(hits(HOUSE, MOTION).map((h) => `${h.file}:${h.line}`)).toEqual([])
  })

  it('3 · no glass in house code or app/globals.css', () => {
    expect(hits([...HOUSE, GLOBALS], GLASS).map((h) => `${h.file}:${h.line} ${h.text}`)).toEqual([])
  })

  it('4 · no added letter-spacing outside <kbd> and the named allowances', () => {
    expect(allowFindings(countBy(hits(SCREEN, TRACKING, kbd)), TRACKING_ALLOW)).toEqual([])
  })

  it('5 · --state-* only through <StateChip> and app/globals.css', () => {
    expect(hits(HOUSE, STATE).filter((h) => !STATE_ALLOW.includes(h.file)).map((h) => `${h.file}:${h.line}`)).toEqual([])
    for (const f of STATE_ALLOW) expect(hits([f], STATE).length, `${f}: a stale allowance`).toBeGreaterThan(0)
  })

  it('6 · the identity hue only as a dot or a compared series', () => {
    const allowed = new Set(IDENTITY_ALLOW.map((a) => a.file))
    expect(hits(HOUSE, IDENTITY).filter((h) => !allowed.has(h.file)).map((h) => `${h.file}:${h.line}`)).toEqual([])
    for (const a of IDENTITY_ALLOW) expect(hits([a.file], IDENTITY).length, `${a.file}: a stale allowance`).toBeGreaterThan(0)
  })

  it('7 · nothing under 12 px on a screen', () => {
    const out: string[] = []
    for (const f of SCREEN) code(f).split('\n').forEach((l, i) => !kbd(l) && underTwelve(l).forEach((x) => out.push(`${f}:${i + 1} ${x}`)))
    expect(out).toEqual([])
  })

  it('8 · no breadcrumb in house code', () => {
    expect(hits(HOUSE, BREADCRUMB).map((h) => `${h.file}:${h.line}`)).toEqual([])
  })

  it('9 · a font size is a type role: no text-[Npx] and no named size in screen code', () => {
    const out: string[] = []
    for (const f of SCREEN) code(f).split('\n').forEach((l, i) => sizeUtilities(l).forEach((x) => out.push(`${f}:${i + 1} ${x}`)))
    expect(out).toEqual([])
  })

  it('9 · a role carries its own line-height: no leading-* override beside it outside landing and /method (the codemod has nothing to do)', () => {
    const out: string[] = []
    const kept: string[] = []
    for (const f of SCREEN.filter(isScreen)) {
      const src = read(f)
      const r = transform(f, src)
      if (r.out !== src) out.push(`${f}: ${r.replaced} size(s), ${r.leadingDeleted} default leading(s), ${r.leadingMerged} unmerged override(s), ${r.leadingStripped} override(s) — run \`npx tsx scripts/codemods/type-roles.ts --write\``)
      kept.push(...r.kept.map((k) => `${k.file}:${k.line} ${k.text}`))
    }
    expect(out).toEqual([])
    // What survives is only what keepLeading names: leading-none, the print-shared figure row, and
    // the auth field's label row (the plan writes `leading-4` there by name).
    expect(kept.filter((k) => !/\+ (?:[^\s:]*:)?leading-none /.test(k) && !k.startsWith('components/figure/figure.tsx:') && !/^components\/auth\/field\.tsx:\d+ text-footnote \+ leading-4 /.test(k))).toEqual([])
  })

  it('9 · the .pnl / .dt / .kv shim is retired: no screen class string names it and app/globals.css has no rule for it', () => {
    const out: string[] = []
    for (const f of SCREEN) {
      const src = code(f)
      src.split('\n').forEach((l, i) => shimInClass(l) && out.push(`${f}:${i + 1} ${l.trim().slice(0, 80)}`))
      // a retired class held in a constant or a variant map, not only after className= / cn(
      for (const h of shimInLiterals(src)) out.push(`${f}:${h.line} ${h.text}`)
    }
    expect(out).toEqual([])
    expect(code(GLOBALS).match(/\.(?:pnl|kv|dt)(?:-[a-z]+)?\b(?!-)/g) ?? []).toEqual([])
  })

  it('the scanners bite (negative controls)', () => {
    expect(MONO.test('className="font-mono text-[12px]"')).toBe(true)
    expect(allowFindings({ 'a.tsx': 2 }, [{ file: 'a.tsx', uses: 1 }])[0]).toMatch(/growth/)
    expect(allowFindings({ 'a.tsx': 1 }, [{ file: 'a.tsx', uses: 2 }])[0]).toMatch(/lower/)
    expect(allowFindings({}, [{ file: 'a.tsx', uses: 1 }])[0]).toMatch(/delete/)
    expect(MOTION.test("import { motion } from 'framer-motion'")).toBe(true)
    expect(MOTION.test("import { animate } from 'motion/react'")).toBe(true)
    expect(GLASS.test('className="backdrop-blur-sm"')).toBe(true)
    expect(GLASS.test('bg-background/80')).toBe(true)
    expect(GLASS.test('backdrop-filter: none;')).toBe(false)
    expect(TRACKING.test('tracking-wide')).toBe(true)
    expect(TRACKING.test('tracking-[0.1em]')).toBe(true)
    expect(TRACKING.test('tracking-[-0.01em]')).toBe(false)
    expect(TRACKING.test('tracking-tight')).toBe(false)
    expect(STATE.test('bg-(--state-done)')).toBe(true)
    expect(IDENTITY.test('style={{ color: identityVar(p) }}')).toBe(true)
    expect(underTwelve('text-[11px] text-[0.7rem] fontSize: 10 fontSize={9}')).toHaveLength(4)
    expect(underTwelve('text-[12px] text-[0.75rem] fontSize: 12')).toHaveLength(0)
    expect(BREADCRUMB.test("import { Breadcrumb } from '@/components/ui/breadcrumb'")).toBe(true)
    // rule 9: a pixel size, a rem size or a named size is caught, with its variants; a role and `/6` are not
    expect(sizeUtilities('className="text-[13px] md:text-[14px] text-xs"')).toEqual(['text-[13px]', 'md:text-[14px]', 'text-xs'])
    expect(sizeUtilities('text-sm text-base text-lg text-xl text-2xl text-9xl text-[0.8rem] text-[14.5px]')).toHaveLength(8)
    expect(sizeUtilities('[&_p]:text-[13px] before:text-[15px] print:text-[10px]')).toHaveLength(3)
    expect(sizeUtilities('text-caption text-footnote text-body text-callout text-headline text-title text-display text-callout/6 text-caption/[1.6]')).toEqual([])
    expect(sizeUtilities('text-[0.85em] text-[length:inherit] text-[inherit] text-muted-foreground text-foreground text-base-x max-sm:flex')).toEqual([])
    expect(shimInClass('<div className="pnl mb-3">')).toBe(true)
    expect(shimInClass("<dl className={cn('kv', x)}>")).toBe(true)
    expect(shimInClass('<td className="dt-cell">')).toBe(false)
    expect(shimInClass('<table className="w-full dt">')).toBe(true)
    expect(shimInClass('<div className="kv-r">')).toBe(true)
    expect(shimInClass('<div className="flex pnl-h">')).toBe(true)
    expect(shimInClass('<div className="panel kvp">')).toBe(false)
    // rule 9: the shim held in a constant or a map passes the call-site scan, not the literal scan
    expect(shimInClass("const BOX = 'pnl'")).toBe(false)
    expect(shimInLiterals("const BOX = 'pnl'\nreturn <div className={BOX} />")).toEqual([{ line: 1, text: "'pnl'" }])
    expect(shimInLiterals('const V = { a: "flex kv-r", b: `p-2 ${x} dt` }')).toHaveLength(2)
    expect(shimInLiterals("const ok = 'dt-cell panel kvp' + \"data-table\"")).toEqual([])
    // rule 9: an override beside a role is work for the codemod outside landing and /method
    expect(transform('components/app/x.tsx', '<p className="text-body leading-[21px]">').leadingStripped).toBe(1)
    expect(transform('components/app/x.tsx', '<p className="text-footnote leading-none">').out).toBe('<p className="text-footnote leading-none">')
    expect(transform('components/landing/x.tsx', '<p className="text-callout leading-6">').out).toBe('<p className="text-callout/6">')
    expect(keepLeading('components/figure/figure.tsx', '[1.6]')).toBe(true)
    expect(keepLeading('components/app/x.tsx', '5')).toBe(false)
    expect(keepLeading('components/auth/field.tsx', '4')).toBe(true)
    expect(keepLeading('components/auth/field.tsx', 'snug')).toBe(false)
  })
})
