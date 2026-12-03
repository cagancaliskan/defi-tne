/* Departments in the database (0107 core.department, core.member_department; 0208
   register.commitment_department; Round 3 · Stage 3 lane C).

   Proven against a real clone of the migrated template, through the doors the application uses —
   `db.as('app_staff', { userId })` is `asStaff(session.userId)` (lib/actions/settings/departments.ts),
   `db.as('app_tenant', { tenantId })` is a page's tenant session — and through the app's own reads:
     · an owner or an admin of a COMPANY creates, renames and archives; nobody else's session does
       (`department_by_owner_or_admin`), a session with no person does not (RLS), a personal account
       has none (`department_company_only`), the tenant role writes nothing (class S);
     · two live departments of one company never share a name, case ignored (23505); an archived
       name is free again; archiving is final and unassigns its people;
     · a person joins a live department of their own company only (`department_other_company`,
       `department_archived`, `department_not_a_member`);
     · ANOTHER COMPANY CANNOT READ OR WRITE: a tenant session lists its own departments, placements
       and commitment labels and none of another company's, and another company's owner moves
       nothing;
     · `membershipsOf` counts live departments with the seat (the Departments experience), and the
       People reads (`departmentsOf`, `memberDepartmentsOf`) and the register filter
       (`liveDepartmentsIn`, `commitmentDepartmentsIn`, `teamDeptCondition`) read what is there;
     · a person who LEAVES takes their own department row with them (0108), whatever their seat,
       and a re-invited person starts in "No department". */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'departments'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  tenant: typeof import('@/lib/queries/auth/tenant')
  people: typeof import('@/lib/queries/settings/people')
  filter: typeof import('@/lib/queries/register/department-filter')
  reg: typeof import('@/lib/queries/register/sql')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    tenant: await import('@/lib/queries/auth/tenant'),
    people: await import('@/lib/queries/settings/people'),
    filter: await import('@/lib/queries/register/department-filter'),
    reg: await import('@/lib/queries/register/sql'),
  }
})

/** The message a statement fails with (with its SQLSTATE), or null when it commits. */
async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? ''} ${err.message ?? ''}`.trim()
  }
}

const create = (tenantId: string, name: string, by: string | null) =>
  db.as('app_staff', { userId: by }, (tx) => tx<{ id: string }[]>`INSERT INTO core.department (tenant_id, name) VALUES (${tenantId}, ${name}) RETURNING id::text`).then((r) => r[0]!.id)

const archive = (id: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) => tx<{ id: string }[]>`UPDATE core.department SET archived_at = ops.now() WHERE id = ${id} RETURNING id::text`)

const place = (tenantId: string, userId: string, departmentId: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) =>
    tx`INSERT INTO core.member_department (tenant_id, user_id, department_id) VALUES (${tenantId}, ${userId}, ${departmentId})
       ON CONFLICT (tenant_id, user_id) DO UPDATE SET department_id = excluded.department_id`,
  )

/** A customer company: an owner, an admin, a finance seat and a viewer. */
async function company(name: string) {
  const t = await makeTenant(db, { name, kybTier: 'T0' })
  const owner = await makeUser(db, { name: `${name} Owner` })
  const admin = await makeUser(db, { name: `${name} Admin` })
  const finance = await makeUser(db, { name: `${name} Finance` })
  const viewer = await makeUser(db, { name: `${name} Viewer` })
  await addMember(db, t.id, owner, 'owner')
  await addMember(db, t.id, admin, 'admin')
  await addMember(db, t.id, finance, 'finance')
  await addMember(db, t.id, viewer, 'viewer')
  return { t, owner, admin, finance, viewer }
}

const ctxOf = (tenantId: string, userId: string) =>
  ({ tenantId, userId, orgType: 'customer', role: 'owner', dbRole: 'app_tenant', kybTier: 'T0', grants: [], accountKind: 'company', activeMembers: 4 }) as never

describe('who writes a department', () => {
  it('an owner and an admin create; finance, a viewer and a session with no person do not', async () => {
    const c = await company('Dept Writers')
    expect(await create(c.t.id, 'Üretim', c.owner)).toBeTruthy()
    expect(await create(c.t.id, 'Ticaret', c.admin)).toBeTruthy()
    expect(await failure(create(c.t.id, 'Finans', c.finance))).toMatch(/department_by_owner_or_admin/)
    expect(await failure(create(c.t.id, 'Okur', c.viewer))).toMatch(/department_by_owner_or_admin/)
    expect(await failure(create(c.t.id, 'Nobody', null))).toMatch(/42501/)
  })

  it('the tenant role writes nothing (class S): no insert, no update', async () => {
    const c = await company('Dept Tenant')
    const id = await create(c.t.id, 'Platform', c.owner)
    expect(await failure(db.as('app_tenant', { tenantId: c.t.id, userId: c.owner }, (tx) => tx`INSERT INTO core.department (tenant_id, name) VALUES (${c.t.id}, 'Sneaky')`))).toMatch(/42501/)
    expect(await failure(db.as('app_tenant', { tenantId: c.t.id, userId: c.owner }, (tx) => tx`UPDATE core.department SET name = 'Renamed' WHERE id = ${id}`))).toMatch(/42501/)
  })

  it('a personal account has no departments (department_company_only)', async () => {
    const p = await makeTenant(db, { name: 'Dept Personal' })
    const person = await makeUser(db, { name: 'Dept Person' })
    await addMember(db, p.id, person, 'owner')
    await db.migrator`UPDATE core.tenant SET account_kind = 'personal', admission_basis = 'personal_email' WHERE id = ${p.id}`
    expect(await failure(create(p.id, 'Mine', person))).toMatch(/department_company_only/)
  })
})

describe('names, archiving', () => {
  it('a live name is the company’s once, case ignored; an archived name is free again', async () => {
    const c = await company('Dept Names')
    const first = await create(c.t.id, 'Research', c.owner)
    expect(await failure(create(c.t.id, 'research', c.admin))).toMatch(/23505/)
    expect(await failure(create(c.t.id, '  padded ', c.owner))).toMatch(/23514/)
    expect(await archive(first, c.owner)).toHaveLength(1)
    expect(await create(c.t.id, 'Research', c.owner)).toBeTruthy()
  })

  it('archiving is final: an archived department changes 0 rows and its people move to No department', async () => {
    const c = await company('Dept Archive')
    const d = await create(c.t.id, 'Ops', c.owner)
    await place(c.t.id, c.viewer, d, c.owner)
    await archive(d, c.admin)
    const [left] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM core.member_department WHERE department_id = ${d}`
    expect(left!.n).toBe(0)
    expect(await archive(d, c.owner)).toHaveLength(0)
    expect(await failure(db.as('app_staff', { userId: c.owner }, (tx) => tx`DELETE FROM core.department WHERE id = ${d}`))).toMatch(/42501/)
  })
})

describe('placing a person', () => {
  it('joins a live department of the same company only, and only a member of it', async () => {
    const c = await company('Dept Place')
    const o = await company('Dept Place Other')
    const mine = await create(c.t.id, 'Mine', c.owner)
    const theirs = await create(o.t.id, 'Theirs', o.owner)
    await place(c.t.id, c.viewer, mine, c.owner)
    expect(await failure(place(c.t.id, c.finance, theirs, c.owner))).toMatch(/department_other_company/)
    expect(await failure(place(c.t.id, o.viewer, mine, c.owner))).toMatch(/department_not_a_member/)
    const gone = await create(c.t.id, 'Gone', c.owner)
    await archive(gone, c.owner)
    expect(await failure(place(c.t.id, c.finance, gone, c.owner))).toMatch(/department_archived/)
    expect(await failure(place(c.t.id, c.finance, mine, c.finance))).toMatch(/department_by_owner_or_admin/)
  })
})

describe('leaving the company (0108; Round 3 · Stage 4 lane D)', () => {
  /** What lib/actions/auth/members.ts `leaveOrganizationAction` writes, as the person themselves
   *  (`asStaff(session.userId)`): their department row first, then their seat. */
  const leave = (tenantId: string, userId: string) =>
    db.as('app_staff', { userId }, async (tx) => {
      await tx`DELETE FROM core.member_department WHERE tenant_id = ${tenantId} AND user_id = ${userId}`
      await tx`DELETE FROM auth.member WHERE organization_id = ${tenantId} AND user_id = ${userId}`
    })
  const rowsOf = async (tenantId: string, userId: string) =>
    (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM core.member_department WHERE tenant_id = ${tenantId} AND user_id = ${userId}`)[0]!.n

  it('a person with neither an owner nor an admin seat leaves, and their department row goes with the seat', async () => {
    const c = await company('Dept Leave')
    const d = await create(c.t.id, 'Ticaret', c.owner)
    await place(c.t.id, c.viewer, d, c.owner)
    expect(await rowsOf(c.t.id, c.viewer)).toBe(1)
    expect(await failure(leave(c.t.id, c.viewer))).toBeNull()
    expect(await rowsOf(c.t.id, c.viewer)).toBe(0)

    // Re-invited: a seat again, and "No department" — nothing carried over from before.
    await addMember(db, c.t.id, c.viewer, 'viewer')
    expect(await rowsOf(c.t.id, c.viewer)).toBe(0)
    expect((await m.people.memberDepartmentsOf(c.t.id)).has(c.viewer)).toBe(false)
    expect((await m.people.departmentsOf(c.t.id)).find((x) => x.id === d)?.members).toBe(0)
  })

  it('only their OWN row: a finance seat still neither removes another person nor places itself', async () => {
    const c = await company('Dept Leave Own')
    const d = await create(c.t.id, 'Üretim', c.owner)
    await place(c.t.id, c.viewer, d, c.owner)
    await place(c.t.id, c.finance, d, c.owner)
    expect(await failure(db.as('app_staff', { userId: c.finance }, (tx) => tx`DELETE FROM core.member_department WHERE tenant_id = ${c.t.id} AND user_id = ${c.viewer}`))).toMatch(/department_by_owner_or_admin/)
    expect(await rowsOf(c.t.id, c.viewer)).toBe(1)
    // Their own row, yes (the self-delete is a DELETE only) …
    expect(await failure(db.as('app_staff', { userId: c.finance }, (tx) => tx`DELETE FROM core.member_department WHERE tenant_id = ${c.t.id} AND user_id = ${c.finance}`))).toBeNull()
    // … and putting themselves back is still an owner's or an admin's to do.
    expect(await failure(place(c.t.id, c.finance, d, c.finance))).toMatch(/department_by_owner_or_admin/)
    // A session with no person deletes nothing (RLS staff_d).
    await db.as('app_staff', { userId: null }, (tx) => tx`DELETE FROM core.member_department WHERE tenant_id = ${c.t.id} AND user_id = ${c.viewer}`).catch(() => undefined)
    expect(await rowsOf(c.t.id, c.viewer)).toBe(1)
  })
})

describe('another company cannot read or write', () => {
  it('a tenant session reads its own departments, placements and commitment labels, never another company’s', async () => {
    const a = await company('Dept Iso A')
    const b = await company('Dept Iso B')
    const da = await create(a.t.id, 'Alpha', a.owner)
    const db_ = await create(b.t.id, 'Beta', b.owner)
    await place(a.t.id, a.viewer, da, a.owner)
    await place(b.t.id, b.viewer, db_, b.owner)
    const ca = await makeCommitment(db, a.t.id)
    const cb = await makeCommitment(db, b.t.id)
    await db.migrator`INSERT INTO register.commitment_department (commitment_id, tenant_id, department_id) VALUES (${ca}, ${a.t.id}, ${da}), (${cb}, ${b.t.id}, ${db_})`

    const seen = await db.as('app_tenant', { tenantId: a.t.id, userId: a.owner }, async (tx) => ({
      departments: (await tx<{ name: string }[]>`SELECT name FROM core.department`).map((r) => r.name),
      placed: (await tx<{ user_id: string }[]>`SELECT user_id::text FROM core.member_department`).map((r) => r.user_id),
      labelled: (await tx<{ commitment_id: string }[]>`SELECT commitment_id::text FROM register.commitment_department`).map((r) => r.commitment_id),
    }))
    expect(seen).toEqual({ departments: ['Alpha'], placed: [a.viewer], labelled: [ca] })

    // The app's own register reads, in a tenant session: A's department only.
    const live = await m.reg.asRegisterTenant(ctxOf(a.t.id, a.owner), (tx) => m.filter.liveDepartmentsIn(tx))
    expect(live).toEqual([{ id: da, name: 'Alpha' }])
    const filed = await m.reg.asRegisterTenant(ctxOf(a.t.id, a.owner), (tx) => m.filter.commitmentDepartmentsIn(tx))
    expect([...filed.entries()]).toEqual([[ca, da]])
  })

  it('another company’s owner renames, archives and places nothing here', async () => {
    const a = await company('Dept Cross A')
    const b = await company('Dept Cross B')
    const da = await create(a.t.id, 'Alpha', a.owner)
    expect(await failure(create(a.t.id, 'Intruder', b.owner))).toMatch(/department_by_owner_or_admin/)
    expect(await failure(db.as('app_staff', { userId: b.owner }, (tx) => tx`UPDATE core.department SET name = 'Hijacked' WHERE id = ${da}`))).toMatch(/department_by_owner_or_admin/)
    expect(await failure(archive(da, b.owner))).toMatch(/department_by_owner_or_admin/)
    expect(await failure(place(a.t.id, a.viewer, da, b.owner))).toMatch(/department_by_owner_or_admin/)
    const [row] = await db.migrator<{ name: string; archived_at: string | null }[]>`SELECT name, archived_at FROM core.department WHERE id = ${da}`
    expect(row).toEqual({ name: 'Alpha', archived_at: null })
  })
})

describe('filing a commitment under a department (0208)', () => {
  const fileUnder = (commitmentId: string, tenantId: string, departmentId: string, by: string) =>
    db.as('app_staff', { userId: by }, (tx) =>
      tx`INSERT INTO register.commitment_department (commitment_id, tenant_id, department_id) VALUES (${commitmentId}, ${tenantId}, ${departmentId})
         ON CONFLICT (commitment_id) DO UPDATE SET department_id = excluded.department_id`,
    )
  const unfile = (commitmentId: string, tenantId: string, by: string) =>
    db.as('app_staff', { userId: by }, (tx) => tx`DELETE FROM register.commitment_department WHERE commitment_id = ${commitmentId} AND tenant_id = ${tenantId}`)

  it('an owner, an admin or a finops seat files it; finance, a viewer and another company’s owner do not', async () => {
    const a = await company('Dept File A')
    const b = await company('Dept File B')
    const finops = await makeUser(db, { name: 'Dept File A FinOps' })
    await addMember(db, a.t.id, finops, 'finops')
    const uretim = await create(a.t.id, 'Üretim', a.owner)
    const ticaret = await create(a.t.id, 'Ticaret', a.owner)
    const c = await makeCommitment(db, a.t.id)

    expect(await failure(fileUnder(c, a.t.id, uretim, a.finance))).toMatch(/commitment_department_by_writer/)
    expect(await failure(fileUnder(c, a.t.id, uretim, a.viewer))).toMatch(/commitment_department_by_writer/)
    expect(await failure(fileUnder(c, a.t.id, uretim, b.owner))).toMatch(/commitment_department_by_writer/)
    expect(await failure(fileUnder(c, a.t.id, uretim, a.owner))).toBeNull()
    // The one row is an upsert: a finops seat moves it, and the record reads the new department.
    expect(await failure(fileUnder(c, a.t.id, ticaret, finops))).toBeNull()
    const read = (who: string) => m.reg.asRegisterTenant(ctxOf(a.t.id, who), (tx) => m.filter.commitmentDepartmentIn(tx, c))
    expect(await read(a.owner)).toBe(ticaret)
    // B's session reads nothing of it (RLS), whatever id it asks for.
    expect(await m.reg.asRegisterTenant(ctxOf(b.t.id, b.owner), (tx) => m.filter.commitmentDepartmentIn(tx, c))).toBeNull()
    // "No department" is the row's deletion, by an admin here.
    expect(await failure(unfile(c, a.t.id, a.admin))).toBeNull()
    expect(await read(a.owner)).toBeNull()
  })

  it('a live department of the same company only; an ended one keeps its rows but takes nothing new', async () => {
    const a = await company('Dept File C')
    const b = await company('Dept File D')
    const da = await create(a.t.id, 'Alpha', a.owner)
    const db_ = await create(b.t.id, 'Beta', b.owner)
    const c = await makeCommitment(db, a.t.id)
    expect(await failure(fileUnder(c, a.t.id, db_, a.owner))).toMatch(/department_other_company/)
    expect(await failure(fileUnder(c, a.t.id, da, a.owner))).toBeNull()
    await archive(da, a.owner)
    // The row stays for the record; the app reads it as "No department" (live departments only).
    const [kept] = await db.migrator<{ department_id: string }[]>`SELECT department_id::text FROM register.commitment_department WHERE commitment_id = ${c}`
    expect(kept).toEqual({ department_id: da })
    expect(await m.reg.asRegisterTenant(ctxOf(a.t.id, a.owner), (tx) => m.filter.commitmentDepartmentIn(tx, c))).toBeNull()
    const c2 = await makeCommitment(db, a.t.id)
    expect(await failure(fileUnder(c2, a.t.id, da, a.owner))).toMatch(/department_archived/)
  })
})

describe('the app reads', () => {
  it('membershipsOf counts live departments with the seat; the People reads list them', async () => {
    const c = await company('Dept Reads')
    const before = (await m.tenant.membershipsOf(c.owner)).find((x) => x.organizationId === c.t.id)
    expect(before?.departments).toBe(0)
    const u = await create(c.t.id, 'Üretim', c.owner)
    const t = await create(c.t.id, 'Ticaret', c.owner)
    const old = await create(c.t.id, 'Eski', c.owner)
    await archive(old, c.owner)
    await place(c.t.id, c.viewer, u, c.owner)
    await place(c.t.id, c.finance, u, c.owner)
    const after = (await m.tenant.membershipsOf(c.viewer)).find((x) => x.organizationId === c.t.id)
    expect(after?.departments).toBe(2)

    const list = await m.people.departmentsOf(c.t.id)
    expect(list.map((d) => [d.name, d.members])).toEqual([
      ['Ticaret', 0],
      ['Üretim', 2],
    ])
    expect(list.map((d) => d.id)).toEqual([t, u])
    const placed = await m.people.memberDepartmentsOf(c.t.id)
    expect(Object.fromEntries(placed)).toEqual({ [c.viewer]: u, [c.finance]: u })

    // A person who leaves the company is not in the department any more, whatever row remains.
    await db.migrator`DELETE FROM auth.member WHERE organization_id = ${c.t.id} AND user_id = ${c.finance}`
    expect([...(await m.people.memberDepartmentsOf(c.t.id)).keys()]).toEqual([c.viewer])
    expect((await m.people.departmentsOf(c.t.id)).find((d) => d.id === u)?.members).toBe(1)
  })

  it('the spend match rule: a team named like the department, trimmed and case ignored', async () => {
    const c = await company('Dept Spend')
    const d = await create(c.t.id, 'Research', c.owner)
    await create(c.t.id, 'Platform', c.owner)
    const teams = (f: ReturnType<typeof m.filter.deptFilterOf>) =>
      m.reg.asRegisterTenant(ctxOf(c.t.id, c.owner), (tx) =>
        m.reg.rows<{ team_ref: string | null }>(
          tx,
          m.reg.raw`select team_ref from (values ('Research'), (' research '), ('Platform'), ('Sales'), (null)) as u(team_ref) where ${m.filter.teamDeptCondition(f)} order by team_ref nulls last`,
        ),
      )
    expect((await teams(m.filter.deptFilterOf(d))).map((r) => r.team_ref)).toEqual([' research ', 'Research'])
    expect((await teams(m.filter.deptFilterOf('none'))).map((r) => r.team_ref)).toEqual(['Sales', null])
    expect(await teams(m.filter.deptFilterOf(undefined))).toHaveLength(5)
  })
})
