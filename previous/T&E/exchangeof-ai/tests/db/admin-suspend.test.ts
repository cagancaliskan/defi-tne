/* SECURITY-R1 SEC-001 · a suspended organisation's seats are not seats.

   `suspendOrgAction` stamps `core.tenant.admin_suspended_at`; until SEC-L1 nothing but the admin
   pages read it, so every member kept every seat and the organisation kept trading.
   `membershipsOf` (lib/queries/auth/tenant.ts) — which `getSession`, the org switcher and every
   guard read — now drops a seat in a suspended organisation, and gives it back on restore. The
   person's seats elsewhere are untouched. (The market side — a suspended party refused at match,
   quote and consent — is SEC-L3's 0604 and its own test.) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'
import { pointAtClone } from '../actions/auth/ba-harness'

const db = testDatabase('admin_suspend')

let tenant: typeof import('@/lib/queries/auth/tenant')
let client: typeof import('@/lib/db/client')

beforeAll(async () => {
  await pointAtClone(db)
  tenant = await import('@/lib/queries/auth/tenant')
  client = await import('@/lib/db/client')
}, 60_000)

afterAll(async () => {
  await client?.closeDb()
})

describe('membershipsOf drops a seat in a suspended organisation (SEC-001)', () => {
  it('on the next read, and gives it back on restore; the other seat stays', async () => {
    const suspended = await makeTenant(db, { name: 'Suspended Ltd' })
    const other = await makeTenant(db, { name: 'Other Ltd' })
    const u = await makeUser(db)
    await addMember(db, suspended.id, u, 'owner')
    await addMember(db, other.id, u, 'viewer')

    expect((await tenant.membershipsOf(u)).map((m) => m.organizationId).sort()).toEqual([suspended.id, other.id].sort())

    await db.migrator`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'test' WHERE id = ${suspended.id}`
    expect((await tenant.membershipsOf(u)).map((m) => m.organizationId)).toEqual([other.id])

    await db.migrator`UPDATE core.tenant SET admin_suspended_at = NULL, admin_suspended_reason = NULL WHERE id = ${suspended.id}`
    expect((await tenant.membershipsOf(u)).map((m) => m.organizationId).sort()).toEqual([suspended.id, other.id].sort())
  })
})

describe('latestTradingProhibition is bound to the seat’s organisation (SEC-015)', () => {
  it('a record for another organisation does not cover this one; the later of signed and reaffirmed counts', async () => {
    const a = await makeTenant(db, { orgType: 'provider' })
    const b = await makeTenant(db, { orgType: 'provider' })
    const u = await makeUser(db)
    await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at, reaffirmed_at)
                      VALUES (${u}, ${a.id}, ops.now() - interval '380 days', ops.now() - interval '30 days')`
    const forA = await tenant.latestTradingProhibition(u, a.id)
    expect(forA?.ageDays).toBe(30)
    expect(await tenant.latestTradingProhibition(u, b.id)).toBeNull()
  })
})
