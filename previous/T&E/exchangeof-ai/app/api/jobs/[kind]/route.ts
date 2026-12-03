/* POST /api/jobs/{kind} — run one kind now. Until the free stack (P1, 19 Oct 2026) this was the Vercel cron target,
   one cron per kind; the schedule now lives in lib/jobs/schedule.ts and `/api/jobs/due` runs whatever it says is due.
   This route stays for the clock Worker's meeting window (ops/clock-worker: the four kinds a walked transfer needs,
   every minute) and for anyone holding `CRON_SECRET` who wants one kind now. `cronAuthorised` (lib/jobs/cron-auth.ts)
   is what stops anyone else calling it. Runs the kind directly through `runKind` (lib/jobs/runner.ts) — one
   `ops.job_run` row, `running` → `done`/`failed`. A kind with no registered function comes back `not_registered`
   rather than 500ing, so an unbuilt area's kind is a visible no-op, not an alert-page incident. */
import { NextResponse } from 'next/server'

import { cronAuthorised } from '@/lib/jobs/cron-auth'
import { runKind } from '@/lib/jobs/runner'
import { log } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: Promise<{ kind: string }> }): Promise<NextResponse> {
  const { kind } = await params
  if (!cronAuthorised(request)) {
    log.warn('admin.jobs.cron_unauthorised', { kind })
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 })
  }

  const outcome = await runKind(kind)
  const status = outcome.status === 'failed' ? 500 : outcome.status === 'not_registered' ? 404 : 200
  return NextResponse.json(outcome, { status })
}

/** Vercel also probes crons with GET; treat it the same as POST rather than 405ing. */
export const GET = POST
