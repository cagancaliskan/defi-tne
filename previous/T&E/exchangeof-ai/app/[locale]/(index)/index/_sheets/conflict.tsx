/* <ConflictSheet> — "Declare a conflict…" on Governance › Conflicts and barrier
   (`/index/governance?sheet=conflict`) (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17;
   DESIGN-DIRECTION T4). The register's add form that was on /index/coi, moved unchanged: `addCoiAction`
   with the person, the nature of the interest and its mitigation. The person picker is the
   administrator's own people (`index.v_person`: an id and a name, no email — LP-4), and it is read only
   for a seat that may write the register. */
import { getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { addCoiAction } from '@/lib/actions/index/governance'
import { people } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'

export async function ConflictSheet({ ctx, closeHref }: { ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  if (!ctx.session || !ctx.can('index.coi.write')) return null
  const list = await asReader(ctx.session, (tx) => people(tx))
  return (
    <IndexFormSheet kind="conflict" title={t('coi.add')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="conflict">
        <IndexActionForm
          id="coi"
          action={addCoiAction}
          fields={[
            { kind: 'select', name: 'userId', label: t('coi.col.person'), required: true, options: list.map((p) => ({ value: p.id, label: p.name })) },
            { kind: 'text', name: 'nature', label: t('coi.col.nature'), required: true },
            { kind: 'text', name: 'mitigation', label: t('coi.col.mitigation') },
          ]}
          labels={ctx.form(t('coi.add'))}
        />
      </div>
    </IndexFormSheet>
  )
}
