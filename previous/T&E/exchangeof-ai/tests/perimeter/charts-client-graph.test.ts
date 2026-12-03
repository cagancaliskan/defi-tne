/* Charts spec §1.2, §7.1 — the Technical workspace runs in the browser, so nothing it loads may
   be a server module.

   Every file under components/charts/technical/** is client code: the island is a client
   component and the workspace arrives through its dynamic import. A server module anywhere in
   what they load is a build failure at best (`node:crypto` has no browser build) and a leak at
   worst (a query module's SQL, a secret's name). This happened once: the observation builder
   was imported from lib/index/observations.ts, which reaches `node:crypto` through
   lib/index/assessment.ts → domain/index; components/charts/technical/observation.ts now
   mirrors it, with a parity test (tests/unit/charts/observation.test.ts).

   The walk follows static and dynamic imports (both load in the browser) and skips type-only
   ones (erased). A reached module fails when it imports a Node built-in, `server-only`,
   `next/headers`, a database driver, or sits in a server-only tree (lib/db, lib/queries,
   lib/actions, lib/auth). The negative controls at the foot prove the walk finds that chain. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const SCAN = ['app', 'components', 'lib', 'domain', 'hooks', 'i18n', 'content', 'tests/unit/charts']
const TECHNICAL_DIR = 'components/charts/technical/'
const SERVER_TREES = ['lib/db/', 'lib/queries/', 'lib/actions/', 'lib/auth/']
const SERVER_PACKAGES = /^(?:server-only|next\/headers|pg|postgres|drizzle-orm(?:\/.*)?|@node-rs\/.*)$/
const BUILTINS = new Set(builtinModules)

type Edge = { spec: string; kind: 'static' | 'type' | 'dynamic' }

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

function importsOf(src: string): Edge[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
  const out: Edge[] = []
  for (const m of code.matchAll(/\b(import|export)\s+(type\s+)?(?:[\w*${}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g)) out.push({ spec: m[3]!, kind: m[2] ? 'type' : 'static' })
  for (const m of code.matchAll(/\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push({ spec: m[1]!, kind: 'dynamic' })
  return out
}

function resolve(from: string, spec: string, files: Set<string>): string | null {
  let base: string
  if (spec.startsWith('@/')) base = spec.slice(2)
  else if (spec.startsWith('.')) base = relative(ROOT, join(ROOT, dirname(from), spec))
  else return null
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) if (files.has(cand)) return cand
  return null
}

type Module = { files: string[]; packages: string[] }
type Graph = Map<string, Module>

/** What a package specifier makes of a module loaded in the browser, or null when harmless. */
export function serverPackage(spec: string): string | null {
  if (spec.startsWith('node:') || BUILTINS.has(spec)) return `Node built-in "${spec}"`
  if (SERVER_PACKAGES.test(spec)) return `server package "${spec}"`
  return null
}

/** Every module reached from `roots` through static and dynamic edges, with the path to it. */
export function reach(graph: Graph, roots: readonly string[]): Map<string, string[]> {
  const via = new Map<string, string[]>(roots.map((r) => [r, [r]]))
  const queue = [...roots]
  while (queue.length) {
    const f = queue.shift()!
    for (const next of graph.get(f)?.files ?? []) {
      if (via.has(next)) continue
      via.set(next, [...via.get(f)!, next])
      queue.push(next)
    }
  }
  return via
}

/** The findings: each reached module that is, or imports, something the browser cannot load. */
export function findings(graph: Graph, roots: readonly string[]): string[] {
  const out: string[] = []
  for (const [file, path] of reach(graph, roots)) {
    const tree = SERVER_TREES.find((t) => file.startsWith(t))
    if (tree) out.push(`${path.join(' → ')} (a server-only tree, ${tree})`)
    for (const spec of graph.get(file)?.packages ?? []) {
      const why = serverPackage(spec)
      if (why) out.push(`${path.join(' → ')} imports ${why}`)
    }
  }
  return out.sort()
}

const FILES = SCAN.flatMap((d) => walk(d))
const FILESET = new Set(FILES)
const GRAPH: Graph = new Map(
  FILES.map((f) => {
    const edges = importsOf(readFileSync(join(ROOT, f), 'utf8')).filter((e) => e.kind !== 'type')
    const files: string[] = []
    const packages: string[] = []
    for (const e of edges) {
      const file = resolve(f, e.spec, FILESET)
      if (file) files.push(file)
      else if (!e.spec.startsWith('.') && !e.spec.startsWith('@/')) packages.push(e.spec)
    }
    return [f, { files, packages }]
  }),
)
const ROOTS = FILES.filter((f) => f.startsWith(TECHNICAL_DIR))

describe('Charts §1.2 · the Technical workspace loads no server module', () => {
  it('scans the workspace', () => {
    expect(ROOTS.length).toBeGreaterThan(30)
    expect(ROOTS).toContain(`${TECHNICAL_DIR}technical-island.tsx`)
  })

  it('nothing the workspace loads imports a Node built-in, a server package, or a server-only tree', () => {
    expect(findings(GRAPH, ROOTS), 'a client module must not reach server code; mirror what it needs, with a parity test').toEqual([])
  })

  it('negative controls: the walk finds the chain that once reached node:crypto', () => {
    // The real module: lib/index/observations.ts does reach node:crypto (so a chart import of it fails).
    const real = findings(GRAPH, ['lib/index/observations.ts'])
    expect(real.some((f) => f.includes('node:crypto'))).toBe(true)
    // A synthetic graph: the island statically, the observation builder through two hops.
    const g: Graph = new Map([
      [`${TECHNICAL_DIR}observation.ts`, { files: ['lib/index/observations.ts'], packages: [] }],
      ['lib/index/observations.ts', { files: ['domain/index/index.ts'], packages: [] }],
      ['domain/index/index.ts', { files: [], packages: ['node:crypto', 'decimal.js'] }],
      ['lib/queries/x.ts', { files: [], packages: ['server-only'] }],
      [`${TECHNICAL_DIR}safe.ts`, { files: [], packages: ['lucide-react', 'radix-ui'] }],
    ])
    expect(findings(g, [`${TECHNICAL_DIR}observation.ts`])).toEqual([`${TECHNICAL_DIR}observation.ts → lib/index/observations.ts → domain/index/index.ts imports Node built-in "node:crypto"`])
    expect(findings(g, [`${TECHNICAL_DIR}safe.ts`])).toEqual([])
    expect(findings(g, ['lib/queries/x.ts'])).toHaveLength(2)
    expect(serverPackage('crypto')).not.toBeNull()
    expect(serverPackage('next-intl')).toBeNull()
    expect(importsOf(`import type { X } from '@/lib/queries/y'`)).toEqual([{ spec: '@/lib/queries/y', kind: 'type' }])
  })
})
