/* B1-S N-8 (plan F5; w3-register.md §5.7, §9): the nightly lease screen writes no assessment for a
   commitment whose terms are not all entered — `reviewLeaseAction` refuses `terms_not_entered` for
   it, so a draft could never be reviewed — and the forecast still runs for it.

   The predicate is pure; the loop's wiring is pinned at the source (the DB-backed run is the seed's
   and tests/db/home-work.test.ts's). */
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database in this suite')
  },
  authSql: () => {
    throw new Error('no database in this suite')
  },
  migratorSql: () => {
    throw new Error('no database in this suite')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { leaseScreenWaits } = await import('@/lib/jobs/register')

const code = readFileSync(new URL('../../../lib/jobs/register.ts', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

describe('the lease screen waits for every term (F5; B1-S N-8)', () => {
  it('waits while any term is still to be entered, and runs once none is', () => {
    expect(leaseScreenWaits({ termsPending: 18 })).toBe(true)
    expect(leaseScreenWaits({ termsPending: 1 })).toBe(true)
    expect(leaseScreenWaits({ termsPending: 0 })).toBe(false)
  })

  it('reads how many terms are pending with every commitment it computes', () => {
    expect(code).toMatch(/cardinality\(terms_pending\)::int as terms_pending/)
    expect(code).toMatch(/termsPending: \(x\.terms_pending as number \| null\) \?\? 0/)
  })

  it('skips the screen, not the forecast: the wait sits after the forecast and before the screen', () => {
    const forecast = code.indexOf('strandV0(daily')
    const wait = code.indexOf('if (leaseScreenWaits(c))')
    const screen = code.indexOf('leaseScreen({ instrumentKind')
    expect(forecast).toBeGreaterThan(-1)
    expect(wait).toBeGreaterThan(forecast)
    expect(screen).toBeGreaterThan(wait)
    expect(code.slice(wait, screen)).toMatch(/result\.lease = 'skipped'[\s\S]*out\.push\(result\)[\s\S]*continue/)
    expect(code.slice(wait, screen)).not.toMatch(/insert into register\.lease_assessment/)
  })
})
