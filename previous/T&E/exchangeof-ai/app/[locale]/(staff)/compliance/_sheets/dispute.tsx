/* A payer's dispute at the processor, closed by a person (Round 4 · Part 3 · Stage A, the SEAMS lane, item 8; founder
   F8 pending — the manual path only). Opened from Compliance › To do's "Dispute" row, on the slice-keyed sheet the
   money a person must decide already uses (`?sheet=refund&id=<slice>`, ./four-eyes.tsx `RefundNowSheet`, which hands
   a slice with an open dispute and no day-28 refund here) — so no new sheet address and no new page budget.

   The record: the amount, the two parties, when the dispute opened and the processor's dispute id; the act: "Settled:
   won" or "Settled: lost", each behind a confirmation (components/compliance/dispute-decision.tsx), for a seat that
   approves money the venue pays (`compliance.payout.approve`). Everyone else reads who records it. */
import { getTranslations } from 'next-intl/server'

import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { sheetRefusalLabels } from '@/components/compliance/decision-labels'
import { SettleDisputeForm } from '@/components/compliance/dispute-decision'
import { Money, Stamp, StateChip } from '@/components/figure'
import { can } from '@/lib/auth/access'
import type { Currency } from '@/lib/fmt/fmt-v0'
import type { OpenDisputeRow } from '@/lib/queries/compliance/disputes'
import { ItemRecord, SheetFrame, SheetTitle } from './item'
import type { ComplianceSheetProps } from './types'

export async function DisputeSheet({ p, d }: { p: ComplianceSheetProps; d: OpenDisputeRow }) {
  const [t, c] = await Promise.all([getTranslations('compliance'), getTranslations('common')])
  const mayRecord = can(p.session, 'compliance.payout.approve')
  const amount = <Money v={d.amount} currency={d.currency as Currency} />
  const facts: KeyValueItem[] = [
    { label: t('dispute.field.amount'), value: amount },
    { label: t('dispute.field.payer'), value: d.payerName },
    { label: t('dispute.field.payee'), value: d.payeeName },
    { label: t('dispute.field.openedOn'), value: <Stamp iso={d.openedAt} mode="date" /> },
  ]
  const labels = mayRecord
    ? {
        ...(await sheetRefusalLabels(p.locale, p.selfHref)),
        won: t('dispute.won'),
        lost: t('dispute.lost'),
        submitting: t('shared.submitting'),
        cancel: c('staff.fourEyes.cancel'),
        wonTitle: t('dispute.wonTitle'),
        wonConsequence: t('dispute.wonConsequence'),
        lostTitle: t('dispute.lostTitle'),
        lostConsequence: t('dispute.lostConsequence'),
        settledWon: t('dispute.settledWon'),
        settledLost: t('dispute.settledLost'),
      }
    : null
  return (
    <SheetFrame
      p={p}
      title={<SheetTitle name={`${t('todo.kind.dispute')} · ${d.payeeName}`} />}
      status={<StateChip code="dispute_open" gloss={t('dispute.open')} tone="progress" />}
    >
      <ItemRecord
        data-template="record"
        kind="dispute"
        number={amount}
        sub={t('dispute.sub')}
        data-sheet-next={t('todo.next.dispute')}
        evidence={<KeyValueList items={facts} />}
        action={labels ? <SettleDisputeForm sliceId={d.sliceId} labels={labels} doneHref={p.selfHref} /> : undefined}
        data-sheet-nothing={labels ? undefined : t('dispute.withheld')}
        folds={d.disputeRef ? [{ name: 'dispute', summary: t('dispute.field.disputeRef'), content: <p className="m-0 text-footnote" translate="no">{d.disputeRef}</p> }] : []}
      />
    </SheetFrame>
  )
}
