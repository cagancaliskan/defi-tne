/* lib/jobs/schedule.ts · which kinds are due (free stack P1, 19 Oct 2026), as pure functions: the last runs from
   `ops.job_run` and "now" in, the kinds out. A kind is due when its latest tick at or before now is later than its
   last run's start, whatever that run's status — so missed ticks cost one run, not one each; a `running` row
   younger than the lease (10 minutes) holds a due kind; the answer keeps the caller's order, which is JOB_ORDER.
   tests/db/jobs-due.test.ts runs the same rules through the database and the claim. */
import { describe, expect, it, vi } from 'vitest'

import type { JobKind } from '@/domain/enums'
import { JOB_ORDER } from '@/lib/jobs/registry'
import { dueVerdict, JOB_SCHEDULE, LEASE_MS, selectDue, type KindRuns } from '@/lib/jobs/schedule'

/* JOB_ORDER lives in lib/jobs/registry.ts, which imports every area's job module and, through them, lib/db/client.ts,
   which builds its pool at import and throws without DATABASE_URL (unset in this suite). Mocked away, as
   tests/unit/jobs/registry.test.ts does: nothing here reaches a database. */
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

const NOW = '2026-10-19T09:30:00.000Z'
const ran = (lastStartedAt: string | null, runningSince: string | null = null): KindRuns => ({ lastStartedAt, runningSince })

describe('dueVerdict · one kind', () => {
  it('a kind that never ran is due', () => {
    expect(dueVerdict('20 * * * *', NOW, undefined)).toBe('due')
    expect(dueVerdict('20 * * * *', NOW, ran(null))).toBe('due')
  })

  it('due when the latest tick is after the last start; not due at or after it', () => {
    expect(dueVerdict('20 * * * *', NOW, ran('2026-10-19T09:19:59.000Z'))).toBe('due')
    expect(dueVerdict('20 * * * *', NOW, ran('2026-10-19T09:20:00.000Z'))).toBe('not_due')
    expect(dueVerdict('20 * * * *', NOW, ran('2026-10-19T09:20:05.000Z'))).toBe('not_due')
  })

  it('missed ticks cost one run: a minute kind last run three hours ago is due once, and not after that run', () => {
    expect(dueVerdict('* * * * *', NOW, ran('2026-10-19T06:30:00.000Z'))).toBe('due')
    expect(selectDue({ now: NOW, order: ['outbox_dispatch'], runs: { outbox_dispatch: ran('2026-10-19T06:30:00.000Z') } }).due).toEqual(['outbox_dispatch'])
    expect(dueVerdict('* * * * *', NOW, ran(NOW))).toBe('not_due')
    expect(dueVerdict('* * * * *', '2026-10-19T09:30:59.000Z', ran(NOW))).toBe('not_due')
    expect(dueVerdict('* * * * *', '2026-10-19T09:31:00.000Z', ran(NOW))).toBe('due')
  })

  it('any status counts as the last run: a failed run is a run (its kind waits for its next tick)', () => {
    // The verdict reads only the start; the runner reads max(started_at) over every status.
    expect(dueVerdict('0 2 * * *', NOW, ran('2026-10-19T02:00:03.000Z'))).toBe('not_due')
  })

  it('the lease: a running row younger than ten minutes holds a due kind', () => {
    expect(LEASE_MS).toBe(600_000)
    expect(dueVerdict('* * * * *', NOW, ran('2026-10-19T09:25:00.000Z', '2026-10-19T09:25:00.000Z'))).toBe('running')
    expect(dueVerdict('* * * * *', NOW, ran('2026-10-19T09:20:00.001Z', '2026-10-19T09:20:00.001Z'))).toBe('running')
  })

  it('a running row ten minutes old or more no longer holds it', () => {
    expect(dueVerdict('* * * * *', NOW, ran('2026-10-19T09:20:00.000Z', '2026-10-19T09:20:00.000Z'))).toBe('due')
    expect(dueVerdict('* * * * *', NOW, ran('2026-10-19T08:00:00.000Z', '2026-10-19T08:00:00.000Z'))).toBe('due')
  })

  it('the lease only matters for a due kind', () => {
    expect(dueVerdict('0 2 * * *', NOW, ran('2026-10-19T09:25:00.000Z', '2026-10-19T09:25:00.000Z'))).toBe('not_due')
  })

  it('an older running row under a newer finished one: the newer start decides', () => {
    expect(dueVerdict('20 * * * *', NOW, ran('2026-10-19T09:21:00.000Z', '2026-10-19T09:01:00.000Z'))).toBe('not_due')
  })

  it('the lease is the caller\'s to set', () => {
    expect(dueVerdict('* * * * *', NOW, ran('2026-10-19T09:25:00.000Z', '2026-10-19T09:25:00.000Z'), 60_000)).toBe('due')
  })

  it('no row, or an expression that never ticks: unscheduled, never due', () => {
    expect(dueVerdict(undefined, NOW, undefined)).toBe('unscheduled')
    expect(dueVerdict('0 0 31 2 *', NOW, undefined)).toBe('unscheduled')
  })
})

describe('selectDue · over an order', () => {
  it('keeps the caller\'s order, and lists the held kinds apart', () => {
    const order: JobKind[] = ['settlement_run', 'payout_holds', 'outbox_dispatch', 'nightly_refresh']
    const got = selectDue({
      now: NOW,
      order,
      runs: { outbox_dispatch: ran('2026-10-19T09:29:00.000Z', '2026-10-19T09:29:00.000Z'), nightly_refresh: ran('2026-10-19T02:00:01.000Z') },
    })
    expect(got).toEqual({ due: ['settlement_run', 'payout_holds'], running: ['outbox_dispatch'] })
  })

  it('a kind outside the schedule is never due', () => {
    expect(selectDue({ now: NOW, order: ['settlement_run'], runs: {}, schedule: {} })).toEqual({ due: [], running: [] })
  })

  it('a fresh database: every kind of JOB_ORDER is due, in JOB_ORDER', () => {
    expect(selectDue({ now: NOW, order: JOB_ORDER, runs: {} }).due).toEqual([...JOB_ORDER])
  })

  it('everything just ran: nothing is due', () => {
    const runs = Object.fromEntries(JOB_ORDER.map((k) => [k, ran(NOW)])) as Partial<Record<JobKind, KindRuns>>
    expect(selectDue({ now: NOW, order: JOB_ORDER, runs })).toEqual({ due: [], running: [] })
  })

  it('the clock\'s 09:30 call after its 09:00 call: the kinds that ticked in between, and none other', () => {
    const runs = Object.fromEntries(JOB_ORDER.map((k) => [k, ran('2026-10-19T09:00:05.000Z')])) as Partial<Record<JobKind, KindRuns>>
    const { due } = selectDue({ now: NOW, order: JOB_ORDER, runs })
    // Ticks in (09:00:05, 09:30]: every minute, */5, */15, */30, and minutes 05, 10, 15, 20, 25, 30.
    expect(new Set(due)).toEqual(
      new Set<JobKind>([
        'outbox_dispatch', 'webhook_process', 'screen_review_sla', 'processor_sync', 'quote_expiry', 'kyb_poll',
        'payout_holds', 'sla_breach', 'two_step_recovery', 'execution_window', 'settlement_run', 'invoice_issue',
        'halt_notices', 'desk_sla_breach',
      ]),
    )
    // Not the hour's other minutes, not the dailies.
    for (const k of ['transfer_by_expiry', 'audit_ship', 'evidence_assembly', 'listing_advance', 'refund_due', 'nightly_refresh', 'retention'] as const) {
      expect(due, k).not.toContain(k)
    }
    // JOB_ORDER's order: the settlement run before the invoice, the invoice before the mail.
    expect(due.indexOf('payout_holds')).toBeLessThan(due.indexOf('settlement_run'))
    expect(due.indexOf('settlement_run')).toBeLessThan(due.indexOf('invoice_issue'))
    expect(due.indexOf('invoice_issue')).toBeLessThan(due.indexOf('outbox_dispatch'))
  })

  it('the daily safety net at 05:00 after a silent night: each daily kind once', () => {
    const runs = Object.fromEntries(JOB_ORDER.map((k) => [k, ran('2026-10-18T05:00:10.000Z')])) as Partial<Record<JobKind, KindRuns>>
    const { due } = selectDue({ now: '2026-10-19T05:00:00.000Z', order: JOB_ORDER, runs })
    for (const k of ['nightly_refresh', 'alerts', 'sanctions_delta', 'kyb_expiry', 'index_recompute', 'audit_verify', 'recon', 'panel_aggregate'] as const) {
      expect(due.filter((d) => d === k), k).toHaveLength(1)
    }
    // Yesterday's 05:30 and 06:30 ticks came after yesterday's 05:00 run: missed, so due now, once.
    for (const k of ['retention', 'desk_handoff_leads', 'fx_ingest'] as const) expect(due, k).toContain(k)
    // Monday 06:00 and 07:00 have not come yet on Monday 05:00; last week's ticks were before the last run.
    expect(due).not.toContain('digest')
    expect(due).not.toContain('prices_digest')
    expect(new Set(due).size).toBe(due.length)
  })

  it('the table covers the order: no registered kind is silently unscheduled', () => {
    for (const k of JOB_ORDER) expect(JOB_SCHEDULE[k], k).toBeTruthy()
  })
})
