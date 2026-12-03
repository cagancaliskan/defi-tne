/* A personal account has one seat, for ever (0105_member_grant_basis.sql §5; DECISIONS-SPEC D13;
   W2-L1 commit 2).

   `auth.assert_personal_seat()` (SECURITY DEFINER — app_auth writes seats and invitations and holds
   no USAGE on schema core) refuses, for a `personal` tenant only: a second member, in either order
   and concurrently; a member whose role is not `owner` (on insert or on a role change); and any
   invitation — `personal_account_single_member`. A company account is untouched. The migrator (the
   seed, psql) meets the rule too. */
import { describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('personal_seat')

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? ''} ${err.message ?? ''}`.trim()
  }
}

async function personalAccount() {
  const t = await makeTenant(db, { name: 'Deniz Personal' })
  await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
  return t
}

const invite = (orgId: string, inviter: string, role = 'viewer') =>
  db.migrator`INSERT INTO auth.invitation (organization_id, email, role, status, expires_at, inviter_id)
              VALUES (${orgId}, ${`guest-${Date.now()}-${Math.random()}@example.com`}, ${role}, 'pending', now() + interval '2 days', ${inviter})`

describe('a personal account', () => {
  it('seats its one owner, and refuses a second member', async () => {
    const t = await personalAccount()
    const deniz = await makeUser(db, { name: 'Deniz' })
    expect(await failure(addMember(db, t.id, deniz, 'owner'))).toBeNull()
    expect(await failure(addMember(db, t.id, await makeUser(db), 'owner'))).toMatch(/personal_account_single_member/)
    expect(await failure(addMember(db, t.id, await makeUser(db), 'viewer'))).toMatch(/personal_account_single_member/)
  })

  it('refuses a first member who is not the owner, and turning the owner into anything else', async () => {
    const t = await personalAccount()
    expect(await failure(addMember(db, t.id, await makeUser(db), 'viewer'))).toMatch(/personal_account_single_member/)
    const deniz = await makeUser(db)
    await addMember(db, t.id, deniz, 'owner')
    expect(await failure(db.migrator`UPDATE auth.member SET role = 'admin' WHERE organization_id = ${t.id} AND user_id = ${deniz}`)).toMatch(/personal_account_single_member/)
  })

  it('refuses moving another organisation\'s seat into it', async () => {
    const t = await personalAccount()
    await addMember(db, t.id, await makeUser(db), 'owner')
    const other = await makeTenant(db)
    const mover = await makeUser(db)
    await addMember(db, other.id, mover, 'owner')
    await addMember(db, other.id, await makeUser(db), 'owner')
    expect(await failure(db.migrator`UPDATE auth.member SET organization_id = ${t.id} WHERE organization_id = ${other.id} AND user_id = ${mover}`))
      .toMatch(/personal_account_single_member/)
  })

  it('refuses every invitation', async () => {
    const t = await personalAccount()
    const deniz = await makeUser(db)
    await addMember(db, t.id, deniz, 'owner')
    expect(await failure(invite(t.id, deniz))).toMatch(/personal_account_single_member/)
    expect(await failure(invite(t.id, deniz, 'owner'))).toMatch(/personal_account_single_member/)
  })

  it('admits exactly one of two concurrent first seats', async () => {
    const t = await personalAccount()
    const [a, b] = [await makeUser(db), await makeUser(db)]
    const seat = (u: string, pause: number) =>
      db.migrator.begin(async (tx) => {
        await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u}, 'owner')`
        await tx`SELECT pg_sleep(${pause})`
      })
    const results = await Promise.allSettled([seat(a, 0.4), seat(b, 0)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(String((rejected.reason as Error).message)).toMatch(/personal_account_single_member/)
    const [count] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.member WHERE organization_id = ${t.id}`
    expect(count.n).toBe(1)
  })
})

describe('a company account is untouched', () => {
  it('seats several people of any role and takes invitations', async () => {
    const t = await makeTenant(db, { name: 'Team Ltd' })
    const owner = await makeUser(db)
    await addMember(db, t.id, owner, 'owner')
    expect(await failure(addMember(db, t.id, await makeUser(db), 'viewer'))).toBeNull()
    expect(await failure(addMember(db, t.id, await makeUser(db), 'owner'))).toBeNull()
    expect(await failure(invite(t.id, owner))).toBeNull()
  })
})
