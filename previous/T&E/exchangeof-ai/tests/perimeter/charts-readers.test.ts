/* Charts spec §2.7-3, §7.3 — the chart readers, statically.

   The readers are the only place a chart's rows come from, so what they may NAME is the barrier
   in source form:

     · lib/queries/charts/** opens no staff-shaped or operating-side session: none of
       `asMarketReader`, `withStaff`, `asStaff`, `asOperatingSide`;
     · no `select *`, no matview (`mv_`), and neither `v_public_headline` nor
       `published_series_point` — the published days are read through `v_series_history` (0706,
       0707), whose rows the database filters by licence and by verified customer — and never
       `v_licensed_history` (0707), the history API's door, the licence alone;
     · the history API's readers (lib/queries/index/public.ts `history` and `pointOn`) read
       `v_licensed_history`, so a verified customer's screen access never opens the machine feed
       (Q-F7) — `pointOn`'s `latestIn` (the free headline's day) excepted; and nothing under
       app/api imports a chart reader or lib/charts/for.ts;
     · `chartableSeriesIn` selects the code alone: codes in, codes out, never a value;
     · index.ts names nothing on the market side (`market.`) and reference.ts nothing on the index
       side (`index.`): no SQL joins the two; a view with both is composed in the browser from two
       separately authorised payloads (§7.3);
     · no reader names the percentiles, the attribution or the rank mix — except `staffPoints`,
       which may name the two percentile columns and nothing else of the four;
     · lib/charts/** takes from the market queries exactly `weeklyActivity` and `fillWeeks`.

   Comments are stripped before the scan: a header that explains why a column is never selected
   is not a reader selecting it. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const READERS_DIR = 'lib/queries/charts'
const CHARTS_DIR = 'lib/charts'

function tsFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir))
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => `${dir}/${f}`)
}

/** The code of a file with its comments removed (block, line), strings kept. */
export function codeOf(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

/** Each top-level declaration's code, keyed by its name — so a rule can be about one function. */
export function declarations(code: string): Map<string, string> {
  const out = new Map<string, string>()
  const parts = code.split(/\n(?=(?:export\s+)?(?:async\s+)?(?:function|const|type|let)\s)/)
  for (const part of parts) {
    const m = /^(?:export\s+)?(?:async\s+)?(?:function|const|type|let)\s+(\w+)/.exec(part.trimStart())
    out.set(m ? m[1]! : `<preamble ${out.size}>`, part)
  }
  return out
}

/** Every named import of a module specifier matching `from`, across `files`. */
function importedNames(files: readonly string[], from: RegExp): { file: string; spec: string; names: string[] }[] {
  const out: { file: string; spec: string; names: string[] }[] = []
  for (const f of files) {
    const code = codeOf(readFileSync(join(ROOT, f), 'utf8'))
    for (const m of code.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/g)) {
      if (!from.test(m[3]!)) continue
      out.push({ file: f, spec: m[3]!, names: m[2]!.split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!).filter(Boolean) })
    }
    for (const m of code.matchAll(/import\s+(?:\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g)) {
      if (from.test(m[1]!)) out.push({ file: f, spec: m[1]!, names: ['*'] })
    }
    for (const m of code.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      if (from.test(m[1]!)) out.push({ file: f, spec: m[1]!, names: ['*'] })
    }
  }
  return out
}

const READERS = tsFiles(READERS_DIR)
const CODE = new Map(READERS.map((f) => [f, codeOf(readFileSync(join(ROOT, f), 'utf8'))]))

describe('Charts §2.7-3 · the chart readers name only what their audience may read', () => {
  /* W2-L2 (A-CA3, J18; recorded at the W2 closing gate): palette.ts is the ⌘K "Price charts"
     group. It reads the public headline list (`publishedSeries`, codes and names only) and asks
     `chartLinkable` — it is held to every rule below like the readers are. */
  it('finds the reader modules (and the pure series picker and the ⌘K charts group beside them)', () => {
    expect(READERS.sort()).toEqual([`${READERS_DIR}/index.ts`, `${READERS_DIR}/palette.ts`, `${READERS_DIR}/pick-series.ts`, `${READERS_DIR}/reference.ts`])
  })

  it('open no staff-shaped or operating-side session', () => {
    const found: string[] = []
    for (const [f, code] of CODE) for (const n of ['asMarketReader', 'withStaff', 'asStaff', 'asOperatingSide']) if (new RegExp(`\\b${n}\\b`).test(code)) found.push(`${f}: ${n}`)
    expect(found).toEqual([])
  })

  it('select no `*`, no matview, and neither the every-day headline view nor the percentile view', () => {
    const found: string[] = []
    for (const [f, code] of CODE) {
      if (/select\s+\*/i.test(code)) found.push(`${f}: select *`)
      if (/\bmv_/.test(code)) found.push(`${f}: mv_`)
      if (/v_public_headline/.test(code)) found.push(`${f}: v_public_headline`)
      if (/published_series_point/.test(code)) found.push(`${f}: published_series_point`)
      if (/v_licensed_history/.test(code)) found.push(`${f}: v_licensed_history`)
    }
    expect(found).toEqual([])
    expect(CODE.get(`${READERS_DIR}/index.ts`)!).toMatch(/from index\.v_series_history h/)
  })

  it('the history API’s readers name the licensed door; the free headline’s day stays on the screen’s', () => {
    const pub = declarations(codeOf(readFileSync(join(ROOT, 'lib/queries/index/public.ts'), 'utf8')))
    for (const name of ['history', 'pointOn']) {
      const body = pub.get(name) ?? ''
      expect(body, name).toMatch(/from index\.v_licensed_history h/)
      expect(body, name).not.toMatch(/from index\.v_series_history/)
    }
    // latestIn is the current headline — the one day the free tier publishes — for everyone.
    expect(pub.get('latestIn')).toMatch(/from index\.v_series_history h/)
    for (const name of ['currentHeadline', 'publishedSeries']) expect(pub.get(name) ?? '', name).not.toMatch(/v_licensed_history/)
  })

  it('nothing under app/api imports a chart reader or the chart payload builder', () => {
    const found: string[] = []
    const walk = (dir: string): string[] =>
      readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []))
    for (const f of walk('app/api')) {
      const code = codeOf(readFileSync(join(ROOT, f), 'utf8'))
      if (/['"]@\/lib\/queries\/charts\//.test(code) || /['"]@\/lib\/charts\/for['"]/.test(code)) found.push(f)
    }
    expect(found).toEqual([])
  })

  it('chartableSeriesIn selects the series code and nothing else', () => {
    const body = declarations(CODE.get(`${READERS_DIR}/index.ts`)!).get('chartableSeriesIn') ?? ''
    expect(body).toMatch(/select h\.code from index\.v_series_history h/)
    expect(body).not.toMatch(/h\.(value|n_tx|as_of|flagged|counterparty_count|n_pairs)\s+as\b/)
    expect(body).not.toMatch(/select[^`]*\bh\.(value|as_of)\b[^`]*from/)
  })

  it('index.ts names nothing on the market side; reference.ts nothing on the index side', () => {
    expect(CODE.get(`${READERS_DIR}/index.ts`)!).not.toMatch(/\bmarket\./)
    expect(CODE.get(`${READERS_DIR}/reference.ts`)!).not.toMatch(/\bindex\./)
  })

  it('names the percentiles only in staffPoints, and the attribution and the rank mix nowhere', () => {
    const found: string[] = []
    for (const [f, code] of CODE) {
      for (const [name, body] of declarations(code)) {
        for (const col of ['value_p10', 'value_p90', 'attribution', 'basis_composition']) {
          if (!new RegExp(`\\b${col}\\b`).test(body)) continue
          if (name === 'staffPoints' && (col === 'value_p10' || col === 'value_p90')) continue
          found.push(`${f} ${name}: ${col}`)
        }
      }
    }
    expect(found).toEqual([])
    // …and staffPoints does name them: the band is real data, read where it is allowed.
    expect(declarations(CODE.get(`${READERS_DIR}/index.ts`)!).get('staffPoints')).toMatch(/value_p10[\s\S]*value_p90/)
  })

  it('lib/charts/** takes weeklyActivity from the market-buyer queries and fillWeeks from the market queries — nothing else', () => {
    const files = [...tsFiles(CHARTS_DIR), ...READERS]
    const buyer = importedNames(files, /^@\/lib\/queries\/market-buyer(\/|$)/)
    const market = importedNames(files, /^@\/lib\/queries\/market(\/|$)/)
    expect(buyer.flatMap((i) => i.names.map((n) => `${i.file}: ${n}`))).toEqual([`${CHARTS_DIR}/for.ts: weeklyActivity`])
    expect(market.flatMap((i) => i.names.map((n) => `${i.file}: ${n}`))).toEqual([`${CHARTS_DIR}/for.ts: fillWeeks`])
  })

  it('no chart module writes SQL that names both the index and the market (§7.3)', () => {
    const found: string[] = []
    for (const f of [...tsFiles(CHARTS_DIR), ...READERS]) {
      const code = codeOf(readFileSync(join(ROOT, f), 'utf8'))
      for (const m of code.matchAll(/raw`([\s\S]*?)`/g)) if (/\bindex\./.test(m[1]!) && /\bmarket\./.test(m[1]!)) found.push(f)
    }
    expect(found).toEqual([])
  })

  it('negative controls: the scan sees through comments and splits by declaration', () => {
    expect(codeOf('/* select * from x */ const a = 1 // value_p10')).not.toMatch(/select \*|value_p10/)
    const d = declarations(codeOf('export function staffPoints() { return "value_p10" }\nexport function fixingHistory() { return "h.value" }'))
    expect(d.get('staffPoints')).toContain('value_p10')
    expect(d.get('fixingHistory')).not.toContain('value_p10')
  })
})
