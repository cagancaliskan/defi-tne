/* The `report_link` token bucket in SQL — the fallback `lib/report/link.ts` applies when the
   RateLimiter adapter throws (16 §10.8: the link is "rate-limited").

   WHY THE WALL CLOCK, NOT THE BUSINESS CLOCK. A rate limit counts real requests arriving
   in real time; it is infrastructure time, like `ops.clock_override.set_at`, not a business
   timestamp (COMMON rule 5 bans `now()` on business timestamps only). Measured against
   `ops.now()` or `clock().iso()`, a bucket refilled at a pinned `CLOCK_EPOCH` never refills
   while the demo clock stays pinned: on the shared database a day of QA traffic drained
   Northwind's seeded link (tokens = -11) and the plan's walkthrough — which opens that link
   at minute 0, before any clock advance — dead-ended on 404/429 (review P5-J#1, P5-J-DE1).

   So the window is `now()`: the transaction's wall-clock start. A `refilled_at` in the
   future relative to the wall clock can only have been written from an advanced business
   clock (the adapter, or this statement before the fix); it is not a real refill time, so
   it refills too — otherwise a `pnpm clock advance` would lock the link for real days.

   Pure: builds the statement only (no database handle), so the refill rule is unit-tested
   without Postgres and the same statement is run against Postgres where one is available. */
import { sql, type SQL } from 'drizzle-orm'

export type BucketSpec = { capacity: number; refillPerWindow: number; windowDays: number }

/** Take one token from `bucketKey`. Returns `tokens` after the take; `>= 0` means allowed. */
export function takeBucketTokenSql(bucketKey: string, spec: BucketSpec): SQL {
  const refill = sql`(ops.rate_limit_bucket.refilled_at <= now() - make_interval(days => ${spec.windowDays})
                      or ops.rate_limit_bucket.refilled_at > now())`
  return sql`insert into ops.rate_limit_bucket (bucket_key, tokens, refilled_at) values (${bucketKey}, ${spec.capacity - 1}, now())
             on conflict (bucket_key) do update
               set tokens = case when ${refill} then ${spec.refillPerWindow - 1} else ops.rate_limit_bucket.tokens - 1 end,
                   refilled_at = case when ${refill} then now() else ops.rate_limit_bucket.refilled_at end
             returning tokens`
}

/** `RETURNING` always yields the row; if it somehow does not, the link fails closed. */
export function bucketAllows(tokensAfterTake: number | null | undefined): boolean {
  return tokensAfterTake !== null && tokensAfterTake !== undefined && tokensAfterTake >= 0
}
