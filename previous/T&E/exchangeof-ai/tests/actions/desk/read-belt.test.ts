/* THE DESK READ BELT (25 Sep 2026, founder answer 5; ADR-0012 staff least privilege, LP-2, T4).

   Every session read in lib/queries/desk/*.ts names its verbs (lib/queries/staff-reads.ts) and
   runs through `readAsDesk`, which throws `ReadRefused` BEFORE a transaction opens when the seat
   holds none of them. This walks the registry's desk rows and calls each read, for real, as every
   staff role:

     · a role outside the read's `need` is refused with `ReadRefused` naming that need, and no
       transaction was opened (the database module is replaced by one that counts and throws);
     · a role inside it passes the belt and reaches the transaction;
     · a held seat, a misfit seat (a staff role in a customer organisation) and an impersonation
       of a customer seat are refused too.

   The officers read the Friday sheet and nothing else of the desk (the finance officer also the
   reconciliation runs); IT reads register-ops, the instrument rules and the signed carve-outs;
   compliance the pipeline, the authority register and the transfer record.

   SECURITY-R2 SEC2-003: an unverified name's channel evidence (`authorityEvidence`) is read by the
   people who confirm names — desk_lead, compliance, head_compliance — and not by the desk seat
   that registers them. */
import { describe, expect, it, vi } from 'vitest'

import type { OrgType } from '@/domain/enums'
import { ROLES_BY_ORG_TYPE, hasPermission, type Role } from '@/lib/auth/roles'
import { STAFF_READS } from '@/lib/queries/staff-reads'

const h = vi.hoisted(() => ({ opened: 0 }))
class Opened extends Error {
  constructor() {
    super('a transaction was opened')
    this.name = 'Opened'
  }
}

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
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

const { ReadRefused } = await import('@/lib/queries/read-refused')

const ID = '00000000-0000-4000-8000-000000000001'
const STAFF = ROLES_BY_ORG_TYPE.te_staff as readonly Role[]
const DESK_READS = STAFF_READS.filter((r) => r.name.startsWith('desk/'))

function seat(role: Role, orgType: OrgType = 'te_staff', extra: Record<string, unknown> = {}) {
  return {
    sessionId: 's', userId: '11111111-1111-4111-8111-111111111111', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
    organizationId: 'o', organizationName: 'O', role, orgType, kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null, ...extra,
  } as never
}

/** A read whose arguments are not one or two ids (W5-S registered W5-L2's transfer reads): what
 *  it is called with here, so it reaches its belt as a page would call it. */
const ARGS: Readonly<Record<string, readonly unknown[]>> = {
  'desk/transfer.payoutBlockers': [[ID]],
  'desk/transfer.deskTransferRecord': [{ listingId: ID, sliceId: null, consentRequestId: null }],
}

/** The registry row's function, imported from its own module. */
async function readOf(name: string): Promise<(session: never, ...args: unknown[]) => Promise<unknown>> {
  const [mod, fn] = name.replace(/^desk\//, '').split('.')
  const m = (await import(`@/lib/queries/desk/${mod}.ts`)) as Record<string, unknown>
  const f = m[fn]
  if (typeof f !== 'function') throw new Error(`${name} is not a function of lib/queries/desk/${mod}.ts`)
  return f as (session: never, ...args: unknown[]) => Promise<unknown>
}

async function outcome(name: string, session: never): Promise<{ refused: boolean; opened: number; need?: readonly string[] }> {
  const read = await readOf(name)
  h.opened = 0
  try {
    await read(session, ...(ARGS[name] ?? [ID, ID]))
    throw new Error(`${name} answered without a transaction`)
  } catch (e) {
    if (e instanceof ReadRefused) return { refused: true, opened: h.opened, need: e.need }
    if (e instanceof Opened) return { refused: false, opened: h.opened }
    throw e
  }
}

describe('the desk read belt', () => {
  it('covers every desk read in the registry', () => {
    expect(DESK_READS.length).toBeGreaterThanOrEqual(27)
    expect(DESK_READS.map((r) => r.name)).toContain('desk/reference.pendingCarveOuts')
  })

  it.each(DESK_READS.map((r) => [r.name, r.need] as const))('%s refuses every staff role outside its need before a transaction, and admits the rest', async (name, need) => {
    for (const role of STAFF) {
      const holds = need.some((p) => hasPermission(role, p))
      const got = await outcome(name, seat(role))
      if (holds) {
        expect(got, `${role} holds ${need.join('|')}`).toEqual({ refused: false, opened: 1 })
      } else {
        expect(got.refused, `${role} holds none of ${need.join('|')}`).toBe(true)
        expect(got.opened, `${role}: no transaction before the refusal`).toBe(0)
        expect(got.need).toEqual(need)
      }
    }
  })

  it('a held seat, a staff role in a customer organisation and an impersonated customer read nothing of the desk', async () => {
    for (const { name } of DESK_READS) {
      expect(await outcome(name, seat('desk', 'te_staff', { hold: 'mfa_enrolment' })), name).toMatchObject({ refused: true, opened: 0 })
      expect(await outcome(name, seat('desk', 'customer')), name).toMatchObject({ refused: true, opened: 0 })
      expect(await outcome(name, seat('owner', 'customer', { impersonatedBy: 'ops' })), name).toMatchObject({ refused: true, opened: 0 })
    }
  })

  it('reads as the founder\'s answer describes: officers the sheet, finance the runs, IT its three boards, compliance the transfer record', async () => {
    const reach = async (role: Role) => {
      const out: string[] = []
      for (const { name } of DESK_READS) if (!(await outcome(name, seat(role))).refused) out.push(name)
      return out.sort()
    }
    expect(await reach('officer_ceo')).toEqual(['desk/friday.fridaySheet'])
    expect(await reach('officer_cto')).toEqual(['desk/friday.fridaySheet'])
    expect(await reach('officer_fin')).toEqual(['desk/friday.fridaySheet', 'desk/ops.reconciliationRuns'])
    expect(await reach('ops_admin')).toEqual([
      'desk/ops.internalAlerts',
      'desk/ops.registerOpsHealth',
      'desk/reference.instrumentRules',
      'desk/reference.pendingCarveOuts',
    ])
    for (const role of ['compliance', 'head_compliance'] as const) {
      expect(await reach(role)).toEqual([
        'desk/pipeline.pipelineBoard',
        'desk/reference.authorities',
        'desk/reference.authorityEvidence',
        // W5-S: the transfer sheet over the pipeline (A5 W5-17) — never Today's facts or blockers.
        'desk/transfer.deskTransferRecord',
        'desk/transfer.resolveDeskTransfer',
      ])
    }
    expect(await reach('desk_lead')).toHaveLength(DESK_READS.length)
    expect(await reach('desk')).toEqual(DESK_READS.map((r) => r.name as string).filter((n) => n !== 'desk/reference.authorityEvidence').sort())
  })
})
