/* Admin › Health › Job runs (`/admin?view=jobs`; Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md
   §6.10). Health's second state, mounted by the Health page (../page.tsx) — its one import.

     Job runs
     │ Job                       Last run        Result                    │
     │ Price expiry              Waiting to run                         …  │   queued first
     │ Name-list update          2 hours ago     [Failed]  Run now…        │
     │ Audit chain check         today           Run now…                  │

   ONE ROW PER JOB, in words ("Price expiry", the code in `title` and `data-code`): when it last
   ran, relative, and a result only when that run FAILED — a finished run is the normal state and
   draws nothing. A job waiting in the queue is a first row reading "Waiting to run". The 8-bar
   chart of ones and the three zero boxes of /admin/jobs are gone (A6 §6.10).

   Each row's one act is "Run now…", asked once ("Run Price expiry now?" — "It runs once, now, as
   it would on schedule."), through the admin area's own `runJobNowAction`, unchanged.

   NOT DRAWN: A6's "Next run" column. `duePreview()` is the ORDER an advance runs the kinds in, not
   a time. The schedule is lib/jobs/schedule.ts (free stack P1, 19 Oct 2026; it left vercel.json's
   crons), but a tick only makes a kind due: it runs when the clock next calls /api/jobs/due — every
   30 minutes from ops/clock-worker, once a day from Vercel — so a column of times would still be
   invented (CLAUDE.md rule 2). */
import { getTranslations } from 'next-intl/server'

import { AdminForm, SubmitButton } from '@/components/admin/admin-form'
import { adminCommonLabels } from '@/components/admin/admin-labels'
import { AdminTable, type AdminRow } from '@/components/admin/admin-table'
import { adminFormLabels } from '@/components/admin/form-labels'
import { gloss } from '@/components/admin/glosses'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { EmptyState } from '@/components/app/empty-state'
import { Relative } from '@/components/app/relative'
import { StateChip } from '@/components/figure/state-chip'
import type { Locale } from '@/i18n/routing'
import { runJobNowAction } from '@/lib/actions/admin/jobs'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { listJobRuns, listQueuedJobs, RUNNABLE_KINDS, type JobRunRow } from '@/lib/queries/admin/jobs'
import { routes, withQuery } from '@/lib/routes'

export async function JobRunsView({ session, locale }: { session: AppSession; locale: Locale }) {
  const t = await getTranslations('admin')
  const [runs, queued, labels] = await Promise.all([listJobRuns(session), listQueuedJobs(session), adminCommonLabels()])
  const formLabels = await adminFormLabels(locale, withQuery(routes.admin.root, { view: 'jobs' }))
  const now = clock().iso()

  /** The latest run of each kind (`listJobRuns` is newest first). */
  const last = new Map<string, JobRunRow>()
  for (const r of runs) if (!last.has(r.kind)) last.set(r.kind, r)

  const word = (kind: string) => gloss(t, 'jobKind', kind)
  const name = (kind: string) => (
    <span title={kind} data-code={kind}>
      {word(kind)}
    </span>
  )
  const runNow = (kind: string) => (
    <AdminForm action={runJobNowAction} hidden={{ kind }} labels={formLabels}>
      <ConfirmSubmit
        tone="default"
        testId={`run-now-${kind}`}
        labels={{ title: t('health.runJobTitle', { job: word(kind) }), consequence: t('health.runJobConsequence'), trigger: t('health.jobs.runNow'), cancel: t('shared.cancel') }}
      >
        <SubmitButton label={t('jobs.runNow')} pendingLabel={t('shared.submitting')} size="sm" />
      </ConfirmSubmit>
    </AdminForm>
  )

  const waiting: AdminRow[] = queued.map((j) => ({
    key: `queued:${j.id}`,
    cells: { job: name(j.kind), lastRun: t('health.jobs.waiting'), result: null, act: null },
    mobile: { title: word(j.kind), meta: t('health.jobs.waiting') },
  }))
  const ran: AdminRow[] = RUNNABLE_KINDS.map((kind) => {
    const r = last.get(kind)
    const when = r?.startedAt ? <Relative iso={r.startedAt} now={now} labels={labels.relative} /> : '—'
    const failed = r?.status === 'failed' ? <StateChip code="failed" gloss={t('health.jobs.failed')} tone="refused" /> : null
    return {
      key: kind,
      cells: { job: name(kind), lastRun: when, result: failed, act: runNow(kind) },
      mobile: { title: word(kind), chip: failed ?? undefined, meta: when },
    }
  })
  const rows = [...waiting, ...ran]

  return (
    <div className="grid grid-cols-1 gap-3" data-template="table" data-admin-job-runs="">
      {rows.length === 0 ? (
        <EmptyState sentence={t('jobs.historyEmpty')} />
      ) : (
        <AdminTable
          where="admin:health:jobs"
          regionLabel={t('health.jobs.title')}
          labels={labels.table}
          density="compact"
          columns={[
            { id: 'job', header: t('health.jobs.col.job'), width: '34%' },
            { id: 'lastRun', header: t('health.jobs.col.lastRun'), width: '22%' },
            { id: 'result', header: t('health.jobs.col.result'), width: '16%' },
            { id: 'act', header: t('users.actions') },
          ]}
          rows={rows}
        />
      )}
    </div>
  )
}
