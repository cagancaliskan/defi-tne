/* <BuyerConfirmationSetting> — the one settings row "Confirm price and units before the provider
   is asked" (founder decision 4, D4; J15, J19, J40; decisions/buyer-confirm.md §7.1). W2-L1
   mounts it on /settings/members under the "Can buy" control (or under the one-person line); the
   page never draws it for a personal account while its texts are pending, and the read
   (lib/queries/auth/buyer-confirmation.ts) answers null — nothing drawn — for anyone who may not
   change it or a company that does not buy.

   The server half: the saved state as words and every sentence, in the reader's locale; the row
   and its confirmation are ./buyer-confirmation-control.tsx (client). "Turn on…" says what
   changes in three short sentences — nothing goes to the provider until {names} confirms (or, when
   the confirmers are exactly the reader, "until you confirm", J40), {days} business days then the
   transfer ends at no cost, and buying or accepting yourself already counts. "Turn off…" says the
   desk asks the provider at once and that transfers already waiting still wait. `{days}` comes
   through lib/fmt; names through `listOf` (never a role, R30). */
import { getTranslations } from 'next-intl/server'

import { Stamp } from '@/components/figure/stamp'
import { fillParts } from '@/components/register/sentence'
import { CONFIRMATION_WINDOW_BUSINESS_DAYS } from '@/domain/lifecycle/clocks'
import type { Locale } from '@/i18n/routing'
import { count } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import type { BuyerConfirmationSettingView } from '@/lib/queries/auth/buyer-confirmation'
import { variant } from '@/lib/ui/audience'
import { BuyerConfirmationControl } from './buyer-confirmation-control'

export type BuyerConfirmationSettingProps = { view: BuyerConfirmationSettingView; org: string; locale: Locale }

export async function BuyerConfirmationSetting({ view, org, locale }: BuyerConfirmationSettingProps) {
  const [s, a, c] = await Promise.all([getTranslations('settings'), getTranslations('auth'), getTranslations('common')])
  const loc: 'en' | 'tr' = locale === 'tr' ? 'tr' : 'en'

  const state = !view.required
    ? s('buyerConfirm.off')
    : view.nobody
      ? s('buyerConfirm.nobody', { org })
      : fillParts(s.raw('buyerConfirm.on') as string, {
          name: view.setByName ?? '—',
          date: view.setAt ? <Stamp iso={view.setAt} mode="date" /> : '—',
        })

  const onBodyKey = variant('buyerConfirm.onBody', { personal: false, canFix: view.self === true, ns: 'settings' })
  const confirm = view.required
    ? { title: s('buyerConfirm.offTitle'), consequence: s('buyerConfirm.offBody', { org }), submit: s('buyerConfirm.offConfirm'), cancel: s('members.authority.cancel') }
    : {
        title: s('buyerConfirm.onTitle'),
        consequence: s(onBodyKey as 'buyerConfirm.onBody', {
          names: listOf(view.confirmers, loc, 'disjunction'),
          days: count(CONFIRMATION_WINDOW_BUSINESS_DAYS),
          org,
        }),
        submit: s('buyerConfirm.onConfirm'),
        cancel: s('members.authority.cancel'),
      }

  return (
    <BuyerConfirmationControl
      locale={loc}
      required={view.required}
      state={state}
      labels={{
        label: s('buyerConfirm.label'),
        trigger: view.required ? s('buyerConfirm.turnOff') : s('buyerConfirm.turnOn'),
        confirm,
        submitting: a('shared.submitting'),
        messages: {
          buyer_confirmation_on: s('org.saved'),
          buyer_confirmation_off: s('org.saved'),
          confirmer_missing: s('refusals.confirmer_missing', { org }),
          already_set: s('refusals.already_set'),
          fallback: a('shared.genericError'),
        },
        refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
      }}
    />
  )
}
