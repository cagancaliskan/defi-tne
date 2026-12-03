/* The /compliance overview counts what /compliance/payouts can act on (Wave 0 residual,
   24 Sep 2026; verdict-0 #8, verdict-1 #6).

   The payouts tile counted `ops.four_eyes_action` rows of kind `payout_destination_change`
   with `approved_at is null` — which took in requests another request had superseded, and
   requests whose `from_ref` is no longer the account's reference. The queue page marks both
   as "can no longer be applied"; the tile reported them as work.

   These tests pin the overview's filter to `pendingPayoutChanges`' own, textually: the same
   join, the same unexecuted-and-unapproved rows, and NOT the queue's `superseded`
   expression — extracted from the queue's SQL, so a change to one that is not made to the
   other fails here. The database module is replaced, so this runs with no connection. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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

const { complianceOverview } = await import('@/lib/queries/compliance/overview')
const { pendingPayoutChanges } = await import('@/lib/queries/compliance/payouts')

const SESSION = { userId: 'u', role: 'compliance' } as unknown as AppSession
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The parenthesised expression that ends right before `marker`, parentheses balanced. */
function exprBefore(sql: string, marker: string): string {
  const end = sql.indexOf(marker)
  expect(end, `"${marker}" in the queue's SQL`).toBeGreaterThan(0)
  let i = end - 1
  while (sql[i] === ' ') i--
  expect(sql[i]).toBe(')')
  let depth = 0
  for (let j = i; j >= 0; j--) {
    if (sql[j] === ')') depth++
    if (sql[j] === '(') depth--
    if (depth === 0) return sql.slice(j + 1, i)
  }
  throw new Error('unbalanced')
}

async function queueSql(): Promise<string> {
  h.sql = []
  h.next = [[]]
  await pendingPayoutChanges(SESSION)
  expect(h.sql).toHaveLength(1)
  return flat(h.sql[0])
}

async function tileSql(): Promise<string> {
  h.sql = []
  h.next = [[{ payouts_pending: '2' }]]
  const overview = await complianceOverview(SESSION)
  expect(h.sql).toHaveLength(1)
  const all = flat(h.sql[0])
  const start = all.indexOf('(select count(*) from ops.four_eyes_action f')
  const end = all.indexOf('as payouts_pending')
  expect(start).toBeGreaterThan(0)
  expect(end).toBeGreaterThan(start)
  expect(overview.queues.find((q) => q.key === 'payouts')?.count.value).toBe('2')
  return all.slice(start, end)
}

describe('compliance overview — the payouts tile counts the queue, not the table', () => {
  beforeEach(() => {
    h.sql = []
    h.next = []
  })

  it('excludes superseded and stale requests with the queue’s own `superseded` expression', async () => {
    const superseded = exprBefore(await queueSql(), ' as superseded')
    expect(superseded).toContain("coalesce(f.payload ->> 'from_ref', '') <> a.processor_external_account_ref")
    expect(superseded).toContain("(g.payload -> 'supersedes') @> jsonb_build_array(f.id::text)")
    expect(await tileSql()).toContain(`and not (${superseded})`)
  })

  it('reads the same rows: joined to the account, unexecuted, unapproved', async () => {
    const queue = await queueSql()
    const tile = await tileSql()
    const join = "join compliance.trusted_payout_account a on f.subject_ref = 'payout_account:' || a.id::text"
    const where = "f.kind = 'payout_destination_change' and f.executed_at is null and f.approved_at is null"
    for (const clause of [join, where]) {
      expect(queue).toContain(clause)
      expect(tile).toContain(clause)
    }
  })
})

/* Debt register #69 (Round 4 · Part 2): the overview's rows carried the retired queue paths, each
   answering 308. Each href is now where its old page's `RETIRED` row lands — and none is retired. */
describe('compliance overview — every queue links where its work is now', () => {
  const OLD: Record<string, string> = {
    waitlist: '/compliance/waitlist',
    kyb: '/compliance/kyb',
    reverification: '/compliance/reverification',
    sanctions: '/compliance/sanctions',
    provenance: '/compliance/provenance',
    holds: '/compliance/holds',
    tm: '/compliance/tm',
    appeals: '/compliance/ladder/appeals',
    concentration: '/compliance/concentration',
    payouts: '/compliance/payouts',
    halts: '/compliance/halts',
  }

  it('each href is its old page’s RETIRED destination, and no href is a retired path', async () => {
    const { RETIRED, pathOf } = await import('@/lib/routes')
    h.next = [[{}]]
    const overview = await complianceOverview(SESSION)
    expect(overview.queues.map((q) => q.key).sort()).toEqual(Object.keys(OLD).sort())
    const retiredFrom = new Set(RETIRED.map((r) => r.from))
    for (const q of overview.queues) {
      const row = RETIRED.find((r) => r.from === OLD[q.key])
      expect(row, q.key).toBeDefined()
      expect(q.href, q.key).toBe(row!.to)
      expect(retiredFrom.has(pathOf(q.href)), `${q.key}: ${q.href}`).toBe(false)
    }
  })
})
