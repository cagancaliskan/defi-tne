/* The DB token bucket (`ops.rate_limit_bucket`; 16 §10.8, critic C25). Moved here from adapters/mock/reference.ts
   UNCHANGED (Round 4 · Part 3 · Stage A, lane L1; plan "adapters/shared/** … rate-limit (moved unchanged)"): the table
   is the application's own, not a vendor's, so the limiter is not a mock, has no ADAPTER_* switch, and is in the bundle
   in every tier. Serverless has no in-memory state: `/r/[id]` and sign-in need the bucket in the database or the limit
   does not exist. lib/report/link.ts reads the bucket names here. */
import type { RateLimiter } from '@/adapters/types'
import { adapterSql } from './db'
import { addDaysToIsoZ, normaliseZ } from './time'
import { clock } from '@/lib/clock'

/** `now` as an ISO-Z string, only for the reset stamp of a bucket that does not exist. */
function nowIso(): string {
  return clock().iso()
}

/** Bucket definitions. `/r/[id]` and sign-in are the two 16 §10.8 names; the rest are the
 *  surfaces a job or a script hits often enough to want a ceiling. */
export const RATE_LIMIT_BUCKETS: Record<string, { capacity: number; refillPerWindow: number; windowDays: number }> = {
  report_link: { capacity: 60, refillPerWindow: 60, windowDays: 1 },
  sign_in: { capacity: 10, refillPerWindow: 10, windowDays: 1 },
  index_api: { capacity: 1000, refillPerWindow: 1000, windowDays: 1 },
}

const DEFAULT_BUCKET = { capacity: 100, refillPerWindow: 100, windowDays: 1 }

/* WALL CLOCK, NOT THE BUSINESS CLOCK (review P5-J#1 root cause). A rate limit counts real
   requests arriving in real time: it is infrastructure time, like `ops.clock_override.set_at`,
   not a business timestamp (COMMON rule 5 bans `now()` on BUSINESS timestamps only). Against
   `clock()`, a bucket refilled at a pinned CLOCK_EPOCH never refills while the demo clock
   stays pinned — a day of QA traffic drained Northwind's seeded report link (tokens −11) and
   the walkthrough's first step dead-ended on 404/429. So the window is Postgres `now()`, the
   statement's wall-clock transaction start, and a `refilled_at` AHEAD of the wall clock (only
   an advanced business clock could have written it) refills too, or one `pnpm clock advance`
   would lock a link for real days. Same rule as lib/report/rate-bucket.ts (P5-J's SQL
   fallback), which writes the same table.

   Timestamps come back as ISO-Z TEXT formatted in SQL, never as a driver `Date`: under the
   Next runtime the connection has no type map for timestamptz and `refilled_at` arrived as
   `2026-09-14 09:00:00+00`, which `normaliseZ` rightly refused — so `take` threw on every call
   and the report link fell through to the fallback bucket. */
export function createRateLimiter(): RateLimiter {
  return {
    async take(bucket, key, cost = 1) {
      const spec = RATE_LIMIT_BUCKETS[bucket] ?? DEFAULT_BUCKET
      const bucketKey = `${bucket}:${key}`
      const sql = adapterSql()

      // Refill (or create) first, atomically, on the wall clock.
      const rows = await sql<{ tokens: number; refilled_at_z: string }[]>`
        INSERT INTO ops.rate_limit_bucket AS b (bucket_key, tokens, refilled_at)
        VALUES (${bucketKey}, ${spec.capacity}, now())
        ON CONFLICT (bucket_key) DO UPDATE
          SET tokens = CASE
                WHEN b.refilled_at <= now() - make_interval(days => ${spec.windowDays}) OR b.refilled_at > now()
                  THEN ${spec.refillPerWindow}
                ELSE b.tokens
              END,
              refilled_at = CASE
                WHEN b.refilled_at <= now() - make_interval(days => ${spec.windowDays}) OR b.refilled_at > now()
                  THEN now()
                ELSE b.refilled_at
              END
        RETURNING tokens, to_char(refilled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS refilled_at_z
      `
      const current = rows[0]
      const resetOf = (z: string) => addDaysToIsoZ(normaliseZ(z), spec.windowDays)
      if (!current || current.tokens < cost) {
        return { allowed: false, remaining: Math.max(0, current?.tokens ?? 0), resetAt: current ? resetOf(current.refilled_at_z) : normaliseZ(nowIso()) }
      }
      // Spend only if the tokens are still there — a concurrent take cannot drive it negative.
      const after = await sql<{ tokens: number; refilled_at_z: string }[]>`
        UPDATE ops.rate_limit_bucket
           SET tokens = tokens - ${cost}
         WHERE bucket_key = ${bucketKey} AND tokens >= ${cost}
        RETURNING tokens, to_char(refilled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS refilled_at_z
      `
      if (!after[0]) return { allowed: false, remaining: 0, resetAt: resetOf(current.refilled_at_z) }
      return { allowed: true, remaining: after[0].tokens, resetAt: resetOf(after[0].refilled_at_z) }
    },
  }
}
