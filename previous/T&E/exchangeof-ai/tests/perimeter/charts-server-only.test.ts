/* Charts spec §2.2, §7.2 — the chart modules that read the session, the licence, the auth secret or
   the database are server-only, and no client module can load them.

   "Server-only" is stated twice: the file's first import is `import 'server-only'` (Next.js
   refuses it in a client bundle at build time), and this test walks every `'use client'` module's
   static and dynamic imports (type-only imports are erased and skipped) and fails if one of them
   reaches a server-only chart module. A client component that needed a payload type imports it
   from lib/charts/types.ts, which is shared and pure. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const SCAN = ['app', 'components', 'lib', 'domain', 'hooks', 'i18n', 'content']

/** The server-only chart modules (spec §2.2). */
const SERVER_ONLY = ['lib/charts/entitlement.ts', 'lib/charts/for.ts', 'lib/charts/viewer-key.ts', 'lib/queries/charts/index.ts', 'lib/queries/charts/reference.ts']

function walk(dir: string, out: string[] = []): string[] {
  const abs = join(ROOT, dir)
  if (!existsSync(abs)) return out
  for (const e of readdirSync(abs)) {
    if (e === 'node_modules' || e.startsWith('.')) continue
    const rel = `${dir}/${e}`
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out)
    else if (/\.(ts|tsx|mts)$/.test(e) && !/\.test\.tsx?$/.test(e)) out.push(rel)
  }
  return out
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

/** The specifiers a module loads at runtime: static imports and re-exports that are not
 *  type-only, and dynamic imports. */
export function runtimeImports(src: string): string[] {
  const code = stripComments(src)
  const out: string[] = []
  for (const m of code.matchAll(/\b(?:import|export)\s+(type\s+)?(?:[\w*${}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g)) if (!m[1]) out.push(m[2]!)
  for (const m of code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]!)
  return out
}

export function isClientModule(src: string): boolean {
  return /^\s*['"]use client['"]/.test(stripComments(src))
}

function resolveSpec(from: string, spec: string, files: Set<string>): string | null {
  let base: string
  if (spec.startsWith('@/')) base = spec.slice(2)
  else if (spec.startsWith('.')) base = relative(ROOT, join(ROOT, dirname(from), spec))
  else return null
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) if (files.has(cand)) return cand
  return null
}

/** Each client module that reaches a server-only module, with the path it takes. */
export function leaks(graph: Map<string, string[]>, clients: readonly string[], serverOnly: readonly string[]): string[] {
  const out: string[] = []
  const banned = new Set(serverOnly)
  for (const root of clients) {
    const via = new Map<string, string[]>([[root, [root]]])
    const queue = [root]
    while (queue.length) {
      const f = queue.shift()!
      if (banned.has(f)) out.push(via.get(f)!.join(' → '))
      for (const next of graph.get(f) ?? []) {
        if (via.has(next)) continue
        via.set(next, [...via.get(f)!, next])
        queue.push(next)
      }
    }
  }
  return out.sort()
}

const FILES = SCAN.flatMap((d) => walk(d))
const FILESET = new Set(FILES)
const SOURCES = new Map(FILES.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]))
const GRAPH = new Map(FILES.map((f) => [f, runtimeImports(SOURCES.get(f)!).map((s) => resolveSpec(f, s, FILESET)).filter((x): x is string => x !== null)]))
const CLIENTS = FILES.filter((f) => isClientModule(SOURCES.get(f)!))

describe('Charts §2.2 · the server-only chart modules never reach the browser', () => {
  it('every one of them exists and its first import is `server-only`', () => {
    for (const f of SERVER_ONLY) {
      expect(FILESET.has(f), f).toBe(true)
      const first = /\bimport\s+['"]([^'"]+)['"]|\bimport\s+[^'"]*?from\s+['"]([^'"]+)['"]/.exec(stripComments(SOURCES.get(f)!))
      expect(first?.[1] ?? first?.[2], f).toBe('server-only')
    }
  })

  it('scans a realistic set of client modules', () => {
    expect(CLIENTS.length).toBeGreaterThan(50)
    expect(CLIENTS).toContain('components/charts/technical/technical-island.tsx')
  })

  it('no `use client` module loads one of them, directly or through any chain', () => {
    expect(leaks(GRAPH, CLIENTS, SERVER_ONLY)).toEqual([])
  })

  it('the shared chart modules a client may import do not reach them either', () => {
    const shared = ['lib/charts/types.ts', 'lib/charts/catalogue.ts', 'lib/charts/url.ts', 'lib/charts/shape.ts', 'lib/charts/layout-schema.ts', 'lib/charts/pick.ts', 'lib/charts/labels.ts', 'lib/fmt/plot.ts', 'domain/indicators.ts']
    expect(leaks(GRAPH, shared.filter((f) => FILESET.has(f)), SERVER_ONLY)).toEqual([])
  })

  it('negative controls: the walk finds a two-hop chain and ignores a type-only import', () => {
    const g = new Map<string, string[]>([
      ['components/x/client.tsx', ['lib/x/helper.ts']],
      ['lib/x/helper.ts', ['lib/charts/for.ts']],
      ['components/x/fine.tsx', ['lib/charts/types.ts']],
    ])
    expect(leaks(g, ['components/x/client.tsx', 'components/x/fine.tsx'], SERVER_ONLY)).toEqual(['components/x/client.tsx → lib/x/helper.ts → lib/charts/for.ts'])
    expect(runtimeImports(`import type { Viewer } from '@/lib/charts/entitlement'\nimport { x } from './y'\nconst m = await import('@/lib/charts/for')`)).toEqual(['./y', '@/lib/charts/for'])
    expect(isClientModule(`/* header */\n'use client'\nimport x from 'y'`)).toBe(true)
    expect(isClientModule(`import 'server-only'`)).toBe(false)
  })
})
