/* /admin/jobs — job_run history, run-now, next-fire preview. */
import type { AppObservation } from '@/lib/fmt/figure'
import type { AppSession } from '@/lib/auth/session'
import { JOB_ORDER, REGISTRY } from '@/lib/jobs/registry'
import { needOf } from '@/lib/queries/staff-reads'
import { countObs, raw, readAsAdmin, rows, toIso } from './sql'

export type JobRunRow = {
  id: string
  kind: string
  startedAt: string | null
  finishedAt: string | null
  status: string
  detail: unknown
}

export async function listJobRuns(session: AppSession, limit = 100): Promise<JobRunRow[]> {
  const found = await readAsAdmin(session, needOf('admin/jobs.listJobRuns'), (tx) =>
    rows<{ id: string; kind: string; started_at: string; finished_at: string | null; status: string; detail: unknown }>(
      tx,
      raw`select id::text, kind::text, started_at::text, finished_at::text, status, detail from ops.job_run order by started_at desc limit ${limit}`,
    ),
  )
  return found.map((r) => ({ id: r.id, kind: r.kind, startedAt: toIso(r.started_at), finishedAt: toIso(r.finished_at), status: r.status, detail: r.detail }))
}

/** `attempts` is an `AppObservation`, not a bare number (wave-2 review P5-I#1) — it is a
 *  live queue depth with no "as of" timestamp of its own, so `observedAt` defaults to the
 *  current clock reading (one `countObs` call per row keeps every row honest about being
 *  read at slightly different instants within the same query — negligible in practice, but
 *  never fabricated). */
export type QueuedJobRow = { id: string; kind: string; runAfter: string | null; status: string; attempts: AppObservation }

export async function listQueuedJobs(session: AppSession): Promise<QueuedJobRow[]> {
  const found = await readAsAdmin(session, needOf('admin/jobs.listQueuedJobs'), (tx) =>
    rows<{ id: string; kind: string; run_after: string; status: string; attempts: number }>(
      tx,
      raw`select id::text, kind::text, run_after::text, status, attempts from ops.job where status in ('queued', 'running') order by run_after`,
    ),
  )
  return found.map((r) => ({ id: r.id, kind: r.kind, runAfter: toIso(r.run_after), status: r.status, attempts: countObs(r.attempts) }))
}

/** The kinds "Advance" would run, in order — what `/admin/clock`'s preview shows too. */
export function nextFirePreview(): readonly string[] {
  return JOB_ORDER.filter((k) => REGISTRY[k])
}

export const RUNNABLE_KINDS = JOB_ORDER.filter((k) => REGISTRY[k])
