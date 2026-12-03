/* The three payment doors — `/go/payout-account`, `/go/payment-method`, `/go/payment-action` and their `/back/…`
   landings (Round 4 · Part 3 · Stage A, lane L3b; ADR-0017 §3 decisions 2, 3 and 5; lib/vendor-nav/registry.ts holds the
   contract and registers these, lazily).

   GO PAYOUT ACCOUNT (`/go/payout-account`, Settings › Payments): a seat that keeps the organisation's payout account
   (`settings.payout.write`) that confirmed it is them in the last ten minutes (SEC-011 — a payout destination is where
   the money goes, so starting one is held to the same rule as typing one was). The processor is the payee's (its
   residency, lib/payments/processor.ts); `payments.onboardPayee` names the hosted onboarding page, and the account is
   recorded on `market.processor_party` (`origin = 'onboarded'`; a new account starts with payouts off). Nothing due at
   the processor (onboarding already finished) → no trip: the account's state is applied at once (lib/payments/payee.ts —
   which is how an owner sends a changed bank account for approval) and the person lands on Settings › Payments.

   GO PAYMENT METHOD (`/go/payment-method`, from Settings › Payments with no id, or from an offer's Buy sheet with the
   offer's id): a seat that buys for the organisation (`payment_method.write`). From a Buy sheet the processor is the
   trade's own route (the buyer paying a positive price to this offer's seller, `routeTrade`) and the way back is that
   sheet; from Settings it is the payer's residency's. From the Ask-for-prices sheet the id is the INSTRUMENT the sheet
   is keyed by (SEAMS item 4, migration 0504): the payer's residency's processor, as from Settings, and the way back is
   that Ask sheet. lib/payments/method.ts writes the intent and opens the session.

   GO PAYMENT ACTION (`/go/payment-action?id=<slice id>`, the transfer sheet's "Confirm with your bank"):
   lib/payments/action.ts.

   BACK (all three): the vendor's `outcome` and `ref` are hints. The processor is ASKED (setup session, payee status,
   payment status) and what it says is recorded; then the person lands where they came from. A return with no session
   asks nothing — the webhook and `processor_sync` will. */
import type { AppAdapters } from '@/adapters'
import { getPathname } from '@/i18n/navigation'
import { can } from '@/lib/auth/access'
import type { AppSession } from '@/lib/auth/session'
import { stepUpFresh } from '@/lib/auth/step-up'
import { log } from '@/lib/log'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { goHref, routes, withQuery } from '@/lib/routes'
import type { RoutedProcessor } from '@/lib/transfers/processor-route'
import { INSTRUMENT_KIND, type InstrumentKind } from '@/domain/enums'
import { BACK_LANDING, type BackResolver, type GoResolver } from '@/lib/vendor-nav/registry'

import { finishPaymentAction, startPaymentAction } from './action'
import { refreshPaymentMethods, startPaymentMethod } from './method'
import { offerRoute } from './route'
import { syncPayee } from './payee'
import { payeeProcessorFor, payerProcessorFor } from './processor'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type DoorDeps = {
  adapters?: () => Promise<Pick<AppAdapters, 'payments' | 'pager'>>
  env?: Readonly<Record<string, string | undefined>>
}

const customer = (s: AppSession) => Boolean(s.organizationId) && s.orgType === 'customer'
const mayBuy = (s: AppSession) => customer(s) && can(s, 'payment_method.write')
const mayKeepPayout = (s: AppSession) => customer(s) && can(s, 'settings.payout.write')
const mayPay = (s: AppSession) => customer(s) && can(s, 'quote.accept')

async function tenantFacts(tenantId: string, userId: string): Promise<{ name: string; jurisdiction: string } | null> {
  const found = await asStaff(userId, (tx) =>
    rows<{ display_name: string; jurisdiction: string }>(tx, raw`select display_name, btrim(jurisdiction::text) as jurisdiction from core.tenant where id = ${tenantId}::uuid`),
  )
  return found[0] ? { name: found[0].display_name, jurisdiction: found[0].jurisdiction } : null
}

/* ── payment method ────────────────────────────────────────────────────────────────────────────────────────────── */

export function goPaymentMethod(deps: DoorDeps = {}): GoResolver {
  return async ({ session, id, backUrl }) => {
    if (!mayBuy(session)) return { refused: 'permission_denied' }
    const tenantId = session.organizationId as string
    let processor: RoutedProcessor
    let returnListingId: string | null = null
    let returnInstrument: InstrumentKind | null = null
    if (id !== null && UUID.test(id)) {
      const route = await offerRoute(id, tenantId, session.userId, deps.env ?? process.env)
      if (!route.ok) return { refused: route.code }
      processor = route.processor
      returnListingId = id
    } else if (id !== null) {
      // The Ask-for-prices sheet (SEAMS item 4, 0504): keyed by instrument, no offer to route — the payer's own
      // processor, as from Settings, and the way back is that Ask sheet.
      if (!isInstrumentKind(id)) return { refused: 'not_found' }
      processor = payerProcessorFor((await tenantFacts(tenantId, session.userId))?.jurisdiction)
      returnInstrument = id
    } else {
      processor = payerProcessorFor((await tenantFacts(tenantId, session.userId))?.jurisdiction)
    }
    const { url } = await startPaymentMethod(session, { processor, returnListingId, returnInstrument, backUrl }, deps)
    return { url }
  }
}

const isInstrumentKind = (v: string): v is InstrumentKind => (INSTRUMENT_KIND as readonly string[]).includes(v)

/** Where `/back/payment-method` lands: the offer's Buy sheet, the instrument's Ask sheet, or null (Settings ›
 *  Payments, BACK_LANDING). Pure. */
export function paymentMethodWayBack(listingId: string | null, instrument: string | null): string | null {
  if (listingId) return routes.market.buy(listingId)
  if (instrument && isInstrumentKind(instrument)) return routes.market.ask(instrument)
  return null
}

export function backPaymentMethod(deps: DoorDeps = {}): BackResolver {
  return async ({ session, ref }) => {
    if (!session?.organizationId || session.orgType !== 'customer') return null
    const tenantId = session.organizationId
    try {
      await refreshPaymentMethods(tenantId, { userId: session.userId, role: session.role, ip: session.ip }, { sessionRef: ref }, deps)
    } catch (e) {
      log.warn('payments.back.method_refresh_failed', { error: e instanceof Error ? e.name : 'unknown' })
    }
    // Back to the Buy sheet that sent the person out, when one did (0503 `return_listing_id`), or to the Ask sheet
    // (0504 `return_instrument`, SEAMS item 4).
    const found = await asStaff(session.userId, (tx) =>
      rows<{ listing: string | null; instrument: string | null }>(
        tx,
        raw`select return_listing_id::text as listing, return_instrument::text as instrument from market.buyer_payment_method
             where tenant_id = ${tenantId}::uuid and session_ref is not null
               and (${ref}::text is null or session_ref = ${ref})
             order by added_at desc limit 1`,
      ),
    )
    return paymentMethodWayBack(found[0]?.listing ?? null, found[0]?.instrument ?? null)
  }
}

/* ── payout account ────────────────────────────────────────────────────────────────────────────────────────────── */

/** The idempotency key of a payee's onboarding at a processor: one account per organisation per processor. */
export const payeeKey = (tenantId: string, processor: RoutedProcessor) => `payee:${tenantId}:${processor}`

export function goPayoutAccount(deps: DoorDeps = {}): GoResolver {
  return async ({ session, locale, origin, backUrl }) => {
    if (!mayKeepPayout(session)) return { refused: 'permission_denied' }
    // SEC-011: confirmed in the last ten minutes, before anything is read or written.
    if (!stepUpFresh(session)) return { refused: 'step_up_required' }
    const tenantId = session.organizationId as string
    const facts = await tenantFacts(tenantId, session.userId)
    if (!facts) return { refused: 'not_found' }
    const processor = payeeProcessorFor(facts.jurisdiction)
    const party = await asStaff(session.userId, (tx) =>
      rows<{ account_ref: string | null; origin: string }>(
        tx,
        raw`select account_ref, origin from market.processor_party where tenant_id = ${tenantId}::uuid and processor = ${processor}`,
      ),
    )
    const known = party[0]?.origin === 'onboarded' && party[0].account_ref ? party[0].account_ref : null
    const make = deps.adapters ?? (async () => (await import('@/adapters')).adapters())
    // No intent row before this call (ADR-0017 §3 decision 5, the onboarding exception): 0610's
    // `processor_party_has_ref` refuses a party naming nothing, so the row is the answer's. A failure after the
    // processor answers is covered by the idempotency key inside its window (Stripe: 24 h; pinned on the mock by
    // tests/db/payment-method-v2.test.ts "a trip whose record was lost"); beyond it, stage F's `onboardPayee` finds the
    // tenant's account by `metadata[te_tenant]` (already stamped by stripeCreateAccountRequest) before creating one.
    const onboarded = await (await make()).payments.onboardPayee({
      tenantId,
      processor,
      country: facts.jurisdiction,
      returnUrl: backUrl,
      // An expired link sends the person here again, and this door asks for a fresh one.
      refreshUrl: `${origin}${getPathname({ locale, href: goHref('payout-account') })}`,
      idempotencyKey: payeeKey(tenantId, processor),
      ...(known ? { accountRef: known } : {}),
      prefill: { legalName: facts.name, email: session.email },
    })
    await asStaff(session.userId, (tx) =>
      rows(
        tx,
        raw`insert into market.processor_party (tenant_id, processor, account_ref, payouts_enabled, origin)
            values (${tenantId}::uuid, ${processor}, ${onboarded.accountRef}, false, 'onboarded')
            on conflict (tenant_id, processor) do update
              set account_ref = excluded.account_ref,
                  payouts_enabled = case when market.processor_party.account_ref is not distinct from excluded.account_ref
                                         then market.processor_party.payouts_enabled else false end,
                  origin = 'onboarded', updated_at = ops.now()`,
      ),
    )
    if (onboarded.hostedUrl) return { url: onboarded.hostedUrl }
    // Nothing due at the processor: apply what it holds now (a changed bank account is sent for approval here).
    await syncPayee(tenantId, processor, { session }, deps)
    return { url: getPathname({ locale, href: withQuery(BACK_LANDING['payout-account'], { returned: 'payout-account' }) }) }
  }
}

export function backPayoutAccount(deps: DoorDeps = {}): BackResolver {
  return async ({ session }) => {
    if (!session?.organizationId || session.orgType !== 'customer') return null
    const tenantId = session.organizationId
    const parties = await asStaff(session.userId, (tx) =>
      rows<{ processor: RoutedProcessor }>(
        tx,
        raw`select processor from market.processor_party where tenant_id = ${tenantId}::uuid and origin = 'onboarded' and account_ref is not null`,
      ),
    )
    for (const p of parties) {
      try {
        await syncPayee(tenantId, p.processor, { session }, deps)
      } catch (e) {
        log.warn('payments.back.payee_sync_failed', { error: e instanceof Error ? e.name : 'unknown' })
      }
    }
    return null
  }
}

/* ── payment action ────────────────────────────────────────────────────────────────────────────────────────────── */

export function goPaymentAction(deps: DoorDeps = {}): GoResolver {
  return async ({ session, id, backUrl }) => {
    if (!id || !UUID.test(id)) return { refused: 'not_found' }
    if (!mayPay(session)) return { refused: 'permission_denied' }
    return startPaymentAction(session, id, backUrl, deps)
  }
}

export function backPaymentAction(): BackResolver {
  return async ({ session, ref }) => {
    if (!session?.organizationId || session.orgType !== 'customer') return null
    const sliceId = await finishPaymentAction(session, ref)
    return sliceId ? routes.market.sheet('transfer', sliceId) : null
  }
}
