/* LP-4 · every index page reads under the seat's own role (founder answer 5, 25 Sep 2026;
   decisions/least-privilege.md §5 LP-4; DECISIONS-SPEC D5).

   0708 narrows the conflict register and the prohibition records for a session that NAMES the
   analyst (`core.current_role() = 'index_analyst'`), and leaves a NULL role — a job, an action's
   write — its full reach. So the database line holds only if every page read carries the seat's
   role into app.role. `asIndex(userId, fn)` without its third argument opens a NULL-role session:
   a page that used it would hand an analyst the whole register. This file pins the door:

     1. every page under app/[locale]/(index) that opens a transaction does it through
        `asReader(ctx.session …)` / `asReader(session …)` — never `asIndex(`, `withSession(` or
        `asOperatingSide(`;
     2. `asReader` (lib/queries/index/sql.ts) forwards `session.role` on both of its branches;
     3. lib/queries/index/read.ts opens no transaction of its own (every read takes the page's tx);
     4. the two people registers take a viewer, and the COI page builds it from
        `index.coi.read_all`;
     5. no index read selects an email from `index.v_person` (0708 dropped the column).

   Source only; comments are blanked first, so a rule quoted in prose is not a hit. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

/* W6-R (26 Sep 2026): eleven index pages retired into Inputs, Rules, Governance and the day sheet,
   so the reads moved into the pages that stay AND their record sheets (`_sheets/*`), which open
   their own reader transactions. Both are scanned. */
const PAGES = repoFiles(['app/[locale]/(index)']).filter((f) => /\/(page|_sheets\/[\w-]+)\.tsx$/.test(f))
const SQL_TS = 'lib/queries/index/sql.ts'
const READ_TS = 'lib/queries/index/read.ts'
// Governance › Conflicts and barrier took the COI page (A6 §3.4).
const COI_PAGE = 'app/[locale]/(index)/index/governance/page.tsx'

describe('LP-4 · index pages read under the seat role', () => {
  it('finds the index pages at all', () => {
    expect(PAGES.length).toBeGreaterThan(10)
    expect(PAGES).toContain(COI_PAGE)
  })

  it('opens every page transaction through asReader with the session, never a role-less door', () => {
    const bad: string[] = []
    let readers = 0
    for (const file of PAGES) {
      const src = code(file)
      for (const door of ['asIndex(', 'withSession(', 'asOperatingSide(', 'asTenant(', 'asPublicReader(']) {
        if (src.includes(door)) bad.push(`${file}: ${door}`)
      }
      for (const m of src.matchAll(/\basReader\(\s*([^,]+),/g)) {
        readers++
        if (!/^(ctx\.session!?|session)$/.test(m[1].trim())) bad.push(`${file}: asReader(${m[1].trim()}, …) — not the page's session`)
      }
    }
    expect(bad).toEqual([])
    expect(readers).toBeGreaterThan(10)
  })

  it("forwards the seat's role on both of asReader's branches", () => {
    const src = code(SQL_TS)
    const body = /export function asReader[\s\S]*?\n\}/.exec(src)?.[0] ?? ''
    expect(body, 'asReader is where it was').not.toBe('')
    // The regulator's branch: withSession({ … role: session.role }).
    expect(body).toMatch(/withSession\(\s*\{[^}]*role:\s*session\.role[^}]*\}/)
    // The administrator's branch: asIndex(session.userId, fn, session.role).
    expect(body).toMatch(/asIndex\(\s*session\.userId\s*,\s*fn\s*,\s*session\.role\s*\)/)
  })

  it('keeps read.ts free of its own transactions', () => {
    const src = code(READ_TS)
    for (const door of ['asIndex(', 'asReader(', 'withSession(']) expect(src.includes(door), door).toBe(false)
  })

  it('makes the people registers take a viewer, and the COI page decide it by index.coi.read_all', () => {
    const src = code(READ_TS)
    expect(src).toMatch(/export async function coiRegister\(tx: Tx, viewer: CoiViewer\)/)
    expect(src).toMatch(/export async function prohibitionRecords\(tx: Tx, viewer: CoiViewer\)/)
    const page = code(COI_PAGE)
    expect(page).toMatch(/readAll:\s*ctx\.can\('index\.coi\.read_all'\)/)
    expect(page).toMatch(/coiRegister\(tx,\s*viewer\)/)
    expect(page).toMatch(/prohibitionRecords\(tx,\s*viewer\)/)
  })

  it('selects no email from index.v_person anywhere on the index side', () => {
    const files = [...repoFiles(['lib/queries/index', 'lib/actions/index', 'lib/index', 'lib/jobs']), ...PAGES]
    const bad = files.filter((f) => /v_person/.test(code(f)) && /\bemail\b/.test(code(f)))
    expect(bad).toEqual([])
    expect(code(READ_TS)).toMatch(/select id::text, name from index\.v_person/)
  })
})
