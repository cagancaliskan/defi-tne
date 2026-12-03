/* The job runner (ADR-17; P5I-admin-dashboards.md build item 3): the Postgres `ops.job`
   queue, `ops.job_run` history, and the ordered "run everything that's due" pass
   `pnpm clock advance` and the founder's `/admin/clock` page both call.

   The entry points:

     enqueue(kind, payload?, runAfter?)   insert one `ops.job` row. Used by `/admin/jobs`'s
                                          "run now" and by anything that wants a kind to
                                          fire once, later, rather than immediately.

     runKind(kind)                        run one kind's function directly — not through
                                          the queue — and always write exactly one
                                          `ops.job_run` row (`running` → `done`/`failed`).
                                          This is what `/api/jobs/[kind]` (the clock
                                          Worker's meeting window, ops/clock-worker) and
                                          `pnpm jobs run <kind>` call.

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
                                          due job in that order". `runDue`'s queue path
                                          exists for the SKIP LOCKED contention test and for
                                          anything that wants a kind to fire exactly once.

     runScheduledDue()                    `/api/jobs/due` (free stack P1, 19 Oct 2026): every
                                          kind whose scheduled tick (lib/jobs/schedule.ts)
                                          has passed since its last `ops.job_run` start, in
                                          `JOB_ORDER`, once however many ticks were missed.
                                          Each kind is CLAIMED first, under a per-kind
                                          advisory lock that re-asks `dueVerdict`, so two
                                          callers at once (the clock Worker and Vercel's
                                          daily cron both call at 05:00) run each kind once;
                                          a `running` row younger than the lease (10 min)
                                          holds its kind. It stops starting kinds when the
                                          time budget (240 s, Hobby's ceiling is 300 s) is
                                          spent and names the kinds left for the next call.
                                          Not the same "due" as `pnpm jobs run due`, which
                                          is the queue path above. */
import { randomUUID } from 'node:crypto'

import type { JobKind } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { asStaff, raw, rows, toIso, type Tx } from '@/lib/queries/auth/sql'
import { JOB_ORDER, REGISTRY, UNSCHEDULED_JOBS, type JobResult } from './registry'
import { dueVerdict, JOB_SCHEDULE, selectDue, type KindRuns } from './schedule'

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
  return runStarted(kind, fn, jobRunId, startedAt)
}

/** Run `fn` for a kind whose `running` row is already written, and finish that row. */
async function runStarted(kind: string, fn: () => Promise<JobResult>, jobRunId: string | null, startedAt: string): Promise<JobRunOutcome> {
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

// ── the scheduled pass (`/api/jobs/due`) ────────────────────────────────────────────────────────

/** The pass stops STARTING kinds once this much time has gone; the one it is running may finish. */
export const DUE_BUDGET_MS = 240_000

/** Why a due kind was not run: `running` — a run younger than the lease holds it; `taken` — another caller claimed
 *  it between this pass's read and its claim (it is running there, or has run). */
export type DueSkip = { kind: JobKind; reason: 'running' | 'taken' }

export type DueSummary = {
  at: string
  ran: { kind: JobKind; status: 'done' | 'failed' }[]
  skipped: DueSkip[]
  /** Due, but the budget was spent before they started: the next call runs them. */
  left: JobKind[]
}

/** Per kind: the latest start of any run, and the latest start of a run still `running`. */
async function kindRuns(tx: Tx, kind?: JobKind): Promise<Partial<Record<JobKind, KindRuns>>> {
  const found = await rows<{ kind: JobKind; last_started_at: string | null; running_since: string | null }>(
    tx,
    kind
      ? raw`select kind::text as kind, max(started_at) as last_started_at, max(started_at) filter (where status = 'running') as running_since
            from ops.job_run where kind = ${kind}::ops.job_kind group by kind`
      : raw`select kind::text as kind, max(started_at) as last_started_at, max(started_at) filter (where status = 'running') as running_since
            from ops.job_run group by kind`,
  )
  const out: Partial<Record<JobKind, KindRuns>> = {}
  for (const r of found) out[r.kind] = { lastStartedAt: toIso(r.last_started_at), runningSince: toIso(r.running_since) }
  return out
}

/** Claim one kind for this pass: under its advisory lock, ask `dueVerdict` again and, if it is still due, write its
 *  `running` row before the lock is released. A second caller waits on the lock, then sees that row. */
async function claimDue(kind: JobKind): Promise<{ jobRunId: string; startedAt: string } | { skipped: DueSkip['reason'] }> {
  return asStaff(null, async (tx) => {
    await rows(tx, raw`select pg_advisory_xact_lock(hashtextextended(${`job_due:${kind}`}, 0))`)
    const now = clock().iso()
    const verdict = dueVerdict(JOB_SCHEDULE[kind], now, (await kindRuns(tx, kind))[kind])
    if (verdict === 'running') return { skipped: 'running' as const }
    if (verdict !== 'due') return { skipped: 'taken' as const }
    const inserted = await rows<{ id: string }>(
      tx,
      raw`insert into ops.job_run (kind, started_at, status, detail) values (${kind}::ops.job_kind, ${now}::timestamptz, 'running', '{}'::jsonb) returning id::text`,
    )
    const id = inserted[0]?.id
    if (!id) throw new Error(`lib/jobs/runner: claimDue(${kind}) did not return an id`)
    return { jobRunId: id, startedAt: now }
  })
}

/** `/api/jobs/due`: every registered kind the schedule says is due, in `JOB_ORDER`, each claimed before it runs, until
 *  the budget is spent. The options are test seams (tests/db/jobs-due.test.ts): `elapsedMs` for the budget — by
 *  default a monotonic timer, which measures this call's duration and is never a business time — and `registry` for
 *  the functions run, so a test can count calls without running a real job. */
export async function runScheduledDue(
  opts: { budgetMs?: number; order?: readonly JobKind[]; elapsedMs?: () => number; registry?: Partial<Record<JobKind, () => Promise<JobResult>>> } = {},
): Promise<DueSummary> {
  const registry = opts.registry ?? REGISTRY
  const order = opts.order ?? JOB_ORDER.filter((k) => registry[k])
  const budgetMs = opts.budgetMs ?? DUE_BUDGET_MS
  const startedAt = performance.now()
  const elapsedMs = opts.elapsedMs ?? (() => performance.now() - startedAt)

  const at = clock().iso()
  const runs = await asStaff(null, (tx) => kindRuns(tx))
  const { due, running } = selectDue({ now: at, runs, order })
  const summary: DueSummary = { at, ran: [], skipped: running.map((kind) => ({ kind, reason: 'running' as const })), left: [] }

  for (let i = 0; i < due.length; i++) {
    const kind = due[i]
    if (elapsedMs() >= budgetMs) {
      summary.left = due.slice(i)
      break
    }
    const fn = registry[kind]
    if (!fn) continue // the default order is registered kinds only; a caller's own order may not be
    const claim = await claimDue(kind)
    if ('skipped' in claim) {
      summary.skipped.push({ kind, reason: claim.skipped })
      continue
    }
    const outcome = await runStarted(kind, fn, claim.jobRunId, claim.startedAt)
    summary.ran.push({ kind, status: outcome.status === 'done' ? 'done' : 'failed' })
  }
  return summary
}
