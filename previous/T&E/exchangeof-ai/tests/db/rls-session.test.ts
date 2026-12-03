/* RLS from the SESSION's side.

   `tests/db/rls-core.test.ts` (P1) asserts the policies. This file asserts the half P2
   owns: that a real Better Auth session, mapped through `dbRoleFor()` and handed to
   `withSession`, lands on the role the corpus says it should and sees exactly what that
   role is allowed to see (ADR-10, integrity §2.2, Invariant 14).

   The distinction matters because the two can be individually correct and jointly wrong: a
   perfect set of policies reached with the wrong `SET LOCAL ROLE` is a customer reading the
   desk's book. So every assertion here goes through `dbRoleFor(session.orgType)` rather
   than naming a role literal — if the mapping changes, these fail. */
import { describe, expect, it } from 'vitest'

import { dbRoleFor } from '@/lib/auth/session'
import type { OrgType } from '@/domain/enums'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('rls-session')

/** What `withSession(activeTenant(session))` does, through the test connection. */
function asSession<T>(
  session: { orgType: OrgType; tenantId: string | null; userId: string; role: string },
  fn: (tx: Parameters<Parameters<typeof db.as>[2]>[0]) => Promise<T>,
): Promise<T> {
  return db.as(dbRoleFor(session.orgType), { tenantId: session.tenantId, userId: session.userId, roleSlug: session.role }, fn)
}

describe('the session → database role mapping (ADR-10 §2.2)', () => {
  it('sends each org type to the role the corpus names, and nowhere else', () => {
    expect(dbRoleFor('customer')).toBe('app_tenant')
    expect(dbRoleFor('provider')).toBe('app_tenant')
    expect(dbRoleFor('te_staff')).toBe('app_staff')
    expect(dbRoleFor('benchmark_admin')).toBe('app_index')
    expect(dbRoleFor('regulator_readonly')).toBe('app_regulator')
  })

  it('is the role the transaction actually runs as', async () => {
    const t = await makeTenant(db)
    const u = await makeUser(db)
    await addMember(db, t.id, u, 'owner')
    const actual = await asSession({ orgType: 'customer', tenantId: t.id, userId: u, role: 'owner' }, async (tx) => {
      const [row] = await tx<{ role: string }[]>`SELECT current_user AS role`
      return row.role
    })
    expect(actual).toBe('app_tenant')
  })
})

describe("a customer session reading another tenant's rows", () => {
  it('returns zero rows, not an error and not everything', async () => {
    const a = await makeTenant(db, { name: 'Tenant A' })
    const b = await makeTenant(db, { name: 'Tenant B' })
    await makeCommitment(db, b.id)
    const userA = await makeUser(db)
    await addMember(db, a.id, userA, 'owner')

    const seen = await asSession({ orgType: 'customer', tenantId: a.id, userId: userA, role: 'owner' }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment WHERE tenant_id = ${b.id}`
      return rows[0].n
    })
    expect(seen).toBe(0)
  })

  it('refuses an INSERT stamped with a foreign tenant', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    const userA = await makeUser(db)
    await addMember(db, a.id, userA, 'owner')

    await expect(
      asSession({ orgType: 'customer', tenantId: a.id, userId: userA, role: 'owner' }, (tx) =>
        tx`INSERT INTO core.document (tenant_id, kind, storage_key, sha256, mime, byte_size)
           VALUES (${b.id}, 'evidence', 'blob/x', ${'b'.repeat(64)}, 'application/pdf', 10)`),
    ).rejects.toThrow()
  })
})

describe('a staff session', () => {
  it('reads every tenant, which is what staff_r is for', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    await makeCommitment(db, a.id)
    await makeCommitment(db, b.id)
    const staff = await singletonTenant(db, 'te_staff')
    const deskUser = await makeUser(db)
    await addMember(db, staff.id, deskUser, 'desk')

    const seen = await asSession({ orgType: 'te_staff', tenantId: null, userId: deskUser, role: 'desk' }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment WHERE tenant_id IN (${a.id}, ${b.id})`
      return rows[0].n
    })
    expect(seen).toBe(2)
  })
})

describe('a regulator session', () => {
  it('reads', async () => {
    const t = await makeTenant(db)
    await makeCommitment(db, t.id)
    const reg = await makeTenant(db, { orgType: 'regulator_readonly' })
    const user = await makeUser(db)
    await addMember(db, reg.id, user, 'reader')

    const seen = await asSession({ orgType: 'regulator_readonly', tenantId: null, userId: user, role: 'reader' }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment WHERE tenant_id = ${t.id}`
      return rows[0].n
    })
    expect(seen).toBe(1)
  })

  it('cannot write anything at all — the read-only seat was built before anyone asked (08 §6)', async () => {
    const t = await makeTenant(db)
    const reg = await makeTenant(db, { orgType: 'regulator_readonly' })
    const user = await makeUser(db)
    await addMember(db, reg.id, user, 'reader')

    await expect(
      asSession({ orgType: 'regulator_readonly', tenantId: null, userId: user, role: 'reader' }, (tx) =>
        tx`INSERT INTO core.document (tenant_id, kind, storage_key, sha256, mime, byte_size)
           VALUES (${t.id}, 'evidence', 'blob/y', ${'c'.repeat(64)}, 'application/pdf', 10)`),
    ).rejects.toThrow(/permission denied/i)
  })
})

describe('an index session (GOV3, the physical half of the barrier)', () => {
  it('has no grant on desk.deal', async () => {
    const bench = await singletonTenant(db, 'benchmark_admin')
    const user = await makeUser(db)
    await addMember(db, bench.id, user, 'index_admin')

    await expect(
      asSession({ orgType: 'benchmark_admin', tenantId: null, userId: user, role: 'index_admin' }, (tx) =>
        tx`SELECT count(*) FROM desk.deal`),
    ).rejects.toThrow(/permission denied/i)
  })

  it('has no grant on register.commitment either', async () => {
    const bench = await singletonTenant(db, 'benchmark_admin')
    const user = await makeUser(db)
    await addMember(db, bench.id, user, 'index_admin')

    await expect(
      asSession({ orgType: 'benchmark_admin', tenantId: null, userId: user, role: 'index_admin' }, (tx) =>
        tx`SELECT count(*) FROM register.commitment`),
    ).rejects.toThrow(/permission denied/i)
  })
})

describe('ADR-09 · no shared personnel', () => {
  it('refuses a seat in both the operating organisation and the index administrator', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const bench = await singletonTenant(db, 'benchmark_admin')
    const user = await makeUser(db)
    await addMember(db, staff.id, user, 'desk')

    await expect(addMember(db, bench.id, user, 'index_analyst')).rejects.toThrow(/barrier_membership/)
  })

  // SECURITY-R1 SEC-015 (0104): a staff or index seat is exclusive with every other
  // organisation type — a desk user holding a buyer seat could match their own buyer.
  it('refuses a seat in a staff org and a customer org, in either order (0104)', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const customer = await makeTenant(db)
    const user = await makeUser(db)
    await addMember(db, staff.id, user, 'desk')
    await expect(addMember(db, customer.id, user, 'viewer')).rejects.toThrow(/barrier_membership/)
    const other = await makeUser(db)
    await addMember(db, customer.id, other, 'viewer')
    await expect(addMember(db, staff.id, other, 'desk')).rejects.toThrow(/barrier_membership/)
  })
})

describe('a provider session', () => {
  it('runs as app_tenant and is scoped to its own organisation', async () => {
    const provider = await makeTenant(db, { orgType: 'provider' })
    const customer = await makeTenant(db)
    await makeCommitment(db, customer.id)
    const user = await makeUser(db)
    await addMember(db, provider.id, user, 'account_owner')

    const seen = await asSession({ orgType: 'provider', tenantId: provider.id, userId: user, role: 'account_owner' }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment`
      return rows[0].n
    })
    expect(seen).toBe(0)
  })
})
