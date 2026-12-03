/* 0104 · a staff or index seat is the person's only kind of seat, and a staff or index person
   signs their own trading prohibition (SECURITY-R1 SEC-015).

   Over a clone of the migrated template:
     · te_staff or benchmark_admin beside a customer, provider or regulator seat is refused in
       BOTH insert orders; two customer seats, or a customer and a provider seat, are not;
     · two transactions inserting a customer seat and a staff seat for the same person at the
       same moment cannot both commit — the advisory lock makes the second see the first;
     · §0 refuses to migrate a database that already holds a violator;
     · `self_sign`: app_staff inserts a prohibition record for the session's own user id in an
       organisation where that person holds a staff or index seat, and for nobody else. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('member_exclusivity')

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return String((e as Error).message)
  }
}

describe('0104 §1 · exclusivity in both orders', () => {
  it.each([
    ['te_staff', 'desk', 'customer', 'buyer_officer'],
    ['te_staff', 'ops_admin', 'provider', 'account_owner'],
    ['te_staff', 'compliance', 'regulator_readonly', 'reader'],
    ['benchmark_admin', 'index_admin', 'customer', 'signing_officer'],
    ['benchmark_admin', 'oversight_member', 'provider', 'provider_viewer'],
  ] as const)('refuses %s (%s) beside %s (%s), whichever comes first', async (exclusive, exRole, other, otherRole) => {
    const ex = await singletonTenant(db, exclusive)
    const ot = other === 'customer' || other === 'provider' || other === 'regulator_readonly' ? await makeTenant(db, { orgType: other }) : null
    const a = await makeUser(db)
    await addMember(db, ex.id, a, exRole)
    expect(await failure(addMember(db, ot!.id, a, otherRole))).toMatch(/^barrier_membership:/)
    const b = await makeUser(db)
    await addMember(db, ot!.id, b, otherRole)
    expect(await failure(addMember(db, ex.id, b, exRole))).toMatch(/^barrier_membership:/)
  })

  it('still allows two customer seats, and a customer and a provider seat', async () => {
    const c1 = await makeTenant(db)
    const c2 = await makeTenant(db)
    const p = await makeTenant(db, { orgType: 'provider' })
    const u = await makeUser(db)
    await addMember(db, c1.id, u, 'owner')
    await addMember(db, c2.id, u, 'viewer')
    await expect(addMember(db, p.id, u, 'provider_viewer')).resolves.toBeUndefined()
  })

  it('serialises one person\'s seat writes: two concurrent transactions cannot both commit', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const customer = await makeTenant(db)
    const u = await makeUser(db)
    let inserted!: () => void
    const firstInserted = new Promise<void>((r) => (inserted = r))
    let release!: () => void
    const hold = new Promise<void>((r) => (release = r))

    const first = db.migrator.begin(async (tx) => {
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${staff.id}, ${u}, 'desk')`
      inserted()
      await hold
    })
    await firstInserted
    const second = db.migrator.begin(async (tx) => {
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${customer.id}, ${u}, 'viewer')`
    })
    // Give the second transaction time to reach the lock, then let the first commit.
    await new Promise((r) => setTimeout(r, 300))
    release()
    await first
    expect(await failure(second)).toMatch(/^barrier_membership:/)
    const seats = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.member WHERE user_id = ${u}`
    expect(seats[0].n).toBe(1)
  })
})

describe('0104 §0 · the pre-flight refuses a database that already holds a violator', () => {
  it('raises before touching the trigger', async () => {
    const sql = readFileSync(join(process.cwd(), 'db', 'migrations', '0104_membership_exclusivity.sql'), 'utf8')
    const preflight = /DO \$\$[\s\S]*?END \$\$;/.exec(sql)?.[0]
    expect(preflight).toMatch(/violators/)
    const staff = await singletonTenant(db, 'te_staff')
    const customer = await makeTenant(db)
    const u = await makeUser(db)
    await db.admin.begin(async (tx) => {
      // The seed path is closed by the trigger, so the violator is planted with triggers off.
      await tx`SET LOCAL session_replication_role = replica`
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${staff.id}, ${u}, 'desk')`
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${customer.id}, ${u}, 'viewer')`
    })
    expect(await failure(db.admin.unsafe(preflight as string))).toMatch(/^0104: 1 person/)
    await db.admin`DELETE FROM auth.member WHERE user_id = ${u}`
    expect(await failure(db.admin.unsafe(preflight as string))).toBeNull()
  })
})

describe('0104 §2 · a staff or index person signs their own prohibition', () => {
  it('inserts for the session’s own user id in a staff organisation; refuses another person and a customer organisation', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const customer = await makeTenant(db)
    const me = await makeUser(db)
    const other = await makeUser(db)
    await addMember(db, staff.id, me, 'desk')
    await addMember(db, staff.id, other, 'desk')

    await db.as('app_staff', { userId: me }, (tx) => tx`
      INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${me}, ${staff.id}, now())`)
    const mine = await db.migrator`SELECT 1 FROM core.trading_prohibition_record WHERE user_id = ${me}`
    expect(mine).toHaveLength(1)

    const code = async (fn: () => Promise<unknown>) => {
      try {
        await fn()
        return null
      } catch (e) {
        return (e as { code?: string }).code ?? 'unknown'
      }
    }
    expect(await code(() => db.as('app_staff', { userId: me }, (tx) => tx`
      INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${other}, ${staff.id}, now())`))).toBe('42501')
    expect(await code(() => db.as('app_staff', { userId: me }, (tx) => tx`
      INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${me}, ${customer.id}, now())`))).toBe('42501')
    expect(await code(() => db.as('app_tenant', { userId: me, tenantId: customer.id }, (tx) => tx`
      INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${me}, ${customer.id}, now())`))).toBe('42501')
  })
})
