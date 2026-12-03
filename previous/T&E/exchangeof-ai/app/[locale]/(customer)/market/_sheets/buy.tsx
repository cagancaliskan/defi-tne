/* <BuySheet> — `?sheet=buy&id=<listing>`: the ONE "Before you buy" sheet (Round 3 · Stage 5, lane B;
   founder 9 Oct 2026; before it W2-L5, BUILD-SPEC §3.5, DESIGN-DIRECTION T4, AM-W2-9, AM-W2-12).

   A FLOW sheet: it never leaves the Market, nothing in it is a separate page, and its one button
   stays visible in the sheet's footer while the reader reads (AM-W2-9). Top to bottom:
     1. the offer's facts, in words — the capacity, the seller's line only when its ownership
        check is weak (a chip; walk loop 3), the units on offer and the term left, the price, the total per
        unit and the allowed price range, one line each — or, while the server withholds the total
        from a reader without the confidentiality agreement, the sentence that says the agreement
        below shows it;
        (a personal account reads the PERSONAL versions of the pledge and the agreement —
        `bindingTextKey`, lib/auth/personal-texts.ts — never a company text under `v1-personal`);
     2. a closed fold "How the price is made": provider billing and the buyer fee, ONLY when the
        server sent them (after the agreement): before it, the DOM holds no billing value at all;
     3. ONLY the steps still missing (lib/queries/market-buyer/eligibility.ts `buySheetSteps`), as
        short sections: the payment method — Round 4 · Part 3 (lane L3b): a hop to the PROCESSOR's
        own page and back to this sheet (`/go/payment-method?id=<offer>`, a plain anchor), never
        typed digits; the own-use pledge
        and the confidentiality agreement (the latter only for an offer that bills the buyer), each
        a tick with its text in a fold;
     4. Units, "The provider must approve this transfer. You pay when it does.", and in the footer
        "Total for {units} {unit}" beside ONE button (components/market/buy-sheet-form.tsx
        `BuySheetForm` → `buyAction`). One press takes every missing step and buys (walk loop 2,
        E5), so the button says what it does: "Agree and buy" while a pledge or the agreement is
        still in the sheet, "Buy" otherwise (`buyButtonOf`). While the agreement withholds the total
        per unit, the sheet says its bound in words — never above the provider's list rate (the
        corridor's ceiling is list − billing − fee). On `ok` the sheet becomes the new transfer's
        sheet at Buyer found (the existing navigation); a refusal is said in place with every typed
        value kept, and the sheet re-reads with fewer sections when an earlier step went through.

   ONE SENTENCE AND NOTHING TO PRESS FOR (in this order, each before anything is read that it
   does not need): a personal account while its texts are pending (`market-common.
   personalPending`, R32); a seat that cannot buy (`quote.accept`) — the people who can, named; a
   malformed, unknown, foreign or unlisted id (`buy.notOffered`); a desk-brokered offer
   (`buy.notPosted`); the reader's own company's offer (`buy.own`). Below Buy verification or
   without a provider account the sheet says who acts and links to the fix (./buyer-steps.tsx,
   shared with the Ask sheet, unchanged). A buyer whose smallest possible slice of this offer
   would carry her share of the instrument's quarter over the cap (08 §2.1, `buyer_concentration`
   — already at it, or an indivisible lot that crosses it) meets the rule here, before any press:
   one sentence with the first day of the next quarter, and no Buy (walk loop 3,
   lib/queries/market-buyer/eligibility.ts `buyLimitsFor` — the match's own read and arithmetic).
   Before the confidentiality agreement the footer says the bound as a number: "You pay at most
   {total} ({units} × the {rate} list rate)." — the list rate the corridor was computed on. A missing step whose verb the seat does not hold names
   the people who can buy instead of drawing a form that would be refused.

   Hand-written: every catalog checkout searched (W2-L5: #25002, #29925, #28550, #28546, #761,
   #3734, #8864, #29865, #7974, #29356, #7477, #9038, #8339, #7913; Stage 5: #7053, #36084, #109,
   #25010, #26142 — components/market/buy-sheet-form.tsx says what was taken from them) is a
   progress-line stepper or prints money as a string or integer cents (BUILD-SPEC §3.5). */
import { getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { dec } from '@/domain/decimal'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { signingAsLine } from '@/components/app/legal-act'
import { BuySheetForm, type BuySheetSection } from '@/components/market/buy-sheet-form'
import { can } from '@/lib/auth/access'
import { bindingTextKey, personalTextsSignable } from '@/lib/auth/personal-texts'
import { clock } from '@/lib/clock'
import { count, type Currency } from '@/lib/fmt/fmt-v0'
import { STEP_VERB, buyGates, buyOffer } from '@/lib/queries/market/buy'
import { buyButtonOf, buyLimitsFor, buySheetSteps } from '@/lib/queries/market-buyer/eligibility'
import { priceDecimals, priceUnit, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { accountKindOf } from '@/lib/ui/audience'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { goDoorHref } from '@/components/market/vendor-door'
import { BuyerSteps, whoBuys } from './buyer-steps'
import type { MarketSheetProps } from './types'

export async function BuySheet(p: MarketSheetProps) {
  const b = await getTranslations('market-buyer')
  const c = await getTranslations('common')
  return (
    <RouteSheet kind="buy" id={p.id ?? ''} closeHref={p.closeHref} title={b('buy.title')} description={b('buy.description')} descriptionHidden closeLabel={c('sheet.close')} footerSlot>
      <Suspense key={`buy:${p.id ?? ''}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <BuyBody {...p} />
      </Suspense>
    </RouteSheet>
  )
}

/** One sentence in the sheet, and nothing to press. Standing alone it is still the Buy flow sheet,
 *  so it carries the flow's marker (e2e/budgets.ts S07 measures the not-offered sentence as T4);
 *  `inFlow` for the one sentence drawn inside the flow's own marked body. */
function Sentence({ text, inFlow = false, ...data }: { text: string; inFlow?: boolean } & { [k: `data-${string}`]: string }) {
  return (
    <p className="m-0 max-w-[60ch] text-body" data-template={inFlow ? undefined : 'flow'} {...data}>
      {text}
    </p>
  )
}

async function BuyBody({ id, session, tenant, locale, closeHref }: MarketSheetProps) {
  const b = await getTranslations('market-buyer')
  const m = await getTranslations('market-common')
  const c = await getTranslations('common')
  const root = await getTranslations()
  const may = (perm: Parameters<typeof can>[1]) => can(session, perm)

  // R32: a personal account signs nothing while its texts are pending — so it buys nothing.
  if (!personalTextsSignable(tenant)) return <Sentence text={m('personalPending')} data-personal-pending="" />
  // A seat that cannot buy is told who can — before the id is looked at.
  if (!may('quote.accept')) return <Sentence text={await whoBuys(tenant, session, locale)} data-buy-who="" />

  const offer = await buyOffer(tenant, id, clock().iso())
  if (offer.kind === 'none') return <Sentence text={b('buy.notOffered')} data-buy-refused="not_offered" />
  if (offer.kind === 'desk') return <Sentence text={b('buy.notPosted')} data-buy-refused="desk" />
  if (offer.kind === 'own') return <Sentence text={b('buy.own')} data-buy-refused="own" />

  // Blockers (Buy verification, the buyer's own provider account) stay blockers with their own
  // fix links; nothing in this sheet clears them.
  const gate = buyGates(offer.eligibility, may, { totalRedacted: offer.kind === 'offer' ? offer.row.ndaRedacted : false })
  if (offer.kind === 'closed' || gate.kind === 'blocked') {
    return <BuyerSteps gate={gate.kind === 'blocked' ? gate : { kind: 'blocked', reason: 'kyb_tier' }} step={null} flow="buy" eligibility={offer.eligibility} session={session} tenant={tenant} locale={locale} />
  }

  const row = offer.row
  // A total the agreement does not withhold and the server still could not take (no FX row for the
  // conversion, SEC2-011): nothing is offered that cannot be priced.
  if (row.ask === null || (!row.ndaRedacted && row.effectiveAllInPerUnit === null)) return <Sentence text={b('buy.notOffered')} data-buy-refused="no_total" />

  // Walk loop 3: the quarter-concentration rule is asked BEFORE the press, with the match's own
  // read and arithmetic. Refused even for the smallest slice, it is a blocker like the two above —
  // one sentence with the day the quarter turns, and no button that can only refuse.
  /* Round 4 (11 Oct 2026): standing alone, the blocker is still the Buy flow sheet, so it carries
     the flow's marker like every other one-sentence answer here (`Sentence`) — and the offer's id
     (`data-buy-blocked-offer`), so a journey that expected the form finds WHY it is not there.
     Not `data-buy`: that names the form root, and a journey waiting for it must keep failing on a
     blocked buyer rather than pass on a sheet with no Buy. */
  const limits = await buyLimitsFor(tenant, row, clock().today())
  if (limits.concentrated) {
    return (
      <div data-buy-blocked="buyer_concentration" data-buy-blocked-offer={row.id} data-template="flow" className="flex flex-col gap-2">
        <p className="m-0 max-w-[60ch] text-body">{dated(b.raw('buy.blocked.buyer_concentration') as string, limits.buyAgainOn)}</p>
      </div>
    )
  }

  // What this submit still has to do, in its order; the agreement only when the offer bills the buyer.
  const missing = buySheetSteps(offer.eligibility, { needsNda: row.billsBuyer })
  const settle: Currency = row.settlementCurrency === 'TRY' ? 'TRY' : 'USD'
  const askCurrency: Currency = (row.askCurrency ?? row.settlementCurrency) === 'TRY' ? 'TRY' : 'USD'
  const pd = priceDecimals(row.unit)
  const perUnit = (v: string | null, cur: Currency) => <Rate v={v} unit={priceUnit(row.unit, cur)} decimals={pd} />

  const facts: KeyValueItem[] = [
    { label: b('buy.capacity'), value: [instrumentLabel(root, row.instrument), row.region ? regionLabel(root, row.region) : null].filter(Boolean).join(' · ') },
    // The seller's line only when its ownership check is weak (walk loop 3: "Seller · Seller" —
    // the T2 tier's name is "Seller", which told the buyer nothing). Every other seller on the
    // board has passed the check, which the board already says.
    ...(row.attestationStrength === 'weak' ? [{ label: b('buy.seller'), value: <StateChip code="weak" gloss={b('buy.weak')} /> }] : []),
    {
      label: b('buy.onOffer'),
      value: (
        <span>
          <Rate v={row.unitsAvailable} unit={quantityUnit(row.unit)} decimals={quantityDecimals(row.unit)} />
          {row.unit !== 'USD' ? ` ${row.unit}` : null}
          {row.remainingTermDays !== null ? <span className="text-muted-foreground"> · {b('buy.termLeft', { days: count(row.remainingTermDays) })}</span> : null}
        </span>
      ),
    },
    { label: b('buy.price'), value: perUnit(row.ask, askCurrency) },
    {
      label: b('buy.total'),
      value: row.ndaRedacted ? (
        <span className="text-muted-foreground" data-nda-redacted="">
          {b('buy.ndaGate')}
        </span>
      ) : (
        perUnit(row.effectiveAllInPerUnit, settle)
      ),
    },
    ...(row.corridorFloor !== null && row.corridorCeiling !== null ? [{ label: b('buy.range'), value: range(b.raw('buy.rangeValue') as string, row.corridorFloor, row.corridorCeiling, settle, pd) }] : []),
  ]

  /* The fold: only what the server sent. A redacted row's billing and fee left the database as
     null (lib/queries/market-buyer/browse.ts), so before the agreement the fold is not drawn. */
  const details: KeyValueItem[] = [
    ...(row.providerBillingToBuyer !== null ? [{ label: b('buy.providerBilling'), value: perUnit(row.providerBillingToBuyer, settle) }] : []),
    ...(row.buyerFeePerUnit !== null ? [{ label: b('buy.buyerFee'), value: perUnit(row.buyerFeePerUnit, settle) }] : []),
  ]

  // A step is a permission (STEP_VERB): a seat without one of the missing steps' verbs is told who
  // can buy, and meets no form it would be refused on the other side of the click.
  const verbOf = { payment_method: STEP_VERB.pay, pledge: STEP_VERB.pledge, nda: STEP_VERB.nda } as const
  const mayAct = missing.every((s) => may(verbOf[s]))
  const current = missing[0] === 'payment_method' ? 'pay' : (missing[0] ?? 'confirm')

  let act: ReactNode
  if (!mayAct) {
    act = <Sentence text={await whoBuys(tenant, session, locale)} inFlow data-buy-who="" />
  } else {
    const signer = { accountKind: accountKindOf(tenant) }
    const personal = signer.accountKind === 'personal'
    const company = session.organizationName ?? ''
    const signingAs = missing.some((s) => s !== 'payment_method') ? await signingAsLine(session, tenant) : ''
    const pm = offer.eligibility.paymentMethod
    const sections: BuySheetSection[] = missing.map((s): BuySheetSection => {
      if (s === 'payment_method') {
        const declined = pm !== null && pm.verifiedAt === null && pm.last4 !== null
        return {
          kind: 'payment_method',
          title: b('buy.step.pay.title'),
          why: declined
            ? method(b.raw('buy.sheet.pay.unverified') as string, `${pm.brand ?? ''} …${pm.last4}`.trim())
            : // SEAMS item 5: a verified method held by the other processor does not pay for this offer.
              offer.eligibility.paymentMethodElsewhere
              ? b('refusals.payment_method_processor_mismatch')
              : b('buy.sheet.pay.why'),
          // The processor's page, for this offer's route, and back to this sheet (lib/payments/doors.ts).
          door: { href: goDoorHref(locale, 'payment-method', row.id), label: b('paymentMethod.addTitle'), hop: b('paymentMethod.hop') },
        }
      }
      if (s === 'pledge') {
        return {
          kind: 'pledge',
          title: b('buy.sheet.pledge.title'),
          tick: personal ? b('buy.sheet.pledge.tickSelf') : b('buy.sheet.pledge.tick', { company }),
          body: root(bindingTextKey('onboarding.acknowledgements.kinds.mirror_intermediation_ban.body', signer)),
          signingAs,
        }
      }
      return {
        kind: 'nda',
        title: b('nda.title'),
        tick: personal ? b('buy.sheet.nda.tickSelf') : b('buy.sheet.nda.tick', { company }),
        body: root(bindingTextKey('market-buyer.nda.body', signer)),
        signingAs,
      }
    })
    act = (
      <BuySheetForm
        listingId={row.id}
        // SEC-026: the ask this sheet shows, byte for byte as the server read it.
        expectedAsk={row.ask}
        // The units as a person types them: `200`, never the column's `200.000000` (walk loop 3).
        maxUnits={dec(row.unitsAvailable).toString()}
        divisible={row.divisible}
        sections={sections}
        sheetBase={closeHref}
        locale={locale}
        lead={
          <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground" data-consequence="">
            {b('buy.confirm.consequence')}
          </p>
        }
        sheetTotal={{
          perUnit: row.ndaRedacted ? null : row.effectiveAllInPerUnit,
          pending: b('buy.sheet.totalPending'),
          currency: settle,
          template: b.raw('buy.confirm.totalFor') as string,
          unitsUnit: quantityUnit(row.unit),
          unitsDecimals: quantityDecimals(row.unit),
          unitWord: row.unit === 'USD' ? '' : row.unit,
          // Before the agreement the total per unit is withheld, never its bound: the list rate
          // the corridor was computed on (public) times the units, said beside the one button.
          ceiling: row.ndaRedacted && limits.listRate !== null ? { listRate: limits.listRate, template: b.raw('buy.sheet.atMost') as string, rateDecimals: pd } : undefined,
        }}
        labels={{
          readText: b('buy.sheet.readText'),
          tickFirst: c('sign.tickFirst'),
          units: b('buy.confirm.units'),
          unitsHint: b('buy.confirm.unitsHint'),
          unitsWhole: b('buy.confirm.unitsWhole'),
          invalidUnits: b('buy.confirm.invalidUnits'),
          // The button says what the press does: it signs what is still in the sheet, then buys.
          submit: buyButtonOf(missing) === 'agree_and_buy' ? b('buy.confirm.submitAgree') : b('buy.confirm.submit'),
          submitting: b('buy.confirm.submitting'),
          done: b('buy.confirm.done'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
          refusalRule: buyerRefusals(b),
          fallback: b('fallback'),
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-5" data-template="flow" data-buy={row.id} data-buy-current={current}>
      <KeyValueList bordered={false} items={facts} />
      {details.length > 0 ? (
        <Fold name="price" summary={b('buy.priceDetails')} className="border-t pt-3">
          <KeyValueList bordered={false} items={details} />
        </Fold>
      ) : null}
      {act}
    </div>
  )
}

/** "{method} could not be verified…" with the method as an identifier, not a number (its digits
 *  are the card's last four, allowed as such). */
function method(template: string, name: string): ReactNode {
  const [a, z = ''] = template.split('{method}')
  return (
    <>
      {a}
      <span data-allow-digits="">{name}</span>
      {z}
    </>
  )
}

/** "…The limit starts again on {date}." with the date as the house <Stamp>. */
function dated(template: string, isoDate: string): ReactNode {
  const [a, z = ''] = template.split('{date}')
  return (
    <>
      {a}
      <Stamp iso={isoDate} mode="dateOnly" />
      {z}
    </>
  )
}

/** "{floor} to {ceiling}" with both ends as <Money> — the words around them from the locale. */
function range(template: string, floor: string, ceiling: string, currency: Currency, decimals: number): ReactNode {
  const [a, rest = ''] = template.split('{floor}')
  const [between, z = ''] = rest.split('{ceiling}')
  return (
    <span>
      {a}
      <Money v={floor} currency={currency} decimals={decimals} />
      {between}
      <Money v={ceiling} currency={currency} decimals={decimals} />
      {z}
    </span>
  )
}

/** The refusals a lift can meet, worded (market-buyer refusals.*). */
function buyerRefusals(b: Awaited<ReturnType<typeof getTranslations>>): Record<string, string> {
  const codes = [
    'tier_required',
    'provider_account_unverified',
    'payment_method_missing',
    'payment_method_unverified',
    'mirror_acknowledgement_missing',
    'nda_not_accepted',
    'instrument_not_posted',
    'permission_denied',
    'impersonation_refused',
    'no_active_organisation',
    'ask_changed',
    'book_mismatch',
    'party_suspended',
    'below_min_lot',
    'quote_price_red',
    'mfa_required',
    'trading_prohibition_stale',
    'personal_texts_pending',
    // The core's own refusals, which `toBuyerState` passes through under their code.
    'buyer_concentration',
    'attestation_failed',
    'price_outside_corridor',
    'listing_not_listed',
  ] as const
  return Object.fromEntries(codes.map((code) => [code, b(`refusals.${code}`)]))
}
