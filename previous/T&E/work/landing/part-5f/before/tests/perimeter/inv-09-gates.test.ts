/* Invariant 9 — CLAUDE.md rules 1–9; ADR-06; ADR-19; PRD §2.11.
   SOURCE  the five gates exist as scripts and run in `pnpm check` and in CI; ESLint carries
           the date/locale bans; no file outside lib/clock.ts and lib/fmt/ reads the ambient
           clock or formats with the ambient locale; the golden test runs twice, the second
           time under tr_TR. */
import { existsSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ROOT, code, read, repoFiles } from '../helpers/perimeter'

const TITLE =
  'Inv 9 · Copy gate + number-format gate + no-bare-phase gate + token gate + schema gate in CI; new Date(), Date.now(), toLocaleString, Intl.NumberFormat, next-intl useFormatter/format.number banned outside lib/clock.ts and lib/fmt/; golden test through four surfaces twice (en_US, tr_TR)'


/* THE AUTOMATIC FENCE (debt-register #26, Round 4 · Part 2). `components/ui/**` is outside four
   gates, so a catalog component can ship a formatter or a clock read the gates never see. The
   fence used to name one symbol by hand; it now SWEEPS: every file under components/ui that
   reads the ambient clock or formats with the ambient locale — or imports, inside components/ui,
   a file that does — is HAZARDOUS, and a product file (app, lib, components outside ui, domain,
   adapters) may import a hazardous file only when FENCE_ALLOW names that file AND that importer,
   with the reason it is safe. A new catalog install that brings a formatter is therefore red the
   day a product file imports it, with no one having to remember to add it to a list. */
export const AMBIENT = /\bnew Date\b|\bDate\.(?:now|parse|UTC)\(|\.toLocale\w*\(|\bIntl\.|\buseFormatter\b|\bformat\.(?:number|dateTime|relativeTime)\(|\bperformance\.now\(/

/** hazardous ui file -> the product files allowed to import it, and why that is safe. */
export const FENCE_ALLOW: Readonly<Record<string, { importers: readonly string[]; why: string }>> = {
  'components/ui/audit-log.tsx': {
    importers: ['app/[locale]/(customer)/settings/_sections/security.tsx'],
    why: "the only hazard behind it is audit-log-utils/filters.tsx, a `Date.now()` that makes a filter row's id; the Security log renders with its filter bar off and every stamp arrives pre-formatted by fmt-v0 (figure sweep: e2e/fixtures/figures.ts)",
  },
  'components/ui/area-chart-1.tsx': {
    importers: ['app/[locale]/dev/reference/page.tsx'],
    why: 'the dev-only reference wall (`notFound()` in production); its demo data and axis formatter never reach a customer route',
  },
  'components/ui/advanced-stats.tsx': {
    importers: ['app/[locale]/dev/reference/page.tsx'],
    why: "the dev-only reference wall; it reaches chart.tsx only for `ChartContainer` (never `ChartTooltipContent`, which the symbol fence below keeps out of product code)",
  },
  'components/ui/efferd-dashboard-2.tsx': {
    importers: ['app/[locale]/dev/reference/page.tsx'],
    why: 'the dev-only reference wall (`notFound()` in production); its formater.ts and sidebar year never reach a customer route',
  },
  'components/ui/pixel-flow-field.tsx': {
    importers: ['components/landing/closing-scene.tsx'],
    why: "its four performance.now() reads are the frame clock of a decorative aria-hidden canvas (frame deltas and the re-form's start); no date, no locale, no figure",
  },
}

const UI = 'components/ui/'
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g

/** The repo file a specifier from `from` names, when it is one of ours (alias or relative). */
export function resolveImport(from: string, spec: string, exists: (file: string) => boolean = (f) => existsSync(join(ROOT, f))): string | undefined {
  const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? normalize(join(dirname(from), spec)) : undefined
  if (base === undefined) return undefined
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (/\.(ts|tsx)$/.test(cand) && exists(cand)) return cand
  }
  return undefined
}

/** Every file under components/ui that is hazardous, directly or through another ui file. */
export function hazardousUiFiles(sources: ReadonlyMap<string, string>): Set<string> {
  const edges = new Map<string, string[]>()
  const bad = new Set<string>()
  for (const [file, src] of sources) {
    if (AMBIENT.test(src)) bad.add(file)
    edges.set(file, [...src.matchAll(SPECIFIER)].map((m) => resolveImport(file, m[1]!, (f) => sources.has(f))).filter((r): r is string => r !== undefined && r.startsWith(UI)))
  }
  for (let grew = true; grew; ) {
    grew = false
    for (const [file, deps] of edges) {
      if (!bad.has(file) && deps.some((d) => bad.has(d))) {
        bad.add(file)
        grew = true
      }
    }
  }
  return bad
}

/** The product files that import each hazardous ui file: hazardous file -> importers. */
export function hazardImporters(hazardous: ReadonlySet<string>, product: readonly string[], source: (f: string) => string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const f of product) {
    for (const m of source(f).matchAll(SPECIFIER)) {
      const target = resolveImport(f, m[1]!)
      if (target !== undefined && hazardous.has(target)) out.set(target, [...(out.get(target) ?? []), f])
    }
  }
  return out
}

const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }

describe(TITLE, () => {
  it('the five gates are scripts, and `pnpm check` runs every one of them', () => {
    for (const gate of ['lint:copy', 'lint:fmt', 'lint:enums', 'lint:tokens', 'lint:schema']) {
      expect(pkg.scripts[gate], gate).toBeTruthy()
      expect(pkg.scripts.check, `check runs ${gate}`).toContain(`pnpm ${gate}`)
    }
  })

  it('CI runs the gates', () => {
    const ci = read('.github/workflows/ci.yml')
    for (const gate of ['lint:copy', 'lint:fmt', 'lint:enums', 'lint:tokens', 'lint:schema']) expect(ci, gate).toContain(gate)
  })

  it('ESLint bans the ambient clock and the ambient locale, and exempts only lib/clock.ts and lib/fmt', () => {
    const eslint = read('eslint.config.mjs')
    expect(eslint).toContain("NewExpression[callee.name='Date']")
    expect(eslint).toContain("callee.property.name='now'")
    expect(eslint).toMatch(/toLocale\(String/)
    expect(eslint).toContain("object.name='Intl'")
    expect(eslint).toContain("importNames: ['useFormatter']")
    expect(eslint).toContain("files: ['lib/clock.ts', 'lib/fmt/**/*.ts']")
  })

  it('no application file WE WRITE reads the ambient clock or formats with the ambient locale (comments aside)', () => {
    /* `components/ui/**` is excluded from 19 Sep 2026, and the title says why: it is not an
       application file we write. It is what `shadcn add` and `21st add` put there, installed
       unmodified (CLAUDE.md rule 6, ADR-0006), demo constants included — a `new Date()` in
       somebody's sample data, an `Intl.NumberFormat` in their own formatter.

       NOTHING IS WEAKENED. The guarantee this test exists for is about what reaches a
       reader, and that is checked where it can actually be seen: `bareDigits()` in
       e2e/fixtures/figures.ts reads the RENDERED DOM of every route in the smoke sweep and
       fails on any number outside the figure family, and the same sweep asserts both locales
       render identical figure strings. A catalog component that formats a number onto a real
       page still fails, on the page. One that does it only on the dev-only /dev/reference
       wall does not, and should not. Every file in app/, lib/, domain/, adapters/ and every
       component we author is still scanned here, unchanged. */
    const banned = /\bnew Date\(|\bDate\.now\(|\.toLocale(String|DateString|TimeString)\(|\bIntl\.|\buseFormatter\b|\bformat\.number\(/
    const offenders = repoFiles(['app', 'lib', 'components', 'domain', 'adapters'])
      .filter((f) => f !== 'lib/clock.ts' && !f.startsWith('lib/fmt/') && !f.startsWith('components/ui/'))
      .filter((f) => banned.test(code(f)))
    expect(offenders).toEqual([])
  })

  it('and the exclusion is fenced: the one catalog symbol that formats with the ambient locale is never imported by a product file', () => {
    /* The exclusion above is the kind that rots into a hole, so here is the fence, and it
       caught something the first time it ran.

       `components/ui/chart.tsx` — shadcn's, installed stock — renders a tooltip value with
       `item.value.toLocaleString()`. That is `ChartTooltipContent`, and on a Turkish build
       machine it would print `2.190,5` for an American buyer: PRD §2.11.3, the exact defect
       the ESLint ban exists for. The component is not edited (rule 6) and it is not deleted;
       it is FENCED. `components/charts/area-chart.tsx` uses `ChartContainer` and
       `ChartTooltip` — the container and recharts' own Tooltip, neither of which formats —
       and passes its own formatter built on fmt-v0.

       So: no file outside components/ui may import `ChartTooltipContent`, and every product
       file that imports the chart module must pass a `formatter`. Both are asserted, and
       the second is what stops someone reaching for the default rendering later. */
    const ESCAPES = ['ChartTooltipContent', 'ChartLegendContent'] as const
    const product = repoFiles(['app', 'lib', 'components', 'domain', 'adapters']).filter((f) => !f.startsWith('components/ui/'))

    for (const symbol of ESCAPES) {
      const importers = product.filter((f) => new RegExp(`\\b${symbol}\\b`).test(code(f)))
      expect(importers, `${symbol} formats with the ambient locale — it stays inside components/ui`).toEqual([])
    }

    /* Since Wave 1 (24 Sep 2026, AM-W1-2) no house chart draws through recharts: <AreaChart> is
       the house line in real pixels. The fence stays, for the next file that reaches for the
       module: whoever imports it must pass a formatter. */
    const chartUsers = product.filter((f) => code(f).includes("@/components/ui/chart"))
    for (const f of chartUsers) {
      expect(code(f), `${f}: a chart tooltip must be given a formatter, never the default rendering`).toMatch(/formatter=/)
    }
  })

  it('the fence sweeps: a product file imports a hazardous components/ui file only through FENCE_ALLOW, and a stale row fails', () => {
    const ui = repoFiles(['components/ui'])
    const sources = new Map(ui.map((f) => [f, code(f)] as const))
    const hazardous = hazardousUiFiles(sources)
    // The sweep sees the known hazards (a sweep that finds none proves nothing).
    for (const f of ['components/ui/chart.tsx', 'components/ui/efferd-dashboard-2-utils/formater.ts', 'components/ui/audit-log-utils/filters.tsx', 'components/ui/audit-log.tsx']) {
      expect(hazardous.has(f), `${f} should be swept as hazardous`).toBe(true)
    }

    const product = repoFiles(['app', 'lib', 'components', 'domain', 'adapters']).filter((f) => !f.startsWith(UI))
    const imported = hazardImporters(hazardous, product, code)

    const unfenced: string[] = []
    for (const [file, importers] of imported) {
      for (const importer of importers) {
        if (!FENCE_ALLOW[file]?.importers.includes(importer)) unfenced.push(`${importer} imports ${file}`)
      }
    }
    expect(unfenced, 'a components/ui file reads the ambient clock or locale: add it to FENCE_ALLOW with the reason it is safe, or do not import it').toEqual([])

    for (const [file, row] of Object.entries(FENCE_ALLOW)) {
      expect(row.why.length, `${file}: say why`).toBeGreaterThan(20)
      expect(hazardous.has(file), `${file} is no longer hazardous: delete its FENCE_ALLOW row`).toBe(true)
      for (const importer of row.importers) expect(imported.get(file) ?? [], `${importer} no longer imports ${file}: delete it from FENCE_ALLOW`).toContain(importer)
    }
  })

  it('the fence bites (negative control): clock reads, ambient formatters and a hazard reached through another ui file are all swept', () => {
    for (const bad of ['new Date()', 'Date.now()', 'x.toLocaleString()', 'x.toLocaleDateString("en")', 'new Intl.NumberFormat()', 'useFormatter()', 'format.number(1)', 'performance.now()']) {
      expect(AMBIENT.test(bad), bad).toBe(true)
    }
    for (const ok of ['const d = new Dated()', 'x.format(1)', 'toLocalePath', 'Intlayer']) expect(AMBIENT.test(ok), ok).toBe(false)
    const swept = hazardousUiFiles(
      new Map([
        ['components/ui/inner.tsx', 'export const t = () => Date.now()'],
        ['components/ui/outer.tsx', 'import { t } from "@/components/ui/inner"\nexport const o = t'],
        ['components/ui/clean.tsx', 'export const c = 1'],
      ]),
    )
    expect([...swept].sort()).toEqual(['components/ui/inner.tsx', 'components/ui/outer.tsx'])
  })

  it('the golden test runs twice, the second time under tr_TR', () => {
    expect(pkg.scripts['test:golden']).toMatch(/tsx --test tests\/golden\/golden\.test\.ts.*&& LC_ALL=tr_TR\.UTF-8/)
    expect(read('tests/golden/golden.test.ts')).toMatch(/html|pdf|csv|json/i)
  })
})
