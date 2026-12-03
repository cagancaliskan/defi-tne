/* <ExecutionChecklist> — the three operations of 19 §2 and the ten-business-day window of
   20 §3. All three or it is not an execution. Read-only; embedded by the provider's
   execution page and /market/matches/[id]. Server component.

   Wave C: the same module shape as its siblings — a named title and fact rows. Since Round 4 ·
   Part 1 (lane Y) an unboxed section (the `.pnl` box is retired, §1.3), not a <Panel>, because
   `data-transfers` has to stay on this section (e2e/journeys/provider.spec.ts:220 selects it).

   The buyer's account reference is the one string here the provider TYPES into its own
   console, character for character — so it is not a code chip, but it keeps the mono face
   the design system gives a copy-verbatim identifier (DESIGN-DIRECTION §0.1), and
   `translate="no"` so no browser rewrites it. */
import { getTranslations } from 'next-intl/server'
import { KeyValueList } from '@/components/app/key-value-list'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import type { ExecutionView } from '@/lib/queries/transfers/slice'

export async function ExecutionChecklist({ view }: { view: ExecutionView | null }) {
  const t = await getTranslations('transfers')
  if (!view) return null
  const ops = [
    { key: 'opProvisioned', done: view.opProvisioned },
    { key: 'opBillingReattributed', done: view.opBillingReattributed },
    { key: 'opObligationNetted', done: view.opObligationNetted },
  ] as const
  return (
    <section data-transfers="execution" className="flex flex-col gap-3">
      <h3>{t('execution.title')}</h3>
      <ul className="m-0 list-none p-0">
        {ops.map((o) => (
          <li key={o.key} className="flex items-baseline justify-between gap-3 border-b border-border py-1.5 last:border-b-0">
            <span>{t(`execution.${o.key}`)}</span>
            <StateChip code={o.done ? 'done' : 'open'} gloss={t(o.done ? 'execution.done' : 'execution.open')} tone={o.done ? 'done' : 'progress'} />
          </li>
        ))}
      </ul>
      <KeyValueList
        dense
        items={[
          {
            label: t('execution.buyerRef'),
            value: view.buyerProviderTenantRef ? (
              <span className="font-mono" translate="no">
                {view.buyerProviderTenantRef}
              </span>
            ) : (
              '—'
            ),
          },
          { label: t('execution.deadline'), value: view.deadline ? <Stamp iso={view.deadline} mode="dateOnly" /> : '—' },
          { label: t('execution.confirmedAt'), value: view.confirmedAt ? <Stamp iso={view.confirmedAt} /> : t('execution.pending') },
        ]}
      />
    </section>
  )
}
