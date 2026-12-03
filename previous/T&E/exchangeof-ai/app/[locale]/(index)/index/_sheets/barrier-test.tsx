/* <BarrierTestSheet> — "Record a barrier test…" on Governance › Conflicts and barrier
   (`/index/governance?sheet=barrier-test`) (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17;
   DESIGN-DIRECTION T4). The annual information-barrier test's form that was on /index/coi, moved
   unchanged: `recordBarrierTestAction` with the result (held, or someone crossed it) and the findings
   (04 §8.4.1 (4)). */
import { getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { recordBarrierTestAction } from '@/lib/actions/index/governance'

export async function BarrierTestSheet({ ctx, closeHref }: { ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  if (!ctx.session || !ctx.can('index.coi.write')) return null
  return (
    <IndexFormSheet kind="barrier-test" title={t('coi.barrierHeading')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="barrier-test">
        <IndexActionForm
          id="barrier-test"
          action={recordBarrierTestAction}
          fields={[
            { kind: 'select', name: 'result', label: t('coi.col.result'), required: true, options: [{ value: 'held', label: t('states.held') }, { value: 'crossing_found', label: t('states.crossing_found') }] },
            { kind: 'textarea', name: 'findings', label: t('coi.findings'), required: true, rows: 4 },
          ]}
          labels={ctx.form(t('coi.recordTest'))}
        />
      </div>
    </IndexFormSheet>
  )
}
