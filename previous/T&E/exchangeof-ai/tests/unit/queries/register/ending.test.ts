/* lib/queries/register/ending.ts — "Ending in the next twelve months" on Commitments (W3-L1, 26 Sep
   2026; w3-register.md §4.1, §5.5, §9.1).

   Pure TypeScript, no database: the arithmetic is `endingMonths`, and the one read is proved to hand
   the business date to the SQL as a bound parameter, never as text. What is proved:
     · twelve months from this month, across a year end;
     · leaves only — an umbrella is never counted (its members are);
     · US-dollar reference: a USD amount as itself, any other through its stored reference, and one
       with no reference left out rather than guessed;
     · used so far is capped at the amount and never below zero, at the commitment's own ratio;
     · everything in Decimal, out as decimal strings. */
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
    rows: (tx: FakeTx, q: Parameters<PgDialect['sqlToQuery']>[0]) => read(tx, q),
  }
})

import { ENDING_MONTHS, endingByMonth, endingMonths, monthsFrom, type EndingInput } from '@/lib/queries/register/ending'

const row = (over: Partial<EndingInput>): EndingInput => ({ endsOn: '2026-10-15', amount: '1000', currency: 'USD', amountUsdRef: '1000', consumed: null, umbrella: false, ...over })
const at = (months: ReturnType<typeof endingMonths>, month: string) => months.find((m) => m.month === month)!

beforeEach(() => {
  h.txs.length = 0
  h.queue.length = 0
})

describe('monthsFrom: twelve months from this month', () => {
  it('starts with the current month and crosses the year end', () => {
    const m = monthsFrom('2026-09-26')
    expect(m).toHaveLength(ENDING_MONTHS)
    expect(m[0]).toBe('2026-09')
    expect(m[3]).toBe('2026-12')
    expect(m[4]).toBe('2027-01')
    expect(m[11]).toBe('2027-08')
  })

  it('refuses a date that is not YYYY-MM-DD', () => {
    expect(() => monthsFrom('26/09/2026')).toThrow()
  })
})

describe('endingMonths: the arithmetic', () => {
  it('twelve rows, zero where nothing ends, and nothing outside the window', () => {
    const m = endingMonths([row({ endsOn: '2026-08-31' }), row({ endsOn: '2027-09-01' }), row({ endsOn: '2026-09-30', amount: '500', amountUsdRef: '500' })], '2026-09-26')
    expect(m.map((x) => x.month)).toEqual(monthsFrom('2026-09-26'))
    expect(at(m, '2026-09')).toEqual({ month: '2026-09', endsUsd: '500', usedUsd: '0' })
    expect(m.filter((x) => x.endsUsd !== '0')).toHaveLength(1)
  })

  it('leaves only: an umbrella is never counted, its members are', () => {
    const m = endingMonths(
      [row({ endsOn: '2026-12-31', amount: '600000', amountUsdRef: '600000', umbrella: true }), row({ endsOn: '2026-10-12', amount: '220000', amountUsdRef: '220000' }), row({ endsOn: '2026-12-01', amount: '260000', amountUsdRef: '260000' })],
      '2026-09-26',
    )
    expect(at(m, '2026-10').endsUsd).toBe('220000')
    expect(at(m, '2026-12').endsUsd).toBe('260000')
  })

  it('US-dollar reference: USD as itself, TRY through its reference, no reference left out', () => {
    const m = endingMonths(
      [
        row({ endsOn: '2026-11-01', amount: '1000', currency: 'USD', amountUsdRef: '999' }),
        row({ endsOn: '2026-11-02', amount: '4000000', currency: 'TRY', amountUsdRef: '100000' }),
        row({ endsOn: '2026-11-03', amount: '5000', currency: 'TRY', amountUsdRef: null }),
      ],
      '2026-09-26',
    )
    expect(at(m, '2026-11').endsUsd).toBe('101000')
  })

  it('used so far is capped at the amount, never below zero, at the row own ratio', () => {
    const m = endingMonths(
      [
        row({ endsOn: '2027-01-10', amount: '1000', consumed: '1500' }),
        row({ endsOn: '2027-01-11', amount: '1000', consumed: '-20' }),
        row({ endsOn: '2027-01-12', amount: '4000000', currency: 'TRY', amountUsdRef: '100000', consumed: '1000000' }),
      ],
      '2026-09-26',
    )
    expect(at(m, '2027-01')).toEqual({ month: '2027-01', endsUsd: '102000', usedUsd: '26000' })
  })

  it('a zero or missing amount is not a commitment ending', () => {
    const m = endingMonths([row({ amount: '0', amountUsdRef: '0' }), row({ amount: null })], '2026-09-26')
    expect(m.every((x) => x.endsUsd === '0' && x.usedUsd === '0')).toBe(true)
  })

  it('stays exact in Decimal: no float drift in a sum of cents', () => {
    const m = endingMonths([row({ amount: '0.1', amountUsdRef: '0.1' }), row({ amount: '0.2', amountUsdRef: '0.2' })], '2026-09-26')
    expect(at(m, '2026-10').endsUsd).toBe('0.3')
  })
})

describe('endingByMonth: the one read', () => {
  it('reads in the tenant session, binds the business date, and buckets what comes back', async () => {
    h.queue.push([
      { ends_on: '2026-10-12', amount: '220000.000000', currency: 'USD', amount_usd_ref: '220000.000000', consumed: '96000', umbrella: false },
      { ends_on: '2026-12-31', amount: '600000.000000', currency: 'USD', amount_usd_ref: '600000.000000', consumed: null, umbrella: true },
    ])
    const m = await endingByMonth({ tenantId: 't', userId: 'u', orgType: 'customer', role: 'owner' } as never, '2026-09-26')
    expect(h.txs).toHaveLength(1)
    const q = h.txs[0]!.sql[0]!
    expect(q.params).toContain('2026-09-26')
    expect(q.sql).not.toContain('2026-09-26')
    expect(q.sql).toContain('register.stranding_forecast')
    expect(at(m, '2026-10')).toEqual({ month: '2026-10', endsUsd: '220000', usedUsd: '96000' })
    expect(at(m, '2026-12').endsUsd).toBe('0')
  })
})
