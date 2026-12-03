/* Review P5-J#1 / P5-J-DE1 against real Postgres: the report link's SQL rate-limit bucket
   still refills while the business clock is pinned.

   Runs only where DATABASE_URL is set (this suite is DB-free by default — vitest.config.ts);
   run it with `set -a; . ./.env; set +a; pnpm exec vitest run tests/actions/report`. It never
   leaves a row behind: everything happens inside one transaction that is always rolled back,
   as `app_staff` (what `withStaff` assumes), with `app.now` pinned the way `withSession` pins
   it from `lib/clock.ts`. */
import { PgDialect } from 'drizzle-orm/pg-core'
import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'

import { takeBucketTokenSql } from '@/lib/report/rate-bucket'

const URL = process.env.DATABASE_URL
const SPEC = { capacity: 60, refillPerWindow: 60, windowDays: 1 }
const dialect = new PgDialect()
const ROLLBACK = Symbol('rollback')

describe.runIf(Boolean(URL))('report link rate bucket on Postgres', () => {
  const sql = postgres(URL ?? '', { max: 1, prepare: false, onnotice: () => {} })
  afterAll(() => sql.end({ timeout: 5 }))

  /** Seed one drained bucket, pin the business clock, take a token, roll everything back. */
  async function takeAfter(refilledAtExpr: string, tokens: number): Promise<{ tokens: number; refilledIsWallNow: boolean }> {
    const key = `report_link:test-${refilledAtExpr.replace(/\W+/g, '_')}-${tokens}`
    let out: { tokens: number; refilledIsWallNow: boolean } | null = null
    await sql
      .begin(async (tx) => {
        await tx.unsafe('SET LOCAL ROLE app_staff')
        // The business clock pinned 25h behind the wall clock — a demo that has not advanced.
        await tx.unsafe(`select set_config('app.now', (now() - interval '25 hours')::text, true)`)
        await tx.unsafe(`insert into ops.rate_limit_bucket (bucket_key, tokens, refilled_at) values ($1, $2, ${refilledAtExpr})`, [key, tokens])
        const q = dialect.sqlToQuery(takeBucketTokenSql(key, SPEC))
        const r = await tx.unsafe<{ tokens: number }[]>(q.sql, q.params as never[])
        const w = await tx.unsafe<{ same: boolean }[]>('select refilled_at = now() as same from ops.rate_limit_bucket where bucket_key = $1', [key])
        out = { tokens: Number(r[0].tokens), refilledIsWallNow: w[0].same }
        throw ROLLBACK
      })
      .catch((e) => {
        if (e !== ROLLBACK) throw e
      })
    if (!out) throw new Error('no result')
    return out
  }

  it('a drained bucket refilled at the pinned business instant refills once a wall-clock day has passed', async () => {
    const r = await takeAfter(`nullif(current_setting('app.now', true), '')::timestamptz`, -11)
    expect(r).toEqual({ tokens: SPEC.refillPerWindow - 1, refilledIsWallNow: true })
  })

  it('a bucket drained within the last wall-clock day stays limited', async () => {
    const r = await takeAfter(`now() - interval '1 hour'`, -11)
    expect(r.tokens).toBe(-12)
    expect(r.refilledIsWallNow).toBe(false)
  })

  it('a refilled_at written from an advanced business clock (in the wall-clock future) refills', async () => {
    const r = await takeAfter(`now() + interval '5 days'`, -3)
    expect(r).toEqual({ tokens: SPEC.refillPerWindow - 1, refilledIsWallNow: true })
  })

  it('a first request inserts a full bucket minus one, stamped on the wall clock', async () => {
    let got: { tokens: number; same: boolean } | null = null
    await sql
      .begin(async (tx) => {
        await tx.unsafe('SET LOCAL ROLE app_staff')
        const q = dialect.sqlToQuery(takeBucketTokenSql('report_link:test-fresh', SPEC))
        const r = await tx.unsafe<{ tokens: number }[]>(q.sql, q.params as never[])
        const w = await tx.unsafe<{ same: boolean }[]>(`select refilled_at = now() as same from ops.rate_limit_bucket where bucket_key = 'report_link:test-fresh'`)
        got = { tokens: Number(r[0].tokens), same: w[0].same }
        throw ROLLBACK
      })
      .catch((e) => {
        if (e !== ROLLBACK) throw e
      })
    expect(got).toEqual({ tokens: SPEC.capacity - 1, same: true })
  })
})
