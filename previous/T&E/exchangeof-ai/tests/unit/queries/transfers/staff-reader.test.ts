/* THE TRANSFER RECORD'S STAFF BRANCH NAMES ITS VERB (25 Sep 2026, founder answer 5; ADR-0012
   staff least privilege, LP-2).

   lib/queries/transfers/slice.ts reads a slice's consent, execution, money and evidence for the
   widgets on /desk/consents/[id] and /desk/executions/[sliceId], and the reconciliation runs for
   /desk/reconciliation. A te_staff reader used to read all of it because it was staff. Now:

     · the transfer record needs `desk.read` (the desk runs it) or `desk.transfer.read` (the
       compliance seats investigate it) — the two groups those pages open for;
     · the reconciliation runs need `desk.read` or `desk.reconciliation.read` (the finance
       officer);
     · every other staff seat is refused `ReadRefused` BEFORE a transaction opens — never an
       empty answer, which would read as "nothing consented" or "nothing owed";
     · the index administrator and the regulator are not te_staff and keep their own grants;
       a customer or provider reader is unchanged (its own session decides). */
import { describe, expect, it, vi } from 'vitest'

import type { OrgType } from '@/domain/enums'
import { ROLES_BY_ORG_TYPE, hasPermission, type Role } from '@/lib/auth/roles'

const h = vi.hoisted(() => ({ opened: 0 }))
class Opened extends Error {
  constructor() {
    super('a transaction was opened')
    this.name = 'Opened'
  }
}

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/db/withSession', () => {
  const open = async () => {
    h.opened++
    throw new Opened()
  }
  return { withStaff: open, withSession: open, withRegulator: open, withTenant: open }
})
// The settlement core (adapters, ledger, lifecycle) is not what this file tests.
vi.mock('@/lib/actions/transfers/core/settlement', () => ({ settlementBlockers: async () => [] }))

const slice = await import('@/lib/queries/transfers/slice')
const { ReadRefused } = await import('@/lib/queries/read-refused')

const SLICE = '00000000-0000-4000-8000-000000000001'
const STAFF = ROLES_BY_ORG_TYPE.te_staff as readonly Role[]
const ctx = (role: string | null, orgType: OrgType = 'te_staff') => ({ tenantId: 'o', userId: 'u', orgType, role })

type Read = 'consent' | 'execution' | 'settlement' | 'evidence' | 'recon'
const READS: Record<Read, (c: ReturnType<typeof ctx>) => Promise<unknown>> = {
  consent: (c) => slice.consentView(c, SLICE),
  execution: (c) => slice.executionView(c, SLICE),
  settlement: (c) => slice.settlementView(c, SLICE),
  evidence: (c) => slice.evidenceView(c, { sliceId: SLICE }),
  recon: (c) => slice.reconciliationRuns(c),
}

async function outcome(read: Read, c: ReturnType<typeof ctx>): Promise<'refused' | 'read'> {
  h.opened = 0
  try {
    await READS[read](c)
    throw new Error(`${read} answered without a transaction`)
  } catch (e) {
    if (e instanceof ReadRefused) {
      expect(h.opened, `${c.role} ${read}: no transaction before the refusal`).toBe(0)
      return 'refused'
    }
    if (e instanceof Opened) return 'read'
    throw e
  }
}

describe('the transfer record, read as staff', () => {
  it.each(['consent', 'execution', 'settlement', 'evidence'] as const)('%s: desk and compliance seats read it; officers and IT are refused before a transaction', async (read) => {
    for (const role of STAFF) {
      const holds = hasPermission(role, 'desk.read') || hasPermission(role, 'desk.transfer.read')
      expect(await outcome(read, ctx(role)), `${role} ${read}`).toBe(holds ? 'read' : 'refused')
    }
    expect(await outcome(read, ctx('compliance'))).toBe('read')
    expect(await outcome(read, ctx('head_compliance'))).toBe('read')
    expect(await outcome(read, ctx('desk_lead'))).toBe('read')
    expect(await outcome(read, ctx('officer_ceo'))).toBe('refused')
    expect(await outcome(read, ctx('officer_fin'))).toBe('refused')
    expect(await outcome(read, ctx('ops_admin'))).toBe('refused')
  })

  it('the reconciliation runs: the desk and the finance officer read them; compliance, IT, the other officers do not', async () => {
    const readers = STAFF.filter((r) => hasPermission(r, 'desk.read') || hasPermission(r, 'desk.reconciliation.read'))
    expect([...readers].sort()).toEqual(['desk', 'desk_lead', 'officer_fin'])
    for (const role of STAFF) expect(await outcome('recon', ctx(role)), role).toBe(readers.includes(role) ? 'read' : 'refused')
  })

  it('a staff reader with no role, or a role that does not fit te_staff, is refused', async () => {
    for (const read of Object.keys(READS) as Read[]) {
      expect(await outcome(read, ctx(null)), `${read} no role`).toBe('refused')
      expect(await outcome(read, ctx('owner')), `${read} customer role in te_staff`).toBe('refused')
    }
  })

  it('the index administrator and the regulator keep their own grants; the regulator reads the runs', async () => {
    expect(await outcome('evidence', ctx('index_admin', 'benchmark_admin'))).toBe('read')
    expect(await outcome('consent', ctx('reader', 'regulator_readonly'))).toBe('read')
    expect(await outcome('recon', ctx('reader', 'regulator_readonly'))).toBe('read')
  })

  it('a customer reader is unchanged: its own session decides, and nothing refuses it here', async () => {
    expect(await outcome('consent', ctx('owner', 'customer'))).toBe('read')
    expect(await slice.reconciliationRuns(ctx('owner', 'customer'))).toEqual([])
  })
})
