/* <AttestationSheet> — "Record an attestation…" on Governance › Contributors
   (`/index/governance?sheet=attestation`) (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17;
   DESIGN-DIRECTION T4). The form that was on /index/contributors, moved unchanged:
   `recordAttestationAction` with the contributor and the kind — the annual code signature or the
   quarterly attestation (04 §8.4). */
import { getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { recordAttestationAction } from '@/lib/actions/index/governance'
import { contributors } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'

export async function AttestationSheet({ ctx, closeHref }: { ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  if (!ctx.session || !ctx.can('index.contributor.write')) return null
  const list = await asReader(ctx.session, (tx) => contributors(tx))
  return (
    <IndexFormSheet kind="attestation" title={t('contributors.attestHeading')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="attestation">
        <IndexActionForm
          id="attest"
          action={recordAttestationAction}
          fields={[
            { kind: 'select', name: 'contributorId', label: t('contributors.col.tenant'), required: true, options: list.map((c) => ({ value: c.id, label: c.tenantName })) },
            { kind: 'select', name: 'kind', label: t('contributors.kind'), required: true, options: [{ value: 'quarterly', label: t('contributors.col.quarterly') }, { value: 'annual', label: t('contributors.col.annual') }] },
          ]}
          labels={ctx.form(t('contributors.record'))}
        />
      </div>
    </IndexFormSheet>
  )
}
