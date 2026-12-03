/* SECURITY-R1 SEC-037 — the retention job's periods and cutoffs (lib/jobs/retention.ts). The
   deletes themselves run against a real database in tests/db/retention.test.ts; here, the one
   pure function that decides where each cutoff falls, and the periods marked FOUNDER INPUT. */
import { describe, expect, it, vi } from 'vitest'

import { FixedClock } from '@/lib/clock'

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

const { RETENTION, retentionCutoffs } = await import('@/lib/jobs/retention')

describe('RETENTION — the periods (founder question 12, built as its default)', () => {
  it('keeps idempotency keys two days, rate-limit buckets one, mail ninety, rejected applications one hundred and eighty, /contact messages twelve months, an unconfirmed prices email address seven days, a webhook ninety', () => {
    expect(RETENTION).toEqual({ idempotencyKeyDays: 2, rateLimitBucketDays: 1, outboxDays: 90, rejectedWaitlistDays: 180, leadDays: 365, pendingPricesSubscriberDays: 7, webhookEventDays: 90 })
  })
})

describe('retentionCutoffs', () => {
  it('counts each period back from the business clock it is given', () => {
    const c = retentionCutoffs(new FixedClock('2026-09-14T09:00:00.000Z'))
    expect(c).toEqual({
      at: '2026-09-14T09:00:00.000Z',
      idempotencyKey: '2026-09-12T09:00:00.000Z',
      rateLimitBucket: '2026-09-13T09:00:00.000Z',
      outbox: '2026-06-16T09:00:00.000Z',
      rejectedWaitlist: '2026-03-18T09:00:00.000Z',
      lead: '2025-09-14T09:00:00.000Z',
      pendingPricesSubscriber: '2026-09-07T09:00:00.000Z',
      webhookEvent: '2026-06-16T09:00:00.000Z',
    })
  })

  it('every cutoff is before the run, and the longer the period the earlier the cutoff', () => {
    const c = retentionCutoffs(new FixedClock('2027-01-01T00:00:00.000Z'))
    expect(c.rateLimitBucket < c.at).toBe(true)
    expect(c.pendingPricesSubscriber < c.idempotencyKey).toBe(true)
    expect(c.outbox < c.pendingPricesSubscriber).toBe(true)
    expect(c.idempotencyKey < c.rateLimitBucket).toBe(true)
    expect(c.outbox < c.idempotencyKey).toBe(true)
    expect(c.rejectedWaitlist < c.outbox).toBe(true)
    expect(c.lead < c.rejectedWaitlist).toBe(true)
  })
})
