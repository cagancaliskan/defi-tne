/* /admin — Admin › Health (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §4.6, §5.8;
   DESIGN-DIRECTION T1).

   ONE QUESTION: IS ANYTHING IN THE MACHINERY BROKEN? The hub was up to four count cards and the
   ten latest job runs — a box per question and a table that answered none of them. Health is
   the one list every staff landing is (the customer Home's `WorkList`): a row only for a broken
   thing, a zero draws nothing, and one muted line under the list says the rest —

     "Three things are wrong."
     ⊘ Halt · Reading stored credentials [Halt in force]            since 13 Sep 2026
     ✉ Messages — 50 messages are queued, not sent.                  [Open outbox]
     Everything else ran on time. Last job 13 Sep 2026 09:00 UTC.

   The runs table stays on /admin/jobs, where a reader has gone looking for it. The rows come
   from lib/queries/staff/admin.ts through `staffWorkFor` (one read per request, so the staff
   bell and this page never disagree). Every row's one button is a LINK to where the thing is
   fixed; a halt is a fact in force, first, with its chip, never counted, and a halt the seat
   may not see in full reads "Details are not shown to your role." (ADR-0012). The page's one
   act is "Run a job", asked once (./_components/run-job.tsx).

   GATE FIRST (tests/perimeter/area-gates.test.ts): the area gate runs before any read, so a
   signed-in seat outside the admin area meets the refusal with nothing read for it.

   JOB RUNS (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md §6.10): Health's second state,
   `?view=jobs`, is the one table of when each job last ran (./_views/jobs.tsx), reached from the
   line under the list. The gate is asked about the view too, so its own rule (`admin.jobs`,
   `QUERY_READ`) refuses with its row. /admin/jobs retires into it at W6-R. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { AdminFrame } from '@/components/admin/admin-frame'
import { one } from '@/components/admin/admin-labels'
import { adminFormLabels } from '@/components/admin/form-labels'
import { gateHref } from '@/components/admin/views'
import { InlineLink } from '@/components/app/inline-link'
import { WorkList } from '@/components/app/work-list'
import { areaGate } from '@/components/auth/customer-gate'
import { renderStaffRows } from '@/components/staff/staff-rows'
import type { Locale } from '@/i18n/routing'
import { can } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { loadClockOverride } from '@/lib/db/client'
import { count, stamp } from '@/lib/fmt/fmt-v0'
import { RUNNABLE_KINDS } from '@/lib/queries/admin/jobs'
import { fetchAdminFacts, lastJobAt } from '@/lib/queries/staff/admin'
import { countNeeds, staffWorkFor } from '@/lib/queries/staff/work-queue'
import { routes, withQuery } from '@/lib/routes'
import { RunJob, type RunJobChoice } from './_components/run-job'
import { JobRunsView } from './_views/jobs'

export default async function AdminHealthPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('admin')
  const root = await getTranslations()
  const session = await getSession()
  const jobs = one((await searchParams).view) === 'jobs'

  if (session) {
    const refused = await areaGate(session, locale as Locale, gateHref(routes.admin.root, { view: jobs ? 'jobs' : null }), { message: t('guard.permissionDenied') })
    if (refused) return refused
  }

  if (jobs && session) {
    return (
      <AdminFrame locale={locale} current={routes.admin.root} title={t('health.jobs.title')}>
        <JobRunsView session={session} locale={locale as Locale} />
      </AdminFrame>
    )
  }

  /* The business clock first: a moved clock (outside production only) is what every row below
     is measured against, and the line under the list says so. */
  const clockAt = await loadClockOverride()
  const rows = session ? (await staffWorkFor(session)).admin : []
  // The same cached read the rows came from: the rest line costs nothing more.
  const facts = session ? await fetchAdminFacts(session) : null
  const last = facts ? lastJobAt(facts) : null

  const need = countNeeds(rows)
  const heading = need.n === 0 ? t('health.head.none') : need.n === 1 ? t('health.head.one') : t('health.head.many', { n: count(need.n) })
  const entries = renderStaffRows(rows, { t: root, locale: locale as Locale, now: clock().iso(), surface: 'page' })

  const mayRun = !!session && can(session, 'admin.jobs')
  const jobWord = (kind: string) => (t.has(`states.jobKind.${kind}` as never) ? t(`states.jobKind.${kind}` as never) : kind)
  const choices: RunJobChoice[] = mayRun ? RUNNABLE_KINDS.map((kind) => ({ kind, word: jobWord(kind), title: t('health.runJobTitle', { job: jobWord(kind) }) })) : []
  const runJob = mayRun ? (
    <RunJob
      jobs={choices}
      labels={{
        trigger: t('health.runJob'),
        consequence: t('health.runJobConsequence'),
        submit: t('jobs.runNow'),
        submitting: t('shared.submitting'),
        cancel: t('shared.cancel'),
        form: await adminFormLabels(locale, routes.admin.root, { remedy: { label: t('health.action.openJobs'), href: withQuery(routes.admin.root, { view: 'jobs' }) } }),
      }}
    />
  ) : undefined

  return (
    <AdminFrame locale={locale} current={routes.admin.root} title={t('health.title')} aside={runJob}>
      {session ? (
        <WorkList
          entries={entries}
          count={need.n}
          heading={heading}
          othersName={root('common.work.othersName')}
          after={
            <>
              <p className="m-0" data-health-rest="">
                {t('health.rest', { time: last ? stamp(last) : '—' })}{' '}
                {mayRun ? (
                  <InlineLink href={withQuery(routes.admin.root, { view: 'jobs' })} data-job-runs="">
                    {t('health.jobs.link')}
                  </InlineLink>
                ) : null}
              </p>
              {clockAt ? (
                <p className="m-0" data-health-clock="">
                  {t('health.clockMoved', { time: stamp(clockAt) })}
                </p>
              ) : null}
            </>
          }
        />
      ) : null}
    </AdminFrame>
  )
}
