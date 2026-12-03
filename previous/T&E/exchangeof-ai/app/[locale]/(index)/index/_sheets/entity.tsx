/* <EntitySheet> — "Change…" on Governance › Entity record (`/index/governance?sheet=entity`) (Wave 6, W6-L4,
   26 Sep 2026; w6-staff-merges.md §6.17; DESIGN-DIRECTION T4). The GOV1 form that was on /index/entity,
   moved into a flow sheet unchanged: `writeEntityAction` with the legal name, registration number,
   jurisdiction, incorporation date and the independent chair (an active independent oversight member).
   The publish guard reads this record: until it holds the three, the first unflagged point is refused. */
import { getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { writeEntityAction } from '@/lib/actions/index/governance'
import { entityRecords, oversightMembers } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'

export async function EntitySheet({ ctx, closeHref }: { ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  if (!ctx.session || !ctx.can('index.entity.write')) return null
  const data = await asReader(ctx.session, async (tx) => ({ entities: await entityRecords(tx), members: await oversightMembers(tx) }))
  const current = data.entities[0] ?? null
  return (
    <IndexFormSheet kind="entity" title={t('entity.formHeading')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="entity">
        <IndexActionForm
          id="entity"
          action={writeEntityAction}
          fields={[
            { kind: 'text', name: 'legalName', label: t('entity.legalName'), required: true, defaultValue: current?.legalName },
            { kind: 'text', name: 'registrationNumber', label: t('entity.registrationNumber'), required: true, defaultValue: current?.registrationNumber },
            { kind: 'text', name: 'jurisdiction', label: t('entity.jurisdiction'), required: true, defaultValue: current?.jurisdiction },
            { kind: 'date', name: 'incorporatedAt', label: t('entity.incorporatedAt'), required: true, defaultValue: current?.incorporatedAt },
            {
              kind: 'select',
              name: 'chairUserId',
              label: t('entity.chair'),
              required: true,
              defaultValue: current?.independentChairUserId ?? undefined,
              options: data.members.filter((m) => m.independent && !m.endedAt).map((m) => ({ value: m.userId, label: m.displayName })),
            },
          ]}
          labels={ctx.form(t('entity.record'))}
        />
      </div>
    </IndexFormSheet>
  )
}
