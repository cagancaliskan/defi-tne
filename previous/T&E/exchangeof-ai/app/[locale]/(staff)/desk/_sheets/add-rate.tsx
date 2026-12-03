/* Rates › "Add a rate" — `/desk/rates?[view=…&]sheet=add` (Wave 6, W6-L1, 26 Sep 2026;
   w6-staff-merges.md §6.4; BUILD-SPEC-W3-7 V17).

   The current view's existing form, in a sheet instead of three always-open panels: a list rate on
   List rates, a model price on Model prices, an FX rate on FX rates. Its read rule is the desk lead's
   write verb (`QUERY_READ` sheet=add: `desk.reference.write`). An overlapping validity window is
   refused by the action itself (`overlapping_validity`). Once the row is recorded the sheet closes
   onto the view, which now lists it. */
import { getTranslations } from 'next-intl/server'

import { AddFxRateForm, AddInstrumentRateForm, AddPricePointForm } from '@/components/desk/admin-forms'
import { deskEnumGlosses, deskFieldLabels } from '@/components/desk/table-labels'
import type { RatesView } from '../_views/rates'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import type { DeskPageSheetProps } from './types'

export async function AddRateSheet({ p, view }: { p: DeskPageSheetProps; view: RatesView }) {
  const [t, labels, fields, glosses] = await Promise.all([getTranslations('desk'), sheetFormLabels(), deskFieldLabels(), deskEnumGlosses()])
  const title = t('rates.add')
  const formLabels = { ...labels, addRow: title }
  return (
    <DeskSheetFrame p={p} kind="add" title={title} description={t(`rates.views.${view}`)}>
      <div data-template="flow" data-desk-sheet="add" data-rate-kind={view}>
        {view === 'list' ? <AddInstrumentRateForm labels={formLabels} fields={fields} glosses={glosses} doneHref={p.closeHref} /> : null}
        {view === 'models' ? <AddPricePointForm labels={formLabels} fields={fields} glosses={glosses} doneHref={p.closeHref} /> : null}
        {view === 'fx' ? <AddFxRateForm labels={formLabels} fields={fields} doneHref={p.closeHref} /> : null}
      </div>
    </DeskSheetFrame>
  )
}
