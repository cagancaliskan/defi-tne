/* One deal — `/desk/deals?sheet=deal&id=<uuid>` (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.2;
   BUILD-SPEC-W3-7 V10, V17; DESIGN-DIRECTION T3). It replaces /desk/deals/[id].

     Northwind · Anthropic minimum 2026–27                    [In progress]   Previous  Next  ×
     $159,257                                                 ← one number
     Likely unused
     Record what the customer recovered.                      ← one sentence (data-sheet-next)
     [██ Record a recovery ██]                                ← one action, for the seat that takes it
     ▸ Baseline        countersigned 2 Sep 2026
     ▸ Playbook
     ▸ Recoveries
     ▸ Fee and invoice
     ▸ More            Close as lost…

   ONE NUMBER: what is likely to go unused before anything is recovered; the fee once something
   has been. ONE SENTENCE AND ONE ACTION by the deal's state (components/desk/deal-next.ts); a seat
   that does not take this step reads "Nothing for you to do." and never a disabled button. The
   three steps that end something ask first (freeze, invoice, close as lost), and the two that a
   second person takes (confirm a recovery, issue the invoice) need a fresh "Confirm it's you" — its
   refusal links back to this sheet (V17). A recovery is never confirmed by the person who recorded
   it (SEC-009). The forecast row's id stays in the Baseline fold. No progress line: T3 gives one to
   a transfer and a request only. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { confirmableRecovery, dealStep } from '@/components/desk/deal-next'
import {
  CloseLostInSheet,
  ConfirmRecoveryForm,
  FreezeBaselineForm,
  GenerateBaselineForm,
  IssueInvoiceForm,
  RecoveryEventForm,
  type RecoveryKind,
} from '@/components/desk/deal-detail-forms'
import { SentenceCase } from '@/components/desk/sentence-case'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { dealTone } from '@/components/figure/state-groups'
import { dec } from '@/domain/decimal'
import { can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { date } from '@/lib/fmt/fmt-v0'
import { dealDetail, forecastsForDeal, type DealDetail } from '@/lib/queries/desk/deals'
import { withQuery } from '@/lib/routes'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import type { DeskPageSheetProps } from './types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function DealSheet({ p }: { p: DealSheetProps }) {
  const t = await getTranslations('desk')
  const deal = p.id !== null && UUID.test(p.id) ? await dealDetail(p.session, p.id) : null
  const title = deal ? (deal.commitmentLabel ? `${deal.tenantName} · ${deal.commitmentLabel}` : deal.tenantName) : t('deals.detailTitle')
  const status = deal ? <StateChip code={deal.stage} gloss={t(`deals.columns.${deal.stage}` as never)} tone={dealTone(deal.stage)} /> : undefined
  return (
    <DeskSheetFrame p={p} kind="deal" title={title} status={status} description={t('deals.detailTitle')}>
      {deal ? (
        <DealBody p={p} deal={deal} />
      ) : (
        <div data-template="record" data-desk-sheet="deal">
          <EmptyState sentence={t('deals.notFound')} />
        </div>
      )}
    </DeskSheetFrame>
  )
}

export type DealSheetProps = DeskPageSheetProps

async function DealBody({ p, deal }: { p: DealSheetProps; deal: DealDetail }) {
  const [t, x, labels] = await Promise.all([getTranslations('desk'), getTranslations('transfers'), sheetFormLabels()])
  const may = (v: Permission) => can(p.session, v)
  const step = dealStep(deal)
  const currency = deal.baselineCurrency.trim() === 'TRY' ? ('TRY' as const) : ('USD' as const)
  const doneHref = withQuery(p.selfHref, { done: '1' })
  const recoveryKinds = t.raw('states.recoveryKind') as Readonly<Record<RecoveryKind, string>>

  /* ── the one number ─────────────────────────────────────────────────────────────── */
  const recovered = deal.recoveryEvents.length > 0 && deal.computedFee !== null
  const figure = recovered ? deal.computedFee?.fee ?? null : (deal.baselineStranded ?? deal.projectedStrandingUsd)
  const figureLabel = recovered ? <SentenceCase>{t('deals.feeAmount')}</SentenceCase> : t('deals.col.likelyUnused')

  /* ── the sentence and the action ────────────────────────────────────────────────── */
  const ended = deal.closedAt ?? deal.measuredAt
  const sentence =
    step === 'realised'
      ? t('deals.next.realised', { date: ended ? date(ended) : '—' })
      : step === 'lost'
        ? t('deals.next.lost', { date: ended ? date(ended) : '—' })
        : t(`deals.next.${step}` as never)

  let action = null
  if (step === 'generate' && may('desk.deal.baseline_freeze')) {
    const forecasts = await forecastsForDeal(p.session, deal.tenantId)
    action =
      forecasts.length > 0 ? (
        <GenerateBaselineForm dealId={deal.id} forecasts={forecasts} labels={{ ...labels, generateBaseline: t('deals.generateBaseline'), forecastRow: t('deals.baselineForecast') }} doneHref={doneHref} />
      ) : null
  } else if (step === 'freeze' && may('desk.deal.baseline_freeze')) {
    action = (
      <FreezeBaselineForm
        dealId={deal.id}
        labels={{ ...labels, freezeBaseline: t('deals.freezeBaseline'), confirmTitle: t('confirm.freezeBaselineTitle'), confirmConsequence: t('confirm.freezeBaselineConsequence') }}
        doneHref={doneHref}
      />
    )
  } else if (step === 'confirm' && may('desk.deal.recovery_event')) {
    const mine = confirmableRecovery(deal, p.session.userId)
    action = mine ? <ConfirmRecoveryForm recoveryEventId={mine.id} labels={{ ...labels, confirmRecovery: t('deals.action.confirm') }} doneHref={doneHref} filled /> : null
  } else if (step === 'recover' && may('desk.deal.recovery_event')) {
    action = (
      <RecoveryEventForm
        dealId={deal.id}
        kinds={recoveryKinds}
        labels={{
          ...labels,
          recordRecovery: t('deals.action.recover'),
          recoveryKind: t('deals.recoveryKind'),
          recoveryAmount: t('deals.recoveryAmount'),
          recoveryEvidence: t('deals.recoveryEvidence'),
          recoveryOccurredOn: t('deals.recoveryOccurredOn'),
          currency: t('deals.invoiceCurrency'),
        }}
        doneHref={doneHref}
      />
    )
  } else if (step === 'invoice' && may('desk.deal.invoice')) {
    action = (
      <IssueInvoiceForm
        dealId={deal.id}
        labels={{ ...labels, issueInvoice: t('deals.action.invoice'), confirmTitle: t('confirm.issueInvoiceTitle'), confirmConsequence: t('confirm.issueInvoiceConsequence') }}
        doneHref={doneHref}
      />
    )
  }

  const open = step !== 'realised' && step !== 'lost'

  return (
    <div className="flex flex-col gap-5" data-template="record" data-desk-sheet="deal" data-step={step}>
      {figure !== null ? (
        <div data-sheet-number="">
          <div className="text-display font-semibold">
            <Money v={figure} currency={currency} decimals={0} />
          </div>
          <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{figureLabel}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3" data-sheet-actions="">
        {p.done ? (
          <p role="status" className="m-0 text-body text-foreground" data-decided="">
            {t('shared.done')}
          </p>
        ) : null}
        <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
          {sentence}
        </p>
        {open
          ? (action ?? (
              <p className="m-0 text-footnote text-muted-foreground" data-sheet-nothing="">
                {x('sheet.nothing')}
              </p>
            ))
          : null}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="baseline" summary={t('deals.fold.baseline')} hint={deal.baselineSignedAt ? <Stamp iso={deal.baselineSignedAt} mode="date" /> : null}>
          <div className="flex flex-col gap-2 text-footnote">
            <p className="m-0">{deal.baselineFrozen ? t('deals.baselineFrozen') : t('deals.baselineIncomplete')}</p>
            {deal.baselineStranded ? (
              <KeyValueList
                bordered={false}
                className="-mx-3.5"
                items={[
                  { label: t('deals.col.likelyUnused'), value: <Money v={deal.baselineStranded} currency={currency} decimals={0} /> },
                  ...(deal.baselineSignedAt ? [{ label: <SentenceCase>{t('deals.baselineSignedAt')}</SentenceCase>, value: <Stamp iso={deal.baselineSignedAt} mode="date" /> }] : []),
                ]}
              />
            ) : null}
            {deal.baselineForecastId ? (
              <Fold name="forecast" summary={<SentenceCase>{t('deals.baselineForecast')}</SentenceCase>} className="text-caption text-muted-foreground">
                <code translate="no" className="break-all">
                  {deal.baselineForecastId}
                </code>
              </Fold>
            ) : null}
          </div>
        </Fold>

        {deal.playbook.length > 0 ? (
          <Fold name="playbook" summary={t('deals.fold.playbook')}>
            <ul className="m-0 list-none p-0 text-footnote" data-playbook="">
              {deal.playbook.map((pl) => (
                <li key={pl.play} className="flex flex-wrap items-baseline gap-x-2 border-b py-2 last:border-b-0">
                  <span className="text-foreground">
                    <SentenceCase>{t(`states.dealPlay.${pl.play}` as never)}</SentenceCase>
                  </span>
                  <span className="text-muted-foreground" title={pl.eligible ? undefined : pl.reasonCode}>
                    {pl.eligible ? t('deals.playbookEligible') : t('deals.playbookIneligible')}
                  </span>
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}

        <Fold name="recoveries" summary={t('deals.fold.recoveries')}>
          {deal.recoveryEvents.length === 0 ? (
            <p className="m-0 text-footnote text-muted-foreground">{t('deals.noRecovery')}</p>
          ) : (
            <ul className="m-0 list-none p-0 text-footnote" data-recoveries="">
              {deal.recoveryEvents.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 last:border-b-0">
                  <span className="text-foreground" data-code={r.kind}>
                    <SentenceCase>{recoveryKinds[r.kind as RecoveryKind] ?? r.kind}</SentenceCase>
                  </span>
                  <Money v={r.amount} currency={r.currency.trim() === 'TRY' ? 'TRY' : 'USD'} />
                  <Stamp iso={r.occurredOn} mode="dateOnly" className="text-muted-foreground" />
                  {r.confirmed ? (
                    <StateChip code="confirmed" gloss={t('deals.recoveryConfirmed')} tone="done" />
                  ) : (
                    <span className="text-muted-foreground">{t('deals.recoveryUnconfirmed')}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold name="fee" summary={t('deals.fold.fee')}>
          <div className="flex flex-col gap-2 text-footnote">
            <KeyValueList
              bordered={false}
              className="-mx-3.5"
              items={[
                { label: <SentenceCase>{t('deals.feeRate')}</SentenceCase>, value: <Rate v={dec(deal.feeRate).times(100).toString()} unit="%" decimals={1} /> },
                { label: <SentenceCase>{t('deals.feeRecovered')}</SentenceCase>, value: <Money v={deal.recoveredToDate} currency={currency} /> },
                { label: <SentenceCase>{t('deals.feeAmount')}</SentenceCase>, value: deal.computedFee ? <Money v={deal.computedFee.fee} currency={currency} /> : '—' },
              ]}
            />
            {deal.invoices.length === 0 ? (
              <p className="m-0 text-muted-foreground">{t('deals.noInvoice')}</p>
            ) : (
              <ul className="m-0 list-none p-0" data-invoices="">
                {deal.invoices.map((inv) => {
                  const billed = inv.invoicedAmount ? { v: inv.invoicedAmount, c: inv.invoicedCurrency === 'TRY' ? ('TRY' as const) : ('USD' as const) } : { v: inv.fee, c: inv.currency.trim() === 'TRY' ? ('TRY' as const) : ('USD' as const) }
                  return (
                    <li key={inv.id} className="flex flex-wrap items-baseline gap-x-3 border-b py-2 last:border-b-0">
                      <Money v={billed.v} currency={billed.c} />
                      {inv.blocked ? (
                        <span className="text-destructive">{t('deals.recomputeBlocked')}</span>
                      ) : inv.issuedAt ? (
                        <Stamp iso={inv.issuedAt} mode="date" className="text-muted-foreground" />
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Fold>

        {open && may('desk.deal.write') ? (
          <Fold name="more" summary={x('sheet.fold.more')}>
            <CloseLostInSheet
              dealId={deal.id}
              labels={{
                ...labels,
                trigger: t('deals.more.closeLost'),
                closeLost: t('deals.closeLost'),
                rejectReason: t('pipeline.rejectReason'),
                confirmTitle: t('confirm.closeLostTitle'),
                confirmConsequence: t('confirm.closeLostConsequence'),
              }}
              doneHref={doneHref}
            />
          </Fold>
        ) : null}
      </div>
    </div>
  )
}
