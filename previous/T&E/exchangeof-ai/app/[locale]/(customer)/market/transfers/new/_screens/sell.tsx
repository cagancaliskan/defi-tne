/* SELL IN ONE SCREEN (Round 3 · Stage 4, plan 3b; founder, 9 Oct 2026: "every paperwork step
   goes", "mostly full-autonomous"). Replaces the three screens (what · price · terms).

     WhatPicker   no commitment, or "Change →" (`?pick=1`): the sellable ones — those refused only
                  for a missing sell term included, Sell asks it — newest first in a Select with
                  the commitment you came from chosen — a GET form with one filled "Continue"
                  that works without a script (./pick.tsx; Round 4 · P18) — and a closed fold naming the
                  ones that cannot be sold now, each with its plain reason (`data-unsellable`);
     SellScreen   a commitment, or a draft still at `intake`: what it is and how it is paid; any
                  unmet check listed ALONE, with its remedy or who can act, and no form; otherwise
                  ONE form — units · book (TR sellers) · the committed rate and the model lock
                  (each only while the commitment has not said; with no rate yet the provider's
                  cap waits for it instead of blocking — walk loop 2, Z5) · the price with the
                  corridor, what the buyer pays, the cheapest offer now and the live total · the one
                  question about where it came from · "Speed up the ownership check" (the two weak
                  instruments) · on an amber price the low-price statement · signing-as, one tick,
                  "Put it on offer";
     OfferStatus  an offer past the form: on the market, on its way, or waiting — for the desk's
                  ownership check, compliance's low-price review or its review of the declaration
                  — in one sentence, and the way to the offer.

   The delivery-start control stays under the form, unchanged (C2: the 20 §10 tripwire). The live
   total is the screen's one `density="full"` figure (components/market/sell-flow.tsx). */
import type { ReactNode } from 'react'

import { can } from '@/lib/auth/access'
import { bindingTextKey } from '@/lib/auth/personal-texts'
import { Checklist } from '@/components/app/checklist'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { Figure } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { DeliveryStartControl } from '@/components/market/listing-wizard'
import { DiscardDraft, SellForm, type SellFormProps } from '@/components/market/sell-flow'
import { sellBuyerSide, sellPaidLine } from '@/components/market/sell-price'
import { dec } from '@/domain/decimal'
import { sellTermsPending, type SellTerm } from '@/domain/register/terms'
import { AMBER_REVIEW_BUSINESS_HOURS, WEAK_COLLATERAL_RATIO, isWeakInstrument, standingChecks } from '@/lib/actions/market-seller/rules'
import { UNUSUAL_CHIPS, type UnusualChip } from '@/lib/actions/market-seller/schemas'
import { count, isIsoZ, pct } from '@/lib/fmt/fmt-v0'
import { fixed } from '@/lib/queries/market-seller/fixed'
import { obs, priceDecimals } from '@/lib/queries/market-seller/observations'
import { cheapestOfferNow } from '@/lib/queries/market-seller/sell'
import type { SellableCommitment } from '@/lib/queries/market-seller/sellable'
import type { TermsCheckView } from '@/lib/queries/register/terms-check'
import { routes, withQuery } from '@/lib/routes'
import { figureLabels, glosses } from '../../../_components/labels'
import { PickCommitment } from './pick'
import { Quantity, checklistRows, sellBanner, sellTranslators, signingAsLine, type SellContext } from './shared'

const CURRENT = routes.market.transferNew

type Book = 'try_domestic' | 'usd_cross_border'

const CHANNELS = ['direct_provider', 'provider_reseller', 'csp_partner', 'cloud_catalogue', 'other'] as const

export async function WhatPicker({ sellable, unsellable, chosen }: { sellable: SellableCommitment[]; unsellable: SellableCommitment[]; chosen?: string }) {
  const { t } = await sellTranslators()
  const fold =
    unsellable.length > 0 ? (
      <Fold name="unsellable" summary={unsellable.length === 1 ? t('sell.what.unsellableOne') : t('sell.what.unsellableMany', { count: count(unsellable.length) })}>
        <ul className="m-0 list-none space-y-2 p-0">
          {unsellable.map((u) => (
            <li key={u.commitmentId} data-unsellable data-code={u.refusal?.code} title={u.refusal?.code} className="text-footnote">
              <span className="font-medium">{u.label}</span>
              {u.refusal ? <span className="block text-muted-foreground">{t(`refusals.${u.refusal.code}`)}</span> : null}
            </li>
          ))}
        </ul>
      </Fold>
    ) : null
  if (sellable.length === 0) {
    return (
      <div className="flex flex-col gap-6" data-sell-none>
        <EmptyState sentence={t('sell.what.none')} action={{ label: t('sell.what.toCommitments'), href: routes.register.commitments }} />
        {fold}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-6">
      <PickCommitment options={sellable.map((s) => ({ id: s.commitmentId, label: s.label }))} chosen={chosen} label={t('sell.what.commitment')} placeholder={t('sell.what.pick')} submit={t('sell.what.continue')} />
      {fold}
    </div>
  )
}

/** Sell asks the two sell terms itself (the committed rate, the model lock) when the seat edits
 *  commitments: a checklist row the form's fields answer is not drawn — "terms not entered" only
 *  when every pending sell term has its field, "the rate is missing" when the rate field shows. */
function answeredByForm(row: { row: string; met: boolean; detail?: string }, fields: { rate: boolean; model: boolean; pending: readonly SellTerm[] }): boolean {
  if (row.met) return false
  if (row.row === 'verified' && row.detail === 'termsPending') {
    return fields.pending.every((term) => (term === 'committed_rate' ? fields.rate : fields.model))
  }
  if (row.row === 'committed_rate') return row.detail === undefined && fields.rate
  return false
}

export async function SellScreen({ ctx, book, termsCheck }: { ctx: SellContext; book: Book | null; termsCheck: TermsCheckView | undefined }) {
  const { t, root } = await sellTranslators()
  const g = await glosses()
  const fl = await figureLabels()
  const banner = await sellBanner()
  const p = ctx.preview
  const c = p.commitment
  if (!c) return null
  const draft = p.draft
  const facts = p.facts
  const unit = draft?.unit ?? p.rule?.unit ?? ''
  const tr = p.seller?.jurisdiction === 'TR'
  const structure: 'paidUpFront' | 'paidAnyway' = (draft?.economicStructure ?? p.structure) === 'prepaid' ? 'paidUpFront' : 'paidAnyway'
  const editsTerms = can(ctx.session, 'register.commitment.write')
  const rateField = !draft && p.rateEntry && editsTerms
  const modelField = !draft && p.modelEntry && editsTerms
  const formFields = { rate: rateField, model: modelField, pending: sellTermsPending(c.termsPending) }

  const summary = (
    <KeyValueList
      bordered={false}
      items={[
        {
          label: t('sell.what.commitment'),
          value: (
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span>{c.label}</span>
              {/* Walk Z8: "Change →" opens the picker (`?pick=1`), never the redirect back here. */}
              {draft ? null : <InlineLink href={withQuery(CURRENT, { pick: '1', commitment: c.id })} data-change-commitment>{t('sell.what.change')}</InlineLink>}
            </span>
          ),
        },
        { label: t('sell.what.paid'), value: await sellPaidLine(p, structure) },
        ...(draft && tr ? [{ label: t('sell.what.settle'), value: g.book(draft.book) }] : []),
      ]}
    />
  )
  const delivery = (
    <DeliveryStartControl
      listingId={draft?.id}
      labels={{ submit: t('wizard.delivery.submit'), submitting: t('wizard.submitting'), banner, question: t('wizard.delivery.question'), hint: t('wizard.delivery.hint'), tripwire: t('wizard.delivery.tripwire') }}
    />
  )

  const resume =
    !draft && p.resume ? (
      <p className="m-0 text-footnote" data-testid="resume-draft">
        {t.rich('sell.what.resume', { when: () => <Stamp iso={p.resume!.startedAt} mode="date" /> })}{' '}
        <InlineLink href={withQuery(CURRENT, { listing: p.resume.listingId })}>{t('sell.what.resumeLink')}</InlineLink>
      </p>
    ) : null

  // A new offer: every check the platform can answer before the form, unmet ones alone; with
  // every one met, one sentence and a closed fold above the form.
  let ready: ReactNode = null
  if (!draft) {
    const asked = [...standingChecks(ctx.standing), ...p.checks].filter((r) => !answeredByForm(r, formFields))
    const rows = await checklistRows(ctx, asked, termsCheck)
    const checklistLabels = { title: t('sell.checks.title'), ready: t('sell.checks.ready'), details: t('sell.checks.details'), passed: t('sell.checks.passed'), needed: t('sell.checks.needed') }
    ready = <Checklist rows={rows} labels={checklistLabels} />
    if (rows.some((r) => !r.met)) {
      return (
        <div className="flex w-full max-w-[28rem] flex-col gap-6">
          {summary}
          {resume}
          <Checklist rows={rows} labels={checklistLabels} />
        </div>
      )
    }
  }

  const currency: 'USD' | 'TRY' = draft ? (draft.settlementCurrency === 'TRY' ? 'TRY' : 'USD') : tr && (book ?? 'try_domestic') === 'try_domestic' ? 'TRY' : 'USD'
  const decimals = priceDecimals(unit)
  const perUnit = t('sell.perUnit', { unit })
  const posted = (draft?.priceMode ?? p.rule?.priceMode) === 'posted'
  const screened = draft && draft.screenBand !== null ? (p.checkedPrice ?? undefined) : undefined

  const corridor = (() => {
    if (!p.corridor) return null
    if (p.corridor.kind === 'reference_missing') {
      return (
        <p className="m-0 text-footnote" data-corridor-line="missing">
          {t('sell.checks.row.corridor.noReference')}
        </p>
      )
    }
    const { view, basis } = p.corridor
    const dated = isIsoZ(basis.observed_at) ? basis.observed_at : null
    const listCurrency = basis.list_rate_currency === 'TRY' ? 'TRY' : basis.list_rate_currency === 'USD' ? 'USD' : null
    return (
      <div className="flex flex-col gap-2" data-corridor-line={p.corridor.kind}>
        <p className="m-0 text-footnote">
          {t.rich('sell.price.corridor', {
            unit,
            floor: () => <Money v={fixed(view.floor, 10)} currency={currency} decimals={decimals} />,
            ceiling: () => <Money v={fixed(view.ceiling, 10)} currency={currency} decimals={decimals} />,
            date: () => (dated ? <Stamp iso={dated} mode="date" /> : '—'),
          })}
        </p>
        <Fold name="corridor" summary={t('sell.price.corridorFold')}>
          <KeyValueList
            bordered={false}
            items={[
              ...(listCurrency ? [{ label: t('corridor.listRate'), value: <><Money v={basis.list_rate} currency={listCurrency} decimals={decimals} /> <span className="text-muted-foreground">{perUnit}</span></> }] : []),
              { label: t('corridor.basisDate'), value: dated ? <Stamp iso={dated} mode="date" /> : '—' },
            ]}
          />
          {basis.derived ? <p className="m-0 mt-2 text-footnote text-muted-foreground">{t('sell.price.corridorDerived')}</p> : null}
        </Fold>
      </div>
    )
  })()

  const feeAt = p.corridor && p.corridor.kind !== 'reference_missing' && isIsoZ(p.corridor.basis.observed_at) ? p.corridor.basis.observed_at : ctx.now
  const notFinal = p.feeProvenance !== 'CORPUS'
  const feeNode = p.feePerUnit ? (
    <>
      <Figure
        o={{ ...obs(p.feePerUnit, { unit: currency, decimals, observedAt: feeAt, sourceKind: 'derived', quality: 'derived', method: '#corridor' }), founderInput: notFinal }}
        where="sell:fee"
        labels={fl}
        methodHref={ctx.methodHref}
      />
      <span className="text-muted-foreground"> {perUnit}</span>
    </>
  ) : (
    <Money v={null} currency={currency} decimals={decimals} />
  )
  // The live total's provenance: derived from the price, the units and the fee (not final while
  // the fee is a founder input). Its value is the client's, recomputed as the seller types.
  const totalObs = { ...obs(null, { unit: currency, decimals: 2, observedAt: feeAt, sourceKind: 'derived', quality: 'derived', method: '#corridor' }), founderInput: notFinal }

  const weak = isWeakInstrument(draft?.instrument ?? p.rule?.instrument ?? 'azure_ptu')
  const receipt: SellFormProps['receipt'] =
    weak && (!draft || (facts?.attestation !== 'ok' && p.receipts === 0))
      ? {
          summary: t('sell.price.receiptFold'),
          label: t('sell.price.receipt'),
          hint: t('sell.price.receiptHint'),
          note: t('sell.price.weakNote', { collateral: pct(dec(WEAK_COLLATERAL_RATIO).times(100), 0) }),
        }
      : undefined

  const asks = !draft || !p.declaration
  const amberOpen = Boolean(draft && draft.screenBand === 'amber' && !p.hold?.distressSignedAt)
  const signingAs = await signingAsLine(ctx.session, ctx.tenant)
  // Walk loop 2, Z5: with no committed rate yet the provider cannot count the units, so the
  // hint says the cap follows from the rate the form asks (the press saves it, then polls).
  const capHint =
    p.cap !== null ? (
      <>
        {t.rich('sell.what.unitsHint', { cap: () => <Quantity value={p.cap!} unit={unit} observedAt={p.capAt ?? ctx.now} where="sell:cap-hint" /> })}
        {p.rule?.minLot ? <> {t.rich('sell.what.minLot', { lot: () => <Quantity value={p.rule!.minLot!} unit={unit} observedAt={p.capAt ?? ctx.now} where="sell:lot" /> })}</> : null}
      </>
    ) : p.capAwaitsRate ? (
      t('sell.what.unitsAfterRate')
    ) : undefined
  const bookValue: Book = book ?? 'try_domestic'
  const instrument = draft?.instrument ?? p.rule?.instrument ?? null
  const cheapestValue = (p.buyer || p.byRate) && instrument ? await cheapestOfferNow({ tenantId: ctx.tenant.tenantId }, { instrument, settlementCurrency: currency }, ctx.now) : null
  const cheapest = cheapestValue ? { value: cheapestValue, observedAt: ctx.now, labels: fl, methodHref: ctx.methodHref } : null

  const form: SellFormProps = {
    // The language of the tick's words, for the signature's record (lib/actions/market-seller/wizard.ts `sellConsentOf`).
    hidden: { ...(draft ? { listingId: draft.id } : { commitmentId: c.id }), locale: ctx.locale },
    units: draft
      ? { editable: false, label: t('sell.what.units'), value: draft.units, node: <Quantity value={draft.units} unit={unit} observedAt={draft.intakeAt} where="sell:units" />, note: t('sell.what.fixed') }
      : { editable: true, label: t('sell.what.units'), hint: capHint },
    book:
      !draft && tr
        ? {
            name: 'book',
            legend: t('sell.what.settle'),
            value: bookValue,
            options: (['try_domestic', 'usd_cross_border'] as const).map((b) => ({ value: b, label: g.book(b) })),
            hrefs: {
              try_domestic: withQuery(CURRENT, { commitment: c.id, book: 'try_domestic' }),
              usd_cross_border: withQuery(CURRENT, { commitment: c.id, book: 'usd_cross_border' }),
            },
          }
        : undefined,
    rate: rateField ? { label: t('sell.rate.label', { unit }), hint: t('sell.rate.hint'), currency: c.currency === 'TRY' ? 'TRY' : 'USD', perUnit } : undefined,
    model: modelField ? { question: t('sell.model.question'), hint: t('sell.model.hint'), yes: t('wizard.yes'), no: t('wizard.no'), models: t('sell.model.models'), modelsHint: t('sell.model.modelsHint') } : undefined,
    price: {
      label: t(posted ? 'sell.price.ask' : 'sell.price.floor', { unit }),
      hint: screened !== undefined ? t('sell.price.fixedHint') : t(posted ? 'sell.price.askHint' : 'sell.price.floorHint'),
      fixed: screened,
    },
    corridor,
    money: {
      currency,
      decimals,
      fee: p.feePerUnit,
      feeNode,
      perUnit,
      labels: { ask: t('sell.price.lineAsk'), fee: t('sell.price.lineFee'), net: t('sell.price.lineNet'), total: t('sell.price.lineTotal') },
      total: { o: totalObs, labels: fl, methodHref: ctx.methodHref },
      // Walk Z9: what the buyer pays at the typed price, beside the list rate (lane C); walk
      // loop 2, S4: beside it, the cheapest offer on the Market now, as its buyer pays it.
      buyer: await sellBuyerSide(p, { currency, decimals, unit, cheapest }),
    },
    receipt,
    unusual: asks
      ? {
          question: t('sell.unusual.question'),
          yes: t('wizard.yes'),
          no: t('wizard.no'),
          chipsLegend: t('sell.unusual.chipsLegend'),
          chips: Object.fromEntries(UNUSUAL_CHIPS.map((k) => [k, t(`sell.unusual.chips.${k}`)])) as Record<UnusualChip, string>,
          note: t('sell.unusual.note'),
          noteHint: t('sell.unusual.noteHint'),
        }
      : undefined,
    channel:
      asks && !p.providerLinked
        ? { label: t('sell.unusual.channel'), placeholder: t('sell.unusual.channelPick'), options: CHANNELS.map((k) => ({ value: k, label: t(`wizard.declaration.channels.${k}`) })) }
        : undefined,
    statement: amberOpen
      ? {
          sentence: t('sell.statement.sentence', { hours: count(AMBER_REVIEW_BUSINESS_HOURS) }),
          due: p.hold?.dueAt ? t.rich('sell.hold.due', { when: () => <Stamp iso={p.hold!.dueAt!} /> }) : undefined,
          text: t('wizard.screen.distressConfirm'),
        }
      : undefined,
    consequence: screened === undefined ? t('sell.price.consequence') : '',
    // The Sell tick a personal account signs is its own text (`confirmPersonal`; Round 4 · Part 2, Q1).
    act: { signingAs, confirm: root(bindingTextKey('market-seller.sell.act.confirm', ctx.tenant)), tickFirst: root('common.sign.tickFirst'), submit: t('sell.act.submit'), submitting: t('sell.act.submitting') },
    banner,
  }

  return (
    <div className="flex w-full max-w-[28rem] flex-col gap-6" data-sell-screen>
      {summary}
      {resume}
      {ready}
      {draft && p.declaration?.manualReview ? (
        <p className="m-0 text-footnote text-muted-foreground" data-testid="manual-review">
          {t('sell.terms.manualReview')}
        </p>
      ) : null}
      <SellForm {...form} />
      {/* A draft holds its units until it leaves (SEC2-038): the way out. */}
      {draft ? (
        <DiscardDraft
          listingId={draft.id}
          labels={{ discard: t('sell.discardDraft'), consequence: t('sell.discardConsequence'), keep: t('sell.keepDraft'), discarding: t('wizard.submitting'), banner }}
        />
      ) : null}
      {delivery}
    </div>
  )
}

/** Where an offer stands once the form is done with it: one sentence and the way to it. */
export async function OfferStatus({ ctx }: { ctx: SellContext }) {
  const { t } = await sellTranslators()
  const p = ctx.preview
  const l = p.draft
  if (!l) return null
  const amberWaiting = l.screenBand === 'amber' && p.hold?.outcome !== 'approved'
  const key =
    l.state === 'listed'
      ? 'onOffer'
      : l.state === 'intake'
        ? 'desk'
        : amberWaiting
          ? 'lowPrice'
          : p.sourceReviewOpen
            ? 'source'
            : 'onTheWay'
  return (
    <div className="flex flex-col gap-3" data-testid="offer-status" data-state={l.state} data-waits={key}>
      <p className="m-0 text-body">{t(`sell.status.${key}`)}</p>
      {key === 'lowPrice' && p.hold?.dueAt ? <p className="m-0 text-footnote text-muted-foreground">{t.rich('sell.hold.due', { when: () => <Stamp iso={p.hold!.dueAt!} /> })}</p> : null}
      <p className="m-0">
        <InlineLink href={routes.market.sheet('transfer', l.id)} data-testid="open-listing">
          {t('sell.openOffer')}
        </InlineLink>
      </p>
    </div>
  )
}
