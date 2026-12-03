/* Journey isolation: every journey file starts on the walkthrough clocks and leaves them there.

   All journeys share one database and run in one worker, alphabetically. A journey that moves
   the business clock (admin.spec.ts advances it a day through /admin/clock; full-lifecycle
   advances it five) and leaves it moved makes every LATER file read a different "now": SLA
   hours go negative, a parked RFQ deadline passes, the report link expires. That is the cross-
   file bleed wave3-gates-and-critic.json blamed for most of that run's failures.

   `isolateJourney(test)` — call it once at the top level of a spec file — registers a
   `beforeAll` and an `afterAll` that both restore:

     1. the BUSINESS clock: `ops.clock_override` = CLOCK_EPOCH (the row the walkthrough seed
        writes and db/seed/walkthrough.ts checks; not deleted — a deleted row reads the same
        epoch in a MOCK_CLOCK build but fails the scenario's own precondition);
     2. the PARKED clocks the demo narrates (amber hold 2h, RFQ 30h, report link 13 days,
        payout hold 6h) and the report link's rate-limit bucket, through
        `pinParkedClocks` — the same function the walkthrough seed runs, so "the walkthrough
        clocks" cannot mean two things;
     3. the SERVER's in-process clock: lib/clock.ts caches the override per process and only
        a few paths re-read it (loadClockOverride), so a row written behind the server's back
        is not enough. The fixture GETs /en/admin/clock as the ops admin, whose page reloads
        the override before it renders, and asserts the answer is 200.

   The database write runs as the cluster superuser with `app.env = 'dev'` in the
   transaction — exactly what db/seed/index.ts does, and what ops.clock_override's trigger
   requires (it refuses any write unless app.env = 'dev'; nothing is loosened). It restores
   CLOCKS, not data: a hold a journey released stays released (pinParkedClocks only touches
   rows still in the state the story narrates). Full data isolation is
   `resetWalkthroughDatabase()` (full-lifecycle.spec.ts uses both). */
import 'dotenv/config'
import { request, expect, type TestType } from '@playwright/test'
import postgres from 'postgres'

import { epoch, WALKTHROUGH } from '../../db/seed/scenario'
import { pinParkedClocks } from '../../db/seed/walkthrough'
import { baseURL, storageStateFor } from './auth'

export type ClockRestore = { clock: string; parkedMoved: number; bucketRows: number }

/** Steps 1 and 2: the business clock and the parked clocks, in one transaction. */
export async function restoreWalkthroughClocks(): Promise<ClockRestore> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('e2e/fixtures/isolation: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  const at = epoch()
  try {
    return (await sql.begin(async (tx) => {
      const t = tx as unknown as ReturnType<typeof postgres>
      await t`SELECT set_config('app.env', 'dev', true), set_config('app.now', ${at.toISOString()}, true)`
      await t`
        INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
        ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at, set_at = EXCLUDED.set_at
        WHERE ops.clock_override.now_at IS DISTINCT FROM EXCLUDED.now_at`
      const { moved, bucketRows } = await pinParkedClocks(t)
      return { clock: at.toISOString(), parkedMoved: moved, bucketRows }
    })) as ClockRestore
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** Step 3: make the running server re-read the override (see the header). */
export async function syncServerClock(): Promise<void> {
  const state = await storageStateFor(WALKTHROUGH.users.opsAdmin, { verify: true })
  const api = await request.newContext({ baseURL: baseURL(), storageState: state })
  try {
    // W6-R: the clock is Admin › Test tools (/admin/clock answers 308 there).
    const res = await api.get('/en/admin/tools', { maxRedirects: 0 })
    expect(res.status(), 'isolation: /en/admin/tools as the ops admin re-reads the clock').toBe(200)
  } finally {
    await api.dispose()
  }
}

/** Restore the walkthrough clocks in the database and in the server process. */
export async function restoreJourneyClocks(): Promise<ClockRestore> {
  const restored = await restoreWalkthroughClocks()
  await syncServerClock()
  return restored
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any spec's `test`, extended or not
type AnyTest = TestType<any, any>

/** Register the isolation hooks on a spec file. Call once, at the top level of the file,
 *  before any `test.describe`, so the `beforeAll` runs first and the `afterAll` runs last. */
export function isolateJourney(test: AnyTest): void {
  test.beforeAll(async ({}, info) => {
    info.setTimeout(Math.max(info.timeout, 120_000))
    await restoreJourneyClocks()
  })
  test.afterAll(async ({}, info) => {
    info.setTimeout(Math.max(info.timeout, 120_000))
    await restoreJourneyClocks()
  })
}
