/* The department chip filter — Commitments, Spend (Round 3 · Stage 3; plan Part 2 "Departments").

   In the Departments experience (lib/ui/audience.ts `experienceOf`: a company with ≥ 1 live
   department) Commitments and Spend draw one chip row — All · each live department · No department —
   and the choice rides in the URL as `?dept=<department id>` or `?dept=none`. Nothing else ever
   reaches SQL: `deptFilterOf` maps the string onto one of three shapes, an id is only ever a bound
   parameter, and an id that is not a live department of this company (another company's, an
   archived one, a typo) is All — never a 404 and never an empty page (lib/nav/tabs.ts's rule for
   `?view=`).

   WHAT EACH PAGE MATCHES. A department is a label, not a column of what it labels:
     · a COMMITMENT is in a department when `register.commitment_department` (0208) files it there.
       "No department" is a commitment with no such row, or one filed under a department that has
       since been archived (the row is kept for the record; the chip offers live departments only).
     · SPEND has no department of its own: a usage line's TEAM (`team_ref`, the attribution the
       customer already writes) is the department whose name it carries — trimmed, case ignored.
       "No department" is spend on no team, or on a team named like no live department. The page
       says this rule in one sentence under the chips.

   Every read runs in the caller's tenant transaction (`asRegisterTenant`): RLS keeps another
   company's departments and rows out whatever the URL says. */
import { raw, rows, type Tx } from './sql'

export type DeptFilter = { kind: 'all' } | { kind: 'none' } | { kind: 'one'; id: string }

export const ALL_DEPARTMENTS: DeptFilter = { kind: 'all' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `?dept=` as one of the three shapes. Anything that is neither `none` nor a uuid is All. */
export function deptFilterOf(v: unknown): DeptFilter {
  if (v === 'none') return { kind: 'none' }
  if (typeof v === 'string' && UUID.test(v)) return { kind: 'one', id: v.toLowerCase() }
  return ALL_DEPARTMENTS
}

/** The `?dept=` value a filter is written as; All is no parameter at all. */
export function deptParam(f: DeptFilter): string | undefined {
  return f.kind === 'all' ? undefined : f.kind === 'none' ? 'none' : f.id
}

export type LiveDepartment = { id: string; name: string }

/** The company's live departments, by name in code-point order (never the ambient locale's). */
export async function liveDepartmentsIn(tx: Tx): Promise<LiveDepartment[]> {
  const found = await rows<{ id: string; name: string }>(tx, raw`select d.id::text as id, d.name from core.department d where d.archived_at is null`)
  return found
    .map((d) => ({ id: d.id, name: d.name }))
    .sort((a, b) => {
      const x = a.name.toLowerCase()
      const y = b.name.toLowerCase()
      return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
}

/** The filter as this company can honour it: an id that is not one of its live departments is All. */
export function resolveDeptFilter(f: DeptFilter, live: readonly LiveDepartment[]): DeptFilter {
  if (f.kind !== 'one') return f
  return live.some((d) => d.id === f.id) ? f : ALL_DEPARTMENTS
}

/** True when a commitment passes the filter. `filedUnder` is the commitment's live department, or
 *  null for none (no row, or a row under an archived department). Pure. */
export function commitmentPasses(f: DeptFilter, filedUnder: string | null): boolean {
  if (f.kind === 'all') return true
  if (f.kind === 'none') return filedUnder === null
  return filedUnder === f.id
}

/** commitment id → its LIVE department id. A commitment with no row, or a row under an archived
 *  department, is absent (it reads as "No department"). */
export async function commitmentDepartmentsIn(tx: Tx): Promise<Map<string, string>> {
  const found = await rows<{ commitment_id: string; department_id: string }>(
    tx,
    raw`select cd.commitment_id::text as commitment_id, cd.department_id::text as department_id
          from register.commitment_department cd
          join core.department d on d.id = cd.department_id and d.archived_at is null`,
  )
  return new Map(found.map((r) => [r.commitment_id, r.department_id]))
}

/** One commitment's LIVE department id, or null (no row, or a row under an archived department —
 *  the record page reads it as "No department", exactly as the list does). */
export async function commitmentDepartmentIn(tx: Tx, commitmentId: string): Promise<string | null> {
  const found = await rows<{ department_id: string }>(
    tx,
    raw`select cd.department_id::text as department_id
          from register.commitment_department cd
          join core.department d on d.id = cd.department_id and d.archived_at is null
         where cd.commitment_id = ${commitmentId}::uuid`,
  )
  return found[0]?.department_id ?? null
}

/** The SQL condition a usage line passes the filter by, on `team_ref` (the match rule above). A
 *  fixed fragment per shape; the id is a bound parameter. All is `true`. */
export function teamDeptCondition(f: DeptFilter): ReturnType<typeof raw> {
  if (f.kind === 'all') return raw`true`
  if (f.kind === 'none') {
    return raw`(team_ref is null or not exists (select 1 from core.department d where d.archived_at is null and lower(d.name) = lower(btrim(team_ref))))`
  }
  return raw`lower(btrim(team_ref)) = (select lower(d.name) from core.department d where d.id = ${f.id}::uuid and d.archived_at is null)`
}
