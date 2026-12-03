/* POST /api/jobs/{kind} — the Vercel cron target (`vercel.json`'s `crons` hit these
   unconditionally on their own schedule; `CRON_SECRET` is what stops anyone else calling
   them). Runs the kind directly through `runKind` (lib/jobs/runner.ts) — one `ops.job_run`
   row, `running` → `done`/`failed`. A kind with no registered function comes back
   `not_registered` rather than 500ing, so an unbuilt area's cron entry is a visible no-op,
   not an alert-page incident. */
import { NextResponse } from 'next/server'

import { isWeakSecret, secretEquals } from '@/lib/env/secret'
import { runKind } from '@/lib/jobs/runner'
import { log } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  // Fail closed: an unset or placeholder secret is not "anyone may call this".
  if (isWeakSecret(secret)) return false
  const auth = request.headers.get('authorization')
  if (auth && auth.startsWith('Bearer ') && secretEquals(auth.slice('Bearer '.length), secret as string)) return true
  return secretEquals(request.headers.get('x-cron-secret'), secret as string)
}

export async function POST(request: Request, { params }: { params: Promise<{ kind: string }> }): Promise<NextResponse> {
  const { kind } = await params
  if (!authorised(request)) {
    log.warn('admin.jobs.cron_unauthorised', { kind })
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 })
  }

  const outcome = await runKind(kind)
  const status = outcome.status === 'failed' ? 500 : outcome.status === 'not_registered' ? 404 : 200
  return NextResponse.json(outcome, { status })
}

/** Vercel also probes crons with GET; treat it the same as POST rather than 405ing. */
export const GET = POST
