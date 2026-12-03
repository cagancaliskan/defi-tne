/* <BuyerConfirmAct> — the buyer's legal act on a Mode 1 match (founder decision 4, D4; X1,
   AM-W2-10; decisions/buyer-confirm.md §7.4). W2-L5 mounts it in the transfer sheet, directly
   under the next-step sentence, for a `holder` reader while the confirmation is pending; it is
   that sheet's one action.

   The X1 shape, in a neutral hairline box (`rounded-lg border p-4`, never a coloured edge):
     · the title at 15/20, 500;
     · three money lines — Price per unit, Units, Total — through <Money> (house rule 1); the
       total is the price times the units, U+2212 when the price is below zero;
     · the exact words at 14/22, full height, no inner scroll: `confirmationText(locale, …)`
       (lib/transfers/confirmation-text.ts), the one source the action hashes and checks — so the
       DOM text is the signed text;
     · "Signing as {name}, {role}, for {org}." at 13 muted — for a one-person company without the
       role, for a personal account "for yourself" (J16; `signingAsKey`);
     · the tick directly before the one button, which is never disabled (./buyer-confirm-form.tsx).

   Built from stock `Checkbox` / `Button` / `Label` (through the house `ActTick`), the house
   `KeyValueList` and `<Money>`. 21st.dev searched (25 Sep 2026): #24958 Invalid/Required Checkbox
   is ActTick's own pattern, but its registry payload writes components/ui/{button,checkbox,label,
   separator}.tsx over the stock ones and it confirms with a toast; #24913 is pre-ticked and also
   overwrites components/ui; #661/#8999 underline a linked phrase; #4506 is scroll-to-accept;
   #24989 disables its submit and signs all — each breaks a house rule, so none is installed. */
import { getTranslations } from 'next-intl/server'

import { KeyValueList } from '@/components/app/key-value-list'
import { Money } from '@/components/figure/money'
import { dec } from '@/domain/decimal'
import type { Locale } from '@/i18n/routing'
import { activeTenant, getSession } from '@/lib/auth/session'
import { withUnit, type Currency } from '@/lib/fmt/fmt-v0'
import type { SheetConfirmation } from '@/lib/queries/market/buyer-confirmation'
import { priceDecimals, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { confirmationText } from '@/lib/transfers/confirmation-text'
import { signingAsKey } from '@/lib/ui/audience'
import { BuyerConfirmForm } from './buyer-confirm-form'

export type BuyerConfirmActProps = { confirmation: SheetConfirmation; sliceId: string; locale: Locale }

const currencyOf = (c: string): Currency => (c.trim() === 'TRY' ? 'TRY' : 'USD')

export async function BuyerConfirmAct({ confirmation, sliceId, locale }: BuyerConfirmActProps) {
  const terms = confirmation.terms
  if (confirmation.reader !== 'holder' || confirmation.state !== 'pending' || !terms) return null
  const [x, c, adm, session] = await Promise.all([getTranslations('transfers'), getTranslations('common'), getTranslations('admin'), getSession()])
  const tenant = session ? activeTenant(session) : null
  if (!session || !tenant) return null

  const loc: 'en' | 'tr' = locale === 'tr' ? 'tr' : 'en'
  const org = confirmation.org ?? session.organizationName ?? ''
  const price = dec(terms.pricePerUnit)
  const words = confirmationText(loc, { org, billingMoves: terms.billingMoves, priceBelowZero: price.lt(0) })
  const [title, ...rest] = words.lines
  const tick = rest[rest.length - 1] ?? ''
  const body = rest.slice(0, -1)

  const currency = currencyOf(terms.currency)
  const role = tenant.role && adm.has(`roleName.${tenant.role}`) ? adm(`roleName.${tenant.role}`) : (tenant.role ?? '')
  const signingAs = c(signingAsKey(tenant).replace('common.', '') as 'sign.signingAs', { name: session.name, role, org })
  const units = `${withUnit(terms.units, quantityUnit(terms.unit), quantityDecimals(terms.unit))}${terms.unit !== 'USD' ? ` ${terms.unit}` : ''}`

  return (
    <section data-legal-act="buyer_confirmation" aria-label={title} className="flex flex-col gap-3 rounded-lg border p-4">
      <h3 className="m-0 text-callout font-medium">{title}</h3>
      <KeyValueList
        bordered={false}
        items={[
          { label: x('buyerConfirm.facts.price'), value: <Money v={terms.pricePerUnit} currency={currency} decimals={priceDecimals(terms.unit)} /> },
          { label: x('buyerConfirm.facts.units'), value: <span className="tabular-nums">{units}</span> },
          { label: x('buyerConfirm.facts.total'), value: <Money v={terms.total} currency={currency} decimals={2} className="font-semibold" /> },
        ]}
      />
      <div className="flex max-w-[68ch] flex-col gap-2" data-act-words={words.version}>
        {body.map((line, i) => (
          <p key={i} className="m-0 text-body">
            {line}
          </p>
        ))}
      </div>
      <p className="m-0 text-footnote text-muted-foreground" data-signing-as="">
        {signingAs}
      </p>
      <BuyerConfirmForm
        sliceId={sliceId}
        expected={{ price: terms.pricePerUnit, units: terms.units, currency: terms.currency, textVersion: words.version, textSha256: words.sha256, locale: loc }}
        labels={{
          tick,
          tickFirst: c('sign.tickFirst'),
          submit: x('buyerConfirm.submit'),
          submitting: x('action.submitting'),
          error: x('action.error'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
          reasons: x.raw('reason') as Record<string, string>,
        }}
      />
    </section>
  )
}
