/* The two-person sheets over To do: "check the change, then approve and apply" (Wave 5, W5-L3,
   26 Sep 2026; w5-staff-lists.md §3.4, §5.5, W5-13, W5-14; BUILD-SPEC-W3-7 V17, V28, Q9).

     lift      a penalty lift someone asked for (the ladder's or an appeal's — one kind,
               `lift_suspension`, on the same ladder step)
     payouts   an organisation owner's payout account change
     refund    a day-28 collection a halt kept from the refund clock, given back by two people (Round 4 ·
               Part 3, lane L3a; 03 §5, Invariant 2, founder F7) — first half "Ask to refund…", then the X2
               review; the processor is asked after the approval commits (lib/actions/compliance/refund-now.ts)

   All are the X2 review (components/staff/four-eyes-review.tsx): the summary as rows — What,
   Was, Now, Asked by, Asked on, Why — then, for a CHECKER, "You confirm it's you before this
   applies." and [Return…] [██ Approve and apply ██]; for the REQUESTER, one sentence naming who can
   approve and no button; for a seat the rule leaves out, the same sentence without "You asked for
   this". The approvers are `approversFor` (lib/queries/compliance/approvers.ts): this organisation's
   people who hold the verb, never the requester, never the line's revenue owner.

   Approve and apply is one press, one transaction (W5-S `approveAndApply…Action`); Return… closes
   the request with a reason (0912) and frees the subject for a new request. */
import { getTranslations } from 'next-intl/server'

import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { fourEyesLabels, sheetRefusalLabels } from '@/components/compliance/decision-labels'
import { ApproveAndApplyForm, AskRefundForm, ReturnRequestForm } from '@/components/compliance/four-eyes-forms'
import { Money, Stamp, StateChip } from '@/components/figure'
import { FourEyesReview, type FourEyesViewer } from '@/components/staff/four-eyes-review'
import { fact } from '@/content/facts'
import { approveAndApplyLadderLiftAction, returnLadderLiftAction } from '@/lib/actions/compliance/ladder'
import { approveAndApplyPayoutChangeAction, returnPayoutChangeAction } from '@/lib/actions/compliance/payouts'
import { approveAndApplyRefundNowAction, requestRefundNowAction, returnRefundNowAction } from '@/lib/actions/compliance/refund-now'
import { can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { count, type Currency } from '@/lib/fmt/fmt-v0'
import { approversFor } from '@/lib/queries/compliance/approvers'
import { ladderEvents } from '@/lib/queries/compliance/ladder'
import { pendingPayoutChanges, type PayoutDestination } from '@/lib/queries/compliance/payouts'
import { openDisputes } from '@/lib/queries/compliance/disputes'
import { pendingRefundNow } from '@/lib/queries/compliance/refund-now'
import { DisputeSheet } from './dispute'
import { ItemRecord, MissingSheet, SheetFrame, SheetTitle } from './item'
import type { ComplianceSheetProps } from './types'

/** Who is reading: the checker, the requester, or a seat without the approving verb. */
function viewerOf(p: ComplianceSheetProps, requestedBy: string | null, verb: Permission): FourEyesViewer {
  if (requestedBy !== null && requestedBy === p.session.userId) return 'requester'
  return can(p.session, verb) ? 'checker' : 'excluded'
}

/** One side of a payout change on one line: holder, the reference's last characters, the bank's
 *  country. The reference and the country are copied as they are (`translate="no"`). */
function destination(d: PayoutDestination, side: 'from' | 'to') {
  return (
    <span className="flex flex-wrap items-baseline gap-x-2" data-payout-from={side === 'from' ? '' : undefined} data-payout-to={side === 'to' ? '' : undefined}>
      <span>{d.holder}</span>
      <span translate="no" className="text-muted-foreground">
        {d.refTail ? `…${d.refTail}` : '—'}
      </span>
      <span translate="no" className="text-muted-foreground">
        {d.jurisdiction ?? '—'}
      </span>
    </span>
  )
}

// ── a penalty lift ──────────────────────────────────────────────────────────────────────

export async function LiftSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, c, events] = await Promise.all([getTranslations('compliance'), getTranslations('common'), ladderEvents(p.session)])
  const e = events.find((x) => x.liftFourEyesActionId === p.id && x.liftedAt === null)
  if (!e || !e.liftFourEyesActionId) return <MissingSheet p={p} />
  const verb: Permission = 'compliance.ladder.lift'
  const viewer = viewerOf(p, e.liftRequestedById, verb)
  const approvers = viewer === 'checker' ? [] : await approversFor(p.session, verb, 'lift_suspension', e.liftRequestedById)
  const labels = viewer === 'checker' ? await fourEyesLabels(p.locale, p.selfHref) : null
  const summary: KeyValueItem[] = [
    { label: c('staff.fourEyes.what'), value: t('todo.kind.lift') },
    { label: c('staff.fourEyes.was'), value: <span title={e.step} data-code={e.step}>{t(`states.sanctionStep.${e.step}`)}</span>, description: <Stamp iso={e.at} mode="date" /> },
    { label: c('staff.fourEyes.now'), value: t('ladder.clean') },
    { label: c('staff.fourEyes.askedBy'), value: e.liftRequestedByName ?? '—' },
    ...(e.trigger ? [{ label: c('staff.fourEyes.why'), value: e.trigger }] : []),
  ]
  return (
    <SheetFrame p={p} title={<SheetTitle name={`${t('todo.kind.lift')} · ${e.tenantName}`} />}>
      <ItemRecord
        data-template="record"
        kind="lift"
        data-sheet-next={viewer === 'checker' ? t('todo.next.fourEyes') : null}
        action={
          <FourEyesReview
            locale={p.locale}
            summary={summary}
            viewer={viewer}
            approvers={approvers}
            returnForm={labels ? <ReturnRequestForm action={returnLadderLiftAction} fourEyesActionId={e.liftFourEyesActionId} labels={labels} doneHref={p.selfHref} /> : null}
            approveForm={labels ? <ApproveAndApplyForm action={approveAndApplyLadderLiftAction} fourEyesActionId={e.liftFourEyesActionId} labels={labels} doneHref={p.selfHref} /> : null}
          />
        }
      />
    </SheetFrame>
  )
}

// ── a payout account change ─────────────────────────────────────────────────────────────

export async function PayoutsSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, c, pending] = await Promise.all([getTranslations('compliance'), getTranslations('common'), pendingPayoutChanges(p.session)])
  const x = pending.find((r) => r.fourEyesActionId === p.id)
  if (!x) return <MissingSheet p={p} />
  const verb: Permission = 'compliance.payout_destination.approve'
  const viewer = viewerOf(p, x.requestedByUserId, verb)
  const approvers = viewer === 'checker' ? [] : await approversFor(p.session, verb, 'payout_destination_change', x.requestedByUserId)
  // A superseded or stale request can no longer be applied: it is read, and returned or left.
  const labels = viewer === 'checker' ? await fourEyesLabels(p.locale, p.selfHref) : null
  const summary: KeyValueItem[] = [
    { label: c('staff.fourEyes.what'), value: t('todo.kind.payouts') },
    { label: c('staff.fourEyes.was'), value: destination(x.from, 'from') },
    { label: c('staff.fourEyes.now'), value: destination(x.to, 'to') },
    { label: c('staff.fourEyes.askedBy'), value: x.requestedByName ?? '—' },
    { label: c('staff.fourEyes.askedOn'), value: <Stamp iso={x.requestedAt} mode="stamp" /> },
    ...(x.note ? [{ label: c('staff.fourEyes.why'), value: x.note }] : []),
  ]
  const hold = t('payouts.confirm.consequence', { hours: count(fact('settlement.first_payout_hold_hours').value) })
  return (
    <SheetFrame p={p} title={<SheetTitle name={`${t('todo.kind.payouts')} · ${x.tenantName}`} />}>
      <ItemRecord
        data-template="record"
        kind="payouts"
        data-sheet-next={viewer === 'checker' ? (x.superseded ? t('payouts.superseded') : t('todo.next.fourEyes')) : null}
        action={
          <FourEyesReview
            locale={p.locale}
            summary={summary}
            viewer={viewer}
            approvers={approvers}
            note={hold}
            returnForm={labels ? <ReturnRequestForm action={returnPayoutChangeAction} fourEyesActionId={x.fourEyesActionId} labels={labels} doneHref={p.selfHref} /> : null}
            approveForm={labels && !x.superseded ? <ApproveAndApplyForm action={approveAndApplyPayoutChangeAction} fourEyesActionId={x.fourEyesActionId} labels={labels} doneHref={p.selfHref} /> : null}
          />
        }
      />
    </SheetFrame>
  )
}

// ── a refund now (Round 4 · Part 3, lane L3a; F7) ────────────────────────────────────────

/* A collection 28 days old, never released, that the refund clock could not give back because a halt covers its
   payout (`refund.due_halted`, Sev-1). The sheet's id is the SLICE: before anyone asks, a holder of
   `compliance.payout.approve` reads the money and presses "Ask to refund…" (the first half); once someone asked, a
   different holder sees the X2 review — Was: held under a halt since day 28; Now: refunded in full to the payer —
   and "Approve and apply" writes the refund intent with the approval and asks the processor after the commit. The
   halt is not touched; the slice keeps `executed`. */
export async function RefundNowSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, c, pending] = await Promise.all([getTranslations('compliance'), getTranslations('common'), pendingRefundNow(p.session)])
  const x = pending.find((r) => r.sliceId === p.id)
  if (!x) {
    // The SEAMS lane, item 8: the same slice-keyed sheet carries a payer's open dispute, which a person closes.
    const dispute = (await openDisputes(p.session)).find((d) => d.sliceId === p.id)
    return dispute ? <DisputeSheet p={p} d={dispute} /> : <MissingSheet p={p} />
  }
  const verb: Permission = 'compliance.payout.approve'
  const mayAsk = can(p.session, verb)
  const title = <SheetTitle name={`${t('todo.kind.refund')} · ${x.payeeName}`} />
  const status = x.halted ? <StateChip code="halt_in_force" gloss={c('staff.chip.halt')} tone="refused" /> : undefined
  const amount = <Money v={x.amount} currency={x.currency as Currency} />
  const money: KeyValueItem[] = [
    { label: t('refund.field.amount'), value: amount },
    { label: t('refund.field.payer'), value: x.payerName },
    { label: t('refund.field.payee'), value: x.payeeName },
    { label: t('refund.field.collectedOn'), value: <Stamp iso={x.collectedAt} mode="date" /> },
  ]

  // Nobody asked yet: the first person's half.
  if (x.fourEyesActionId === null) {
    const labels = mayAsk
      ? {
          ...(await sheetRefusalLabels(p.locale, p.selfHref)),
          ask: t('todo.outcome.askRefund'),
          title: t('refund.requestTitle'),
          consequence: t('refund.requestConsequence'),
          reason: c('staff.fourEyes.reason'),
          cancel: c('staff.fourEyes.cancel'),
          submitting: t('shared.submitting'),
          requested: t('refund.requestedNotice'),
        }
      : null
    return (
      <SheetFrame p={p} title={title} status={status}>
        <ItemRecord
          data-template="record"
          kind="refund"
          number={amount}
          sub={x.halted ? t('refund.heldByHalt') : t('refund.unpaid')}
          data-sheet-next={t('todo.next.refund')}
          evidence={<KeyValueList items={money} />}
          action={labels ? <AskRefundForm action={requestRefundNowAction} sliceId={x.sliceId} labels={labels} doneHref={p.selfHref} /> : undefined}
          data-sheet-nothing={labels ? undefined : t('refund.withheld')}
        />
      </SheetFrame>
    )
  }

  // Someone asked: the two-person check.
  const viewer = viewerOf(p, x.requestedById, verb)
  const approvers = viewer === 'checker' ? [] : await approversFor(p.session, verb, 'refund_now', x.requestedById)
  const labels = viewer === 'checker' ? await fourEyesLabels(p.locale, p.selfHref) : null
  const summary: KeyValueItem[] = [
    { label: c('staff.fourEyes.what'), value: `${t('todo.kind.refund')} · ${x.payeeName}` },
    { label: c('staff.fourEyes.was'), value: x.halted ? t('refund.heldByHalt') : t('refund.unpaid'), description: <Stamp iso={x.collectedAt} mode="date" /> },
    { label: c('staff.fourEyes.now'), value: <span className="flex flex-wrap items-baseline gap-x-2">{t('refund.now')} {amount}</span>, description: x.payerName },
    { label: c('staff.fourEyes.askedBy'), value: x.requestedByName ?? '—' },
    ...(x.requestedAt ? [{ label: c('staff.fourEyes.askedOn'), value: <Stamp iso={x.requestedAt} mode="stamp" /> }] : []),
    ...(x.note ? [{ label: c('staff.fourEyes.why'), value: x.note }] : []),
  ]
  return (
    <SheetFrame p={p} title={title} status={status}>
      <ItemRecord
        data-template="record"
        kind="refund"
        data-sheet-next={viewer === 'checker' ? t('todo.next.fourEyes') : null}
        action={
          <FourEyesReview
            locale={p.locale}
            summary={summary}
            viewer={viewer}
            approvers={approvers}
            note={t('refund.consequence')}
            returnForm={labels ? <ReturnRequestForm action={returnRefundNowAction} fourEyesActionId={x.fourEyesActionId} labels={labels} doneHref={p.selfHref} /> : null}
            approveForm={labels ? <ApproveAndApplyForm action={approveAndApplyRefundNowAction} fourEyesActionId={x.fourEyesActionId} labels={labels} doneHref={p.selfHref} /> : null}
          />
        }
      />
    </SheetFrame>
  )
}
