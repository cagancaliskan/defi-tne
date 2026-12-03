/* `/api/jobs/due`'s pass (lib/jobs/runner.ts runScheduledDue; free stack P1, 19 Oct 2026) against a real database:
   the reads of `ops.job_run`, the per-kind claim under its advisory lock, and the rows it writes. The job bodies are
   stood in for (`registry`), so what is counted is how often the pass starts a kind, not what a job does:

     · once for any number of missed ticks: a minute kind three hours late runs once, and not again in the same minute;
     · the lease: a `running` row younger than 10 minutes holds a due kind (named in `skipped`), an older one does not;
     · a failed run is a run: its kind waits for its next tick;
     · the claim: a kind another caller claimed after this pass read is skipped as `taken`, and two passes at once
       start a kind once;
     · the budget: past it, no kind starts, and the rest come back in `left` for the next call, which runs them.

   EPOCH (2026-09-14T09:00Z) is a Monday. The business clock moves through `at()`, in the process and in
   `ops.clock_override`. Every test starts from an empty `ops.job_run`. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { JobKind } from '../../domain/enums'
import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase } from '../helpers/db'

const db = testDatabase('jobs_due')

type Mods = {
  runner: typeof import('@/lib/jobs/runner')
  clock: typeof import('@/lib/clock')
  client: typeof import('@/lib/db/client')
}
let m: Mods

/** The business clock, `minutes` after EPOCH. */
async function at(minutes: number): Promise<string> {
  const iso = new m.clock.OffsetClock(new m.clock.FixedClock(EPOCH), minutes * 60_000).iso()
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`UPDATE ops.clock_override SET now_at = ${iso}::timestamptz`
  })
  m.clock.setClockProvider(() => new m.clock.FixedClock(iso))
  return iso
}

/** A stand-in job body that counts its calls. */
type Counted = (() => Promise<Record<string, unknown>>) & { calls: number }
function counted(body: () => Promise<unknown> = async () => {}): Counted {
  const fn: Counted = Object.assign(
    async () => {
      fn.calls++
      await body()
      return { stub: true }
    },
    { calls: 0 },
  )
  return fn
}

async function runsOf(kind: JobKind): Promise<{ status: string; started_at: string }[]> {
  return db.migrator<{ status: string; started_at: string }[]>`
    SELECT status, to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS started_at
      FROM ops.job_run WHERE kind = ${kind}::ops.job_kind ORDER BY started_at`
}

async function insertRun(kind: JobKind, startedAt: string, status: 'running' | 'done' | 'failed'): Promise<void> {
  await db.migrator`INSERT INTO ops.job_run (kind, started_at, status, detail) VALUES (${kind}::ops.job_kind, ${startedAt}::timestamptz, ${status}, '{}'::jsonb)`
}

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    runner: await import('@/lib/jobs/runner'),
    clock: await import('@/lib/clock'),
    client: await import('@/lib/db/client'),
  }
}, 120_000)

beforeEach(async () => {
  await db.migrator`DELETE FROM ops.job_run`
  await at(0)
})

afterAll(async () => {
  m?.clock.resetClockProvider()
  await m?.client.closeDb()
})

describe('once for any number of missed ticks', () => {
  it('a minute kind that never ran runs once; three hours later, once more; in the same minute, not again', async () => {
    const outbox = counted()
    const pass = () => m.runner.runScheduledDue({ order: ['outbox_dispatch'], registry: { outbox_dispatch: outbox } })

    const first = await pass()
    expect(first.ran).toEqual([{ kind: 'outbox_dispatch', status: 'done' }])
    expect(outbox.calls).toBe(1)

    // 180 minute ticks pass unseen (the clock calls every 30 minutes; here it did not call at all).
    const later = await at(180)
    const second = await pass()
    expect(second.ran).toEqual([{ kind: 'outbox_dispatch', status: 'done' }])
    expect(outbox.calls).toBe(2)

    const third = await pass()
    expect(third).toEqual({ at: later, ran: [], skipped: [], left: [] })
    expect(outbox.calls).toBe(2)

    expect((await runsOf('outbox_dispatch')).map((r) => r.status)).toEqual(['done', 'done'])
  })

  it('an hourly kind waits for its minute: 20 * * * * has not ticked again between 09:20 and 10:19', async () => {
    const settle = counted()
    const pass = () => m.runner.runScheduledDue({ order: ['settlement_run'], registry: { settlement_run: settle } })
    await at(20) // 09:20
    await pass()
    await at(79) // 10:19
    expect((await pass()).ran).toEqual([])
    await at(80) // 10:20
    expect((await pass()).ran).toEqual([{ kind: 'settlement_run', status: 'done' }])
    expect(settle.calls).toBe(2)
  })
})

describe('the lease', () => {
  it('a running row younger than 10 minutes holds a due kind; older, it does not', async () => {
    const settle = counted()
    const pass = () => m.runner.runScheduledDue({ order: ['settlement_run'], registry: { settlement_run: settle } })

    // A run that started at 10:19 and is still going; 10:20 ticks; at 10:22 the kind is due but held.
    await insertRun('settlement_run', '2026-09-14T10:19:00.000Z', 'running')
    await at(82) // 10:22
    const held = await pass()
    expect(held.ran).toEqual([])
    expect(held.skipped).toEqual([{ kind: 'settlement_run', reason: 'running' }])
    expect(settle.calls).toBe(0)

    // At 10:29 the row is 10 minutes old: the lease is over, and the kind runs.
    await at(89)
    const freed = await pass()
    expect(freed.ran).toEqual([{ kind: 'settlement_run', status: 'done' }])
    expect(settle.calls).toBe(1)
    expect((await runsOf('settlement_run')).map((r) => r.status)).toEqual(['running', 'done'])
  })

  it('a running row that started after the tick: not due at all, so not listed as held', async () => {
    await insertRun('settlement_run', '2026-09-14T10:21:00.000Z', 'running')
    await at(82)
    const settle = counted()
    expect(await m.runner.runScheduledDue({ order: ['settlement_run'], registry: { settlement_run: settle } })).toMatchObject({ ran: [], skipped: [] })
    expect(settle.calls).toBe(0)
  })
})

describe('a failed run is a run', () => {
  it('is recorded failed, is not retried in the same tick, and runs again at the next', async () => {
    let fail = true
    const settle = counted(async () => {
      if (fail) throw new Error('stand-in failure')
    })
    const pass = () => m.runner.runScheduledDue({ order: ['settlement_run'], registry: { settlement_run: settle } })
    await at(20)
    expect((await pass()).ran).toEqual([{ kind: 'settlement_run', status: 'failed' }])
    expect((await pass()).ran).toEqual([])
    fail = false
    await at(80)
    expect((await pass()).ran).toEqual([{ kind: 'settlement_run', status: 'done' }])
    expect((await runsOf('settlement_run')).map((r) => r.status)).toEqual(['failed', 'done'])
  })
})

describe('the claim', () => {
  it('a kind another caller claimed after this pass read is skipped as taken', async () => {
    // The pass reads both kinds as due, then runs settlement_run first (JOB_ORDER), whose stand-in plays the other
    // caller: it writes invoice_issue's running row before this pass reaches its claim.
    const now = await at(0)
    const invoice = counted()
    const settle = counted(async () => insertRun('invoice_issue', now, 'running'))
    const summary = await m.runner.runScheduledDue({ order: ['settlement_run', 'invoice_issue'], registry: { settlement_run: settle, invoice_issue: invoice } })
    expect(summary.ran).toEqual([{ kind: 'settlement_run', status: 'done' }])
    expect(summary.skipped).toEqual([{ kind: 'invoice_issue', reason: 'taken' }])
    expect(invoice.calls).toBe(0)
    expect(await runsOf('invoice_issue')).toHaveLength(1)
  })

  it('two passes at once start a kind once', async () => {
    const invoice = counted(() => new Promise((resolve) => setTimeout(resolve, 300)))
    const pass = () => m.runner.runScheduledDue({ order: ['invoice_issue'], registry: { invoice_issue: invoice } })
    const [a, b] = await Promise.all([pass(), pass()])
    expect(invoice.calls).toBe(1)
    expect([...a.ran, ...b.ran]).toEqual([{ kind: 'invoice_issue', status: 'done' }])
    expect(await runsOf('invoice_issue')).toHaveLength(1)
  })
})

describe('the budget', () => {
  it('past it no kind starts; the rest come back in left, and the next call runs them', async () => {
    let spent = 0
    const slow = () => counted(async () => void (spent += 150_000))
    const [w, p, f] = [slow(), slow(), slow()]
    const registry = { webhook_process: w, processor_sync: p, fx_ingest: f }
    const order: JobKind[] = ['webhook_process', 'processor_sync', 'fx_ingest']

    const first = await m.runner.runScheduledDue({ order, registry, budgetMs: 240_000, elapsedMs: () => spent })
    expect(first.ran.map((r) => r.kind)).toEqual(['webhook_process', 'processor_sync'])
    expect(first.left).toEqual(['fx_ingest'])
    expect(f.calls).toBe(0)
    expect(await runsOf('fx_ingest')).toHaveLength(0)

    spent = 0
    const next = await m.runner.runScheduledDue({ order, registry, budgetMs: 240_000, elapsedMs: () => spent })
    expect(next.ran).toEqual([{ kind: 'fx_ingest', status: 'done' }])
    expect(next.left).toEqual([])
    expect([w.calls, p.calls, f.calls]).toEqual([1, 1, 1])
  })
})

describe('the default order', () => {
  it('is JOB_ORDER\'s registered kinds: with every kind stood in for, a fresh database runs each once, in order', async () => {
    const { JOB_ORDER } = await import('@/lib/jobs/registry')
    const order: JobKind[] = []
    const registry = Object.fromEntries(
      JOB_ORDER.map((k) => [
        k,
        async () => {
          order.push(k)
          return { stub: true }
        },
      ]),
    ) as Partial<Record<JobKind, () => Promise<Record<string, unknown>>>>
    const summary = await m.runner.runScheduledDue({ registry })
    expect(order).toEqual([...JOB_ORDER])
    expect(summary.ran).toHaveLength(JOB_ORDER.length)
    const [n] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.job_run WHERE status = 'done'`
    expect(n.n).toBe(JOB_ORDER.length)
  })
})
