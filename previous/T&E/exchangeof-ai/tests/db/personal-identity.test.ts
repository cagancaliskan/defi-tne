/* A person's identity (0049_personal_identity.sql; W2-L7; DECISIONS-SPEC D10, J25, J29, J30, J42).

   Pinned over the migrated template:
     · the tenant reads its own row and no other; a desk (app_staff) session reads nothing —
       42501, loud; app_compliance and the regulator read;
     · the ONE writer, `core.save_personal_identity`, refuses a non-owner and a company account;
       no runtime role writes the table directly;
     · above T0, a changed tax identifier opens ONE `identity_change` check (not two), and a
       changed name opens exactly one — 0044's `legal_name_change`, through display_name (J42);
     · `personal_identity_complete` is true only with every T1 field and the own-account
       statement at the version in force (J29); a tenant session asks only about itself (J30);
     · the sign-up's declarations are required on a new application (runtime roles), never
       on the migrator's. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeDocument, makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('personal_identity')

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? ''} ${err.message ?? ''}`.trim()
  }
}

let n = 0
async function personal(tier: 'T0' | 'T1' = 'T0'): Promise<{ t: TenantRow; owner: string }> {
  const t = await makeTenant(db, { name: `Person ${++n}`, kybTier: tier })
  await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
  const owner = await makeUser(db, { name: `Person ${n}` })
  await addMember(db, t.id, owner, 'owner')
  return { t, owner }
}

const save = (tenantId: string, userId: string, over: Partial<{ name: string; tax: string; dob: string }> = {}) =>
  db.as('app_staff', { userId }, (tx) =>
    tx`SELECT core.save_personal_identity(${tenantId}::uuid, ${over.name ?? 'Deniz Kaya'}, ${over.dob ?? '1990-04-12'}::date, 'TR', 'TR',
          'tr_tckn', ${over.tax ?? '10000000146'}, NULL, ${'b'.repeat(64)}, NULL::uuid)`,
  )

let A: { t: TenantRow; owner: string }
let B: { t: TenantRow; owner: string }

beforeAll(async () => {
  A = await personal()
  B = await personal()
  await save(A.t.id, A.owner)
  await save(B.t.id, B.owner, { name: 'Ali Kaya', tax: '10000000146' })
})

describe('who reads a person', () => {
  it('the account reads its own row, and no other', async () => {
    const rows = await db.as('app_tenant', { tenantId: A.t.id }, (tx) => tx<{ tenant_id: string }[]>`SELECT tenant_id::text FROM core.personal_identity`)
    expect(rows.map((r) => r.tenant_id)).toEqual([A.t.id])
  })

  it('a desk session reads nothing — 42501, not an empty answer', async () => {
    expect(await failure(db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx`SELECT legal_name FROM core.personal_identity`))).toMatch(/42501|permission denied/)
  })

  it('compliance and the regulator read', async () => {
    const c = await db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM core.personal_identity`)
    expect(c[0].n).toBeGreaterThanOrEqual(2)
    const r = await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM core.personal_identity`)
    expect(r[0].n).toBeGreaterThanOrEqual(2)
  })
})

describe('the one writer', () => {
  it('refuses a non-owner and a company account', async () => {
    const stranger = await makeUser(db)
    expect(await failure(save(A.t.id, stranger))).toMatch(/personal_identity_owner_only/)
    const company = await makeTenant(db)
    const owner = await makeUser(db)
    await addMember(db, company.id, owner, 'owner')
    expect(await failure(save(company.id, owner))).toMatch(/personal_identity_personal_only/)
  })

  it('no runtime role writes the table directly', async () => {
    expect(await failure(db.as('app_tenant', { tenantId: A.t.id, userId: A.owner }, (tx) => tx`UPDATE core.personal_identity SET legal_name = 'X' WHERE tenant_id = ${A.t.id}`))).toMatch(/42501|permission denied/)
    expect(await failure(db.as('app_staff', { userId: A.owner }, (tx) => tx`UPDATE core.personal_identity SET legal_name = 'X' WHERE tenant_id = ${A.t.id}`))).toMatch(/42501|permission denied/)
  })

  it('does not refuse a second account with the same tax number (J31: a flag, never a refusal)', async () => {
    const rows = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM core.personal_identity WHERE tax_id = '10000000146'`
    expect(rows[0].n).toBeGreaterThanOrEqual(2)
  })
})

describe('re-verification above T0 (J42)', () => {
  it('a changed tax identifier opens one identity_change check; a second change, still one', async () => {
    const p = await personal('T1')
    await save(p.t.id, p.owner)
    await save(p.t.id, p.owner, { tax: '1234567890' })
    await save(p.t.id, p.owner, { tax: '9876543217' })
    const rows = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.kyb_check WHERE tenant_id = ${p.t.id} AND event_trigger = 'identity_change' AND status = 'pending'`
    expect(rows[0].n).toBe(1)
  })

  it('a changed name opens exactly one check: 0044\'s, through display_name', async () => {
    const p = await personal('T1')
    await save(p.t.id, p.owner)
    await save(p.t.id, p.owner, { name: 'Deniz Yılmaz' })
    await db.as('app_staff', { userId: p.owner }, (tx) => tx`UPDATE core.tenant SET display_name = 'Deniz Yılmaz' WHERE id = ${p.t.id}`)
    const rows = await db.migrator<{ event_trigger: string }[]>`SELECT event_trigger FROM compliance.kyb_check WHERE tenant_id = ${p.t.id} AND status = 'pending'`
    expect(rows.map((r) => r.event_trigger)).toEqual(['legal_name_change'])
  })
})

/* SECURITY-R2 SEC2-009 (0050): the re-verification check is opened AFTER the row is written, so
   0908's duplicate flag compares the person as they are now; and the identity has a version that
   0909 compares at clear. */
describe('0050: the check reads the new identity, and the identity has a version', () => {
  const version = async (tenantId: string) =>
    (await db.migrator<{ v: number }[]>`SELECT identity_version AS v FROM core.personal_identity WHERE tenant_id = ${tenantId}`)[0].v

  // A person key of its own for each person here: the file's `save` shares one, which would flag
  // every check whatever the tax identifier said.
  const saveKeyed = (tenantId: string, userId: string, tax: string, key: string) =>
    db.as('app_staff', { userId }, (tx) =>
      tx`SELECT core.save_personal_identity(${tenantId}::uuid, 'Deniz Kaya', '1990-04-12'::date, 'TR', 'TR', 'tr_tckn', ${tax}, NULL, ${key.repeat(64)}, NULL::uuid)`,
    )

  it('a tax identifier moved onto another account\'s opens a check that IS flagged (P2)', async () => {
    const holder = await personal('T1')
    await saveKeyed(holder.t.id, holder.owner, '12345678950', 'c')
    const mover = await personal('T1')
    await saveKeyed(mover.t.id, mover.owner, '98765432104', 'd')
    await saveKeyed(mover.t.id, mover.owner, '12345678950', 'd')
    const rows = await db.migrator<{ duplicate_identity: boolean }[]>`
      SELECT duplicate_identity FROM compliance.kyb_check WHERE tenant_id = ${mover.t.id} AND event_trigger = 'identity_change'`
    expect(rows).toEqual([{ duplicate_identity: true }])
  })

  it('the version starts at one, moves with the identity, and not with a trading name or the statement', async () => {
    const p = await personal()
    await save(p.t.id, p.owner)
    expect(await version(p.t.id)).toBe(1)
    await save(p.t.id, p.owner)
    expect(await version(p.t.id)).toBe(1)
    await save(p.t.id, p.owner, { dob: '1991-04-12' })
    expect(await version(p.t.id)).toBe(2)
    await db.as('app_staff', { userId: p.owner }, (tx) =>
      tx`SELECT core.save_personal_identity(${p.t.id}::uuid, 'Deniz Kaya', '1991-04-12'::date, 'TR', 'TR', 'tr_tckn', '10000000146', 'Kaya Danışmanlık', ${'b'.repeat(64)}, NULL::uuid)`,
    )
    const doc = await makeDocument(db, p.t.id, 'own_account_statement')
    await db.as('app_staff', { userId: p.owner }, (tx) => tx`SELECT core.declare_own_account(${p.t.id}::uuid, 'v1', ${doc}::uuid)`)
    expect(await version(p.t.id)).toBe(2)
  })

  it('the registry path\'s two columns exist, and a registry name carries no line break', async () => {
    const [w] = await db.migrator<{ id: string }[]>`
      INSERT INTO core.waitlist_entry (email, company, account_kind, admission_basis, registration_number)
      VALUES (${`reg-${++n}@example.com`}, 'Demir Yazılım', 'company', 'representative_check', '0123-4567') RETURNING id::text`
    expect(
      await failure(db.as('app_staff', {}, (tx) => tx`UPDATE core.waitlist_entry SET registry_legal_name = 'Demir Yazılım Ltd', representative_identity_matched_at = ops.now() WHERE id = ${w.id}`)),
    ).toBeNull()
    expect(await failure(db.migrator`UPDATE core.waitlist_entry SET registry_legal_name = ${'Demir\nBcc: x'} WHERE id = ${w.id}`)).toMatch(/waitlist_registry_legal_name_clean/)
  })
})

describe('complete means every T1 field and the statement at the version in force (J29, J30)', () => {
  it('false before the statement, true after it at v1, false at an old version', async () => {
    const p = await personal()
    await save(p.t.id, p.owner)
    const complete = async () => (await db.as('app_staff', {}, (tx) => tx<{ c: boolean }[]>`SELECT core.personal_identity_complete(${p.t.id}::uuid) AS c`))[0].c
    const details = async () => (await db.as('app_staff', {}, (tx) => tx<{ c: boolean }[]>`SELECT core.personal_details_complete(${p.t.id}::uuid) AS c`))[0].c
    expect(await details()).toBe(true)
    expect(await complete()).toBe(false)
    const doc = await makeDocument(db, p.t.id, 'own_account_statement')
    await db.as('app_staff', { userId: p.owner }, (tx) => tx`SELECT core.declare_own_account(${p.t.id}::uuid, 'v1', ${doc}::uuid)`)
    expect(await complete()).toBe(true)
    await db.as('app_staff', { userId: p.owner }, (tx) => tx`SELECT core.declare_own_account(${p.t.id}::uuid, 'v0', ${doc}::uuid)`)
    expect(await complete()).toBe(false)
  })

  it('a tenant session asks only about itself', async () => {
    const own = await db.as('app_tenant', { tenantId: A.t.id }, (tx) => tx<{ c: boolean }[]>`SELECT core.personal_details_complete(${A.t.id}::uuid) AS c`)
    const other = await db.as('app_tenant', { tenantId: A.t.id }, (tx) => tx<{ c: boolean }[]>`SELECT core.personal_details_complete(${B.t.id}::uuid) AS c`)
    expect(own[0].c).toBe(true)
    expect(other[0].c).toBe(false)
  })

  it('the statement follows the details', async () => {
    const p = await personal()
    const doc = await makeDocument(db, p.t.id, 'own_account_statement')
    expect(await failure(db.as('app_staff', { userId: p.owner }, (tx) => tx`SELECT core.declare_own_account(${p.t.id}::uuid, 'v1', ${doc}::uuid)`))).toMatch(/personal_details_first/)
  })
})

describe("the sign-up's declarations (0049 §6)", () => {
  const insert = (fields: { kind: string; basis: string; acts?: boolean; business?: boolean; reg?: string | null }) =>
    db.as('app_staff', {}, (tx) =>
      tx`INSERT INTO core.waitlist_entry (email, company, account_kind, admission_basis, registration_number, acts_for_company_declared_at, business_use_declared_at)
         VALUES (${`w-${++n}@example.com`}, 'Applicant', ${fields.kind}::core.account_kind, ${fields.basis}, ${fields.reg ?? null},
                 ${fields.acts ? new Date('2026-09-25T09:00:00Z') : null}, ${fields.business ? new Date('2026-09-25T09:00:00Z') : null})`,
    )

  it('a person without the business-use tick, a company without "I can act for it", the registry path without a number: refused', async () => {
    expect(await failure(insert({ kind: 'personal', basis: 'personal_email' }))).toMatch(/waitlist_declaration_missing/)
    expect(await failure(insert({ kind: 'company', basis: 'domain_proof' }))).toMatch(/waitlist_declaration_missing/)
    expect(await failure(insert({ kind: 'company', basis: 'representative_check', acts: true }))).toMatch(/waitlist_declaration_missing/)
    expect(await failure(insert({ kind: 'personal', basis: 'domain_proof', business: true }))).toMatch(/waitlist_basis_mismatch/)
  })

  it('with their declarations: accepted; the migrator (seed, fixtures) is exempt', async () => {
    expect(await failure(insert({ kind: 'personal', basis: 'personal_email', business: true }))).toBeNull()
    expect(await failure(insert({ kind: 'company', basis: 'representative_check', acts: true, reg: '0123-4567' }))).toBeNull()
    expect(await failure(db.migrator`INSERT INTO core.waitlist_entry (email, company) VALUES (${`legacy-${++n}@example.com`}, 'Legacy')`)).toBeNull()
  })
})
