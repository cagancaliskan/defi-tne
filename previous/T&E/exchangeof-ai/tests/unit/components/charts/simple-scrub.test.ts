/* The Simple chart's client island (components/charts/simple/scrub.tsx, chart-table.tsx) and the
   mode memory (chart-mode-memory.tsx): the slider's arithmetic, and what the browser is allowed to
   load (charts spec §3.2.3, §1.2 budget, §7.2).

     · a key moves one published day, Home/End to the ends, PageUp/PageDown a calendar week, Esc
       back to rest; any other key is not the slider's;
     · a pointer maps to the NEAREST published day (never between two);
     · the value text is "{date}, {value}, {kind}" in fmt-v0's bytes;
     · the island's import graph reaches no server module and does not pull the server-side model
       (lib/charts/shape.ts, the model, paths.ts) into the page's first-load JavaScript — the island
       receives the days already shaped. */
import { existsSync, readFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { keyStep, nearestDay, valueTextOf, weekFrom } from '@/components/charts/simple/scrub'
import { simpleModel } from '@/components/charts/simple/model'
import { dayIndex } from '@/components/charts/paths'
import { storyPayload, TODAY } from '../../charts/story'
import { words } from './simple-fixtures'

const days = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-07', '2026-09-08', '2026-09-14', '2026-09-23'].map((t, i, all) => ({
  d: dayIndex(t),
  x: (dayIndex(t) - dayIndex(all[0]!)) / (dayIndex(all.at(-1)!) - dayIndex(all[0]!)),
}))

describe('the slider keys', () => {
  it('arrows step one published day, clamped at the ends', () => {
    expect(keyStep('ArrowLeft', 3, days)).toBe(2)
    expect(keyStep('ArrowDown', 0, days)).toBe(0)
    expect(keyStep('ArrowRight', 3, days)).toBe(4)
    expect(keyStep('ArrowUp', 7, days)).toBe(7)
  })

  it('Home and End go to the first and the latest day', () => {
    expect(keyStep('Home', 5, days)).toBe(0)
    expect(keyStep('End', 1, days)).toBe(7)
  })

  it('PageUp / PageDown move one calendar week, not five published days', () => {
    expect(keyStep('PageUp', 0, days)).toBe(5) // 1 Sep → 8 Sep
    expect(keyStep('PageUp', 5, days)).toBe(7) // 8 Sep → 23 Sep: 14 Sep is only six days on
    expect(keyStep('PageUp', 6, days)).toBe(7) // 14 Sep → 23 Sep (the first day a week or more later)
    expect(keyStep('PageDown', 7, days)).toBe(6) // 23 Sep → 14 Sep (the last day a week or more earlier)
    expect(keyStep('PageDown', 2, days)).toBe(0)
    expect(weekFrom(days, 7, 1)).toBe(7)
  })

  it('Esc restores the resting day; any other key is not the slider’s', () => {
    expect(keyStep('Escape', 3, days)).toBeUndefined()
    expect(keyStep('a', 3, days)).toBeNull()
    expect(keyStep('Tab', 3, days)).toBeNull()
    expect(keyStep('/', 3, days)).toBeNull()
  })
})

describe('the pointer', () => {
  it('lands on the nearest published day, never between two', () => {
    expect(nearestDay(days, 0)).toBe(0)
    expect(nearestDay(days, 1)).toBe(7)
    expect(nearestDay(days, -3)).toBe(0)
    expect(nearestDay(days, 9)).toBe(7)
    // 18 Sep is 4 days from 14 Sep and 5 from 23 Sep.
    const at18 = (dayIndex('2026-09-18') - days[0]!.d) / (days[7]!.d - days[0]!.d)
    expect(nearestDay(days, at18)).toBe(6)
    expect(nearestDay([{ x: 0.5 }], 0.9)).toBe(0)
  })
})

describe('the value text', () => {
  it('is the date, the value and the kind, formatted by fmt-v0 — identical digits in EN and TR', () => {
    const m = simpleModel({ payload: storyPayload(), view: { range: null }, today: TODAY, words: words() })
    const latest = m.points.at(-1)!
    expect(valueTextOf(latest, words('en'))).toBe('23 Sep 2026, $102.59/PTU-mo, Index')
    expect(valueTextOf(latest, words('tr'))).toBe('23 Sep 2026, $102.59/PTU-mo, Endeks')
    const july = m.points.find((p) => p.kind === 'assessment')!
    expect(valueTextOf(july, words('en'))).toMatch(/, Assessment \(trade thresholds not met\)$/)
  })
})

// ── what the browser loads ────────────────────────────────────────────────────────────────

const ROOT = join(__dirname, '..', '..', '..', '..')
const CLIENT = ['components/charts/simple/scrub.tsx', 'components/charts/simple/chart-table.tsx', 'components/charts/chart-mode-memory.tsx']
const SERVER_TREES = ['lib/db/', 'lib/queries/', 'lib/actions/', 'lib/auth/', 'lib/index/']
const SERVER_PACKAGES = /^(?:server-only|next\/headers|next-intl\/server|pg|postgres|drizzle-orm(?:\/.*)?)$/
const BUILTINS = new Set(builtinModules)

/** Value imports (type-only ones are erased), comments blanked. */
function importsOf(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
  const out: string[] = []
  for (const m of code.matchAll(/\b(?:import|export)\s+(type\s+)?(?:[\w*${}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g)) if (!m[1]) out.push(m[2]!)
  for (const m of code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]!)
  return out
}

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? relative(ROOT, join(ROOT, dirname(from), spec)) : null
  if (base === null) return null
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) if (existsSync(join(ROOT, c)) && /\.(ts|tsx)$/.test(c)) return c
  return null
}

/** Every local module and package a client entry reaches through value imports. */
function graph(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>()
  const packages = new Set<string>()
  const todo = [entry]
  while (todo.length) {
    const f = todo.pop()!
    if (files.has(f)) continue
    files.add(f)
    for (const spec of importsOf(readFileSync(join(ROOT, f), 'utf8'))) {
      const local = resolve(f, spec)
      if (local) todo.push(local)
      else if (!spec.startsWith('.') && !spec.startsWith('@/')) packages.add(spec)
    }
  }
  return { files, packages }
}

describe('the client island’s import graph', () => {
  for (const entry of CLIENT) {
    it(`${entry} reaches no server module`, () => {
      const g = graph(entry)
      const bad = [...g.files].filter((f) => SERVER_TREES.some((t) => f.startsWith(t)))
      const pkgs = [...g.packages].filter((p) => SERVER_PACKAGES.test(p) || BUILTINS.has(p.replace(/^node:/, '')))
      expect(bad, bad.join('\n')).toEqual([])
      expect(pkgs, pkgs.join('\n')).toEqual([])
      expect([...g.packages].some((p) => /lightweight-charts|lwc-plugin/.test(p))).toBe(false)
    })
  }

  it('the slider island does not ship the server-side shaping (it receives the days shaped)', () => {
    const g = graph('components/charts/simple/scrub.tsx')
    for (const heavy of ['components/charts/simple/model.ts', 'lib/charts/shape.ts', 'components/charts/paths.ts', 'components/charts/technical/observation.ts']) expect(g.files.has(heavy), heavy).toBe(false)
  })

  it('the walk finds a chain when there is one (negative control)', () => {
    const g = graph('components/charts/series-chart.tsx')
    expect(g.packages.has('next-intl/server')).toBe(true)
    expect(g.files.has('components/charts/simple/model.ts')).toBe(true)
  })
})
