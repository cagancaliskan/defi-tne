/* "Email me weekly" in the database (0207_digest_preference.sql; B1-S N-7; w3-register.md §5.2,
   §9.1). Proven against a real clone of the migrated template, as the application's roles:

     OWN ROW   a person reads and writes their own switch in their own organisation, and nobody
               else's — not a colleague's, not another organisation's;
     STAFF     app_staff reads no row; the regulator reads them all;
     THE JOB   `register.digest_preferences_of(tenant)` answers every row of the organisation to its
               own engine run (tenant session, no person) — and refuses a person's session, another
               organisation's, and every role it is not granted to. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('digest_preference')

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? '?'} ${(err.message ?? '').split(':')[0]}`
  }
}

let org: TenantRow
let elsewhere: TenantRow
let ada: string
let bora: string

beforeAll(async () => {
  org = await makeTenant(db, { kybTier: 'T2', name: 'Northwind Systems' })
  elsewhere = await makeTenant(db, { kybTier: 'T2', name: 'Other Co' })
  ada = await makeUser(db, { name: 'Ada' })
  bora = await makeUser(db, { name: 'Bora' })
  await addMember(db, org.id, ada, 'viewer')
  await addMember(db, org.id, bora, 'finops')
  await addMember(db, elsewhere.id, bora, 'owner')
})

const as = <T>(userId: string | null, fn: (tx: Sql) => Promise<T>, tenantId = org.id) => db.as('app_tenant', { tenantId, userId }, fn)
const set = (userId: string, on: boolean, tenantId = org.id, forUser = userId) =>
  as(userId, (tx) => tx`
    INSERT INTO register.digest_preference (tenant_id, user_id, subscribed) VALUES (${tenantId}, ${forUser}, ${on})
    ON CONFLICT (tenant_id, user_id) DO UPDATE SET subscribed = excluded.subscribed, updated_at = ops.now()`, tenantId)

describe('OWN ROW — a person’s own switch, in their own organisation', () => {
  it('writes, reads and flips their own row', async () => {
    expect(await failure(set(ada, true))).toBeNull()
    expect(await failure(set(ada, false))).toBeNull()
    const mine = await as(ada, (tx) => tx<{ user_id: string; subscribed: boolean }[]>`SELECT user_id::text, subscribed FROM register.digest_preference`)
    expect(mine).toEqual([{ user_id: ada, subscribed: false }])
  })

  it('a colleague’s row is invisible and unwritable', async () => {
    await set(bora, true)
    const seen = await as(ada, (tx) => tx<{ user_id: string }[]>`SELECT user_id::text FROM register.digest_preference`)
    expect(seen.map((r) => r.user_id)).toEqual([ada])
    expect(await failure(set(ada, false, org.id, bora))).toMatch(/^42501 /)
    const moved = await as(ada, (tx) => tx`UPDATE register.digest_preference SET subscribed = false WHERE user_id = ${bora}`)
    expect(moved.count).toBe(0)
  })

  it('another organisation’s row is not written from this one, and one person has one row per organisation', async () => {
    expect(await failure(set(bora, true, org.id, bora))).toBeNull()
    expect(await failure(as(bora, (tx) => tx`INSERT INTO register.digest_preference (tenant_id, user_id, subscribed) VALUES (${elsewhere.id}, ${bora}, true)`))).toMatch(/^42501 /)
    expect(await failure(set(bora, false, elsewhere.id))).toBeNull()
    const rows = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM register.digest_preference WHERE user_id = ${bora}`
    expect(rows[0].n).toBe(2)
  })

  it('an engine run with no person reads nothing through the table', async () => {
    const seen = await as(null, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.digest_preference`)
    expect(seen[0].n).toBe(0)
  })
})

describe('STAFF and the regulator', () => {
  it('app_staff reads no row; the regulator reads every one and writes none', async () => {
    const staff = await db.as('app_staff', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.digest_preference`)
    expect(staff[0].n).toBe(0)
    const all = (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM register.digest_preference`)[0].n
    const reg = await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.digest_preference`)
    expect(reg[0].n).toBe(all)
    expect(await failure(db.as('app_regulator', {}, (tx) => tx`UPDATE register.digest_preference SET subscribed = true`))).toMatch(/^42501 /)
  })
})

describe('THE JOB — register.digest_preferences_of(tenant)', () => {
  it('answers every row of the organisation to its own engine run', async () => {
    await set(ada, true)
    await set(bora, false)
    const rows = await as(null, (tx) => tx<{ user_id: string; subscribed: boolean }[]>`SELECT user_id::text, subscribed FROM register.digest_preferences_of(${org.id}::uuid) ORDER BY 1`)
    expect(rows).toEqual([{ user_id: ada, subscribed: true }, { user_id: bora, subscribed: false }].sort((a, b) => a.user_id.localeCompare(b.user_id)))
  })

  it('refuses a person’s session, another organisation’s run, and roles it is not granted to', async () => {
    expect(await failure(as(ada, (tx) => tx`SELECT * FROM register.digest_preferences_of(${org.id}::uuid)`))).toBe('42501 digest_preferences_engine_only')
    expect(await failure(as(null, (tx) => tx`SELECT * FROM register.digest_preferences_of(${org.id}::uuid)`, elsewhere.id))).toBe('42501 digest_preferences_engine_only')
    expect(await failure(db.as('app_staff', {}, (tx) => tx`SELECT * FROM register.digest_preferences_of(${org.id}::uuid)`))).toMatch(/^42501 permission denied/)
  })
})
