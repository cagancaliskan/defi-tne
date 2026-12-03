/* Reports › Renewals › "Record a renewal" — `/desk/reports?view=renewals&sheet=renewal` (Wave 6, W6-L1,
   26 Sep 2026; w6-staff-merges.md §6.5; BUILD-SPEC-W3-7 V17).

   The existing `RecordRenewalForm` in a sheet, instead of an always-open panel above the table. Its
   read rule is the desk lead's write verb (`QUERY_READ` sheet=renewal: `desk.lead.write`). Once the
   observation is recorded the sheet closes onto the view, which now lists it. */
import { getTranslations } from 'next-intl/server'

import { RecordRenewalForm } from '@/components/desk/admin-forms'
import { deskFieldLabels } from '@/components/desk/table-labels'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import type { DeskPageSheetProps } from './types'

export async function RenewalSheet({ p }: { p: DeskPageSheetProps }) {
  const [t, labels, fields] = await Promise.all([getTranslations('desk'), sheetFormLabels(), deskFieldLabels()])
  const title = t('reports.renewals.record')
  return (
    <DeskSheetFrame p={p} kind="renewal" title={title} description={title}>
      <div data-template="flow" data-desk-sheet="renewal">
        <RecordRenewalForm labels={{ ...labels, recordObservation: title }} fields={fields} doneHref={p.closeHref} />
      </div>
    </DeskSheetFrame>
  )
}
