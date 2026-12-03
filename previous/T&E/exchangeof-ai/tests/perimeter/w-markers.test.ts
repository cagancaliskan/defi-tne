/* The W7 markers carried from the start (B1-C0, 26 Sep 2026; BUILD-SPEC-W3-7 §0, §3.8).

   Wave 7 measures every page and sheet against its template's budget (A7 §11, §17), and refuses
   an unmarked page as "measuring air". So every page and sheet file Waves 3–6 CREATE carries its
   markers from its first commit, and W7's carve-out list (A7 §13.3) stays empty:

     M1  the file's root sets `data-template` to one of the eight templates (a `{…}` expression
         is allowed for a file that picks its template at render);
     M2  a record sheet (`data-template="record"`, T3) renders its next-step sentence with
         `data-sheet-next`, or its "nothing to do" sentence with `data-sheet-nothing` (T3:
         "exactly 1 filled, or a reason"). A flow, a table or a document sheet has no such
         sentence and is not held to it.

   THE GLOB IS THE LIST OF FILES THE ANNEXES CREATE (A3 §6.1, A4 §7.1, A5 §11, A6 §7), kept here
   and extended by each wave's contract commit. A glob that matches nothing yet is a file not
   written yet — it has no violation until it exists, and then it has to be right. A page file
   whose whole body is a redirect (today's /settings) renders nothing and is skipped, the
   loading-states rule. A sheets folder's dispatcher (`_sheets/index.tsx`) and its types render
   no root of their own and are not sheets. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

const TEMPLATES = ['work-list', 'table', 'record', 'flow', 'settings', 'card', 'document', 'examiner'] as const

/** The page and sheet files Waves 3–6 create, by wave. */
const CREATED: readonly { wave: string; glob: string }[] = [
  // W3 (A3 §6.1): Spend (C0's stub, then W3-L4) and the Spend and Reports sheets.
  { wave: 'W3', glob: 'app/[locale]/(customer)/register/spend/page.tsx' },
  { wave: 'W3', glob: 'components/register/{group,rules,report,weekly,generate}-sheet.tsx' },
  // W4 (A4 §7.1): the one Settings page (a redirect until W4-L1) and its sheets.
  { wave: 'W4', glob: 'app/[locale]/(customer)/settings/page.tsx' },
  { wave: 'W4', glob: 'app/[locale]/(customer)/settings/_sheets/*.tsx' },
  // W5 (A5 §11): the staff sheets, and the Weekly review's page.
  { wave: 'W5', glob: 'app/[locale]/(staff)/{desk,compliance,admin}/_sheets/*.tsx' },
  { wave: 'W5', glob: 'app/[locale]/(index)/index/_sheets/*.tsx' },
  { wave: 'W5', glob: 'app/[locale]/(provider)/provider/_sheets/*.tsx' },
  { wave: 'W5', glob: 'app/[locale]/(staff)/desk/reports/page.tsx' },
  // W6 (A6 §7): the merged staff pages.
  { wave: 'W6', glob: 'app/[locale]/(staff)/desk/{transfers,rates}/page.tsx' },
  { wave: 'W6', glob: 'app/[locale]/(staff)/compliance/{members,records}/page.tsx' },
  { wave: 'W6', glob: 'app/[locale]/(staff)/admin/{rules,tools}/page.tsx' },
  { wave: 'W6', glob: 'app/[locale]/(index)/index/{inputs,rules,governance}/page.tsx' },
]

/** A dispatcher or a types file in a sheets folder: no root of its own. */
const NOT_A_SHEET = /\/_sheets\/(?:index|types)\.tsx?$/

/** `*` one segment, `{a,b}` alternation; everything else literal (`[locale]`, `(customer)`). */
function globRe(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*') re += '[^/]*'
    else if (c === '{') {
      const end = glob.indexOf('}', i)
      re += `(?:${glob.slice(i + 1, end).split(',').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`
      i = end
    } else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

/** The same test as tests/perimeter/loading-states.test.ts: a body that only redirects or 404s. */
function rendersNothing(src: string): boolean {
  return !/<[A-Za-z][\w.]*[\s/>]/.test(src) && /\b(redirect|notFound|permanentRedirect)\(/.test(src)
}

/** What is wrong with one file's markers, or [] (M1, M2). */
function markerFindings(src: string): string[] {
  const out: string[] = []
  const literal = [...src.matchAll(/data-template="([^"]*)"/g)].map((m) => m[1])
  const dynamic = /data-template=\{/.test(src)
  if (literal.length === 0 && !dynamic) out.push('M1: no data-template on the root')
  for (const v of literal) if (!(TEMPLATES as readonly string[]).includes(v)) out.push(`M1: data-template="${v}" is not a template`)
  if (literal.includes('record') && !/data-sheet-(?:next|nothing)\b/.test(src)) out.push('M2: a record sheet without data-sheet-next or data-sheet-nothing')
  return out
}

const FILES = repoFiles(['app', 'components'], ['.tsx'])
const created = () =>
  FILES.filter((f) => CREATED.some((c) => globRe(c.glob).test(f)))
    .filter((f) => !NOT_A_SHEET.test(f))
    .filter((f) => !rendersNothing(code(f)))

describe('W7 markers on every page and sheet W3–W6 create (BUILD-SPEC-W3-7 §0)', () => {
  it('the list is live: the W3 Spend page (the contract stub today) is matched and marked', () => {
    expect(created()).toContain('app/[locale]/(customer)/register/spend/page.tsx')
  })

  it('M1 and M2 hold on every created file that renders', () => {
    const findings = created().flatMap((f) => markerFindings(code(f)).map((x) => `${f}  ${x}`))
    expect(findings, 'mark the root with data-template (A7 §11), and a record sheet\'s next step with data-sheet-next / data-sheet-nothing').toEqual([])
  })

  it('the Market sheets W2 built are the model: record sheets that carry both markers pass', () => {
    for (const f of ['app/[locale]/(customer)/market/_sheets/transfer.tsx', 'app/[locale]/(customer)/market/_sheets/request.tsx']) {
      expect(markerFindings(code(f)), f).toEqual([])
    }
  })

  it('has teeth (negative controls)', () => {
    expect(markerFindings('export default function P() { return <main><h1>x</h1></main> }')).toEqual(['M1: no data-template on the root'])
    expect(markerFindings('<div data-template="dashboard">')).toEqual(['M1: data-template="dashboard" is not a template'])
    expect(markerFindings('<div data-template="record"><p>next</p></div>')).toEqual(['M2: a record sheet without data-sheet-next or data-sheet-nothing'])
    expect(markerFindings('<div data-template="record"><p data-sheet-nothing="">x</p></div>')).toEqual([])
    expect(markerFindings('<div data-template={t}>')).toEqual([])
    expect(globRe('app/[locale]/(staff)/{desk,admin}/_sheets/*.tsx').test('app/[locale]/(staff)/desk/_sheets/deal.tsx')).toBe(true)
    expect(globRe('app/[locale]/(staff)/{desk,admin}/_sheets/*.tsx').test('app/[locale]/(staff)/desk/_sheets/a/b.tsx')).toBe(false)
    expect(NOT_A_SHEET.test('app/[locale]/(staff)/desk/_sheets/index.tsx')).toBe(true)
  })
})
