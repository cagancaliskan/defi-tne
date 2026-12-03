/* KYC for a person, and the duplicate-person flag (0908_person_kyc.sql; W2-L7; DECISIONS-SPEC
   D10, J10, J31).

   Pinned:
     · a desk session (app_staff) reads a check's `subject_kind` and is refused (42501) the
       identity document and the duplicate flag — app_compliance reads them;
     · a check about a personal account is `subject_kind = 'person'`, whoever inserts it;
     · a person already on another account (same tax identifier) is flagged on insert, and the
       flagged check cannot be cleared; a unique person's can;
     · nobody changes the flag or the kind after insert;
     · a person is a screen subject. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('person_kyc_perimeter')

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
async function person(tax: string): Promise<TenantRow> {
  const t = await makeTenant(db, { name: `P ${++n}` })
  await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
  const owner = await makeUser(db)
  await addMember(db, t.id, owner, 'owner')
  await db.as('app_staff', { userId: owner }, (tx) =>
    tx`SELECT core.save_personal_identity(${t.id}::uuid, ${`Person ${n}`}, '1990-01-01'::date, 'TR', 'TR', 'tr_tckn', ${tax}, NULL, NULL, NULL::uuid)`,
  )
  return t
}

/** A T1 check, inserted the way onboarding does: as app_staff. */
const check = (tenantId: string) =>
  db.as('app_staff', {}, async (tx) => {
    const [r] = await tx<{ id: string }[]>`
      INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, id_document_kind, id_document_country)
      VALUES (${tenantId}, 'T1', 'pending', 'national_id', 'TR') RETURNING id::text`
    return r.id
  })

let first: TenantRow
let dup: TenantRow
let unique: TenantRow
let firstCheck: string
let dupCheck: string
let uniqueCheck: string

beforeAll(async () => {
  first = await person('10000000146')
  firstCheck = await check(first.id)
  dup = await person('10000000146')
  dupCheck = await check(dup.id)
  unique = await person('12345678950')
  uniqueCheck = await check(unique.id)
})

describe('who reads a person\'s check', () => {
  it('a desk session reads the kind, and is refused the document and the flag', async () => {
    const kind = await db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx<{ subject_kind: string }[]>`SELECT subject_kind FROM compliance.kyb_check WHERE id = ${dupCheck}`)
    expect(kind[0].subject_kind).toBe('person')
    expect(await failure(db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx`SELECT id_document_kind FROM compliance.kyb_check WHERE id = ${dupCheck}`))).toMatch(/42501|permission denied/)
    expect(await failure(db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx`SELECT duplicate_identity FROM compliance.kyb_check WHERE id = ${dupCheck}`))).toMatch(/42501|permission denied/)
  })

  it('compliance reads them', async () => {
    const r = await db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx<{ id_document_kind: string; duplicate_identity: boolean }[]>`SELECT id_document_kind, duplicate_identity FROM compliance.kyb_check WHERE id = ${dupCheck}`)
    expect(r[0]).toEqual({ id_document_kind: 'national_id', duplicate_identity: true })
  })
})

describe('J31: one person, one account — a flag, never a refusal at sign-up', () => {
  it('the second account with the same tax number is flagged; the first is not; a unique person is not', async () => {
    const rows = await db.migrator<{ id: string; duplicate_identity: boolean }[]>`
      SELECT id::text, duplicate_identity FROM compliance.kyb_check WHERE id IN (${firstCheck}, ${dupCheck}, ${uniqueCheck})`
    const flag = Object.fromEntries(rows.map((r) => [r.id, r.duplicate_identity]))
    expect(flag).toEqual({ [firstCheck]: false, [dupCheck]: true, [uniqueCheck]: false })
  })

  it('a flagged check cannot be cleared; a unique person\'s can', async () => {
    const clear = (id: string) => db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx`UPDATE compliance.kyb_check SET status = 'cleared', checked_at = ops.now() WHERE id = ${id}`)
    expect(await failure(clear(dupCheck))).toMatch(/duplicate_identity/)
    expect(await failure(clear(uniqueCheck))).toBeNull()
  })

  it('declining a flagged check works', async () => {
    expect(await failure(db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx`UPDATE compliance.kyb_check SET status = 'failed' WHERE id = ${dupCheck}`))).toBeNull()
  })

  it('nobody changes the flag or the kind after insert', async () => {
    expect(await failure(db.as('app_staff', {}, (tx) => tx`UPDATE compliance.kyb_check SET duplicate_identity = false WHERE id = ${dupCheck}`))).toMatch(/kyb_check_subject_fixed/)
    expect(await failure(db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx`UPDATE compliance.kyb_check SET subject_kind = 'entity' WHERE id = ${firstCheck}`))).toMatch(/kyb_check_subject_fixed/)
  })
})

describe('a company\'s check stays an entity\'s, and a person is a screen subject', () => {
  it('subject_kind follows the account', async () => {
    const company = await makeTenant(db)
    const id = await db.as('app_staff', {}, async (tx) => (await tx<{ id: string }[]>`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, subject_kind) VALUES (${company.id}, 'T1', 'pending', 'person') RETURNING id::text`)[0].id)
    const [r] = await db.migrator<{ subject_kind: string; duplicate_identity: boolean }[]>`SELECT subject_kind, duplicate_identity FROM compliance.kyb_check WHERE id = ${id}`
    expect(r).toEqual({ subject_kind: 'entity', duplicate_identity: false })
  })

  it("subject_type 'person' is accepted", async () => {
    expect(await failure(db.as('app_staff', {}, (tx) => tx`INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result) VALUES (${first.id}, 'person', ${`person:${first.id}`}, ARRAY['OFAC']::compliance.sanctions_list[], 'clear')`))).toBeNull()
  })
})

/* SECURITY-R2 SEC2-009 (0909): a person's check is cleared against the person as they are NOW.
   0908's flag was frozen at insert, and nothing stopped an edit after it: submit with variant
   details, re-save the real ones, and the clear went through (P1). */
describe('0909: the clear re-reads the person', () => {
  async function applicant(tax: string): Promise<{ id: string; owner: string }> {
    const t = await makeTenant(db, { name: `Q ${++n}` })
    await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
    const owner = await makeUser(db)
    await addMember(db, t.id, owner, 'owner')
    await resave({ id: t.id, owner }, tax)
    return { id: t.id, owner }
  }
  const resave = (p: { id: string; owner: string }, tax: string) =>
    db.as('app_staff', { userId: p.owner }, (tx) =>
      tx`SELECT core.save_personal_identity(${p.id}::uuid, 'Deniz Kaya', '1990-04-12'::date, 'TR', 'TR', 'tr_tckn', ${tax}, NULL, NULL, NULL::uuid)`,
    )
  const clear = (id: string) =>
    db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx`UPDATE compliance.kyb_check SET status = 'cleared', checked_at = ops.now() WHERE id = ${id}`)

  it('P1: submitted with variant details, then re-saved as somebody already here — the clear is refused', async () => {
    await applicant('20000000008')
    const b = await applicant('30000000006')
    const bCheck = await check(b.id)
    await resave(b, '20000000008')
    expect(await failure(clear(bCheck))).toMatch(/duplicate_identity/)
  })

  it('a person whose details moved after the check opened is not cleared', async () => {
    const c = await applicant('40000000004')
    const cCheck = await check(c.id)
    await resave(c, '50000000002')
    expect(await failure(clear(cCheck))).toMatch(/identity_changed_since_submission/)
  })

  it('copying somebody\'s identity later never blocks theirs', async () => {
    const d = await applicant('60000000000')
    const dCheck = await check(d.id)
    await applicant('60000000000')
    expect(await failure(clear(dCheck))).toBeNull()
  })

  it('the check carries the version it saw, and nobody changes it', async () => {
    const e = await applicant('70000000008')
    await resave(e, '70000000090')
    const eCheck = await check(e.id)
    const [r] = await db.migrator<{ identity_version: number }[]>`SELECT identity_version FROM compliance.kyb_check WHERE id = ${eCheck}`
    expect(r.identity_version).toBe(2)
    expect(await failure(db.as('app_staff', {}, (tx) => tx`UPDATE compliance.kyb_check SET identity_version = 3 WHERE id = ${eCheck}`))).toMatch(/kyb_check_subject_fixed/)
    expect(await failure(clear(eCheck))).toBeNull()
  })
})
