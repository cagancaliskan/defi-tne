/* The shape of the one Settings page's sections and sheets (W4-L2, 26 Sep 2026;
   w4-settings-front.md §3.3, §4.1, §9.1; BUILD-SPEC-W3-7 §3.8).

   A source scan of `app/[locale]/(customer)/settings/_sections/*.tsx` and `_sheets/*.tsx` — both
   lanes' files (W4-L1: Company, Security, the verify sheet; W4-L2: the other four sections and
   eleven sheets):

     S1  the section column has no filled button: no `variant="default"` Button in a section
         (T5 — the one filled button of a region is the open sheet's or the inline form's);
     S2  no number box, no chart, no card per row in a section: no StatTile / StatStrip / KPI
         import, nothing from components/charts, no `Panel`;
     S3  no monospace in a section except a copy-verbatim string (a hash or an id in <code>): no
         `font-mono` class at all — a <code> element is the one face for those;
     S4  a section asks its read rule (`mayReadSection`) BEFORE its first query — a component that
         trusts its caller is one refactor away from reading for the wrong seat (A4 §3.3);
     S5  every sheet that writes draws the impersonation refusal where its form would be
         (`impersonationRefusal`, A4 §2.4) — the read-only sheets are named below;
     S6  `section-refusal.tsx` is the only writer of `settings.access_denied`: no section or sheet
         names that audit action (BUILD-SPEC-W3-7 §3.8, V21);
     S7  a section never renders the Market's documents sheet or a page frame of its own: no
         `SettingsFrame`, `RegisterFrame` or `MarketFrame` inside a section or sheet (the page owns
         the one frame, and the sheets are over it).

   The dispatcher (`index.tsx`) and the seam types (`types.ts`) are not sections. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

const DIR = 'app/[locale]/(customer)/settings'
const FILES = repoFiles([DIR], ['.tsx', '.ts'])
const SEAM = /\/(?:index|types)\.tsx?$/
const sections = () => FILES.filter((f) => f.startsWith(`${DIR}/_sections/`) && !SEAM.test(f))
const sheets = () => FILES.filter((f) => f.startsWith(`${DIR}/_sheets/`) && !SEAM.test(f))

/** Sheets that write nothing: a reference to read. */
const READ_ONLY_SHEETS = new Set(['roles'])

const nameOf = (f: string) => f.slice(f.lastIndexOf('/') + 1).replace(/\.tsx?$/, '')

/** S4: the names a file imports from `@/lib/queries/**` (values, not types). */
function queryNames(src: string): string[] {
  const out: string[] = []
  for (const m of src.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+'@\/lib\/queries\/[^']+'/g)) {
    if (m[1]) continue
    for (const part of m[2].split(',')) {
      const t = part.trim()
      if (!t || t.startsWith('type ')) continue
      out.push(t.split(/\s+as\s+/).pop()!.trim())
    }
  }
  return out
}

/** S4: what is wrong with one section's order, or null. */
function readRuleFinding(src: string): string | null {
  const at = src.search(/export (?:async )?function \w+Section\b/)
  if (at === -1) return 'no exported *Section component'
  const body = src.slice(at)
  const rule = body.indexOf('mayReadSection(')
  if (rule === -1) return 'never asks mayReadSection'
  const calls = queryNames(src)
    .map((n) => body.search(new RegExp(`\\b${n}\\(`)))
    .filter((i) => i !== -1)
  const first = calls.length ? Math.min(...calls) : -1
  if (first !== -1 && first < rule) return 'a query runs before mayReadSection'
  return null
}

describe('Settings sections and sheets keep the T5 shape (w4-settings-front.md §9.1)', () => {
  it('the scan is live: the six sections and the fourteen sheets are found', () => {
    expect(sections().map(nameOf).sort()).toEqual(['agreements', 'company', 'connections', 'payments', 'people', 'security'])
    expect(sheets().map(nameOf).sort()).toEqual(
      // `departments` and `department`: Round 3 · Stage 3 (People's departments, 0107).
      ['authority', 'connect', 'department', 'departments', 'invite', 'member', 'payment-method', 'payout', 'provider-account', 'read', 'roles', 'source', 'upload', 'verify'].sort(),
    )
  })

  it('S1 · no filled button in a section column', () => {
    const hits = sections().filter((f) => /variant=["{']*default/.test(code(f)))
    expect(hits).toEqual([])
  })

  it('S2 · no number box, no chart, no card per row in a section', () => {
    const hits = sections().filter((f) => /\b(StatTile|StatStrip|KpiTile)\b|@\/components\/charts|\bPanel\b/.test(code(f)))
    expect(hits).toEqual([])
  })

  it('S3 · no monospace class in a section or a sheet (a <code> element carries a verbatim string)', () => {
    const hits = [...sections(), ...sheets()].filter((f) => /\bfont-mono\b/.test(code(f)))
    expect(hits).toEqual([])
  })

  it('S4 · every section asks mayReadSection before its first query', () => {
    const findings = sections()
      .map((f) => [f, readRuleFinding(code(f))] as const)
      .filter(([, x]) => x !== null)
      .map(([f, x]) => `${f}: ${x}`)
    expect(findings).toEqual([])
  })

  it('S5 · every writing sheet draws the impersonation refusal where its form would be', () => {
    const hits = sheets()
      .filter((f) => !READ_ONLY_SHEETS.has(nameOf(f)))
      .filter((f) => !/\bimpersonationRefusal\(/.test(code(f)))
    expect(hits).toEqual([])
  })

  it('S6 · only section-refusal.tsx writes settings.access_denied', () => {
    const hits = [...sections(), ...sheets()].filter((f) => code(f).includes('settings.access_denied'))
    expect(hits).toEqual([])
    expect(code('components/settings/section-refusal.tsx')).toContain("'settings.access_denied'")
  })

  it('S7 · no page frame inside a section or a sheet', () => {
    const hits = [...sections(), ...sheets()].filter((f) => /\b(SettingsFrame|RegisterFrame|MarketFrame)\b/.test(code(f)))
    expect(hits).toEqual([])
  })

  it('has teeth (negative controls)', () => {
    const q = "import { seatsOf } from '@/lib/queries/auth/tenant'\n"
    expect(readRuleFinding(`${q}export async function PeopleSection() { const a = await seatsOf(x); if (!mayReadSection(r, 'people')) return null }`)).toBe(
      'a query runs before mayReadSection',
    )
    expect(readRuleFinding(`${q}export async function PeopleSection() { if (!mayReadSection(r, 'people')) return null; const a = await seatsOf(x) }`)).toBeNull()
    expect(readRuleFinding(`${q}export async function PeopleSection() { const a = await seatsOf(x) }`)).toBe('never asks mayReadSection')
    expect(queryNames("import { a, type B, c as d } from '@/lib/queries/x'\nimport type { E } from '@/lib/queries/y'")).toEqual(['a', 'd'])
    expect(/variant=["{']*default/.test('<Button variant="default">')).toBe(true)
  })
})
