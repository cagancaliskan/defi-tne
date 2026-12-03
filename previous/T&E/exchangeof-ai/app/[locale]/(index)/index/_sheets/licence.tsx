/* <LicenceSheet> — "Grant a licence…" on Governance › Licences (`/index/governance?sheet=licence`)
   (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17; DESIGN-DIRECTION T4). The form that was on
   /index/licences, moved unchanged: `grantLicenceAction` with the licensee (read through
   `index.v_licence_holder`, which never hands the index a personal account holder's name — 0709), the
   tier, and the term. */
import { getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { grantLicenceAction } from '@/lib/actions/index/governance'
import { customerTenants, dbNow } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'

export async function LicenceSheet({ ctx, closeHref }: { ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  if (!ctx.session || !ctx.can('index.licence.write')) return null
  const data = await asReader(ctx.session, async (tx) => ({ clock: await dbNow(tx), tenants: await customerTenants(tx) }))
  return (
    <IndexFormSheet kind="licence" title={t('licences.grant')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="licence">
        <IndexActionForm
          id="licence"
          action={grantLicenceAction}
          fields={[
            { kind: 'select', name: 'tenantId', label: t('contributors.col.tenant'), required: true, options: data.tenants.map((x) => ({ value: x.id, label: x.name })) },
            { kind: 'select', name: 'kind', label: t('licences.col.tier'), required: true, options: (['feed', 'terminal', 'redistribution', 'settlement'] as const).map((k) => ({ value: k, label: t(`licences.tier.${k}`) })) },
            { kind: 'date', name: 'startsOn', label: t('licences.col.starts'), required: true, defaultValue: data.clock.today },
            { kind: 'date', name: 'endsOn', label: t('licences.col.ends'), required: true },
          ]}
          labels={ctx.form(t('licences.grant'))}
        />
      </div>
    </IndexFormSheet>
  )
}
