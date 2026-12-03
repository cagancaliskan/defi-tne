/* An erasure takes the person's authority grants away first (debt #50; 0109; ADR-0017).

   Since 0101 a seat with a live `core.member_grant` cannot be removed (`grants_live`), and only an
   owner of the organisation, in their own session, could take a grant away — so an erasure (an
   operator's act) could not remove an owner who held `sign` or `buy`. 0109 admits one more
   revocation, and only one:

     · reason `member_erased`, from exactly app_staff (not app_compliance, which inherits it), stamped
       by the session's own person, who holds an active `ops_admin` seat of a te_staff organisation;
     · `member_erased` from an owner's session is refused, and so is an operator using any other
       reason — an owner takes a grant away as before;
     · once revoked, the seat goes; before, 0101's trigger still refuses;
     · the reason is a closed list. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('erasure_grants')

let staffOrg: string
let opsAdmin: string
let suspendedOps: string
let desk: string

beforeAll(async () => {
  staffOrg = (await singletonTenant(db, 'te_staff')).id
  opsAdmin = await makeUser(db, { name: 'Ops Admin' })
  await addMember(db, staffOrg, opsAdmin, 'ops_admin')
  suspendedOps = await makeUser(db, { name: 'Suspended Ops', status: 'suspended' })
  await addMember(db, staffOrg, suspendedOps, 'ops_admin')
  desk = await makeUser(db, { name: 'Desk Person' })
  await addMember(db, staffOrg, desk, 'desk')
}, 60_000)

/** A customer company with two owners; `holder` holds `sign` (given by `keeper`). */
async function company(): Promise<{ t: string; keeper: string; holder: string; grant: string }> {
  const t = (await makeTenant(db, { name: 'Erasure Grants Ltd', kybTier: 'T2' })).id
  const keeper = await makeUser(db, { name: 'Keeping Owner' })
  const holder = await makeUser(db, { name: 'Signing Owner' })
  await addMember(db, t, keeper, 'owner')
  await addMember(db, t, holder, 'owner')
  const [g] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${t}, ${holder}, 'sign', ${keeper}) RETURNING id::text`
  return { t, keeper, holder, grant: g.id }
}

const revoke = (role: 'app_staff' | 'app_compliance', by: string, grant: string, reason: string) =>
  db.as(role, { userId: by }, (tx) =>
    tx`UPDATE core.member_grant SET revoked_by = ${by}, revoked_at = ops.now(), revoke_reason = ${reason} WHERE id = ${grant}`,
  )

async function failure(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'no error'
  } catch (e) {
    return String((e as { message?: unknown }).message ?? e)
  }
}

describe('0109 · member_erased', () => {
  it('an active ops_admin, as app_staff, takes the grant away with reason member_erased — and then the seat can go', async () => {
    const c = await company()
    expect(await failure(db.migrator`DELETE FROM auth.member WHERE organization_id = ${c.t} AND user_id = ${c.holder}`)).toMatch(/grants_live/)

    await revoke('app_staff', opsAdmin, c.grant, 'member_erased')
    const [g] = await db.migrator<{ revoked_by: string; revoke_reason: string; revoked: boolean }[]>`
      SELECT revoked_by::text, revoke_reason, revoked_at IS NOT NULL AS revoked FROM core.member_grant WHERE id = ${c.grant}`
    expect(g).toEqual({ revoked_by: opsAdmin, revoke_reason: 'member_erased', revoked: true })

    await db.migrator`DELETE FROM auth.member WHERE organization_id = ${c.t} AND user_id = ${c.holder}`
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${c.holder}`).toHaveLength(0)
  })

  it('is refused from an owner of the organisation — an owner takes a grant away as `revoked`', async () => {
    const c = await company()
    expect(await failure(revoke('app_staff', c.keeper, c.grant, 'member_erased'))).toMatch(/grant_erasure_staff_only/)
    await revoke('app_staff', c.keeper, c.grant, 'revoked')
    const [g] = await db.migrator<{ revoke_reason: string }[]>`SELECT revoke_reason FROM core.member_grant WHERE id = ${c.grant}`
    expect(g.revoke_reason).toBe('revoked')
  })

  it('is refused from app_compliance, even for an ops_admin person', async () => {
    const c = await company()
    expect(await failure(revoke('app_compliance', opsAdmin, c.grant, 'member_erased'))).toMatch(/grant_erasure_staff_only/)
  })

  it('is refused from a staff seat that is not ops_admin, and from a suspended ops_admin', async () => {
    const c = await company()
    expect(await failure(revoke('app_staff', desk, c.grant, 'member_erased'))).toMatch(/grant_erasure_staff_only/)
    expect(await failure(revoke('app_staff', suspendedOps, c.grant, 'member_erased'))).toMatch(/grant_erasure_staff_only/)
  })

  it('an operator gets no other reason: `revoked` from ops_admin is still owner-only', async () => {
    const c = await company()
    expect(await failure(revoke('app_staff', opsAdmin, c.grant, 'revoked'))).toMatch(/grant_by_owner_only/)
  })

  it('is stamped by the session itself, and once', async () => {
    const c = await company()
    expect(
      await failure(db.as('app_staff', { userId: desk }, (tx) => tx`UPDATE core.member_grant SET revoked_by = ${opsAdmin}, revoked_at = ops.now(), revoke_reason = 'member_erased' WHERE id = ${c.grant}`)),
    ).toMatch(/grant_not_the_session|row-level security/)
    await revoke('app_staff', opsAdmin, c.grant, 'member_erased')
    expect(await failure(db.migrator`UPDATE core.member_grant SET revoked_by = ${opsAdmin}, revoked_at = ops.now(), revoke_reason = 'member_erased' WHERE id = ${c.grant}`)).toMatch(/grant_already_revoked/)
  })

  it('keeps the reasons a closed list', async () => {
    const c = await company()
    await expect(db.migrator`UPDATE core.member_grant SET revoked_by = ${c.keeper}, revoked_at = ops.now(), revoke_reason = 'erased' WHERE id = ${c.grant}`).rejects.toMatchObject({
      constraint_name: 'member_grant_revoke_reason',
    })
  })
})
