/* THE COMPLIANCE READS NAME THEIR VERBS (25 Sep 2026, founder answer 5; ADR-0012 staff least
   privilege, T4 for the compliance package).

   Every exported session read in lib/queries/compliance/*.ts runs through `readAsCompliance`
   with its row of lib/queries/staff-reads.ts, so a seat that holds none of the read's verbs is
   refused `ReadRefused` BEFORE a transaction is opened. Here the transaction itself is the
   tripwire: `withStaff` counts and throws, so a refused seat must leave the count at zero and a
   seat the read admits must reach it (and nothing else — no read answers a refused seat with an
   empty list, which would read as "no open hits").

   The desk seats read no compliance case at all (F6: they have no Compliance area); ops_admin
   reads the halts page only; the three officers read the counts and the halts page. */
import { describe, expect, it, vi } from 'vitest'

import { ALL_ROLES, STAFF_ROLES, hasPermission, orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { STAFF_READS } from '@/lib/queries/staff-reads'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('read-belt: no database in this suite')
  },
  authSql: () => {
    throw new Error('read-belt: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('read-belt: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => null,
}))
const tx = vi.hoisted(() => ({ opened: 0 }))
vi.mock('@/lib/db/withSession', () => {
  const open = async () => {
    tx.opened++
    throw new Error('transaction opened')
  }
  return {
    DB_ROLE_BY_ORG_TYPE: { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' },
    withStaff: open,
    withSession: open,
    withRegulator: open,
  }
})

const { isReadRefused } = await import('@/lib/queries/read-refused')
const MODULES: Record<string, Record<string, unknown>> = {
  'compliance/appeals': await import('@/lib/queries/compliance/appeals'),
  'compliance/concentration': await import('@/lib/queries/compliance/concentration'),
  'compliance/halts': await import('@/lib/queries/compliance/halts'),
  'compliance/holds': await import('@/lib/queries/compliance/holds'),
  'compliance/kyb': await import('@/lib/queries/compliance/kyb'),
  'compliance/ladder': await import('@/lib/queries/compliance/ladder'),
  'compliance/overview': await import('@/lib/queries/compliance/overview'),
  'compliance/payouts': await import('@/lib/queries/compliance/payouts'),
  'compliance/provenance': await import('@/lib/queries/compliance/provenance'),
  'compliance/reverification': await import('@/lib/queries/compliance/reverification'),
  'compliance/sanctions': await import('@/lib/queries/compliance/sanctions'),
  'compliance/tm': await import('@/lib/queries/compliance/tm'),
  'compliance/waitlist': await import('@/lib/queries/compliance/waitlist'),
  // W2 C0: the terms checks (W2-L6) and a person's identity (W2-L7), declared on the belt.
  'compliance/terms-check': await import('@/lib/queries/compliance/terms-check'),
  'compliance/person': await import('@/lib/queries/compliance/person'),
  // SECURITY-R2 SEC2-014 (L6): the compliance-only alert view Compliance › To do reads (V18).
  'compliance/alerts': await import('@/lib/queries/compliance/alerts'),
  // W5-L3 (w5-staff-lists.md §4.2): who can approve a two-person request, for the requester's sentence.
  'compliance/approvers': await import('@/lib/queries/compliance/approvers'),
  // W6-C0 (L-reads, A6 §5.3): the member list and file, and Records' decided rows.
  'compliance/members': await import('@/lib/queries/compliance/members'),
  'compliance/records': await import('@/lib/queries/compliance/records'),
  // Round 4 · Part 3: the day-28 refunds a halt held (lane L3a) and the open disputes a person closes (SEAMS item 8).
  'compliance/refund-now': await import('@/lib/queries/compliance/refund-now'),
  'compliance/disputes': await import('@/lib/queries/compliance/disputes'),
}

const READS = STAFF_READS.filter((r) => r.name.startsWith('compliance/'))
const ORG = '00000000-0000-4000-8000-000000000001'

function seat(role: Role) {
  return {
    sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'O', role, orgType: orgTypeOfRole(role),
    kybTier: 'T2' as const, memberships: [], impersonatedBy: null, ip: null,
  } as never
}

function readOf(name: string): (session: never, arg?: string) => Promise<unknown> {
  const [mod, fn] = name.split('.')
  const f = MODULES[mod]?.[fn]
  if (typeof f !== 'function') throw new Error(`read-belt: ${name} is not a function of ${mod}`)
  return f as (session: never, arg?: string) => Promise<unknown>
}

describe('every compliance read is on the belt', () => {
  it('covers every compliance row of the registry', () => {
    expect(READS.length).toBeGreaterThanOrEqual(19)
    for (const r of READS) expect(() => readOf(r.name), r.name).not.toThrow()
  })

  it.each(READS.map((r) => [r.name, r.need] as const))('%s refuses every role outside its verbs before a transaction, and opens one for a holder', async (name, need) => {
    const read = readOf(name)
    for (const role of ALL_ROLES) {
      const admitted = need.some((p) => hasPermission(role, p))
      tx.opened = 0
      let thrown: unknown = null
      try {
        await read(seat(role), ORG)
      } catch (e) {
        thrown = e
      }
      if (admitted) {
        expect(isReadRefused(thrown), `${role} ${name}: admitted, but refused`).toBe(false)
        expect(tx.opened, `${role} ${name}: admitted, so the read reaches its transaction`).toBe(1)
      } else {
        expect(isReadRefused(thrown), `${role} ${name}: refused with ReadRefused`).toBe(true)
        expect(tx.opened, `${role} ${name}: no transaction before the refusal`).toBe(0)
      }
    }
  })
})

describe('who reaches which compliance read', () => {
  const reached = (role: Role) => READS.filter((r) => r.need.some((p) => hasPermission(role, p))).map((r) => r.name).sort()

  it('the case readers reach every compliance read', () => {
    for (const role of ['compliance', 'head_compliance'] as const) expect(reached(role)).toEqual(READS.map((r) => r.name).sort())
  })

  /* W5-S (w5-staff-lists.md §4.2): every seat that opens a halt sheet also reads who can approve
     a restore (`approversFor`, colleague names for the requester's one sentence) — never a
     seller name (`haltTargets` is the case readers'). */
  it('the desk seats reach none (F6), ops_admin the halts only, the officers the counts and the halts', () => {
    expect(reached('desk')).toEqual([])
    expect(reached('desk_lead')).toEqual([])
    expect(reached('ops_admin')).toEqual(['compliance/approvers.approversFor', 'compliance/halts.halts'])
    for (const role of ['officer_ceo', 'officer_cto', 'officer_fin'] as const) {
      expect(reached(role), role).toEqual(['compliance/approvers.approversFor', 'compliance/halts.halts', 'compliance/overview.complianceOverview'])
    }
  })

  it('no seat outside the staff organisation reaches a compliance read', () => {
    for (const role of ALL_ROLES.filter((r) => !(STAFF_ROLES as readonly Role[]).includes(r))) expect(reached(role), role).toEqual([])
  })
})
