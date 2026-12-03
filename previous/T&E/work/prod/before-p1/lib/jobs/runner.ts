/* The job runner (ADR-17; P5I-admin-dashboards.md build item 3): the Postgres `ops.job`
   queue, `ops.job_run` history, and the ordered "run everything that's due" pass
   `pnpm clock advance` and the founder's `/admin/clock` page both call.

   Three entry points:

     enqueue(kind, payload?, runAfter?)   insert one `ops.job` row. Used by `/admin/jobs`'s
                                          "run now" and by anything that wants a kind to
                                          fire once, later, rather than immediately.

     runKind(kind)                        run one kind's function directly — not through
                                          the queue — and always write exactly one
                                          `ops.job_run` row (`running` → `done`/`failed`).
                                          This is what `/api/jobs/[kind]` (the Vercel cron
                                          target) and `pnpm jobs run <kind>` call.

     runDue(now?)                         the queue side: claims every `ops.job` row whose
                                          `run_after <= now` and `status = 'queued'`, one
                                          kind at a time in `JOB_ORDER`, via
                                          `SELECT … FOR UPDATE SKIP LOCKED` so two runners
                                          racing each other split the work instead of
                                          double-running a row. Each claimed row becomes
                                          one `runKind` call and is marked `done`/`failed`.

     runAllDue()                          `pnpm clock advance`'s own convenience: calls
                                          `runKind` for every kind in `JOB_ORDER` that has
                                          a registered function, in order, regardless of
                                          whether anything was ever enqueued — the demo's
                                          jobs are idempotent functions of the clock, not a
                                          hand-fed queue, so "due" means "due by the clock",
                                          matching ADR-0003's "pnpm clock advance runs every
                                          due job in that order" and the crons in
                                          vercel.json, which hit each kind unconditionally
                                          on their own schedule. `runDue`'s queue path
                                          exists for the SKIP LOCKED contention test and for
                                          anything that wants a kind to fire exactly once. */
import { randomUUID } from 'node:crypto'

import type { JobKind } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { JOB_ORDER, REGISTRY, UNSCHEDULED_JOBS, type JobResult } from './registry'

export type JobRunOutcome = {
  kind: string
  status: 'done' | 'failed' | 'not_registered'
  jobRunId: string | null
  detail: JobResult | { error: string } | { reason: string }
  startedAt: string
  finishedAt: string
}

function runnerFor(kind: string): (() => Promise<JobResult>) | null {
  return REGISTRY[kind as JobKind] ?? UNSCHEDULED_JOBS[kind] ?? null
}

/** True when `kind` may be written to `ops.job` / `ops.job_run` (the Postgres enum). */
function isEnumKind(kind: string): kind is JobKind {
  return (JOB_ORDER as readonly string[]).includes(kind) || Object.prototype.hasOwnProperty.call(REGISTRY, kind)
}

async function startRun(kind: string): Promise<string | null> {
  if (!isEnumKind(kind)) return null
  const at = clock().iso()
  const inserted = await asStaff(null, (tx) =>
    rows<{ id: string }>(tx, raw`insert into ops.job_run (kind, started_at, status, detail) values (${kind}::ops.job_kind, ${at}::timestamptz, 'running', '{}'::jsonb) returning id::text`),
  )
  return inserted[0]?.id ?? null
}

async function finishRun(jobRunId: string | null, status: 'done' | 'failed', detail: JobResult | { error: string }): Promise<void> {
  if (!jobRunId) return
  const at = clock().iso()
  await asStaff(null, (tx) =>
    rows(tx, raw`update ops.job_run set finished_at = ${at}::timestamptz, status = ${status}, detail = ${JSON.stringify(detail)}::jsonb where id = ${jobRunId}::uuid`),
  )
}

/** Run one kind directly, right now, outside the queue. Always writes one `ops.job_run`
 *  row when the kind is a real enum member; a kind with no registered function (the four
 *  gaps in `lib/jobs/registry.ts`, or a typo) comes back `not_registered` and writes
 *  nothing — a caller cannot accidentally manufacture history for work that never ran. */
export async function runKind(kind: string): Promise<JobRunOutcome> {
  const startedAt = clock().iso()
  const fn = runnerFor(kind)
  if (!fn) {
    log.warn('admin.jobs.not_registered', { kind })
    return { kind, status: 'not_registered', jobRunId: null, detail: { reason: 'no function registered for this kind' }, startedAt, finishedAt: clock().iso() }
  }
  const jobRunId = await startRun(kind)
  try {
    const detail = await fn()
    await finishRun(jobRunId, 'done', detail)
    return { kind, status: 'done', jobRunId, detail, startedAt, finishedAt: clock().iso() }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    log.error('admin.jobs.failed', { kind, error: e })
    await finishRun(jobRunId, 'failed', { error: message })
    return { kind, status: 'failed', jobRunId, detail: { error: message }, startedAt, finishedAt: clock().iso() }
  }
}

/** `pnpm clock advance` / `/admin/clock`'s "Advance": every registered kind, in order. */
export async function runAllDue(order: readonly JobKind[] = JOB_ORDER): Promise<JobRunOutcome[]> {
  const out: JobRunOutcome[] = []
  for (const kind of order) {
    if (!REGISTRY[kind]) continue
    out.push(await runKind(kind))
  }
  return out
}

/** What `runAllDue()` would run, without running it — the preview `/admin/clock` shows
 *  before "Advance" is pressed. */
export function duePreview(order: readonly JobKind[] = JOB_ORDER): readonly JobKind[] {
  return order.filter((k) => REGISTRY[k])
}

export type EnqueueInput = { kind: JobKind; payload?: Record<string, unknown>; runAfter?: string }

/** Insert one `ops.job` row. Does not run it — `runDue()` (or an operator on `/admin/jobs`
 *  via `runKind`) does that. */
export async function enqueue(input: EnqueueInput): Promise<string> {
  const runAfter = input.runAfter ?? clock().iso()
  const payload = JSON.stringify(input.payload ?? {})
  const inserted = await asStaff(null, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`insert into ops.job (kind, payload, run_after, status) values (${input.kind}::ops.job_kind, ${payload}::jsonb, ${runAfter}::timestamptz, 'queued') returning id::text`,
    ),
  )
  const id = inserted[0]?.id
  if (!id) throw new Error(`lib/jobs/runner: enqueue(${input.kind}) did not return an id`)
  return id
}

type ClaimedJob = { id: string; kind: JobKind; attempts: number }

/** Claim and run every due `ops.job` row, one kind at a time in `JOB_ORDER`, contention-
 *  safe: `SELECT … FOR UPDATE SKIP LOCKED` means a second runner calling this at the same
 *  instant claims a DIFFERENT row rather than blocking on or re-processing this one. A
 *  worker id (`lockedBy`) is stamped so a crashed claim is at least attributable. */
export async function runDue(now?: string, order: readonly JobKind[] = JOB_ORDER): Promise<JobRunOutcome[]> {
  const at = now ?? clock().iso()
  const workerId = randomUUID()
  const out: JobRunOutcome[] = []

  for (const kind of order) {
    for (;;) {
      const claimed = await asStaff(null, (tx) =>
        rows<ClaimedJob>(
          tx,
          raw`update ops.job set status = 'running', locked_at = ${at}::timestamptz, locked_by = ${workerId}, attempts = attempts + 1
              where id = (
                select id from ops.job
                where kind = ${kind}::ops.job_kind and status = 'queued' and run_after <= ${at}::timestamptz
                order by run_after
                for update skip locked
                limit 1
              )
              returning id::text, kind, attempts`,
        ),
      )
      const job = claimed[0]
      if (!job) break // nothing queued for this kind right now

      const outcome = await runKind(kind)
      await asStaff(null, (tx) =>
        rows(tx, raw`update ops.job set status = ${outcome.status === 'done' ? 'done' : 'failed'} where id = ${job.id}::uuid`),
      )
      out.push(outcome)
    }
  }
  return out
}
