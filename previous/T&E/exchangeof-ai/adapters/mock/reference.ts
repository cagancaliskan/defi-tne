/* Three small adapters over real tables: FX, the blob store, and the DB token bucket.

   FX reads `register.fx_rate` — P1's REAL table, seeded with daily USD/TRY from 2025-09-01
   to the epoch — not a mock table, because the FX rate on a TRY invoice is a cited
   observation with a source and a date, not a stand-in. A weekend or a holiday has no row,
   so the lookup falls back to the NEAREST PRIOR date and reports the date it actually used:
   `usage_line.cost_usd_ref` and the TRY invoice's `usd_ref` both have to name the rate date
   they were computed on (critic A5).

   The blob store is `mock.blob`. The sha256 it returns is the sha256 `core.document` stores
   and the evidence pack hashes over; `put` is content-addressed, so uploading the same
   bytes twice is one blob.

   The rate limiter is `ops.rate_limit_bucket` — P1's table, again on purpose (critic C25):
   serverless has no in-memory state, so `/r/[id]` and sign-in need the bucket in the
   database or the limit does not exist. It lives in adapters/shared/rate-limit.ts now. */
import { createHash } from 'node:crypto'
import { dec } from '@/domain/decimal'
import type { BlobStore, FxSource } from '@/adapters/types'
import { isoOfRequired, mockSql, nowIso } from './db'
import { NoFxRateError } from '@/adapters/errors'

// Defined in adapters/errors.ts (one class for the mock and the real adapter); re-exported where it always was.
export { NoFxRateError }

export function createMockFx(): FxSource {
  return {
    async rate(base, quote, on) {
      const rows = await mockSql()<{ rate: string; source: string; rate_date: Date | string }[]>`
        SELECT rate, source, rate_date
          FROM register.fx_rate
         WHERE base = ${base} AND quote = ${quote} AND rate_date <= ${on}::date
         ORDER BY rate_date DESC
         LIMIT 1
      `
      const row = rows[0]
      if (!row) throw new NoFxRateError(base, quote, on)
      const rateDate = typeof row.rate_date === 'string' ? row.rate_date : isoOfRequired(row.rate_date).slice(0, 10)
      return { rate: dec(row.rate), source: row.source, rateDate }
    },
  }
}

export function createMockBlobs(): BlobStore {
  return {
    async put(key, bytes, mime) {
      const sha256 = createHash('sha256').update(bytes).digest('hex')
      // Content-addressed under the caller's key prefix: the same bytes stored twice are one
      // blob, and the storage key is derivable, so a seed can name a document before writing.
      const storageKey = `${key}/${sha256}`
      await mockSql()`
        INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size, created_at)
        VALUES (${storageKey}, ${Buffer.from(bytes)}, ${mime}, ${sha256}, ${bytes.byteLength}, ${nowIso()}::timestamptz)
        ON CONFLICT (storage_key) DO NOTHING
      `
      return { storageKey, sha256, byteSize: bytes.byteLength }
    },

    async get(storageKey) {
      const rows = await mockSql()<{ bytes: Uint8Array }[]>`SELECT bytes FROM mock.blob WHERE storage_key = ${storageKey}`
      const row = rows[0]
      return row ? new Uint8Array(row.bytes) : null
    },

    async exists(storageKey) {
      const rows = await mockSql()<{ one: number }[]>`SELECT 1 AS one FROM mock.blob WHERE storage_key = ${storageKey}`
      return rows.length > 0
    },

    // The bytes live in one row, so the mock's stream is that row in one chunk (the real store streams from S3).
    async stream(storageKey) {
      const rows = await mockSql()<{ bytes: Uint8Array }[]>`SELECT bytes FROM mock.blob WHERE storage_key = ${storageKey}`
      const row = rows[0]
      if (!row) return null
      const bytes = new Uint8Array(row.bytes)
      return { body: new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes); c.close() } }), byteSize: bytes.byteLength }
    },
  }
}

/* The token bucket moved to adapters/shared/rate-limit.ts unchanged (Round 4 · Part 3, lane L1): it is the
   application's own table (`ops.rate_limit_bucket`), not a vendor, so it is not a mock and is not switched. Re-exported
   here under the names the tests have always imported. */
export { RATE_LIMIT_BUCKETS, createRateLimiter as createMockRateLimiter } from '@/adapters/shared/rate-limit'
