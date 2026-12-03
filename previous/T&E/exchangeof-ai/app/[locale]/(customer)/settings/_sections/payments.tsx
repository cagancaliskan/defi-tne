/* Settings › Payments (W4-L2, 26 Sep 2026; w4-settings-front.md §4.7; A4 §1.1 — the plan moves
   here because it is a money read, LP-5).

   Replaces /settings/billing, /settings/payout, /onboarding/payout and /market/payment-method.
   One money section, each block shown only to the seat whose verb reads it:

     · PLAN (`settings.billing.read`) — one row: the tier's name, its fee per month ("Not final"
       while the corpus price is an estimate), and the usage fee as a second line; "Compare plans"
       is a fold listing the four tiers, the connector cap, the refresh and the term. The
       design-partner fact is a line only when it is true. No chart, no boxes.
     · PAYOUT ACCOUNT (`settings.payout.read`) — one row per active account: "{holder} ·
       {country} · ending {last}", then either the hold ("Held until …"), a change waiting
       ("Change asked on … · waiting for approval") or the day it was added. [Add account] /
       [Change…] for the owner (`settings.payout.write`) opens the payout sheet.
     · PAYMENT METHOD (`payment_method.write`) — "Visa …4242 · Verified" and [Change], or [Add a
       payment method], into the payment-method sheet. A seat that runs the organisation but does
       not buy reads one line naming who adds it; nobody else sees the row.

   A personal account whose texts are pending sees the plan only (it can neither sell nor buy yet,
   D11). Every row action is `outline sm`; the section column has no filled button.

   ROUND 4 · PART 3 (lane L3b; ADR-0017 §3 decisions 2 and 5): both money rows lead to the
   PROCESSOR's own page by a plain anchor (components/market/vendor-door.tsx — a top-level
   navigation, never the client router): [Add account] / [Continue] / [Change…] on the payout row
   is `/go/payout-account` once the organisation has no destination yet or is onboarded at the
   processor (the destination is then written from what the processor verified,
   lib/payments/payee.ts — a destination typed before Part 3 keeps its [Change…] sheet), and [Add a
   payment method] is `/go/payment-method`. A trip that could not start comes back here with
   `?returned=<purpose>&refused=<code>`, said as one <Refusal> above the rows (a stale confirmation:
   "Confirm it's you", and back to this section). */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { herePath, stepUpHref } from '@/components/auth/refusal-copy'
import { countryName } from '@/components/auth/countries'
import { NotFinal } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { VendorDoor, goDoorHref } from '@/components/market/vendor-door'
import { SheetButton, commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-row'
import { fact, type FactKey } from '@/content/facts'
import { dec } from '@/domain/decimal'
import { clock } from '@/lib/clock'
import { count, date } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { payoutAccountsOf } from '@/lib/queries/auth/onboarding'
import { payeePartyOf } from '@/lib/payments/payee'
import { paymentMethodsFor } from '@/lib/queries/market-buyer/eligibility'
import { asBuyerTenant } from '@/lib/queries/market-buyer/sql'
import { payoutRequests, subscriptionOf } from '@/lib/queries/register/governance'
import { holdersOf, seatNamesOf } from '@/lib/queries/work'
import { isSheetOf, mayReadSection, settingsHref } from '@/lib/settings/sections'
import { PaymentMethodSheet } from '../_sheets/payment-method'
import { PayoutSheet } from '../_sheets/payout'

const TIERS = [
  { tier: 'scan', fee: 'subscription.scan.fee_usd_month' },
  { tier: 'team', fee: 'subscription.team.fee_usd_month' },
  { tier: 'business', fee: 'subscription.business.fee_usd_month' },
  { tier: 'enterprise', fee: 'subscription.enterprise.fee_floor_usd_month' },
] as const satisfies readonly { tier: string; fee: FactKey }[]

export async function PaymentsSection(p: SettingsSectionProps) {
  const { locale, tenant, can, audience, query } = p
  const reads = p.reads ?? can
  // The backstop read rule, asked before the first query (tests/perimeter/settings-shape.test.ts).
  if (!mayReadSection(reads, 'payments')) return null
  const [s, t, b, c, au, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'market-buyer' }),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale, namespace: 'auth' }),
    commonLabels(locale),
  ])
  const textsPending = audience.personal && audience.textsPending
  /* Which blocks are drawn is a READ question (`reads`): an ops_admin acting as the owner reads the
     owner's payout row and payment method, and the sheet behind the button draws the impersonation
     refusal where its form would be. The forms themselves ask `can` (in the sheets). */
  const readsPlan = reads('settings.billing.read')
  const readsPayout = reads('settings.payout.read') && !textsPending
  const writesPayout = reads('settings.payout.write')
  const buys = reads('payment_method.write') && !textsPending
  const runs = reads('settings.members.write')
  const namesBuyers = !buys && runs && !textsPending

  const [sub, accounts, requests, methods, holders, seats, party] = await Promise.all([
    readsPlan ? subscriptionOf(tenant) : Promise.resolve(null),
    readsPayout ? payoutAccountsOf(tenant.tenantId) : Promise.resolve([]),
    readsPayout ? payoutRequests(tenant) : Promise.resolve([]),
    buys ? asBuyerTenant(tenant, (tx) => paymentMethodsFor(tx, tenant.tenantId)) : Promise.resolve([]),
    namesBuyers ? authorityHoldersOf(tenant.tenantId) : Promise.resolve(null),
    readsPayout && !writesPayout ? seatNamesOf(tenant.tenantId) : Promise.resolve([]),
    readsPayout ? payeePartyOf(tenant.tenantId) : Promise.resolve(null),
  ])
  const now = clock().iso()

  const sheet = isSheetOf('payments', query.sheet) ? query.sheet : null
  const sheets = (
    <>
      {sheet === 'payout' && readsPayout ? <PayoutSheet {...p} /> : null}
      {sheet === 'payment-method' && !textsPending ? <PaymentMethodSheet {...p} /> : null}
    </>
  )

  /* ── plan ────────────────────────────────────────────────────────────────────────────── */
  const notFinal = (key: FactKey) => (fact(key).tag === 'EST' ? <> <NotFinal label={c('figure.founderInput')} /></> : null)
  const tierName = (tier: string) => (t.has(`billing.tierName.${tier}`) ? t(`billing.tierName.${tier}` as never) : tier)
  const listed = sub ? TIERS.find((x) => x.tier === sub.tier) : null
  /* Basis points are divided by a hundred through Decimal, never a float, and carry the % unit. */
  const usageRate = sub && sub.bps > 0 ? dec(sub.bps).div(100).toString() : null
  const refreshWord = (v: string) => (t.has(`billing.refreshValue.${v}`) ? t(`billing.refreshValue.${v}` as never) : v)
  const planRow = readsPlan ? (
    <SettingsRow
      name="plan"
      label={s('payments.plan')}
      value={
        sub ? (
          <span data-code={sub.tier}>
            <span className="text-foreground">{tierName(sub.tier)}</span> · <Money v={sub.platformFee} currency={sub.feeCurrency === 'TRY' ? 'TRY' : 'USD'} /> {t('billing.perMonth')}
            {listed ? notFinal(listed.fee) : null}
          </span>
        ) : (
          t('billing.none')
        )
      }
      detail={
        sub ? (
          <span className="flex flex-col gap-0.5">
            {usageRate !== null ? (
              <span>
                {t('billing.bps')} <Rate v={usageRate} unit="%" decimals={2} />
              </span>
            ) : null}
            {sub.designPartner ? <span>{t('billing.designPartnerYes', { max: count(fact('subscription.design_partners_max').value) })}</span> : null}
            <Fold name="compare-plans" summary={s('payments.comparePlans')} className="mt-1 text-foreground">
              <ul className="m-0 list-none p-0" data-plans="">
                {TIERS.map((x) => (
                  <li key={x.tier} className="flex flex-wrap items-baseline gap-2 border-b border-border py-1.5 text-footnote last:border-b-0" data-code={x.tier}>
                    <span className="min-w-[10rem]">{tierName(x.tier)}</span>
                    <Money v={fact(x.fee).value} currency="USD" />
                    <span className="text-muted-foreground">{x.tier === 'enterprise' ? t('billing.floor') : t('billing.perMonth')}</span>
                    {notFinal(x.fee)}
                  </li>
                ))}
              </ul>
              <dl className="m-0 mt-2 grid grid-cols-[10rem_1fr] gap-x-2 gap-y-1 text-footnote">
                <dt className="text-muted-foreground">{t('billing.connectors')}</dt>
                <dd className="m-0">{sub.connectorsCap === null ? t('billing.unlimited') : <Rate v={String(sub.connectorsCap)} unit="count" decimals={0} />}</dd>
                <dt className="text-muted-foreground">{t('billing.refresh')}</dt>
                <dd className="m-0">{sub.refresh ? refreshWord(sub.refresh) : '—'}</dd>
                <dt className="text-muted-foreground">{t('billing.term')}</dt>
                <dd className="m-0">
                  <Stamp iso={sub.startsOn} mode="dateOnly" />
                  {sub.endsOn ? (
                    <>
                      {' '}
                      → <Stamp iso={sub.endsOn} mode="dateOnly" />
                    </>
                  ) : null}
                </dd>
              </dl>
              <p className="mt-2 mb-0 text-caption text-muted-foreground">{t('billing.floorRule')}</p>
            </Fold>
          </span>
        ) : undefined
      }
    />
  ) : null

  /* ── payout account ──────────────────────────────────────────────────────────────────── */
  const active = accounts.filter((x) => x.active)
  const open = requests.filter((r) => !r.executedAt && !r.superseded)
  const payoutHref = settingsHref('payments', { sheet: 'payout' })
  const owners = holdersOf('settings.payout.write', { seats, holders: { sign: [], buy: [] } })
  /* The processor's door (Round 4 · Part 3): the first account, an onboarding still due, or a change at the processor. */
  const payoutDoor = (label: string) => (
    <VendorDoor href={goDoorHref(locale, 'payout-account')} purpose="payout-account">
      {label}
    </VendorDoor>
  )
  const due = party !== null && !party.payoutsEnabled
  const payoutRows = !readsPayout ? null : active.length === 0 ? (
    <SettingsRow
      name="payout"
      label={s('payments.payout')}
      value={t('payout.none')}
      detail={writesPayout && due ? s('payments.payoutsDue') : !writesPayout && owners.length > 0 ? s('keptBy', { names: listOf(owners, locale, 'disjunction') }) : undefined}
      action={writesPayout ? payoutDoor(due ? s('payments.continuePayouts') : s('payments.addAccount')) : null}
    />
  ) : (
    active.map((a, i) => {
      const held = a.holdUntil !== null && a.holdUntil > now
      const second =
        i === 0 && writesPayout && due ? (
          s('payments.payoutsDue')
        ) : i === 0 && open.length > 0 ? (
          s('payments.pending', { date: date(open[0].requestedAt) })
        ) : held && a.holdUntil ? (
          s('payments.heldUntil', { date: date(a.holdUntil) })
        ) : (
          <>
            {t('payout.added')} <Stamp iso={a.addedAt} mode="date" />
          </>
        )
      return (
        <SettingsRow
          key={a.id}
          name="payout"
          label={i === 0 ? s('payments.payout') : ''}
          value={
            <span data-allow-digits="">
              {s('payments.payoutValue', { holder: a.accountHolderName, country: a.bankJurisdiction ? countryName(a.bankJurisdiction, locale) : '—', last: a.reference })}
            </span>
          }
          detail={second}
          action={
            writesPayout && i === 0 ? (
              party ? (
                payoutDoor(due ? s('payments.continuePayouts') : s('payments.change'))
              ) : (
                <SheetButton href={payoutHref}>{s('payments.change')}</SheetButton>
              )
            ) : null
          }
        />
      )
    })
  )

  /* ── payment method ──────────────────────────────────────────────────────────────────── */
  const pmHref = settingsHref('payments', { sheet: 'payment-method' })
  const live = methods.filter((m) => m.active)
  const shown = live.find((m) => m.verifiedAt !== null) ?? live[0] ?? null
  const pmRow = buys ? (
    <SettingsRow
      name="payment-method"
      label={s('payments.paymentMethod')}
      value={
        shown ? (
          <span data-allow-digits="">
            {shown.brand ?? '—'} {shown.last4 ? `…${shown.last4}` : ''} · {shown.verifiedAt ? b('paymentMethod.verified') : b('paymentMethod.unverified')}
          </span>
        ) : (
          b('paymentMethod.empty')
        )
      }
      action={
        shown ? (
          <SheetButton href={pmHref}>{s('people.change')}</SheetButton>
        ) : (
          <VendorDoor href={goDoorHref(locale, 'payment-method')} purpose="payment-method">
            {b('paymentMethod.addTitle')}
          </VendorDoor>
        )
      }
    />
  ) : namesBuyers && holders && holders.buy.length > 0 ? (
    <SettingsRow name="payment-method" label={s('payments.paymentMethod')} value={s('payments.addsThis', { names: listOf(holders.buy.map((h) => h.name), locale, 'disjunction') })} />
  ) : null

  /* A trip to the processor that could not start (`/go/<purpose>` answered `refused`). */
  const returned = query.returned === 'payout-account' || query.returned === 'payment-method' ? query.returned : null
  const refusedCode = returned && query.refused && /^[a-z_]{1,64}$/.test(query.refused) ? query.refused : null
  const refusal = refusedCode ? (
    <div className="mb-4" data-payments-refused={refusedCode}>
      <Refusal
        code={refusedCode}
        rule={null}
        message={refusedCode === 'step_up_required' ? s('payments.refused.step_up_required') : s('payments.refused.other')}
        // Back to this section, not to the door itself: the confirm form follows `next` with the client router, which
        // would fetch a `/go` route twice (components/market/vendor-door.tsx). The person presses the door again.
        action={refusedCode === 'step_up_required' ? { label: au('remedy.confirm'), href: stepUpHref(herePath(locale, settingsHref('payments'))) } : undefined}
        labels={labels.refusal}
      />
    </div>
  ) : null

  return (
    <div data-settings-section="payments">
      {refusal}
      <SettingsGroup name="payments">
        {planRow}
        {payoutRows}
        {pmRow}
      </SettingsGroup>
      {sheets}
    </div>
  )
}
