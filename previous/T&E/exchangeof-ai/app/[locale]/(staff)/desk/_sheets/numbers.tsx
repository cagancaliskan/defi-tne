/* Reports › Weekly review › "Update this week's numbers" — `/desk/reports?sheet=numbers` (Wave 6, W6-L1,
   26 Sep 2026; w6-staff-merges.md §6.5; BUILD-SPEC-W3-7 V17).

   The four hand-entered figures of this week, in one form with one Save (<WeeklyNumbersForm>). Its
   read rule is the desk lead's write verb (`QUERY_READ` sheet=numbers: `desk.lead.write`), so the
   page's gate has refused every other seat before this renders. After a save the sheet's address
   carries `done=1` and the sheet says when the week's figures were last saved — the stored rows'
   own time, never a clock read here. */
import { getTranslations } from 'next-intl/server'

import { WeeklyNumbersForm } from '@/components/desk/weekly-numbers-form'
import { fridaySheet, type ManualMetricCode } from '@/lib/queries/desk/friday'
import { stamp } from '@/lib/fmt/fmt-v0'
import { withQuery } from '@/lib/routes'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import type { DeskPageSheetProps } from './types'

/** The review's own words for each figure (components/desk/weekly-review.ts). */
const LABEL: Readonly<Record<ManualMetricCode, string>> = {
  'roadmap.emails_sent': 'reports.weekly.emailsSent',
  'roadmap.calls_held': 'reports.weekly.callsHeld',
  'roadmap.tenants_connected': 'reports.weekly.customersConnected',
  'roadmap.reports_delivered': 'reports.weekly.reportsDelivered',
}

export async function NumbersSheet({ p }: { p: DeskPageSheetProps }) {
  const [t, labels] = await Promise.all([getTranslations('desk'), sheetFormLabels()])
  const data = await fridaySheet(p.session)
  const rows = data.roadmap.rows
  const saved = rows.map((r) => r.updatedAt).filter((v): v is string => v !== null).sort().at(-1) ?? null
  const title = t('reports.weekly.update')

  return (
    <DeskSheetFrame p={p} kind="numbers" title={title} description={title}>
      <div className="flex flex-col gap-4" data-template="flow" data-desk-sheet="numbers">
        {p.done && saved ? (
          <p role="status" className="m-0 text-body text-foreground" data-sheet-next="">
            {/* The time of day as fmt-v0 stamps it ("10:52 UTC"): the words after the date. */}
            {t('reports.weekly.saved', { time: stamp(saved).split(' ').slice(3).join(' ') })}
          </p>
        ) : null}
        <WeeklyNumbersForm
          fields={rows.map((r) => ({ code: r.code, label: t(LABEL[r.code]), current: r.reading }))}
          labels={{ ...labels, save: t('friday.saveRow') }}
          doneHref={withQuery(p.selfHref, { done: '1' })}
        />
      </div>
    </DeskSheetFrame>
  )
}
