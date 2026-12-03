/* THE VENDOR DOORS' RESOLVERS (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 2). One line per purpose
   (lib/routes.ts `VENDOR_PURPOSES`), filled by the lane that owns it — L3b `payout-account`, `payment-method`,
   `payment-action`; L4 `verify`, `liveness` — in the same change as the anchor that leads there. Until a purpose has
   a resolver, `/go/<purpose>` answers 404 (`not_available`), and `/back/<purpose>` lands on `BACK_LANDING`.

   THE CONTRACT A RESOLVER KEEPS.
     · GO: it receives the signed-in session, the locale, the `id` from the anchor (the app's own id for the subject —
       a KYB check, a settlement — never a vendor's) and the absolute `/back/<purpose>` URL. It MUST check that the id
       belongs to the session (the link may be mailed, and `/go` is a GET a cross-site page can trigger), write its
       intent row if the call has an effect (deviation 4), call the adapter OUTSIDE any transaction, and answer the
       vendor's hosted URL — or `{ refused: <code> }`, which lands the person on the purpose's page with `?refused=`.
       The handler sends them only to a same-origin path or a vendor hosted-page host (lib/vendor-nav/target.ts).
     · BACK: optional. The vendor's `outcome` is a hint, never the record (the signed webhook is, decision 3); a
       resolver may refresh what it can (`setupSessionStatus`, `poll`) and answer the landing href, or null for
       `BACK_LANDING`. It may receive no session (a liveness link finished on a phone). */
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { routes, withQuery, type VendorPurpose } from '@/lib/routes'

export type GoContext = {
  session: AppSession
  locale: Locale
  /** The app's own id from the anchor (`?id=`), validated to a short token; null when the anchor named none. */
  id: string | null
  /** This deployment's origin, e.g. `https://app.example`. */
  origin: string
  /** The absolute URL the vendor sends the person back to: `<origin>/<locale>/back/<purpose>`. */
  backUrl: string
}
export type GoAnswer = { url: string } | { refused: string }
export type GoResolver = (ctx: GoContext) => Promise<GoAnswer>

export type BackContext = {
  session: AppSession | null
  locale: Locale
  outcome: 'complete' | 'cancel' | null
  /** The vendor's or the mock's reference for what was done, as it came back (a hint, never trusted). */
  ref: string | null
}
export type BackResolver = (ctx: BackContext) => Promise<string | null>

export const GO: Readonly<Record<VendorPurpose, GoResolver | null>> = {
  verify: async (ctx) => (await import('@/lib/identity/doors')).goVerify()(ctx), // L4: KYB/KYC on the identity vendor's page (`kyb.hostedLink`)
  liveness: async (ctx) => (await import('@/lib/identity/doors')).goLiveness()(ctx), // L4: the video check, after J32's consent tick (mailable)
  'payout-account': async (ctx) => (await import('@/lib/payments/doors')).goPayoutAccount()(ctx), // L3b: the payee's onboarding (`payments.onboardPayee`), after a fresh step-up
  'payment-method': async (ctx) => (await import('@/lib/payments/doors')).goPaymentMethod()(ctx), // L3b: the payer adds a method (`payments.addPaymentMethod`); `?id=<offer>` from a Buy sheet
  'payment-action': async (ctx) => (await import('@/lib/payments/doors')).goPaymentAction()(ctx), // L3b: 3-D Secure or the bank's own step (`payments.actionLink`); `?id=<slice>`
}

export const BACK: Readonly<Record<VendorPurpose, BackResolver | null>> = {
  verify: async (ctx) => (await import('@/lib/identity/doors')).backVerify()(ctx), // L4: re-fetch the session's open checks (the outcome is a hint)
  liveness: async (ctx) => (await import('@/lib/identity/doors')).backLiveness()(ctx), // L4: re-fetch the session's open video checks
  'payout-account': async (ctx) => (await import('@/lib/payments/doors')).backPayoutAccount()(ctx), // L3b: re-fetch the account (`payeeStatus`) → the trusted destination
  'payment-method': async (ctx) => (await import('@/lib/payments/doors')).backPaymentMethod()(ctx), // L3b: re-fetch the session (`setupSessionStatus`) → the method; back to the Buy sheet
  'payment-action': async (ctx) => (await import('@/lib/payments/doors')).backPaymentAction()(ctx), // L3b: re-ask the collect (`reconcileOperation`) → the transfer sheet
}

/** Where a person lands after the vendor's page, unless a resolver says otherwise. */
export const BACK_LANDING: Readonly<Record<VendorPurpose, string>> = {
  verify: withQuery(routes.settings.root, { section: 'company', sheet: 'verify' }),
  liveness: withQuery(routes.settings.root, { section: 'company', sheet: 'verify' }),
  'payout-account': routes.settings.section('payments'),
  'payment-method': routes.settings.section('payments'),
  'payment-action': routes.market.root,
}

/** An id an anchor may carry: a uuid, or a short opaque token. */
export function goId(raw: string | null): string | null {
  if (raw === null) return null
  const v = raw.trim()
  return /^[A-Za-z0-9_:.-]{1,128}$/.test(v) ? v : null
}
