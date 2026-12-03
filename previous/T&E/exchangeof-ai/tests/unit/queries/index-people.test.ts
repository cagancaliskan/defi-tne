/* lib/queries/index/read.ts — the people reads after LP-4 (founder answer 5, 25 Sep 2026;
   decisions/least-privilege.md §4.3 item 8).

   Pure TypeScript, no database: a fake transaction records the SQL each read hands it, rendered
   by drizzle's own Postgres dialect. The database half (0708's policies) is
   tests/db/index-people-perimeter.test.ts; this file pins the application's half — the filter
   that runs first, so an analyst's colleagues' rows are never selected at all. */
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'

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

import { coiRegister, people, prohibitionRecords, type CoiViewer } from '@/lib/queries/index/read'
import type { Tx } from '@/lib/queries/index/sql'

const dialect = new PgDialect()
const ANALYST = '11111111-1111-4111-8111-111111111111'

function recorder() {
  const seen: { sql: string; params: unknown[] }[] = []
  const tx = {
    execute: async (q: SQL) => {
      seen.push(dialect.sqlToQuery(q))
      return []
    },
  } as unknown as Tx
  return { tx, seen }
}

const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
const own: CoiViewer = { userId: ANALYST, readAll: false }
const all: CoiViewer = { userId: ANALYST, readAll: true }

describe('the conflict register', () => {
  it("selects only the reader's own declarations without index.coi.read_all", async () => {
    const { tx, seen } = recorder()
    await coiRegister(tx, own)
    expect(flat(seen[0].sql)).toMatch(/on p\.id = c\.user_id where c\.user_id = \$1::uuid order by c\.declared_at desc$/)
    expect(seen[0].params).toEqual([ANALYST])
  })

  it('selects every declaration with index.coi.read_all', async () => {
    const { tx, seen } = recorder()
    await coiRegister(tx, all)
    expect(flat(seen[0].sql)).not.toMatch(/\bwhere\b/)
    expect(seen[0].params).toEqual([])
  })
})

describe('the prohibition records', () => {
  it("selects only the reader's own records without index.coi.read_all", async () => {
    const { tx, seen } = recorder()
    await prohibitionRecords(tx, own)
    expect(flat(seen[0].sql)).toMatch(/on p\.id = r\.user_id where r\.user_id = \$1::uuid order by p\.name, r\.signed_at desc$/)
    expect(seen[0].params).toEqual([ANALYST])
  })

  it('selects every record with index.coi.read_all', async () => {
    const { tx, seen } = recorder()
    await prohibitionRecords(tx, all)
    expect(flat(seen[0].sql)).not.toMatch(/\bwhere\b/)
    expect(seen[0].params).toEqual([])
  })
})

describe('the person picker', () => {
  it('selects an id and a name, and no email', async () => {
    const { tx, seen } = recorder()
    await people(tx)
    expect(flat(seen[0].sql)).toBe('select id::text, name from index.v_person order by name')
  })
})
