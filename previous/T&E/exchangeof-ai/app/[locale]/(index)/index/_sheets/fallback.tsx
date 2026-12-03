/* <FallbackSheet> — "Name a fallback…" on Governance › Cessation policy (`/index/governance?sheet=fallback`)
   (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17; DESIGN-DIRECTION T4). The form that was on
   /index/cessation, moved unchanged: `setCessationFallbackAction` with the series and what it settles at
   if it stops (P13; 04 §8.3). Today's "No fallback is named" row lands on the Cessation fold, where this
   is the action. */
import { getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { setCessationFallbackAction } from '@/lib/actions/index/governance'
import { listSeries } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'

export async function FallbackSheet({ ctx, closeHref }: { ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  if (!ctx.session || !ctx.can('index.cessation.decide')) return null
  const series = await asReader(ctx.session, (tx) => listSeries(tx))
  // Series without a fallback first: that is who the action is usually for.
  const ordered = [...series].sort((a, b) => (a.cessationFallback ? 1 : 0) - (b.cessationFallback ? 1 : 0))
  return (
    <IndexFormSheet kind="fallback" title={t('cessation.setFallback')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="fallback">
        <IndexActionForm
          id="fallback"
          action={setCessationFallbackAction}
          fields={[
            { kind: 'select', name: 'seriesId', label: t('cessation.fallbackWhich'), required: true, options: ordered.map((s) => ({ value: s.id, label: s.displayName })) },
            { kind: 'text', name: 'fallback', label: t('cessation.fallback'), required: true },
          ]}
          labels={ctx.form(t('cessation.setFallback'))}
        />
      </div>
    </IndexFormSheet>
  )
}
