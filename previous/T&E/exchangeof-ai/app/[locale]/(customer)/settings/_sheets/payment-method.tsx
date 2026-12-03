/* Payments › "Payment method" — `?section=payments&sheet=payment-method` (W4-L2, 26 Sep 2026;
   w4-settings-front.md §2.4, §4.7; DESIGN-DIRECTION T4).

   Replaces /market/payment-method: how the organisation pays for what it buys. The methods on
   file, one line each ("Visa …4242", then its state in words and the day it was added), with
   "Verify" on a method added and not verified yet and "Remove…" behind a confirmation that says
   what it costs (the only verified method gone means no buying until another is verified). Then
   the way to add one — Round 4 · Part 3 (lane L3b): on the PROCESSOR's own page, by the plain anchor
   `/go/payment-method` (components/market/vendor-door.tsx), never typed here — and the two standing lines: the card cap and
   "Wire and ACH carry no card cap". When the next thing between this organisation and buying is
   a step this sheet does not show, it says which, with its door.

   Every form re-reads the page when it succeeds, so the list answers at once. Opens for
   `payment_method.write` (the seats that buy for the organisation); under impersonation the
   refusal and its audit row stand where the forms would be. From Home (`payment_method`,
   `from=home`), once a verified method is on file the sheet sends the reader back to Home with
   `done=payment_method`. */
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { RouteSheet } from '@/components/app/route-sheet'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { Stamp } from '@/components/figure/stamp'
import { RemoveButton, VerifyButton } from '@/components/market/payment-method-form'
import { VendorDoor, goDoorHref } from '@/components/market/vendor-door'
import { commonLabels, returnHomeHref, type SettingsSectionProps } from '@/components/settings/section-kit'
import { fact } from '@/content/facts'
import { redirect } from '@/i18n/navigation'
import { count, money } from '@/lib/fmt/fmt-v0'
import { ELIGIBILITY_REMEDY, eligibilityFor, paymentMethodsFor } from '@/lib/queries/market-buyer/eligibility'
import { asBuyerTenant, asMarketReader } from '@/lib/queries/market-buyer/sql'
import { settingsHref } from '@/lib/settings/sections'

export async function PaymentMethodSheet({ locale, session, tenant, can, query }: SettingsSectionProps) {
  const [s, b, labels] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'market-buyer' }), commonLabels(locale)])
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'payment_method.write',
    action: 'market_buyer.payment_method.add',
    resource: settingsHref('payments', { sheet: 'payment-method' }),
    labels: labels.refusal,
  })
  const mayWrite = can('payment_method.write')
  if (!mayWrite && !refused) return null

  const [methods, elig] = await Promise.all([asBuyerTenant(tenant, (tx) => paymentMethodsFor(tx, tenant.tenantId)), asMarketReader((tx) => eligibilityFor(tx, tenant))])
  const home = returnHomeHref('payments', query)
  if (home && elig.paymentMethodVerified) redirect({ href: home, locale })

  const refusalRule = {
    payment_method_missing: b('refusals.payment_method_missing'),
    payment_method_unverified: b('refusals.payment_method_unverified'),
    permission_denied: b('refusals.permission_denied'),
    impersonation_refused: b('refusals.impersonation_refused'),
  }
  /* The step after this one, when there is one this sheet does not show. */
  const nextStep = elig.missingStep && elig.missingStep !== 'payment_method' ? elig.missingStep : null
  const live = methods.filter((m) => m.active)

  return (
    <RouteSheet
      kind="payment-method"
      id=""
      closeHref={settingsHref('payments')}
      title={s('payments.paymentMethod')}
      description={s('payments.paymentMethod')}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="flow" data-settings-sheet="payment-method" className="flex flex-col gap-4">
        {nextStep ? (
          <p className="m-0 text-footnote text-muted-foreground" data-next-step={nextStep}>
            {b(`eligibility.${nextStep}`, { tier: 'T1' })} <InlineLink href={ELIGIBILITY_REMEDY[nextStep]}>{b(`eligibility.${nextStep}_action`)}</InlineLink>
          </p>
        ) : null}
        {live.length > 0 ? (
          <ul className="m-0 list-none overflow-hidden rounded-lg border border-border p-0" data-payment-methods="">
            {live.map((m) => (
              <li key={m.id} data-payment-method={m.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2.5 last:border-b-0">
                <span className="flex min-w-0 flex-col">
                  <span className="text-body font-medium" data-allow-digits="">
                    {m.brand ?? '—'} {m.last4 ? `…${m.last4}` : ''}
                  </span>
                  <span className="text-footnote text-muted-foreground">
                    {m.verifiedAt ? b('paymentMethod.verified') : b('paymentMethod.unverified')} · <Stamp iso={m.addedAt} mode="date" />
                  </span>
                </span>
                {mayWrite ? (
                  <span className="flex items-center gap-2">
                    {!m.verifiedAt ? (
                      <VerifyButton id={m.id} label={b('paymentMethod.verify')} pendingLabel={b('paymentMethod.verifying')} verified={b('paymentMethod.verified')} refusal={labels.refusal} refusalRule={refusalRule} fallback={b('fallback')} refresh />
                    ) : null}
                    <RemoveButton
                      id={m.id}
                      label={b('paymentMethod.deactivate')}
                      pendingLabel={b('paymentMethod.deactivating')}
                      labels={{
                        confirmTitle: b('paymentMethod.removeConfirmTitle'),
                        confirmConsequence: b('paymentMethod.removeConfirmConsequence'),
                        keep: b('paymentMethod.removeKeep'),
                        removed: b('paymentMethod.removed'),
                        refusal: labels.refusal,
                        refusalRule,
                        fallback: b('fallback'),
                      }}
                    />
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {refused ?? (
          <section className="flex flex-col gap-2" data-payment-method-add="">
            <h3>{b('paymentMethod.addTitle')}</h3>
            <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground">{b('paymentMethod.hop')}</p>
            <div>
              <VendorDoor href={goDoorHref(locale, 'payment-method')} purpose="payment-method">
                {b('paymentMethod.addTitle')}
              </VendorDoor>
            </div>
          </section>
        )}
        <div className="flex flex-col gap-1 text-caption text-muted-foreground">
          <p className="m-0">{b('paymentMethod.cardCapNote', { cap: money(fact('payments.card_buyer_monthly_cap_usd').value, 'USD', 0), days: count(fact('payments.card_clean_days_threshold').value) })}</p>
          <p className="m-0">{b('paymentMethod.achFirst')}</p>
        </div>
      </div>
    </RouteSheet>
  )
}
