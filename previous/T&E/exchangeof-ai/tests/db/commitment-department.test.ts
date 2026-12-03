/* A commitment's department in the database (0208_commitment_department.sql; Round 3 · Stage 3,
   lane A). The 0107 department rules themselves are proven in tests/db/departments.test.ts.

   Proven against a real clone of the migrated template, through the doors the application uses —
   `db.as('app_staff', { userId })` is `asStaff(session.userId)`, `db.as('app_tenant', { tenantId })`
   is a page's tenant session:
     · an owner, an admin or a finops seat of the company files a commitment under a department;
       finance, a viewer, a session with no person and another company's owner do not
       (`commitment_department_by_writer`, 42501) — the holders of register.commitment.write
       (tests/unit/lib/roles.test.ts holds the trigger's list to PERMS);
     · the commitment and the department are of the same company (`commitment_other_company`,
       `department_other_company`); nothing new is filed under an archived department
       (`department_archived`), but a row filed earlier keeps pointing at it for the record;
     · a row moves between departments (UPDATE department_id) and is removed (DELETE, "No
       department") by a writer; the commitment and the company of a row never move
       (`commitment_department_immutable`); at most one row per commitment (23505);
     · class S (0023): the tenant role reads its own rows and writes nothing; another company's
       session sees none of them; the regulator and the staff read every row;
     · the row goes with its commitment (ON DELETE CASCADE) and is not a term of it: filing changes
       neither the commitment's version nor its verification. */
import { describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('commitment_department')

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

/** A customer company: an owner, an admin, a finops seat, a finance seat and a viewer. */
async function company(name: string) {
  const t = await makeTenant(db, { name, kybTier: 'T0' })
  const owner = await makeUser(db, { name: `${name} Owner` })
  const admin = await makeUser(db, { name: `${name} Admin` })
  const finops = await makeUser(db, { name: `${name} FinOps` })
  const finance = await makeUser(db, { name: `${name} Finance` })
  const viewer = await makeUser(db, { name: `${name} Viewer` })
  await addMember(db, t.id, owner, 'owner')
  await addMember(db, t.id, admin, 'admin')
  await addMember(db, t.id, finops, 'finops')
  await addMember(db, t.id, finance, 'finance')
  await addMember(db, t.id, viewer, 'viewer')
  return { t, owner, admin, finops, finance, viewer }
}

const department = (tenantId: string, name: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) => tx<{ id: string }[]>`INSERT INTO core.department (tenant_id, name) VALUES (${tenantId}, ${name}) RETURNING id::text`).then((r) => r[0]!.id)

const archive = (id: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) => tx`UPDATE core.department SET archived_at = ops.now() WHERE id = ${id}`)

const file = (commitmentId: string, tenantId: string, departmentId: string, by: string | null) =>
  db.as('app_staff', { userId: by }, (tx) =>
    tx`INSERT INTO register.commitment_department (commitment_id, tenant_id, department_id) VALUES (${commitmentId}, ${tenantId}, ${departmentId})`,
  )

const move = (commitmentId: string, departmentId: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) => tx`UPDATE register.commitment_department SET department_id = ${departmentId} WHERE commitment_id = ${commitmentId}`)

const unfile = (commitmentId: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) => tx`DELETE FROM register.commitment_department WHERE commitment_id = ${commitmentId}`)

const labelOf = async (commitmentId: string): Promise<string | null> => {
  const rows = await db.migrator<{ department_id: string }[]>`SELECT department_id::text FROM register.commitment_department WHERE commitment_id = ${commitmentId}`
  return rows[0]?.department_id ?? null
}

describe('who files a commitment under a department', () => {
  it('an owner, an admin and a finops seat do; finance, a viewer, no person and another company’s owner do not', async () => {
    const c = await company('CD Writers')
    const o = await company('CD Writers Other')
    const d = await department(c.t.id, 'Üretim', c.owner)
    const [c1, c2, c3, c4] = await Promise.all([makeCommitment(db, c.t.id), makeCommitment(db, c.t.id), makeCommitment(db, c.t.id), makeCommitment(db, c.t.id)])
    expect(await failure(file(c1!, c.t.id, d, c.owner))).toBeNull()
    expect(await failure(file(c2!, c.t.id, d, c.admin))).toBeNull()
    expect(await failure(file(c3!, c.t.id, d, c.finops))).toBeNull()
    expect(await failure(file(c4!, c.t.id, d, c.finance))).toMatch(/^42501 commitment_department_by_writer/)
    expect(await failure(file(c4!, c.t.id, d, c.viewer))).toMatch(/^42501 commitment_department_by_writer/)
    expect(await failure(file(c4!, c.t.id, d, o.owner))).toMatch(/^42501 commitment_department_by_writer/)
    expect(await failure(file(c4!, c.t.id, d, null))).toMatch(/^42501/)
    expect(await labelOf(c4!)).toBeNull()
    // at most one department per commitment
    expect(await failure(file(c1!, c.t.id, d, c.owner))).toMatch(/^23505/)
  })

  it('the tenant role reads its own rows and writes nothing (class S)', async () => {
    const c = await company('CD Tenant')
    const d = await department(c.t.id, 'Ticaret', c.owner)
    const d2 = await department(c.t.id, 'Üretim', c.owner)
    const com = await makeCommitment(db, c.t.id)
    const unfiled = await makeCommitment(db, c.t.id)
    await file(com, c.t.id, d, c.owner)
    const tenant = { tenantId: c.t.id, userId: c.owner, roleSlug: 'owner' }
    const seen = await db.as('app_tenant', tenant, (tx) => tx<{ commitment_id: string; department_id: string }[]>`SELECT commitment_id::text, department_id::text FROM register.commitment_department`)
    expect(seen).toEqual([{ commitment_id: com, department_id: d }])
    expect(await failure(db.as('app_tenant', tenant, (tx) => tx`INSERT INTO register.commitment_department (commitment_id, tenant_id, department_id) VALUES (${unfiled}, ${c.t.id}, ${d})`))).toMatch(/^42501/)
    expect(await failure(db.as('app_tenant', tenant, (tx) => tx`UPDATE register.commitment_department SET department_id = ${d2} WHERE commitment_id = ${com}`))).toMatch(/^42501/)
    expect(await failure(db.as('app_tenant', tenant, (tx) => tx`DELETE FROM register.commitment_department WHERE commitment_id = ${com}`))).toMatch(/^42501/)
    expect(await labelOf(com)).toBe(d)
  })
})

describe('the same company, a live department', () => {
  it('refuses another company’s commitment or department, and an archived department for a new filing', async () => {
    const c = await company('CD Company')
    const o = await company('CD Company Other')
    const mine = await department(c.t.id, 'Mine', c.owner)
    const theirs = await department(o.t.id, 'Theirs', o.owner)
    const com = await makeCommitment(db, c.t.id)
    const theirCom = await makeCommitment(db, o.t.id)
    expect(await failure(file(com, c.t.id, theirs, c.owner))).toMatch(/^42501 department_other_company/)
    expect(await failure(file(theirCom, c.t.id, mine, c.owner))).toMatch(/^42501 commitment_other_company/)
    // a row claiming the other company's tenant_id for my commitment is refused too
    expect(await failure(file(com, o.t.id, theirs, o.owner))).toMatch(/^42501 commitment_other_company/)
    const gone = await department(c.t.id, 'Gone', c.owner)
    await archive(gone, c.owner)
    expect(await failure(file(com, c.t.id, gone, c.owner))).toMatch(/^42501 department_archived/)
    expect(await labelOf(com)).toBeNull()
  })

  it('a row filed earlier keeps pointing at a department that is later archived, and cannot be moved onto one', async () => {
    const c = await company('CD Kept')
    const d = await department(c.t.id, 'Research', c.owner)
    const live = await department(c.t.id, 'Platform', c.owner)
    const com = await makeCommitment(db, c.t.id)
    await file(com, c.t.id, d, c.finops)
    await archive(d, c.admin)
    expect(await labelOf(com)).toBe(d)
    const other = await makeCommitment(db, c.t.id)
    await file(other, c.t.id, live, c.owner)
    expect(await failure(move(other, d, c.owner))).toMatch(/^42501 department_archived/)
    expect(await labelOf(other)).toBe(live)
  })
})

describe('moving and removing the label', () => {
  it('a writer moves a commitment between departments and removes the label; the commitment and the company never move', async () => {
    const c = await company('CD Move')
    const o = await company('CD Move Other')
    const a = await department(c.t.id, 'A', c.owner)
    const b = await department(c.t.id, 'B', c.owner)
    const com = await makeCommitment(db, c.t.id)
    const second = await makeCommitment(db, c.t.id)
    await file(com, c.t.id, a, c.owner)
    expect(await failure(move(com, b, c.viewer))).toMatch(/^42501 commitment_department_by_writer/)
    expect(await failure(move(com, b, o.owner))).toMatch(/^42501 commitment_department_by_writer/)
    expect(await failure(move(com, b, c.finops))).toBeNull()
    expect(await labelOf(com)).toBe(b)
    // the commitment and the company of a row are not writable by staff (column grants), and the
    // trigger refuses them on top (the migrator reaches the trigger)
    expect(await failure(db.as('app_staff', { userId: c.owner }, (tx) => tx`UPDATE register.commitment_department SET commitment_id = ${second} WHERE commitment_id = ${com}`))).toMatch(/^42501/)
    expect(await failure(db.migrator`UPDATE register.commitment_department SET commitment_id = ${second} WHERE commitment_id = ${com}`)).toMatch(/^42501 commitment_department_immutable/)
    expect(await failure(db.migrator`UPDATE register.commitment_department SET tenant_id = ${o.t.id} WHERE commitment_id = ${com}`)).toMatch(/^42501 commitment_department_immutable/)
    expect(await failure(unfile(com, c.finance))).toMatch(/^42501 commitment_department_by_writer/)
    expect(await failure(unfile(com, c.admin))).toBeNull()
    expect(await labelOf(com)).toBeNull()
  })

  it('is not a term of the commitment: filing changes neither its version nor its verification; the row goes with the commitment', async () => {
    const c = await company('CD Term')
    const d = await department(c.t.id, 'Ops', c.owner)
    const com = await makeCommitment(db, c.t.id)
    const before = (await db.migrator<{ version: number; data_quality: string }[]>`SELECT version, data_quality::text FROM register.commitment WHERE id = ${com}`)[0]!
    await file(com, c.t.id, d, c.owner)
    await move(com, d, c.owner)
    const after = (await db.migrator<{ version: number; data_quality: string }[]>`SELECT version, data_quality::text FROM register.commitment WHERE id = ${com}`)[0]!
    expect(after).toEqual(before)
    expect(after.data_quality).toBe('verified')
    await db.migrator`DELETE FROM register.commitment WHERE id = ${com}`
    expect(await labelOf(com)).toBeNull()
  })
})

describe('who reads', () => {
  it('another company’s session sees nothing; the regulator and the staff read every row', async () => {
    const a = await company('CD Read A')
    const b = await company('CD Read B')
    const da = await department(a.t.id, 'Alpha', a.owner)
    const dbb = await department(b.t.id, 'Beta', b.owner)
    const ca = await makeCommitment(db, a.t.id)
    const cb = await makeCommitment(db, b.t.id)
    await file(ca, a.t.id, da, a.owner)
    await file(cb, b.t.id, dbb, b.owner)
    const ids = (rows: { commitment_id: string }[]) => rows.map((r) => r.commitment_id).sort()
    const mine = await db.as('app_tenant', { tenantId: b.t.id, userId: b.viewer, roleSlug: 'viewer' }, (tx) => tx<{ commitment_id: string }[]>`SELECT commitment_id::text FROM register.commitment_department`)
    expect(ids(mine)).toEqual([cb])
    const none = await db.as('app_tenant', { tenantId: b.t.id, userId: b.owner, roleSlug: 'owner' }, (tx) => tx<{ commitment_id: string }[]>`SELECT commitment_id::text FROM register.commitment_department WHERE tenant_id = ${a.t.id}`)
    expect(none).toHaveLength(0)
    const both = [ca, cb].sort()
    const regulator = await db.as('app_regulator', {}, (tx) => tx<{ commitment_id: string }[]>`SELECT commitment_id::text FROM register.commitment_department WHERE commitment_id IN (${ca}, ${cb})`)
    expect(ids(regulator)).toEqual(both)
    const staff = await db.as('app_staff', { userId: null }, (tx) => tx<{ commitment_id: string }[]>`SELECT commitment_id::text FROM register.commitment_department WHERE commitment_id IN (${ca}, ${cb})`)
    expect(ids(staff)).toEqual(both)
  })
})
