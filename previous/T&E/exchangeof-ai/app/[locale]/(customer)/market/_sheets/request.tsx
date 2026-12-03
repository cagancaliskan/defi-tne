/* <RequestSheet> — one request for prices, opened over the Market (`?sheet=request&id=`), as a
   record (W2-L5; BUILD-SPEC §3.5 "Request sheet"; DESIGN-DIRECTION T3, §0.4).

   It keeps the one load-bearing line of the page it absorbed: the TENANT GUARD. The buyer's
   reads are staff-shaped and unfiltered, so without the guard any customer who pastes a
   stranger's id reads the stranger's request and, after the deadline, every seller's revealed
   price. The guard lives in the query (`requestSheet`, lib/queries/market/request.ts) — this
   file cannot skip it, because the only data it ever receives has already passed it. Since F1
   one person may hold both seats; the query decides the reading (its own request → the
   buyer's; else → the seller's, under the seller's own session).

   THE RECORD, TOP TO BOTTOM:
     · the title names it — "{instrument} · asking for prices" for the buyer, "{instrument} · a
       buyer asks for a price" for a seller — and the line under it holds its one state chip
       (Round 4 · polish §1.9: the RouteSheet `status` slot; a title carries no chip);
     · ONE number: the units asked for, quiet (its provenance in its popover);
     · one sentence naming who acts next, with the deadline when it has one;
     · the one action, directly under it: for a seller the price form, in place, its one button
       ("Send a price" / "Change your price") in the sheet's footer since Round 4 (§1.9: the act
       is docked, `footerSlot`; the button names its form with `form=`); for the buyer the
       sealed prices, with Accept and Decline per price once they are revealed;
     · closed folds: Details (the terms, and for a seller its own price), More (Cancel request).

   Unknown, malformed, foreign or not-yours ids all render the same one sentence. A seat that
   holds neither verb is told who opens requests — people who can buy, never a role word
   (`market-buyer.request.onlyBuyers`) — and nothing is read for it. */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense, type ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { CancelRequest } from '@/components/market/cancel-request'
import { QuoteForm } from '@/components/market/quote-form'
import { SealedQuotes } from '@/components/market/sealed-quotes'
import { can } from '@/lib/auth/access'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import type { Currency } from '@/lib/fmt/fmt-v0'
import { requestSheet, type RequestSheetData } from '@/lib/queries/market/request'
import { obs, priceDecimals, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { routes } from '@/lib/routes'
import { dataClassLabel, instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { bannerLabels, figureLabels, glosses, rfqTone, tableLabels } from '../_components/labels'

type SheetProps = { id: string; closeHref: string; locale: string; session: AppSession; tenant: TenantContext }

/** One read per request: the title and the body share it. */
const readOnce = cache((tenant: TenantContext, session: AppSession, id: string) => requestSheet(tenant, (p) => can(session, p), id))

export async function RequestSheet({ id, closeHref, locale, session, tenant }: SheetProps) {
  const m = await getTranslations('market-common')
  const c = await getTranslations('common')
  return (
    <RouteSheet
      kind="request"
      id={id}
      closeHref={closeHref}
      /* The record's name is read before the sheet opens (one cached read, shared with the
         body): a sheet is named by what it holds, and a title has no ghost frame to stand in. */
      title={<RequestTitle id={id} session={session} tenant={tenant} />}
      status={<RequestStatus id={id} session={session} tenant={tenant} />}
      description={m('sheet.request.description')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      footerSlot
    >
      <Suspense key={`request:${id}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <RequestBody id={id} closeHref={closeHref} locale={locale} session={session} tenant={tenant} />
      </Suspense>
    </RouteSheet>
  )
}

/** The sheet's NAME, and nothing else (Round 4 · polish §1.9): the state chip is the status line's. */
async function RequestTitle({ id, session, tenant }: { id: string; session: AppSession; tenant: TenantContext }) {
  const [m, b, root] = await Promise.all([getTranslations('market-common'), getTranslations('market-buyer'), getTranslations()])
  const data = await readOnce(tenant, session, id)
  if (!data || data.seat === 'none') return <>{m('sheet.request.title')}</>
  const r = data.rfq
  return <>{b(data.seat === 'buyer' ? 'request.title.mine' : 'request.title.theirs', { instrument: instrumentLabel(root, r.instrument) })}</>
}

/** The line under the name: the request's one state chip (Round 4 · polish §1.9, RouteSheet
 *  `status`). Nothing for a seat that is told who can act instead, or an unknown id. */
async function RequestStatus({ id, session, tenant }: { id: string; session: AppSession; tenant: TenantContext }) {
  const g = await glosses()
  const data = await readOnce(tenant, session, id)
  if (!data || data.seat === 'none') return null
  const r = data.rfq
  return <StateChip code={r.state} gloss={g.rfq(r.state)} tone={rfqTone(r.state)} />
}

/** A template with `{when}`: word order differs by language, so the template decides where the
 *  rendered <Relative> sits. */
function around(template: string, when: ReactNode): ReactNode {
  const [before, after = ''] = template.split('{when}')
  return (
    <>
      {before}
      {when}
      {after}
    </>
  )
}

async function RequestBody({ id, locale, session, tenant }: SheetProps) {
  const methodHref = `/${locale}${routes.method}`
  const [m, b, x, fl, root] = await Promise.all([getTranslations('market-common'), getTranslations('market-buyer'), getTranslations('transfers'), figureLabels(), getTranslations()])

  const data = await readOnce(tenant, session, id)
  if (!data) return <EmptyState sentence={m('sheet.request.notFound')} />
  // A seat that neither raises nor answers requests is told who can, whatever the id — never
  // that the request does not exist (Wave 0 T6). Nothing was read for it.
  if (data.seat === 'none') return <EmptyState sentence={b('request.onlyBuyers', { org: session.organizationName ?? '' })} />

  const now = clock().iso()
  const r = data.rfq
  const units = obs(r.units, { unit: quantityUnit(r.unit), decimals: quantityDecimals(r.unit), observedAt: r.openedAt || now, sourceKind: 'derived', quality: 'measured', method: '#market' })
  const open = r.state === 'open'
  const beforeDeadline = r.deadlineAt !== '' && now < r.deadlineAt
  // A record carries its dates as dates ("14 Sep 2026, 09:00"), never as "in 2 days" inside a
  // sentence that says "until".
  const deadline = <Stamp iso={r.deadlineAt} />

  const terms: KeyValueItem[] = [
    { label: b('rfq.deadline'), value: r.deadlineAt ? <Stamp iso={r.deadlineAt} /> : '—' },
    { label: b('rfq.transferBy'), value: r.transferBy ? <Stamp iso={r.transferBy} mode="dateOnly" /> : '—' },
    ...(r.region ? [{ label: b('rfqNew.region'), value: regionLabel(root, r.region) }] : []),
    ...(r.dataClass ? [{ label: b('rfqNew.dataClass'), value: dataClassLabel(root, r.dataClass) }] : []),
    { label: b('rfq.opened'), value: r.openedAt ? <Stamp iso={r.openedAt} /> : '—' },
    ...(r.closedAt ? [{ label: m('sheet.request.closedAt'), value: <Stamp iso={r.closedAt} /> }] : []),
  ]

  let next: ReactNode
  let action: ReactNode = null
  let more: ReactNode = null
  if (data.seat === 'buyer') {
    const quotes = data.quotes
    next = !open ? b('request.next.closed') : quotes.sealed ? around(b.raw('request.next.sealed') as string, deadline) : b('request.next.decide')
    action = <BuyerQuotes data={data} />
    if (open && can(session, 'rfq.cancel')) more = <Cancel rfqId={r.id} />
  } else {
    const q = data.rfq.quote
    const mayQuote = open && beforeDeadline && can(session, 'quote.submit')
    next = !open ? b('request.next.closed') : !beforeDeadline ? b('request.next.passed') : around(b.raw(q ? 'request.next.change' : 'request.next.send') as string, deadline)
    if (q) {
      terms.push({
        label: b('request.yourPrice'),
        value: (
          <span className="flex flex-wrap items-center gap-x-2" data-testid="own-quote">
            <Money v={q.price} currency={q.currency as Currency} decimals={priceDecimals(r.unit)} />
            <span className="text-muted-foreground">{m(`quoteState.${q.state}`)}</span>
          </span>
        ),
      })
    }
    if (mayQuote && data.rfq.slice) action = await SellerQuote(data)
    // Nothing to price from: no listed offer of this seller's on the instrument.
    else if (mayQuote) next = (await getTranslations('market-seller'))('quotes.noSlice')
  }

  return (
    <div className="flex flex-col gap-5" data-request-sheet data-template="record" data-seat={data.seat} data-state={r.state}>
      <div data-sheet-number="">
        <div className="text-display font-semibold">
          <Figure o={units} where="market:sheet:request:units" labels={fl} methodHref={methodHref} />
        </div>
        <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{r.unit !== 'USD' ? `${m('sheet.request.units')} · ${r.unit}` : m('sheet.request.units')}</p>
      </div>

      <div className="flex flex-col gap-3" data-sheet-actions>
        {action === null ? <p className="m-0 text-body" data-sheet-nothing="">{x('sheet.nothing')}</p> : null}
        <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
          {next}
        </p>
        {action}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="details" summary={b('request.fold.details')}>
          <div className="flex flex-col gap-2">
            <KeyValueList bordered={false} items={terms} />
            {data.seat === 'seller' ? <p className="m-0 text-footnote text-muted-foreground">{b('request.otherPrices')}</p> : null}
          </div>
        </Fold>
        {more ? (
          <Fold name="more" summary={b('request.fold.more')}>
            {more}
          </Fold>
        ) : null}
      </div>
    </div>
  )
}

/* ── the buyer: its own request's prices ──────────────────────────────────────────────── */

async function BuyerQuotes({ data }: { data: Extract<RequestSheetData, { seat: 'buyer' }> }) {
  const [b, c, m] = await Promise.all([getTranslations('market-buyer'), getTranslations('common'), getTranslations('market-common')])
  const refusal = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }
  return (
    <SealedQuotes
      view={data.quotes}
      tableLabels={await tableLabels()}
      observedAt={clock().iso()}
      labels={{
        sealed: b('rfq.sealed'), sealedNote: b('rfq.sealedNote'), price: b('rfq.price'), units: b('rfq.units'), seller: b('rfq.seller'),
        validUntil: b('rfq.validUntil'), state: b('rfq.quoteState'), accept: c('work.action.acceptPrice'), accepting: b('rfq.accepting'),
        decline: b('rfq.decline'), declining: b('rfq.declining'), accepted: b('rfq.accepted'), declined: b('rfq.declined'),
        declineConfirmTitle: b('rfq.declineConfirmTitle'), declineConfirmConsequence: b('rfq.declineConfirmConsequence'), declineKeep: b('rfq.declineKeep'),
        refusal,
        refusalRule: {
          quote_not_revealed: b('refusals.quote_not_revealed'), quote_expired: b('refusals.quote_expired'),
          rfq_not_open: b('refusals.rfq_not_open'), permission_denied: b('refusals.permission_denied'),
          quote_not_acceptable: b('refusals.quote_not_acceptable'), book_mismatch: b('refusals.book_mismatch'),
          party_suspended: b('refusals.party_suspended'), quote_price_red: b('refusals.quote_price_red'),
          below_min_lot: b('refusals.below_min_lot'),
          mfa_required: b('refusals.mfa_required'), trading_prohibition_stale: b('refusals.trading_prohibition_stale'),
        },
        fallback: b('fallback'),
        empty: b('rfq.quotesEmpty'),
        quoteState: {
          sealed: m('quoteState.sealed'), revealed: m('quoteState.revealed'), accepted: m('quoteState.accepted'),
          declined: m('quoteState.declined'), expired: m('quoteState.expired'),
        },
      }}
    />
  )
}

async function Cancel({ rfqId }: { rfqId: string }) {
  const [b, c] = await Promise.all([getTranslations('market-buyer'), getTranslations('common')])
  return (
    <CancelRequest
      rfqId={rfqId}
      labels={{
        cancel: b('rfq.cancel'), cancelling: b('rfq.cancelling'), cancelled: b('rfq.cancelled'),
        confirmTitle: b('rfq.cancelConfirmTitle'), confirmConsequence: b('rfq.cancelConfirmConsequence'), keep: b('rfq.cancelKeep'),
        fallback: b('fallback'), refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
        refusalRule: { rfq_not_open: b('refusals.rfq_not_open'), permission_denied: b('refusals.permission_denied'), impersonation_refused: b('refusals.impersonation_refused') },
      }}
    />
  )
}

/* ── the seller: its price, in place ──────────────────────────────────────────────────── */

async function SellerQuote(data: Extract<RequestSheetData, { seat: 'seller' }>): Promise<ReactNode> {
  const [s, b] = await Promise.all([getTranslations('market-seller'), getTranslations('market-buyer')])
  const rq = data.rfq
  const q = rq.quote
  const currency = rq.slice?.settlementCurrency ?? 'USD'
  return (
    <QuoteForm
      rfqId={rq.id}
      defaults={{ price: q?.price, units: q?.units ?? rq.units }}
      labels={{
        submit: b(q ? 'request.change' : 'request.send'),
        submitting: s('wizard.submitting'),
        banner: await bannerLabels(),
        price: s('quotes.price', { currency }),
        priceHint: s('quotes.priceHint'),
        units: s('quotes.quoteUnits'),
        unitsHint: s('quotes.quoteUnitsHint'),
        confirm: s('quotes.confirm'),
      }}
    />
  )
}
