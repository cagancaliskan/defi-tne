/* NOT SELECTED, RATHER THAN HIDDEN (25 Sep 2026, founder answer 5; ADR-0012 §4.3).

   Two compliance reads leave a field out in SQL, so it is absent from the row a page gets and
   can never reach a client component's props:

     · halts — every seat that opens /compliance/halts sees every halt's scope and times; what
       a halt is ABOUT (`scopeRef`, `trigger`, who called it, the restore chain) is selected only
       for a scope the seat could have called itself, or for `halt.all` and the case readers.
       ops_admin reads its own `secret_reads` halts in full and every other halt without them.
     · payouts — a processor reference is its last four characters, cut in SQL (`right(…, 4)`);
       the whole value is never selected. The four-eyes binding compares the whole value in the
       database (0902/0905), so the approver never needs to read it.

   The database module is replaced: the SQL each read sends and the parameters it binds are
   captured, and the rows are what Postgres would answer for that SQL. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HALT_SCOPE } from '@/domain/enums'
import { orgTypeOfRole, type Role } from '@/lib/auth/roles'

const dialect = new PgDialect()
const h = vi.hoisted(() => ({ sql: [] as string[], params: [] as unknown[][], next: [] as unknown[][] }))

// Replaced wholesale: the real module opens the runtime pool on import.
vi.mock('@/lib/queries/compliance/sql', async () => {
  const { sql } = await import('drizzle-orm')
  return {
    raw: sql,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    readAsCompliance: async (_s: unknown, _need: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    rows: async (_tx: unknown, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      const { sql: text, params } = dialect.sqlToQuery(q)
      h.sql.push(text)
      h.params.push(params)
      return h.next.shift() ?? []
    },
  }
})

const { halts, haltScopesSeen } = await import('@/lib/queries/compliance/halts')
const { pendingPayoutChanges } = await import('@/lib/queries/compliance/payouts')

function seat(role: Role) {
  return {
    sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
    organizationId: 'o', organizationName: 'O', role, orgType: orgTypeOfRole(role),
    kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
  } as never
}

const flat = (s: string) => s.replace(/\s+/g, ' ').trim()

beforeEach(() => {
  h.sql = []
  h.params = []
  h.next = []
})

describe('halts — what a halt is about is selected only for the scopes the seat may see', () => {
  it('the case readers and the officers (halt.all) see every scope; ops_admin its secret_reads only', () => {
    for (const role of ['compliance', 'head_compliance', 'officer_ceo', 'officer_cto', 'officer_fin'] as const) {
      expect(haltScopesSeen(seat(role)), role).toEqual(HALT_SCOPE)
    }
    expect(haltScopesSeen(seat('ops_admin'))).toEqual(['secret_reads'])
    expect(haltScopesSeen(seat('desk'))).toEqual([])
  })

  it('selects the trigger, the scope reference, the halter and the restore chain only under the seat’s scopes', async () => {
    await halts(seat('ops_admin'))
    expect(h.sql).toHaveLength(2)
    for (const text of h.sql.map(flat)) {
      expect(text).toContain("select h.scope::text = any(string_to_array($1::text, ',')) as seen")
      for (const col of ['h.scope_ref', 'hb.name', 'h.trigger', 'f.id', 'f.requested_by', 'rq.name', 'ap.name']) {
        const selected = text.slice(0, text.indexOf(' from ops.halt h'))
        const bare = selected.split(col).length - 1
        const guarded = selected.split(`case when v.seen then ${col} end`).length - 1
        expect(bare, `${col} is selected only inside the guard`).toBe(guarded)
        expect(guarded, `${col} is selected`).toBe(1)
      }
    }
    // One text parameter, the seat's scopes joined: Drizzle would expand an array into a row.
    expect(h.params.map((p) => p[0])).toEqual(['secret_reads', 'secret_reads'])

    await halts(seat('compliance'))
    expect(h.params.at(-1)?.[0]).toBe(HALT_SCOPE.join(','))
  })

  it('an ops_admin row outside secret_reads carries no trigger, scope reference, halter or restore chain', async () => {
    const withheld = {
      id: 'h1', scope: 'seller', seen: false, scope_ref: null, halted_by_name: null, trigger: null,
      halted_at: '2026-09-25T08:00:00Z', restored_at: null, disclosed_to_members_at: null,
      restore_four_eyes_action_id: null, restore_requested_by: null, restore_requested_by_name: null, restore_approved_by_name: null,
    }
    const own = {
      ...withheld, id: 'h2', scope: 'secret_reads', seen: true, scope_ref: 'provider:azure_foundry', halted_by_name: 'Ops',
      trigger: 'credential compromise', restore_four_eyes_action_id: 'f1', restore_requested_by: 'u2', restore_requested_by_name: 'Head',
    }
    h.next = [[withheld, own], [{ ...withheld, id: 'h3', restored_at: '2026-09-25T09:00:00Z' }]]
    const out = await halts(seat('ops_admin'))

    const [other, mine] = out.open
    expect(other.seen).toBe(false)
    for (const key of ['trigger', 'scopeRef', 'haltedByName'] as const) expect(key in other, key).toBe(false)
    expect(other).toMatchObject({ scope: 'seller', haltedAt: '2026-09-25T08:00:00Z', restoreFourEyesActionId: null, restoreRequestedById: null, restoreRequestedByName: null, restoreApprovedByName: null })
    expect('trigger' in out.restored[0]).toBe(false)

    expect(mine).toMatchObject({ seen: true, scope: 'secret_reads', scopeRef: 'provider:azure_foundry', trigger: 'credential compromise', haltedByName: 'Ops', restoreFourEyesActionId: 'f1', restoreRequestedById: 'u2' })
  })
})

describe('payouts — a processor reference is its last four characters', () => {
  it('cuts both references in SQL and never selects a whole one', async () => {
    h.next = [[]]
    await pendingPayoutChanges(seat('head_compliance'))
    const text = flat(h.sql[0])
    const selected = text.slice(0, text.indexOf(' from ops.four_eyes_action f'))
    expect(selected).toContain('right(a.processor_external_account_ref, 4) as from_ref_tail')
    expect(selected).toContain("right(f.payload ->> 'processor_ref', 4) as to_ref_tail")
    // The whole account reference appears once more, inside the `superseded` comparison, and
    // nowhere as a column of its own.
    expect(selected.split('a.processor_external_account_ref').length - 1).toBe(2)
    expect(selected).toContain("coalesce(f.payload ->> 'from_ref', '') <> a.processor_external_account_ref")
    expect(selected.split("f.payload ->> 'processor_ref'").length - 1).toBe(1)
    expect(selected).not.toMatch(/\bas (from_ref|to_ref)\b/)
  })

  it('hands the page four characters and no whole reference', async () => {
    h.next = [[{
      id: 'f1', account_id: 'a1', tenant_id: 't1', tenant_name: 'Northwind', requested_by: 'u1', requested_by_name: 'Owner',
      requested_at: '2026-09-25T08:00:00Z', note: null,
      from_ref_tail: '0042', from_holder: 'Northwind', from_jurisdiction: 'US',
      to_ref_tail: 'e_en', to_holder: 'Northwind', to_jurisdiction: 'US', superseded: false,
    }]]
    const [row] = await pendingPayoutChanges(seat('compliance'))
    expect(row.from).toEqual({ refTail: '0042', holder: 'Northwind', jurisdiction: 'US' })
    expect(row.to.refTail).toHaveLength(4)
    expect(Object.keys(row.from)).not.toContain('ref')
    expect(Object.keys(row.to)).not.toContain('ref')
  })
})
