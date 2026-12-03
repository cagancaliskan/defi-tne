/* POST /api/jobs/due — the free clock's door (free stack P1, 19 Oct 2026; work/prod/FREE-STACK.md §(e)).

   Vercel Hobby runs a cron at most once a day, so the 41 per-kind crons left vercel.json: the schedule is
   lib/jobs/schedule.ts, the clock Worker (ops/clock-worker) calls this route every 30 minutes, and Vercel's one
   remaining cron calls it at 05:00 UTC as a safety net. Behind the same door as `/api/jobs/<kind>`
   (`cronAuthorised`, lib/jobs/cron-auth.ts). `runScheduledDue` (lib/jobs/runner.ts) runs every kind whose
   scheduled tick has passed since its last `ops.job_run` start, in JOB_ORDER, once however many ticks were missed;
   it leaves a kind held by a `running` row younger than 10 minutes, and stops starting kinds after 240 s (the
   route's maxDuration is 300 s, the job routes' row in vercel.json's `functions`). The answer names the kinds run,
   skipped and left for the next call — kind codes and statuses only, never a job's detail or the secret. 500 when a
   kind failed, so the Worker's log of status codes shows it. Static `due` wins over `[kind]`; no job kind is `due`. */
import { NextResponse } from 'next/server'

import { cronAuthorised } from '@/lib/jobs/cron-auth'
import { runScheduledDue } from '@/lib/jobs/runner'
import { log } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request): Promise<NextResponse> {
  if (!cronAuthorised(request)) {
    log.warn('admin.jobs.cron_unauthorised', { kind: 'due' })
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 })
  }

  const summary = await runScheduledDue()
  const failed = summary.ran.filter((r) => r.status === 'failed').length
  log.info('admin.jobs.due', { ran: summary.ran.length, failed, skipped: summary.skipped.length, left: summary.left.length })
  return NextResponse.json(summary, { status: failed > 0 ? 500 : 200 })
}

/** Vercel's cron calls with GET; treat it the same as POST. */
export const GET = POST
