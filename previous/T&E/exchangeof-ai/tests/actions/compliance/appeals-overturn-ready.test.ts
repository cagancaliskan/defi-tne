/* /compliance/ladder/appeals — Overturn is reachable when the sanction is already lifted
   (Wave 0 residual, 24 Sep 2026; verdict-0 #9).

   A ladder step lifted on /compliance/ladder executes its own `lift_suspension` approval,
   so `pendingAppealLifts` — UNexecuted approvals only — has no row for it. The page decided
   Overturn from that list alone and hid it behind "needs an approved lift first" forever,
   although `decideAppealAction` overturns an already-lifted sanction with no fresh approval.
   The appeal row now carries the sanction's own `lifted_at`, and `overturnReady` reads it
   first. The database module is replaced, so this runs with no connection. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { describe, expect, it, vi } from 'vitest'

import type { AppSession } from '@/lib/auth/session'

const dialect = new PgDialect()
const h: { sql: string[]; next: unknown[][] } = { sql: [], next: [] }

// Replaced wholesale: the real module opens the runtime pool on import.
vi.mock('@/lib/queries/compliance/sql', async () => {
  const { sql } = await import('drizzle-orm')
  return {
    raw: sql,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    asCompliance: async (_session: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    // The query belt (ADR-0012); the verbs are held in tests/actions/compliance/read-belt.test.ts.
    readAsCompliance: async (_session: unknown, _need: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    rows: async (_tx: unknown, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      h.sql.push(dialect.sqlToQuery(q).sql)
      return h.next.shift() ?? []
    },
  }
})

const { appeals, overturnReady } = await import('@/lib/queries/compliance/appeals')

const SESSION = { userId: 'u', role: 'compliance' } as unknown as AppSession
const EVENT = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'
const LIFTED = '2026-09-15T09:00:00.000Z'

describe('overturnReady', () => {
  it('a sanction already lifted on the ladder is overturnable with no pending lift at all', () => {
    expect(overturnReady({ sanctionEventId: EVENT, sanctionLiftedAt: LIFTED }, [])).toBe(true)
  })

  it('an approved, unexecuted lift for THIS sanction makes it overturnable', () => {
    expect(overturnReady({ sanctionEventId: EVENT, sanctionLiftedAt: null }, [{ sanctionEventId: EVENT, approvedAt: LIFTED }])).toBe(true)
  })

  it('a requested-but-unapproved lift, or another sanction’s approved lift, does not', () => {
    expect(overturnReady({ sanctionEventId: EVENT, sanctionLiftedAt: null }, [{ sanctionEventId: EVENT, approvedAt: null }])).toBe(false)
    expect(overturnReady({ sanctionEventId: EVENT, sanctionLiftedAt: null }, [{ sanctionEventId: OTHER, approvedAt: LIFTED }])).toBe(false)
    expect(overturnReady({ sanctionEventId: EVENT, sanctionLiftedAt: null }, [])).toBe(false)
  })
})

describe('appeals() carries the sanction’s lifted_at', () => {
  it('reads e.lifted_at and maps it onto every open and decided row', async () => {
    const base = {
      id: 'a1', tenant_id: 't1', tenant_name: 'Northwind', sanction_event_id: EVENT, sanction_step: 'suspended',
      filed_at: '2026-09-14T09:00:00.000Z', due_at: '2026-09-28T09:00:00.000Z', decision: null, decided_at: null,
      published_at: null, restored_at: null, fee_credit_amount: null, fee_credit_currency: null, evidence_document_id: null,
    }
    h.sql = []
    h.next = [[{ ...base, sanction_lifted_at: LIFTED }, { ...base, id: 'a2', sanction_lifted_at: null }], []]
    const out = await appeals(SESSION)
    expect(h.sql).toHaveLength(2)
    for (const q of h.sql) expect(q.replace(/\s+/g, ' ')).toContain('e.lifted_at as sanction_lifted_at')
    expect(out.open.map((a) => a.sanctionLiftedAt)).toEqual([LIFTED, null])
    expect(overturnReady(out.open[0], [])).toBe(true)
    expect(overturnReady(out.open[1], [])).toBe(false)
  })
})
