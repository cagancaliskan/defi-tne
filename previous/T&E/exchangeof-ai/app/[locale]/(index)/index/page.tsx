/* /index — Index › Today (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §4.5, §5.7;
   DESIGN-DIRECTION T1).

   ONE QUESTION: WHAT NEEDS ME TODAY? The index side lands on one list — the customer Home's
   `WorkList` with index rows in it (lib/queries/staff/index-today.ts, read once per request
   through `staffWorkFor`, so the bell and this page never disagree on a count):

     "Two things need you."
     ▤ Proof pack · Vertex GSU · us-central1        [Accept and print]
     ▤ OpenAI capacity commitment · US-East · …     [Publish]
     Waiting on someone else
     ▤ Outlier hold · OpenAI · US-East               (Oversight decides)

   The four governance tiles and the series count went (the plan's rule: no number boxes on a
   landing); each fact that can go wrong is a row when it does — the entity record, a
   publication halt, a recompute alert — and nothing is drawn when it does not. Halts in force
   first, then late, then by due time (`orderStaff`).

   A ROW NEVER DECIDES. Its one button is a link to where the decision is taken: a proof pack
   opens as a sheet over this list (`?sheet=pack&id=<slice>`, ./_sheets), everything else opens
   its page. The barrier sentence stays said once, here, as the frame's meta line (<IndexFrame>);
   the (index) layout refuses a staff seat before this runs, and `indexContext().allowed` gates
   every read below. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { WorkList } from '@/components/app/work-list'
import { IndexFrame, indexContext } from '@/components/index/index-frame'
import { renderStaffRows, staffHeading } from '@/components/staff/staff-rows'
import type { Locale } from '@/i18n/routing'
import { clock } from '@/lib/clock'
import { countNeeds, staffWorkFor } from '@/lib/queries/staff/work-queue'
import { routes } from '@/lib/routes'
import { IndexSheet, isIndexSheetKind } from './_sheets'

export default async function IndexTodayPage({ params, searchParams }: PageProps<'/[locale]/index'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('index')
  const root = await getTranslations()
  const ctx = await indexContext()
  const session = ctx.allowed ? ctx.session : null
  const rows = session ? (await staffWorkFor(session)).index : []
  const sp = await searchParams

  const need = countNeeds(rows)
  const entries = renderStaffRows(rows, { t: root, locale: locale as Locale, now: clock().iso(), surface: 'page' })
  const kind = sp.sheet
  const id = typeof sp.id === 'string' ? sp.id : null

  return (
    <IndexFrame locale={locale} current={routes.index.root} ctx={ctx} title={t('today.title')}>
      {session ? (
        <>
          <WorkList entries={entries} count={need.n} heading={staffHeading(root, locale as Locale, need)} othersName={root('common.work.othersName')} />
          {isIndexSheetKind(kind) && id !== null ? <IndexSheet kind={kind} id={id} locale={locale as Locale} ctx={ctx} rows={rows} closeHref={routes.index.root} /> : null}
        </>
      ) : null}
    </IndexFrame>
  )
}
