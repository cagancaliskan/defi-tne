/* The UBO_NAME_KEY rotation on a database (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; CONNECT LIST
   row 5 names the variables; docs/runbooks/secret-rotation.md). scripts/rotate-ubo-name-key.ts moves every hash the
   venue can re-make from the previous key to the current one — a person's own identity hash (core.personal_identity)
   and a person's own owner row (compliance.kyb_ubo of a subject_kind = 'person' check) — leaves a row under neither
   key alone, only counts a company's owner rows (their names are not kept), is idempotent, changes nothing on a dry
   run, and does NOT move identity_version (0050 bumps it on a changed person_hash; a rotated key changes no person,
   so 0909 must not refuse to clear the person's open check afterwards). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { uboNameHash } from '../../domain/identity/ubo-name'
import { rotateUboNameKey } from '../../scripts/rotate-ubo-name-key'
import { testDatabase } from '../helpers/db'
import { makeTenant } from '../helpers/factories'

const db = testDatabase('ubo_name_key_rotation')

const OLD = 'o'.repeat(40)
const NEW = 'n'.repeat(40)
const keys = { current: NEW, previous: OLD }
const quiet = () => {}

const PERSON = { name: 'Deniz Kaya', dob: '1990-05-04', nationality: 'TR' }
const personInput = `${PERSON.name} | ${PERSON.dob} | ${PERSON.nationality}`

type Person = { tenantId: string; checkId: string; uboId: string }
let moved: Person
let already: Person
let stranger: Person
let companyUboId: string

async function personalAccount(personHash: string, ownerHash: string): Promise<Person> {
  const t = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'TR' })
  await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
  await db.migrator`
    INSERT INTO core.personal_identity (tenant_id, legal_name, date_of_birth, nationality, residence, person_hash)
    VALUES (${t.id}, ${PERSON.name}, ${PERSON.dob}::date, ${PERSON.nationality}, 'TR', ${personHash})`
  const [check] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status) VALUES (${t.id}, 'T1', 'pending') RETURNING id::text AS id`
  const [ubo] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct) VALUES (${t.id}, ${check!.id}::uuid, ${ownerHash}, 100)
    RETURNING id::text AS id`
  return { tenantId: t.id, checkId: check!.id, uboId: ubo!.id }
}

async function state(p: Person): Promise<{ personHash: string; version: number; subjectKind: string; nameHash: string }> {
  const [r] = await db.migrator<{ person_hash: string; identity_version: number; subject_kind: string; name_hash: string }[]>`
    SELECT p.person_hash, p.identity_version, k.subject_kind, u.name_hash
      FROM core.personal_identity p
      JOIN compliance.kyb_check k ON k.id = ${p.checkId}::uuid
      JOIN compliance.kyb_ubo u ON u.id = ${p.uboId}::uuid
     WHERE p.tenant_id = ${p.tenantId}::uuid`
  return { personHash: r!.person_hash.trim(), version: r!.identity_version, subjectKind: r!.subject_kind, nameHash: r!.name_hash.trim() }
}

beforeAll(async () => {
  moved = await personalAccount(uboNameHash(personInput, OLD), uboNameHash(PERSON.name, OLD))
  already = await personalAccount(uboNameHash(personInput, NEW), uboNameHash(PERSON.name, NEW))
  stranger = await personalAccount('a'.repeat(64), 'b'.repeat(64))
  // a company's check with an owner the vendor reported: no name is kept, so nothing can be re-made
  const company = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'TR' })
  const [check] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status) VALUES (${company.id}, 'T2', 'pending') RETURNING id::text AS id`
  const [ubo] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct) VALUES (${company.id}, ${check!.id}::uuid, ${uboNameHash('Ayşe Demir', OLD)}, 40)
    RETURNING id::text AS id`
  companyUboId = ubo!.id
}, 60_000)

afterAll(async () => {
  await db.truncateAll().catch(() => {})
})

describe('scripts/rotate-ubo-name-key.ts on a clone', () => {
  it('the fixtures are what the trigger says: person checks for personal accounts, version 1', async () => {
    for (const p of [moved, already, stranger]) {
      const s = await state(p)
      expect(s.subjectKind).toBe('person')
      expect(s.version).toBe(1)
    }
  })

  it('a dry run counts the moves and changes nothing', async () => {
    const before = await state(moved)
    const report = await rotateUboNameKey({ sql: db.migrator, keys, dryRun: true, log: quiet })
    expect(report.dryRun).toBe(true)
    expect(report.personIdentity).toEqual({ examined: 3, rehashed: 1, current: 1, unknown: 1 })
    expect(report.personOwner).toEqual({ examined: 3, rehashed: 1, current: 1, unknown: 1 })
    expect(report.companyOwnersNotRehashable).toBe(1)
    expect(await state(moved)).toEqual(before)
  })

  it('moves the hashes under the previous key to the current one, and only those, without moving the identity version', async () => {
    const report = await rotateUboNameKey({ sql: db.migrator, keys, log: quiet })
    expect(report.personIdentity).toEqual({ examined: 3, rehashed: 1, current: 1, unknown: 1 })
    expect(report.personOwner).toEqual({ examined: 3, rehashed: 1, current: 1, unknown: 1 })
    expect(report.companyOwnersNotRehashable).toBe(1)

    const m = await state(moved)
    expect(m.personHash).toBe(uboNameHash(personInput, NEW))
    expect(m.nameHash).toBe(uboNameHash(PERSON.name, NEW))
    expect(m.version).toBe(1)

    const a = await state(already)
    expect(a.personHash).toBe(uboNameHash(personInput, NEW))
    expect(a.nameHash).toBe(uboNameHash(PERSON.name, NEW))
    expect(a.version).toBe(1)

    const s = await state(stranger)
    expect(s.personHash).toBe('a'.repeat(64))
    expect(s.nameHash).toBe('b'.repeat(64))

    const [c] = await db.migrator<{ name_hash: string }[]>`SELECT name_hash FROM compliance.kyb_ubo WHERE id = ${companyUboId}::uuid`
    expect(c!.name_hash.trim()).toBe(uboNameHash('Ayşe Demir', OLD))
  })

  it('is idempotent: a second run moves nothing', async () => {
    const report = await rotateUboNameKey({ sql: db.migrator, keys, log: quiet })
    expect(report.personIdentity).toEqual({ examined: 3, rehashed: 0, current: 2, unknown: 1 })
    expect(report.personOwner).toEqual({ examined: 3, rehashed: 0, current: 2, unknown: 1 })
  })

  it('the integrity trigger is back on afterwards: a changed person still moves the version', async () => {
    await db.migrator`UPDATE core.personal_identity SET person_hash = ${'c'.repeat(64)} WHERE tenant_id = ${moved.tenantId}::uuid`
    expect((await state(moved)).version).toBe(2)
    const [t] = await db.migrator<{ enabled: string }[]>`
      SELECT tgenabled AS enabled FROM pg_trigger WHERE tgrelid = 'core.personal_identity'::regclass AND tgname = 'personal_identity_assert'`
    expect(t!.enabled).toBe('O')
  })

  it('refuses to run without a previous key', async () => {
    await expect(rotateUboNameKey({ sql: db.migrator, keys: { current: NEW, previous: null }, log: quiet })).rejects.toThrow(/UBO_NAME_KEY_PREVIOUS/)
  })
})
