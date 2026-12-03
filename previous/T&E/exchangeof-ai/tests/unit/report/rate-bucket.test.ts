/* Review P5-J#1 / P5-J-DE1: the report link's SQL rate-limit fallback refilled against the
   business clock, so with the demo clock pinned at CLOCK_EPOCH a drained bucket never
   refilled and the walkthrough's first link dead-ended. The statement must measure the
   window on the wall clock (`now()`) and bind no business instant at all. DB-free: the
   statement is rendered by drizzle's PgDialect; the behaviour against Postgres is pinned in
   tests/actions/report/rate-bucket-pg.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'

import { bucketAllows, takeBucketTokenSql } from '@/lib/report/rate-bucket'

const SPEC = { capacity: 60, refillPerWindow: 60, windowDays: 1 }
const q = new PgDialect().sqlToQuery(takeBucketTokenSql('report_link:00000000-0000-0000-0000-000000000000', SPEC))

describe('report link rate bucket (SQL fallback)', () => {
  it('binds no timestamp: a pinned business clock cannot reach the refill rule', () => {
    for (const p of q.params) expect(String(p)).not.toMatch(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/)
    expect(q.sql).not.toMatch(/ops\.now\(\)/)
    expect(q.sql).not.toMatch(/::timestamptz/)
  })

  it('refills on the wall clock, including a refilled_at written from an advanced business clock', () => {
    const flat = q.sql.replace(/\s+/g, ' ')
    expect(flat).toContain('ops.rate_limit_bucket.refilled_at <= now() - make_interval(days => $')
    expect(flat).toContain('ops.rate_limit_bucket.refilled_at > now()')
    expect(flat).toMatch(/refilled_at = case when .* then now\(\) else ops\.rate_limit_bucket\.refilled_at end/)
    expect(flat).toMatch(/values \(\$\d+, \$\d+, now\(\)\)/)
  })

  it('binds the key and the spec, and allows while tokens after the take are >= 0', () => {
    expect(q.params).toContain('report_link:00000000-0000-0000-0000-000000000000')
    expect(q.params).toContain(SPEC.capacity - 1)
    expect(q.params).toContain(SPEC.windowDays)
    expect(bucketAllows(0)).toBe(true)
    expect(bucketAllows(-1)).toBe(false)
    expect(bucketAllows(null)).toBe(false)
  })
})
