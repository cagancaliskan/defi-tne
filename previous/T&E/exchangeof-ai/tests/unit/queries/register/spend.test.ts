/* lib/queries/register/spend.ts — Spend's one table and its group sheet (W3-L4, 26 Sep 2026;
   w3-register.md §5.5, §9.1).

   Pure TypeScript, no database: the register session wrapper hands each read a fake transaction
   that records the SQL it was sent (drizzle's PgDialect) and answers from a queue. What is proved:

     · the dimension whitelist — `?by=` is one of five names or team, and whatever string arrived,
       the only SQL text it becomes is a fixed column; a group's key is a bound parameter;
     · NEXT_DIMENSION — what a group splits into on its sheet;
     · the share of the total, taken in Decimal, largest first;
     · the null key named "(unattributed)" / "(unclassified)", and never cut by the row cap. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type FakeTx = { sql: { sql: string; params: unknown[] }[] }
const h = vi.hoisted(() => ({ txs: [] as FakeTx[], queue: [] as unknown[][] }))
const dialect = new PgDialect()

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const read = async (tx: FakeTx, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
    tx.sql.push(dialect.sqlToQuery(q))
    return h.queue.shift() ?? []
  }
  return {
    ...real,
    asRegisterTenant: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      const tx: FakeTx = { sql: [] }
      h.txs.push(tx)
      return fn(tx)
    },
    rows: read,
    one: async (tx: FakeTx, q: Parameters<PgDialect['sqlToQuery']>[0]) => ((await read(tx, q)) as unknown[])[0] ?? null,
  }
})

import { raw } from '@/lib/queries/register/sql'
import {
  NEXT_DIMENSION,
  SPEND_DIMENSIONS,
  SPEND_ROWS,
  UNATTRIBUTED,
  UNCLASSIFIED,
  dimensionColumn,
  spendDimension,
  spendGroup,
  spendRows,
  spendView,
  visibleRows,
  type SpendRow,
} from '@/lib/queries/register/spend'

const CTX = { tenantId: 't-1', userId: 'u-1', orgType: 'customer', role: 'engineer' } as unknown as Parameters<typeof spendView>[0]
const TODAY = '2026-09-26'

beforeEach(() => {
  h.txs.length = 0
  h.queue.length = 0
})

const agg = (key: string | null, cost: string | null) => ({ key, cost, dtok: null, cache_read: null, visible: null, reasoning: null, completeness: null })

describe('the dimension whitelist', () => {
  it('reads the five names and falls back to team for anything else', () => {
    for (const d of SPEND_DIMENSIONS) expect(spendDimension(d)).toBe(d)
    for (const junk of [undefined, null, '', 'Team', 'team_ref', "team'; drop table register.usage_line --", ['model'], 7]) expect(spendDimension(junk)).toBe('team')
  })

  it('never lets the URL reach SQL text: an unknown `by` is the team column, a fixed fragment', () => {
    const q = dialect.sqlToQuery(raw`select ${dimensionColumn("x; drop table register.usage_line")} from t`)
    expect(q.sql).toBe('select team_ref from t')
    expect(q.params).toEqual([])
    expect(dialect.sqlToQuery(raw`${dimensionColumn('provider')}`).sql).toBe('provider::text')
    expect(dialect.sqlToQuery(raw`${dimensionColumn('model')}`).sql).toBe('model')
  })

  it('spendView groups by the whitelisted column, whatever `by` said', async () => {
    h.queue.push([agg('Platform', '10')])
    const v = await spendView(CTX, TODAY, 'robert"); drop')
    expect(v.by).toBe('team')
    const first = h.txs[0]!.sql[0]!
    expect(first.sql).toMatch(/^select team_ref as key, sum\(cost_usd_ref\)/)
    expect(first.sql).not.toContain('drop')
    expect(first.params).not.toContain('robert"); drop')
  })
})

describe('NEXT_DIMENSION', () => {
  it('splits a team, project, workload or provider by model, and a model by team', () => {
    expect(NEXT_DIMENSION).toEqual({ team: 'model', project: 'model', workload: 'model', provider: 'model', model: 'team' })
  })
})

describe('spendRows: shares in Decimal, largest first, the null key named', () => {
  it('takes each share of the rows own total, at four places, and orders by cost', () => {
    const { rows, totalUsd } = spendRows([agg('b', '1'), agg('a', '2')], 'team')
    expect(rows.map((r) => [r.key, r.share])).toEqual([
      ['a', '0.6667'],
      ['b', '0.3333'],
    ])
    expect(totalUsd).toBe('3')
  })

  it('is exact where a float is not: 0.1 + 0.2 is 0.3', () => {
    const { rows, totalUsd } = spendRows([agg('x', '0.1'), agg('y', '0.2')], 'project')
    expect(totalUsd).toBe('0.3')
    expect(rows.find((r) => r.key === 'x')!.share).toBe('0.3333')
  })

  it('maps a null key to "(unattributed)", or to "(unclassified)" for a model', () => {
    expect(spendRows([agg(null, '5')], 'team').rows[0]).toMatchObject({ key: UNATTRIBUTED, missing: true, share: '1' })
    expect(spendRows([agg(null, '5')], 'workload').rows[0]!.key).toBe(UNATTRIBUTED)
    expect(spendRows([agg(null, '5')], 'model').rows[0]).toMatchObject({ key: UNCLASSIFIED, missing: true })
    expect(spendRows([agg('Platform', '5')], 'team').rows[0]!.missing).toBe(false)
  })

  it('has no share without a total, and no total without rows', () => {
    expect(spendRows([agg('a', '0')], 'team').rows[0]!.share).toBeNull()
    expect(spendRows([], 'team')).toEqual({ rows: [], totalUsd: null })
  })
})

describe('visibleRows: the residual is shown, never hidden', () => {
  const row = (key: string, cost: string, missing = false): SpendRow => ({
    key,
    missing,
    costUsd: cost,
    share: null,
    dtok: null,
    effectiveRate: null,
    cacheEfficiency: null,
    reasoningRatio: null,
    completenessPct: null,
  })
  const named = Array.from({ length: 10 }, (_, i) => row(`team-${i}`, String(100 - i)))

  it('draws the largest named rows, then the residual, within the cap', () => {
    const { shown, more } = visibleRows([...named, row(UNATTRIBUTED, '1', true)], false)
    expect(shown).toHaveLength(SPEND_ROWS)
    expect(shown[shown.length - 1]!.missing).toBe(true)
    expect(shown.slice(0, -1).map((r) => r.key)).toEqual(named.slice(0, SPEND_ROWS - 1).map((r) => r.key))
    expect(more).toBe(named.length - (SPEND_ROWS - 1))
  })

  it('draws everything under the cap, and everything when asked', () => {
    expect(visibleRows(named.slice(0, 3), false)).toEqual({ shown: named.slice(0, 3), more: 0 })
    expect(visibleRows(named, true)).toEqual({ shown: named, more: 0 })
  })
})

describe('spendGroup: the key is a parameter, the null key is `is null`', () => {
  it('binds a named key and never writes it into the SQL', async () => {
    h.queue.push([{ cost: '40', dtok: null, cache_read: null, visible: null, reasoning: null, completeness: null }], [{ cost: '100' }], [agg('gpt-5-mini', '40')], [{ at: null }])
    const g = await spendGroup(CTX, TODAY, 'team', 'Applied Research')
    expect(g).toMatchObject({ by: 'team', key: 'Applied Research', missing: false, facts: { share: '0.4' }, split: { by: 'model' } })
    const self = h.txs[0]!.sql[0]!
    expect(self.sql).toMatch(/team_ref = \$\d+/)
    expect(self.params).toContain('Applied Research')
    expect(self.sql).not.toContain('Applied Research')
    expect(h.txs[0]!.sql[2]!.sql).toMatch(/^select model as key/)
  })

  it('reads the "(unattributed)" group as the null team', async () => {
    h.queue.push([{ cost: '15' }], [{ cost: '100' }], [], [{ at: null }])
    const g = await spendGroup(CTX, TODAY, 'team', UNATTRIBUTED)
    expect(g?.missing).toBe(true)
    const self = h.txs[0]!.sql[0]!
    expect(self.sql).toMatch(/team_ref is null/)
    expect(self.params).not.toContain(UNATTRIBUTED)
  })

  it('is null for a group that spent nothing, and sends nothing for an empty or oversized key', async () => {
    h.queue.push([{ cost: null }])
    expect(await spendGroup(CTX, TODAY, 'model', 'nobody')).toBeNull()
    const sent = h.txs.length
    expect(await spendGroup(CTX, TODAY, 'team', '')).toBeNull()
    expect(await spendGroup(CTX, TODAY, 'team', 'k'.repeat(600))).toBeNull()
    expect(h.txs.length).toBe(sent)
  })
})
