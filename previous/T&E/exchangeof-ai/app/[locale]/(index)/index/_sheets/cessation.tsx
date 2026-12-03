/* <CessationSheet> — "Publish a new version…" on Governance › Cessation policy
   (`/index/governance?sheet=cessation`) (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17;
   DESIGN-DIRECTION T4). The form that was on /index/cessation, moved unchanged:
   `publishCessationPolicyAction` with the policy text, prefilled with the version in force. A published
   version is a new document; the earlier ones stay listed as superseded. */
import { getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { publishCessationPolicyAction } from '@/lib/actions/index/governance'
import { documentsOfKind } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { readDocumentText } from '@/lib/queries/index/write'

export async function CessationSheet({ ctx, closeHref }: { ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  if (!ctx.session || !ctx.can('index.cessation.decide')) return null
  const docs = await asReader(ctx.session, (tx) => documentsOfKind(tx, 'index.cessation_policy'))
  const latest = docs[0] ? await readDocumentText(docs[0].storageKey).catch(() => null) : null
  return (
    <IndexFormSheet kind="cessation" title={t('cessation.publish')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="cessation">
        <IndexActionForm
          id="cessation"
          action={publishCessationPolicyAction}
          fields={[{ kind: 'textarea', name: 'policy', label: t('cessation.policy'), required: true, rows: 10, defaultValue: latest ?? '' }]}
          labels={ctx.form(t('cessation.publish'))}
        />
      </div>
    </IndexFormSheet>
  )
}
