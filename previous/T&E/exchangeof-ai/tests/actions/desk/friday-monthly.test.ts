/* The Friday sheet's monthly tiles — what a failed read and the panel's window look like
   (Wave 0 residual, 24 Sep 2026; verdict-1 #9).

     · prints per series read `String(slicesPrinted.value ?? 0)`: when `mv_market_five` did
       not answer, the Market five said "unmeasurable" and this tile said an estimated 0 —
       a made-up zero (CLAUDE.md rule 2). And when it did answer, the tile showed the
       all-time total of printed slices under "prints per series per window" (Wave 0 round
       3, verdict2-1 #6): a different number. A print's series is behind the index barrier,
       so the desk cannot compute the rate at all; the tile is now `unmeasurable` whatever
       the matview says, and the page files it under "waiting on their upstream tables";
     · the fill rate counted listings from all time inside the "Monthly metrics" panel. Its
       population is now the trailing month's cohort, read on the database clock.

   The database module is replaced wholesale, so this runs with no connection: each read is
   answered by what its SQL asks for, and a read can be made to fail the way a missing
   relation fails (42P01), which `readOrNull` turns into null. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppSession } from '@/lib/auth/session'

const dialect = new PgDialect()
const MISSING = Object.assign(new Error('relation does not exist'), { code: '42P01' })
const h: { sql: string[]; mv: unknown[] | Error; fill: unknown[] | Error } = { sql: [], mv: [], fill: [] }

vi.mock('@/lib/queries/desk/sql', async () => {
  const { sql } = await import('drizzle-orm')
  const answer = (q: string): unknown[] | Error => {
    if (q.includes('mv_market_five')) return h.mv
    if (q.includes('as ever_listed')) return h.fill
    if (q.includes('market.consent_request')) return [{ sent: 3, received: 2, median_days: null, closed_slices: 1, providers_with_closed: 1 }]
    return []
  }
  return {
    raw: sql,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v)),
    asDesk: async (_session: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    // The belt (ADR-0012), real: the read's verbs are checked before the fake transaction.
    readAsDesk: async (session: never, need: readonly never[], fn: (tx: unknown) => Promise<unknown>) => {
      const { requireRead } = await import('@/lib/queries/read-refused')
      requireRead(session, need)
      return fn({})
    },
    rows: async (_tx: unknown, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      const text = dialect.sqlToQuery(q).sql
      h.sql.push(text)
      const out = answer(text)
      if (out instanceof Error) throw out
      return out
    },
    // The real helper's contract: a missing relation is null, anything else rethrows.
    readOrNull: async <T,>(_what: string, fn: () => Promise<T>): Promise<T | null> => {
      try {
        return await fn()
      } catch (e) {
        if ((e as { code?: string }).code === '42P01') return null
        throw e
      }
    },
  }
})

const { fridaySheet } = await import('@/lib/queries/desk/friday')
// A real desk seat: the read names its verb and refuses a session that holds none (ADR-0012).
const SESSION = { userId: 'u', role: 'desk', orgType: 'te_staff', hold: null, impersonatedBy: null } as unknown as AppSession
const MV = { listings_attested: 4, slices_matched: 3, slices_consented: 2, slices_executed: 2, slices_printed: 1, as_of: '2026-09-14T09:00:00.000Z' }

describe('Friday sheet — monthly tiles', () => {
  beforeEach(() => {
    h.sql = []
    h.mv = [MV]
    h.fill = [{ ever_listed: 4, matched: 3 }]
  })

  it('prints per series is unmeasurable, never an estimated 0, when mv_market_five does not answer', async () => {
    h.mv = MISSING
    const sheet = await fridaySheet(SESSION)
    expect(sheet.market.slicesPrinted.value).toBeNull()
    expect(sheet.monthly.printsPerSeries.value).toBeNull()
    expect(sheet.monthly.printsPerSeries.quality).toBe('unmeasurable')
  })

  it('prints per series is unmeasurable even when the read answers: the all-time print total is not a per-series rate', async () => {
    const sheet = await fridaySheet(SESSION)
    // The lifetime total is still on the sheet, where its label is true.
    expect(sheet.market.slicesPrinted.value).toBe('1')
    expect(sheet.monthly.printsPerSeries.value).toBeNull()
    expect(sheet.monthly.printsPerSeries.quality).toBe('unmeasurable')
    expect(sheet.monthly.printsPerSeries.sourceKind).toBe('derived')
  })

  it('the only monthly figure that carries a reading is the fill rate', async () => {
    const sheet = await fridaySheet(SESSION)
    const reading = Object.entries(sheet.monthly).filter(([, o]) => o.quality !== 'unmeasurable').map(([k]) => k)
    expect(reading).toEqual(['fillRate'])
    for (const [k, o] of Object.entries(sheet.monthly)) if (k !== 'fillRate') expect(o.value, k).toBeNull()
  })

  it('the fill rate is unmeasurable, never 0, when its read does not answer', async () => {
    h.fill = MISSING
    const sheet = await fridaySheet(SESSION)
    expect(sheet.monthly.fillRate.value).toBeNull()
    expect(sheet.monthly.fillRate.quality).toBe('unmeasurable')
  })

  it('the fill rate is the trailing month’s cohort, on the database clock', async () => {
    const sheet = await fridaySheet(SESSION)
    expect(sheet.monthly.fillRate.value).toBe('75.00')
    const q = h.sql.find((s) => s.includes('as ever_listed'))!.replace(/\s+/g, ' ')
    expect(q).toContain("l.listed_at > ops.now() - interval '1 month'")
    expect(q).toContain("s.state <> 'withdrawn'")
    expect(q).not.toMatch(/now\(\)(?<!ops\.now\(\))/)
  })
})
