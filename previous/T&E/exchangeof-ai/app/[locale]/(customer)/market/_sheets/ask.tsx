/* <AskSheet> — `?i=<instrument>&sheet=ask` (W2-L5; BUILD-SPEC §3.5 "Ask for prices";
   DECISIONS-SPEC §3.3 L5; DESIGN-DIRECTION T4, AM-W2-9).

   The Buy sheet's shell and step component, for asking sellers for sealed prices: the steps
   pay → pledge (never the NDA — a request shows no seller's billing), then one sentence on how
   a request works and the request form, whose one button sits in the sheet's footer. On `ok`
   the sheet replaces itself with the new request's sheet.

   One sentence and nothing to press for: a personal account while its texts are pending
   (R32); a seat that cannot open requests (`rfq.create`) — the people who can buy, named; an
   instrument that is not priced by request — desk-brokered says who brings offers, anything
   else says no capacity is priced by request here. */
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'

import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { RfqForm } from '@/components/market/rfq-form'
import { fact } from '@/content/facts'
import { can } from '@/lib/auth/access'
import { personalTextsSignable } from '@/lib/auth/personal-texts'
import { count } from '@/lib/fmt/fmt-v0'
import { askFor, buyGates, currentStep } from '@/lib/queries/market/buy'
import { instrumentLabel } from '@/lib/ui/labels'
import { BuyerSteps, whoBuys } from './buyer-steps'
import type { MarketSheetProps } from './types'

export async function AskSheet(p: MarketSheetProps) {
  const b = await getTranslations('market-buyer')
  const c = await getTranslations('common')
  return (
    <RouteSheet kind="ask" id="" closeHref={p.closeHref} title={b('ask.title')} description={b('ask.description')} descriptionHidden closeLabel={c('sheet.close')} footerSlot>
      <Suspense key={`ask:${p.i ?? ''}:${p.step ?? ''}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <AskBody {...p} />
      </Suspense>
    </RouteSheet>
  )
}

function Sentence({ text, ...data }: { text: string } & { [k: `data-${string}`]: string }) {
  return (
    <p className="m-0 max-w-[60ch] text-body" {...data}>
      {text}
    </p>
  )
}

async function AskBody({ i, step, session, tenant, locale, closeHref }: MarketSheetProps) {
  const b = await getTranslations('market-buyer')
  const m = await getTranslations('market-common')
  const c = await getTranslations('common')
  const root = await getTranslations()
  const may = (perm: Parameters<typeof can>[1]) => can(session, perm)

  if (!personalTextsSignable(tenant)) return <Sentence text={m('personalPending')} data-personal-pending="" />
  if (!may('rfq.create')) return <Sentence text={await whoBuys(tenant, session, locale)} data-buy-who="" />

  const ask = await askFor(tenant, i)
  if (ask.mode !== 'rfq' || ask.rules.length === 0) {
    return ask.mode === 'desk' && i ? (
      <Sentence text={b('ask.notRfq', { instrument: instrumentLabel(root, i) })} data-ask-refused="desk" />
    ) : (
      <Sentence text={b('rfqNew.noInstruments')} data-ask-refused="not_rfq" />
    )
  }

  const gate = buyGates(ask.eligibility, may, { totalRedacted: false, flow: 'ask' })
  if (gate.kind === 'blocked') return <BuyerSteps gate={gate} step={null} flow="ask" eligibility={ask.eligibility} session={session} tenant={tenant} locale={locale} />
  const now = currentStep(step, gate.steps)
  if (now.step !== 'request') {
    return (
      <div className="flex flex-col gap-5" data-template="flow" data-ask={i ?? ''}>
        <Sentence text={b('ask.facts')} data-ask-facts="" />
        <BuyerSteps gate={gate} step={now} flow="ask" eligibility={ask.eligibility} session={session} tenant={tenant} locale={locale} instrument={i} />
      </div>
    )
  }

  const refusal = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }
  return (
    <div className="flex flex-col gap-5" data-template="flow" data-ask={i ?? ''}>
      <RfqForm
        preset={i ?? undefined}
        sheetBase={closeHref}
        lead={<Sentence text={b('ask.facts')} data-ask-facts="" />}
        instruments={ask.rules.map((x) => ({ id: x.id, instrument: x.instrument, provider: x.provider, region: x.region, dataClass: x.data_class, unit: x.unit, minLot: x.min_lot, consentCycleDaysP50: x.consent_cycle_days_p50 }))}
        labels={{
          instrument: b('rfqNew.instrument'),
          units: b('rfqNew.units'),
          unitsHint: b('rfqNew.unitsHint'),
          minLot: b('rfqNew.minLot'),
          region: b('rfqNew.region'),
          dataClass: b('rfqNew.dataClass'),
          transferBy: b('rfqNew.transferBy'),
          consentCycle: b('rfqNew.consentCycle'),
          consentCycleNote: b('rfqNew.consentCycleNote'),
          window: b('rfqNew.window'),
          windowHint: b('rfqNew.windowHint', { validity: `${count(fact('market.quote_validity_hours_after_reveal').value)}h` }),
          submit: b('rfqNew.submit'),
          submitting: b('rfqNew.submitting'),
          created: b('rfqNew.created'),
          refusal,
          refusalRule: {
            tier_required: b('refusals.tier_required'),
            provider_account_unverified: b('refusals.provider_account_unverified'),
            payment_method_missing: b('refusals.payment_method_missing'),
            payment_method_unverified: b('refusals.payment_method_unverified'),
            mirror_acknowledgement_missing: b('refusals.mirror_acknowledgement_missing'),
            instrument_not_rfq: b('refusals.instrument_not_rfq'),
            future_delivery_refused: b('refusals.future_delivery_refused'),
            permission_denied: b('refusals.permission_denied'),
            impersonation_refused: b('refusals.impersonation_refused'),
            no_active_organisation: b('refusals.no_active_organisation'),
            below_min_lot: b('refusals.below_min_lot'),
            mfa_required: b('refusals.mfa_required'),
            trading_prohibition_stale: b('refusals.trading_prohibition_stale'),
          },
          fallback: b('fallback'),
        }}
      />
    </div>
  )
}
