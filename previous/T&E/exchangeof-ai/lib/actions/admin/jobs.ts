'use server'

/* Admin job controls. `runJobNowAction` runs one kind (Health › Job runs); `runAllJobsAction`
   is Admin › Test tools › "Run every job now" (round 3, plan "make it real" Part 4a): every
   registered kind, in `JOB_ORDER` (`runAllDue`) — the stand-in for the crons in vercel.json
   on a development machine running on the real date, where nothing else runs them
   (attestations go stale after 24 h and payouts never run without it). The CLI twin is
   `pnpm jobs run all`. It moves money and state across every tenant at once, so it asks for
   the password again (step-up, SEC-011) and writes `admin.jobs.run_all` with what ran.

   IT REPORTS PER JOB (Round 3 · Drinking water, 10 Oct 2026; transfer walk D2). It used to
   answer `job_failed` — "Something went wrong" — when any one kind failed: 30 of 31 jobs ran,
   the transfer was paid, and the screen said nothing worked. Now the answer is the run itself:
   how many ran, and each failed kind with its one-line reason. The action is `ok` when any job
   ran; `job_failed` (with the same report) only when every job failed. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { guarded, ok, Refused } from './guard'
import { requireStepUp } from '@/lib/auth/step-up'
import { runAllDue, runKind } from '@/lib/jobs/runner'
import { RUNNABLE_KINDS } from '@/lib/queries/admin/jobs'
import { routes } from '@/lib/routes'
import type { AdminActionState } from '@/components/admin/action-state'
import type { JobRunOutcome } from '@/lib/jobs/runner'

const RunNowInput = z.object({ kind: z.string().min(1), idempotencyKey: z.string().min(8) })

export async function runJobNowAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.jobs.run_now', permission: 'admin.jobs', schema: RunNowInput, form }, async ({ input, audit }) => {
    if (!(RUNNABLE_KINDS as readonly string[]).includes(input.kind)) throw new Refused('not_found', `${input.kind} is not a registered job kind`)
    const outcome = await runKind(input.kind)
    await audit('admin.jobs.run_now', `job_kind:${input.kind}`, { status: outcome.status, jobRunId: outcome.jobRunId })
    revalidatePath(routes.admin.root)
    if (outcome.status === 'failed') return { status: 'error', code: 'job_failed', ref: outcome.jobRunId ?? undefined }
    return ok(outcome.status, outcome.jobRunId ?? undefined)
  })
}

const RunAllInput = z.object({ idempotencyKey: z.string().min(8) })

/** The one resource every run-all row names. */
const ALL_JOBS = 'job_kind:all'

/** One job that did not run, with why: its kind code (glossed by the page, `admin.states.jobKind`),
 *  the first line of its error, and its `ops.job_run` row when one was written. */
export type FailedJob = { readonly kind: string; readonly reason: string; readonly jobRunId: string | null }

/** What "Run every job now" did: `ran` of `total` kinds finished, and the ones that failed. */
export type RunAllReport = { readonly total: number; readonly ran: number; readonly failed: readonly FailedJob[] }

/** The run-all form's state: the admin form's, plus the report on an answer that ran anything.
 *  Plain JSON, so the idempotency store replays it whole. */
export type RunAllJobsState =
  | AdminActionState
  | { readonly status: 'ok'; readonly code: string; readonly ref?: string; readonly report: RunAllReport }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string; readonly report: RunAllReport }

/** The longest reason a row carries; a stack trace or a multi-line SQL error is cut to its first line. */
const REASON_MAX = 160

/** A job's failure in one line: its error's first line, at most REASON_MAX characters. */
function reasonOf(outcome: JobRunOutcome): string {
  const d = outcome.detail as { error?: unknown; reason?: unknown } | null | undefined
  const raw = typeof d?.error === 'string' ? d.error : typeof d?.reason === 'string' ? d.reason : outcome.status
  const line = (raw.split(/\r?\n/).find((l) => l.trim() !== '') ?? outcome.status).trim()
  return line.length > REASON_MAX ? `${line.slice(0, REASON_MAX - 1)}…` : line
}

function reportOf(outcomes: readonly JobRunOutcome[]): RunAllReport {
  const failed = outcomes.filter((o) => o.status !== 'done').map((o): FailedJob => ({ kind: o.kind, reason: reasonOf(o), jobRunId: o.jobRunId }))
  return { total: outcomes.length, ran: outcomes.length - failed.length, failed }
}

export async function runAllJobsAction(_prev: RunAllJobsState, form: FormData): Promise<RunAllJobsState> {
  return guarded({ action: 'admin.jobs.run_all', permission: 'admin.jobs', schema: RunAllInput, form, resource: ALL_JOBS }, async ({ session, audit }) => {
    requireStepUp(session)
    const report = reportOf(await runAllDue())
    await audit('admin.jobs.run_all', ALL_JOBS, {
      total: report.total,
      ran: report.ran,
      failed: report.failed.length,
      failedKinds: report.failed.map((f) => f.kind).join(',') || null,
    })
    revalidatePath(routes.admin.tools)
    revalidatePath(routes.admin.root)
    /* One failed kind does not stop the rest (runKind records it), and it does not turn the run
       into a failure: the answer is `ok` when anything ran, with every failed kind named. The
       ref is the first failed run, so the reference fold still leads to its `ops.job_run` row. */
    const ref = report.failed.find((f) => f.jobRunId)?.jobRunId ?? undefined
    const code = `ran_${report.ran}_of_${report.total}`
    const state: RunAllJobsState =
      report.total > 0 && report.ran === 0 ? { status: 'error', code: 'job_failed', ref, report } : { status: 'ok', code, ref, report }
    return state
  })
}
