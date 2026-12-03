/* Settings › People — the departments reads (Round 3 · Stage 3; plan Part 2 "Departments").

   A department (0107 `core.department`) is a name a company gives a group of its people and its
   commitments: a label and a filter, never a permission. These are the reads People and its two
   sheets need, beside `seatsOf` (lib/queries/auth/tenant.ts) and in its manner: read as app_staff
   with no person, bound to the one organisation by its id, and a database that has not run 0107
   yet answers "no departments" (`readBootstrap`), which is the Team experience — the truth there.

     · `departmentsOf` — the company's LIVE departments, by name (code-point order, never the
       ambient locale's), each with how many of its people are in it. An archived department is
       history: it is never listed, offered or counted.
     · `memberDepartmentsOf` — whose department is which: one row per person who still holds a seat
       in the company (0107 leaves a row behind when a person leaves; the join drops it). No row is
       "No department". */
import { asStaff, raw, readBootstrap, rows, toIso } from '@/lib/queries/auth/sql'

export type DepartmentRow = {
  id: string
  name: string
  createdAt: string
  /** People of the company in this department now (seats only). */
  members: number
}

/** Code-point order by name, then id: the same rows in the same order on every machine. */
export function byName(a: { name: string; id: string }, b: { name: string; id: string }): number {
  const x = a.name.toLowerCase()
  const y = b.name.toLowerCase()
  return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** A `count(*)::int` as the driver hands it back: a number, or its text. Never money. */
function countOf(v: unknown): number {
  const n = typeof v === 'number' ? v : Number.parseInt(String(v ?? '0'), 10)
  return Number.isInteger(n) && n > 0 ? n : 0
}

export async function departmentsOf(organizationId: string): Promise<DepartmentRow[]> {
  const found = await readBootstrap('core.department (live, organisation)', () =>
    asStaff(null, (tx) =>
      rows<{ id: string; name: string; created_at: Date | string; members: number }>(
        tx,
        raw`select d.id::text as id, d.name, d.created_at,
                   (select count(*)::int
                      from core.member_department md
                      join auth.member m on m.organization_id = md.tenant_id and m.user_id = md.user_id
                     where md.department_id = d.id) as members
              from core.department d
             where d.tenant_id = ${organizationId}::uuid
               and d.archived_at is null`,
      ),
    ),
  )
  return (found ?? [])
    .map((r) => ({ id: r.id, name: r.name, createdAt: toIso(r.created_at) as string, members: countOf(r.members) }))
    .sort(byName)
}

/** person → department id, for the people who hold a seat in the company now. */
export async function memberDepartmentsOf(organizationId: string): Promise<Map<string, string>> {
  const found = await readBootstrap('core.member_department (organisation)', () =>
    asStaff(null, (tx) =>
      rows<{ user_id: string; department_id: string }>(
        tx,
        raw`select md.user_id::text as user_id, md.department_id::text as department_id
              from core.member_department md
              join auth.member m on m.organization_id = md.tenant_id and m.user_id = md.user_id
              join core.department d on d.id = md.department_id and d.archived_at is null
             where md.tenant_id = ${organizationId}::uuid`,
      ),
    ),
  )
  return new Map((found ?? []).map((r) => [r.user_id, r.department_id]))
}
