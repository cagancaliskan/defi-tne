/* Charts spec §1.2 — the Technical engine is a client island, loaded only when Technical is shown.

   Most readers never open Technical, so they must never pay for its 61.6 KB engine. Two rules:
     1. Only components/charts/technical/engine/** imports `lightweight-charts` or a
        `@tradingview/lwc-plugin-*` package — in any form, `import type` included.
     2. The engine is reached only through the island's dynamic import
        (technical-island.tsx: `dynamic(() => import('./workspace'), { ssr: false })`). So no file
        outside components/charts/technical/** reaches engine/** through STATIC imports, and
        neither does the island itself: a static edge anywhere on that path would pull the engine
        into the page's first-load chunk. Type-only imports are erased and are not edges.

   The source scan runs over app/, components/, lib/, domain/ and hooks/. The negative controls at
   the foot prove the graph check reports a leak, not merely that it compiles. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const SCAN = ['app', 'components', 'lib', 'domain', 'hooks']
const ENGINE_DIR = 'components/charts/technical/engine/'
const TECHNICAL_DIR = 'components/charts/technical/'
const ISLAND = 'components/charts/technical/technical-island.tsx'
const ENGINE_PACKAGE = /^(?:lightweight-charts|@tradingview\/lwc-plugin-[\w-]+)(?:\/.*)?$/

function walk(dir: string, out: string[] = []): string[] {
  const abs = join(ROOT, dir)
  if (!existsSync(abs)) return out
  for (const e of readdirSync(abs)) {
    if (e === 'node_modules' || e.startsWith('.')) continue
    const rel = `${dir}/${e}`
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out)
    else if (/\.(ts|tsx|mts|js|mjs)$/.test(e)) out.push(rel)
  }
  return out
}

export type Edge = { spec: string; kind: 'static' | 'type' | 'dynamic' }

/** Every module specifier in a source text, with how it is imported. Comments are blanked first. */
export function importsOf(src: string): Edge[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
  const out: Edge[] = []
  for (const m of code.matchAll(/\b(import|export)\s+(type\s+)?(?:[\w*${}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    out.push({ spec: m[3]!, kind: m[2] ? 'type' : 'static' })
  }
  for (const m of code.matchAll(/\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push({ spec: m[1]!, kind: 'dynamic' })
  return out
}

/** A specifier → a repo-relative file, or null for a package. */
function resolve(from: string, spec: string, files: Set<string>): string | null {
  let base: string
  if (spec.startsWith('@/')) base = spec.slice(2)
  else if (spec.startsWith('.')) base = relative(ROOT, join(ROOT, dirname(from), spec))
  else return null
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) if (files.has(cand)) return cand
  return null
}

export type Graph = Map<string, { file: string; kind: Edge['kind'] }[]>

/** Files that reach `target(file)` through static edges only. */
export function staticReachers(graph: Graph, target: (f: string) => boolean): Set<string> {
  const reaches = new Set<string>([...graph.keys()].filter(target))
  let grew = true
  while (grew) {
    grew = false
    for (const [f, edges] of graph) {
      if (reaches.has(f)) continue
      if (edges.some((e) => e.kind === 'static' && reaches.has(e.file))) {
        reaches.add(f)
        grew = true
      }
    }
  }
  return reaches
}

/** Rule 2's findings over a graph. */
export function leaks(graph: Graph): string[] {
  const reach = staticReachers(graph, (f) => f.startsWith(ENGINE_DIR))
  return [...reach].filter((f) => !f.startsWith(ENGINE_DIR) && (!f.startsWith(TECHNICAL_DIR) || f === ISLAND)).sort()
}

const FILES = SCAN.flatMap((d) => walk(d))
const FILESET = new Set(FILES)
const SOURCES = new Map(FILES.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]))
const GRAPH: Graph = new Map(
  FILES.map((f) => [f, importsOf(SOURCES.get(f)!).flatMap((e) => {
    const file = resolve(f, e.spec, FILESET)
    return file ? [{ file, kind: e.kind }] : []
  })]),
)

describe('Charts §1.2 · the engine loads only inside the Technical island', () => {
  it('scans the source tree', () => {
    expect(FILES.length).toBeGreaterThan(200)
  })

  it('only components/charts/technical/engine/** imports lightweight-charts or its plugins', () => {
    const offenders = FILES.filter((f) => !f.startsWith(ENGINE_DIR) && importsOf(SOURCES.get(f)!).some((e) => ENGINE_PACKAGE.test(e.spec)))
    expect(offenders, 'move the engine call into components/charts/technical/engine/').toEqual([])
  })

  it('nothing outside components/charts/technical/**, and not the island itself, reaches the engine through static imports', () => {
    expect(leaks(GRAPH), 'reach the engine only through the island\'s dynamic import').toEqual([])
  })

  it('negative controls: the scanner reads every import form, and the graph check reports a leak', () => {
    expect(importsOf(`import { createChart } from 'lightweight-charts'`)).toEqual([{ spec: 'lightweight-charts', kind: 'static' }])
    expect(importsOf(`import type { IChartApi } from "lightweight-charts"`)).toEqual([{ spec: 'lightweight-charts', kind: 'type' }])
    expect(importsOf(`export * from '@tradingview/lwc-plugin-hlc-area-series'`)[0]!.spec).toMatch(ENGINE_PACKAGE)
    expect(importsOf(`const W = dynamic(() => import('./workspace').then((m) => m.Workspace))`)).toEqual([{ spec: './workspace', kind: 'dynamic' }])
    expect(importsOf(`import './side-effect'`)).toEqual([{ spec: './side-effect', kind: 'static' }])
    expect(importsOf(`// import x from 'lightweight-charts'`)).toEqual([])

    const g = (edges: Record<string, [string, Edge['kind']][]>): Graph =>
      new Map(Object.entries(edges).map(([f, es]) => [f, es.map(([file, kind]) => ({ file, kind }))]))
    const engine = `${ENGINE_DIR}engine.ts`
    const workspace = `${TECHNICAL_DIR}workspace.tsx`
    const ok = g({ [engine]: [], [workspace]: [[engine, 'static']], [ISLAND]: [[workspace, 'dynamic']], 'components/charts/series-chart.tsx': [[ISLAND, 'static']] })
    expect(leaks(ok)).toEqual([])
    const islandStatic = g({ [engine]: [], [workspace]: [[engine, 'static']], [ISLAND]: [[workspace, 'static']] })
    expect(leaks(islandStatic)).toEqual([ISLAND])
    const pageStatic = g({ [engine]: [], 'app/[locale]/series/[id]/page.tsx': [[engine, 'static']] })
    expect(leaks(pageStatic)).toEqual(['app/[locale]/series/[id]/page.tsx'])
    const typeOnly = g({ [engine]: [], 'lib/charts/x.ts': [[engine, 'type']] })
    expect(leaks(typeOnly)).toEqual([])
  })
})
