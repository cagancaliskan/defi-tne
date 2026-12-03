/* THE REAL PAYMENTS ADAPTER — Stripe Connect for USD to a non-TR payee, the iyzico marketplace for TRY and (once F4 is
   answered) USD to a TR payee (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3", "Payments" and deviation 1; ADR-0017
   §3 decision 5; CONNECT LIST rows 17–19). `REAL_FACTORIES.PAYMENTS.real` (adapters/index.ts) builds it when
   `ADAPTER_PAYMENTS=real`; each call goes to the processor its `PayerRef`/`PayeeRef` names
   (lib/transfers/processor-route.ts chose it).

   STAGE A: THE SHAPES ARE BUILT, THE NETWORK IS NOT (the kms.ts and mailer.ts pattern). The money calls the transfers path
   makes — `collect`, `paymentStatus`, `release`, `refund`, `balanceTransactions` — have their request shapes written here,
   pure and unit-tested (tests/unit/adapters/payments-real.test.ts), each on a route adapters/shared/http.ts already
   allows; `send` throws `AdapterNotBuiltError` until stage F, when lane L3c proves them against the Stripe test account
   and the iyzico sandbox (F22) and records tests/contract/{stripe,iyzico}/. The stage-F change is the body of `send`:
   `vendorFetch({ vendor, method, url, headers, body, idempotencyKey })` with the key added there (Stripe
   `Authorization: Bearer STRIPE_SECRET_KEY`; iyzico's `IYZWSv2` signature over the body with IYZICO_API_KEY /
   IYZICO_SECRET_KEY), `vendorHttpError` on a non-2xx, and the answer mapped to `CollectResult` / `release` / `refund`.
   No key is read before then. The hosted hops (`onboardPayee`, `payeeStatus`, `addPaymentMethod`, `setupSessionStatus`,
   `paymentMethodStatus`, `actionLink`) are lane L3b's: their request shapes and answer mappings are written below ("the
   hosted hops") and go through the same `send`, so they too answer `AdapterNotBuiltError` until stage F.

   CARRYING THE OPERATION. Every money request carries the operation's idempotency key twice: as the processor's
   Idempotency-Key (Stripe; iyzico has none — its `conversationId` is the key and its own replay guard) and in the object's
   metadata (Stripe `metadata[te_operation]`, iyzico `conversationId`), so a webhook names the operation it is about even
   before the call's answer came back (lib/transfers/webhook-handlers.ts).

   IDS THAT CARRY THEIR ACCOUNT. A Stripe direct charge lives on the CONNECTED account, so the payment id this adapter
   answers is `<acct_…>/<pi_…>` and the later calls (status, payout, refund) read the account from it. An iyzico payment's
   release approves its one basket item, so its id is `<paymentId>/<paymentTransactionId>`. To confirm in stage F. */
import { createHash, randomUUID } from 'node:crypto'

import { AdapterNotBuiltError, PaymentRequestRefusedError } from '@/adapters/errors'
import type { BalanceTx, CollectResult, IsoZ, PayeeRef, PayeeStatus, PayerRef, PaymentMethodKind, Payments, RefundReason } from '@/adapters/types'
import { dec, type Decimal } from '@/domain/decimal'

const STRIPE_API = 'https://api.stripe.com'
type Env = Readonly<Record<string, string | undefined>>

export interface VendorRequest {
  vendor: 'stripe' | 'iyzico'
  method: 'GET' | 'POST'
  url: string
  headers: Record<string, string>
  /** Stripe: application/x-www-form-urlencoded; iyzico: JSON. Absent on a GET. */
  body?: string
  idempotencyKey?: string
}

/** A money amount in the currency's minor unit (both USD and TRY have two decimals). Refuses a fraction of a cent rather
 *  than rounding it away. Pure. */
export function minorUnits(amount: Decimal | string, currency: string): string {
  if (!/^(USD|TRY)$/.test(currency.trim().toUpperCase())) throw new Error(`payments: no minor unit for ${currency}`)
  const minor = dec(amount).times(100)
  if (!minor.isInteger()) throw new Error(`payments: ${dec(amount).toString()} ${currency} is not a whole number of cents`)
  if (!minor.gt(0)) throw new Error('payments: an amount is positive')
  return minor.toDP(0).toString()
}

/** Stripe's form encoding, bracketed for nested objects (pure). */
export function stripeForm(params: Record<string, unknown>, prefix = ''): string {
  const out: string[] = []
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue
    const name = prefix ? `${prefix}[${k}]` : k
    if (typeof v === 'object' && !Array.isArray(v)) {
      const inner = stripeForm(v as Record<string, unknown>, name)
      if (inner) out.push(inner)
    } else {
      out.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(v))}`)
    }
  }
  return out.join('&')
}

/** `<account>/<object>` — the ids this adapter answers carry their connected account (header). Pure. */
export function joinRef(account: string, object: string): string {
  return `${account}/${object}`
}
export function splitRef(ref: string): { account: string; object: string } {
  const i = ref.indexOf('/')
  if (i < 1 || i === ref.length - 1) throw new Error(`payments: ${ref} does not carry its account`)
  return { account: ref.slice(0, i), object: ref.slice(i + 1) }
}

const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' }

/* ── Stripe Connect: a direct charge on the payee's Express account ──────────────────────────────────────────────── */

/** Collect, step 1: clone the payer's platform PaymentMethod onto the connected account (Stripe's "clone payment
 *  methods" for direct charges). Pure. */
export function stripeCloneMethodRequest(r: { idempotencyKey: string; payer: PayerRef; payee: PayeeRef }): VendorRequest {
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/payment_methods`,
    headers: { ...FORM, 'Stripe-Account': r.payee.accountRef },
    body: stripeForm({ customer: r.payer.customerRef, payment_method: r.payer.methodRef }),
    idempotencyKey: `${r.idempotencyKey}:pm`,
  }
}

/** Collect, step 2: an off-session PaymentIntent on the connected account, confirmed at once, no application fee (the
 *  fee is invoiced separately, never netted — Invariant 2). Pure. */
export function stripeCollectRequest(r: { idempotencyKey: string; payee: PayeeRef; clonedMethodRef: string; amount: Decimal | string; currency: string; ref: string }): VendorRequest {
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/payment_intents`,
    headers: { ...FORM, 'Stripe-Account': r.payee.accountRef },
    body: stripeForm({
      amount: minorUnits(r.amount, r.currency),
      currency: r.currency.trim().toLowerCase(),
      payment_method: r.clonedMethodRef,
      confirm: 'true',
      off_session: 'true',
      description: r.ref,
      metadata: { te_operation: r.idempotencyKey, te_ref: r.ref },
    }),
    idempotencyKey: r.idempotencyKey,
  }
}

/** The re-fetch of a payment (`paymentStatus`): the PaymentIntent on its connected account. Pure. */
export function stripePaymentStatusRequest(paymentId: string): VendorRequest {
  const { account, object } = splitRef(paymentId)
  return { vendor: 'stripe', method: 'GET', url: `${STRIPE_API}/v1/payment_intents/${encodeURIComponent(object)}`, headers: { 'Stripe-Account': account } }
}

/** Release: a manual Payout of the whole amount from the connected account's balance to its bank account. Pure. */
export function stripeReleaseRequest(r: { idempotencyKey: string; paymentId: string; payee: PayeeRef; amount: Decimal | string; currency: string }): VendorRequest {
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/payouts`,
    headers: { ...FORM, 'Stripe-Account': r.payee.accountRef },
    body: stripeForm({
      amount: minorUnits(r.amount, r.currency),
      currency: r.currency.trim().toLowerCase(),
      metadata: { te_operation: r.idempotencyKey, te_payment: splitRef(r.paymentId).object },
    }),
    idempotencyKey: r.idempotencyKey,
  }
}

/** Refund, in full unless an amount is named, on the connected account the charge lives on. Pure. */
export function stripeRefundRequest(r: { idempotencyKey: string; paymentId: string; amount?: Decimal | string; currency?: string; reason: RefundReason }): VendorRequest {
  const { account, object } = splitRef(r.paymentId)
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/refunds`,
    headers: { ...FORM, 'Stripe-Account': account },
    body: stripeForm({
      payment_intent: object,
      ...(r.amount !== undefined ? { amount: minorUnits(r.amount, r.currency ?? 'USD') } : {}),
      reason: 'requested_by_customer',
      metadata: { te_operation: r.idempotencyKey, te_reason: r.reason },
    }),
    idempotencyKey: r.idempotencyKey,
  }
}

/** One page of a connected account's balance transactions (or the platform's, with no account). Pure. */
export function stripeBalanceRequest(r: { accountRef?: string; from: IsoZ; to: IsoZ; cursor?: string }): VendorRequest {
  const sec = (iso: string) => String(Math.floor(Date.parse(iso) / 1000))
  const q = stripeForm({ limit: '100', created: { gte: sec(r.from), lte: sec(r.to) }, ...(r.cursor ? { starting_after: r.cursor } : {}) })
  return { vendor: 'stripe', method: 'GET', url: `${STRIPE_API}/v1/balance_transactions?${q}`, headers: r.accountRef ? { 'Stripe-Account': r.accountRef } : {} }
}

/* ── iyzico marketplace: an item per sub-merchant, approved to release ───────────────────────────────────────────── */

const iyzicoBase = (env: Env) => ((env.IYZICO_BASE_URL ?? '').trim() || 'https://sandbox-api.iyzipay.com').replace(/\/+$/, '')
/** iyzico's price string: two decimals, from the Decimal itself (no float). Pure. */
function iyzicoPrice(amount: Decimal | string): string {
  const [whole, frac = ''] = dec(amount).toDP(2).toString().split('.')
  return `${whole}.${frac.padEnd(2, '0')}`
}
const JSON_HEADERS = { 'Content-Type': 'application/json' }

/** Collect: a non-3DS payment on the payer's stored card (cardUserKey + cardToken), one basket item for the payee's
 *  sub-merchant at the full price — no commission (the fee is invoiced separately). Pure. To confirm with iyzico: a
 *  stored-card charge without the payer present (plan "to confirm with iyzico"). */
export function iyzicoCollectRequest(r: { idempotencyKey: string; payer: PayerRef; payee: PayeeRef; amount: Decimal | string; currency: string; ref: string }, env: Env = process.env): VendorRequest {
  const price = iyzicoPrice(r.amount)
  return {
    vendor: 'iyzico',
    method: 'POST',
    url: `${iyzicoBase(env)}/payment/auth`,
    headers: JSON_HEADERS,
    body: JSON.stringify({
      locale: 'en',
      conversationId: r.idempotencyKey,
      price,
      paidPrice: price,
      currency: r.currency.trim().toUpperCase(),
      installment: 1,
      basketId: r.ref,
      paymentChannel: 'WEB',
      paymentGroup: 'PRODUCT',
      paymentCard: { cardUserKey: r.payer.customerRef, cardToken: r.payer.methodRef },
      basketItems: [{ id: r.ref, name: 'Capacity transfer', category1: 'Assignment', itemType: 'VIRTUAL', price, subMerchantKey: r.payee.accountRef, subMerchantPrice: price }],
    }),
  }
}

export function iyzicoPaymentStatusRequest(paymentId: string, conversationId: string | null, env: Env = process.env): VendorRequest {
  const { account: id } = splitRef(paymentId)
  return { vendor: 'iyzico', method: 'POST', url: `${iyzicoBase(env)}/payment/detail`, headers: JSON_HEADERS, body: JSON.stringify({ locale: 'en', paymentId: id, ...(conversationId ? { paymentConversationId: conversationId } : {}) }) }
}

/** Release: approve the payee's basket item, so iyzico pays the sub-merchant. Pure. */
export function iyzicoReleaseRequest(r: { idempotencyKey: string; paymentId: string }, env: Env = process.env): VendorRequest {
  const { object: itemTransactionId } = splitRef(r.paymentId)
  return { vendor: 'iyzico', method: 'POST', url: `${iyzicoBase(env)}/payment/iyzipos/item/approve`, headers: JSON_HEADERS, body: JSON.stringify({ locale: 'en', conversationId: r.idempotencyKey, paymentTransactionId: itemTransactionId }) }
}

/** Refund: the whole payment is cancelled (`/payment/cancel`, by the payment id); a named amount refunds the item
 *  (`/payment/refund`). Pure. */
export function iyzicoRefundRequest(r: { idempotencyKey: string; paymentId: string; amount?: Decimal | string; currency: string }, env: Env = process.env): VendorRequest {
  const { account: paymentId, object: itemTransactionId } = splitRef(r.paymentId)
  if (r.amount === undefined) {
    return { vendor: 'iyzico', method: 'POST', url: `${iyzicoBase(env)}/payment/cancel`, headers: JSON_HEADERS, body: JSON.stringify({ locale: 'en', conversationId: r.idempotencyKey, paymentId }) }
  }
  return {
    vendor: 'iyzico',
    method: 'POST',
    url: `${iyzicoBase(env)}/payment/refund`,
    headers: JSON_HEADERS,
    body: JSON.stringify({ locale: 'en', conversationId: r.idempotencyKey, paymentTransactionId: itemTransactionId, price: iyzicoPrice(r.amount), currency: r.currency.trim().toUpperCase() }),
  }
}

export function iyzicoBalanceRequest(r: { from: IsoZ; to: IsoZ; cursor?: string }, env: Env = process.env): VendorRequest {
  return {
    vendor: 'iyzico',
    method: 'POST',
    url: `${iyzicoBase(env)}/v2/reporting/payment/transactions`,
    headers: JSON_HEADERS,
    body: JSON.stringify({ locale: 'en', transactionDate: r.from.slice(0, 10), page: r.cursor ? parseInt(r.cursor, 10) : 1 }),
  }
}

/* ── the hosted hops (lane L3b): the payee's onboarding, the payer's method, the payer's own step ─────────────────

   The person leaves for the PROCESSOR's own page by a top-level navigation (`/go/<purpose>`, lib/payments/doors.ts) and
   comes back to `/back/<purpose>`; the app then asks the processor what happened. Every shape here is a first draft
   against the processors' published API, to be confirmed with the Stripe test account and the iyzico sandbox in stage F
   (lane L3c records tests/contract/{stripe,iyzico}/). Each POST to Stripe carries an Idempotency-Key (the allowlist
   requires one for every write to a vendor that takes it, adapters/shared/http.ts). Pure. */

/** `url` with `q` appended as query parameters, keeping any it already has. Stripe's `{CHECKOUT_SESSION_ID}` template
 *  stays literal (Stripe fills it in when it sends the person back). Pure. */
export function withReturnQuery(url: string, q: Record<string, string>): string {
  const [base, hash = ''] = url.split('#', 2)
  const sep = base!.includes('?') ? '&' : '?'
  const pairs = Object.entries(q).map(([k, v]) => `${encodeURIComponent(k)}=${v === '{CHECKOUT_SESSION_ID}' ? v : encodeURIComponent(v)}`)
  return `${base}${sep}${pairs.join('&')}${hash ? `#${hash}` : ''}`
}

/** Onboarding, step 1: an Express connected account for the payee, payouts on a MANUAL schedule (the release is our
 *  call, Invariant 2), card payments and transfers requested. Pure. */
export function stripeCreateAccountRequest(r: { idempotencyKey: string; tenantId: string; country: string; email?: string }): VendorRequest {
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/accounts`,
    headers: FORM,
    body: stripeForm({
      type: 'express',
      country: r.country.trim().toUpperCase(),
      email: r.email,
      capabilities: { card_payments: { requested: 'true' }, transfers: { requested: 'true' } },
      settings: { payouts: { schedule: { interval: 'manual' } } },
      metadata: { te_tenant: r.tenantId },
    }),
    idempotencyKey: `${r.idempotencyKey}:account`,
  }
}

/** Onboarding, step 2: the hosted page itself (an Account Link: single-use and short-lived, so each trip asks a new one
 *  under its own key). `account_onboarding` until the account can be paid, then `account_update` (the payee changes
 *  its bank account there — which the app then files as a four-eyes change, lib/payments/payee.ts). `refreshUrl` is
 *  `/go/payout-account` again: Stripe sends an expired link there, and the door asks for a fresh one. Pure. */
export function stripeAccountLinkRequest(r: { accountRef: string; returnUrl: string; refreshUrl: string; type: 'account_onboarding' | 'account_update'; linkKey: string }): VendorRequest {
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/account_links`,
    headers: FORM,
    body: stripeForm({ account: r.accountRef, refresh_url: r.refreshUrl, return_url: withReturnQuery(r.returnUrl, { outcome: 'complete', ref: r.accountRef }), type: r.type }),
    idempotencyKey: r.linkKey,
  }
}

/** The payee's account as the processor holds it (`payeeStatus`). Pure. */
export function stripeAccountRequest(accountRef: string): VendorRequest {
  return { vendor: 'stripe', method: 'GET', url: `${STRIPE_API}/v1/accounts/${encodeURIComponent(accountRef)}`, headers: {} }
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const strOf = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** A Stripe Account → `PayeeStatus`: the payouts switch, what is still due (currently due and past due), and the
 *  default external BANK account the processor verified — the one the app writes `trusted_payout_account` from.
 *  A card as the external account, or none, is `externalAccount: null`. Pure. */
export function stripePayeeStatusOf(account: unknown): PayeeStatus {
  const a = obj(account) ?? {}
  const req = obj(a.requirements) ?? {}
  const due = [...new Set([...listOf(req.currently_due), ...listOf(req.past_due)].filter((x): x is string => typeof x === 'string'))]
  const banks = listOf(obj(a.external_accounts)?.data).map(obj).filter((x): x is Record<string, unknown> => x !== null && x.object === 'bank_account')
  const bank = banks.find((b) => b.default_for_currency === true) ?? banks[0] ?? null
  const last4 = strOf(bank?.last4)
  const externalAccount =
    bank && strOf(bank.id) && last4 && /^[0-9]{4}$/.test(last4)
      ? {
          ref: strOf(bank.id) as string,
          last4,
          holderName: strOf(bank.account_holder_name) ?? strOf(obj(a.business_profile)?.name) ?? '',
          country: (strOf(bank.country) ?? strOf(a.country) ?? '').toUpperCase(),
          bankName: strOf(bank.bank_name) ?? '',
        }
      : null
  return { payoutsEnabled: a.payouts_enabled === true, requirementsDue: due, externalAccount }
}

/** Add-method, step 1 (only for a payer the processor does not know yet): the platform Customer. Pure. */
export function stripeCreateCustomerRequest(r: { idempotencyKey: string; tenantId: string }): VendorRequest {
  return { vendor: 'stripe', method: 'POST', url: `${STRIPE_API}/v1/customers`, headers: FORM, body: stripeForm({ metadata: { te_tenant: r.tenantId } }), idempotencyKey: `${r.idempotencyKey}:customer` }
}

/** The Checkout payment-method types for what the app asks for: a card, and US bank debit (`us_bank_account`, ACH). */
export const STRIPE_METHOD_TYPES: Readonly<Record<PaymentMethodKind, string>> = { card: 'card', bank_debit: 'us_bank_account' }

/** Add-method, step 2: a Checkout Session in `mode=setup` on the platform Customer — the processor's own page stores
 *  the method; nothing is charged. The way back carries `outcome` and the session id (`{CHECKOUT_SESSION_ID}`, which
 *  Stripe fills in) so `/back/payment-method` can name the session it asks about. Pure. */
export function stripeCheckoutSetupRequest(r: { idempotencyKey: string; customerRef: string; methods: PaymentMethodKind[]; returnUrl: string; cancelUrl: string }): VendorRequest {
  const types = [...new Set(r.methods)].map((m) => STRIPE_METHOD_TYPES[m])
  if (types.length === 0) throw new Error('payments: a setup session asks for at least one kind of method')
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/checkout/sessions`,
    headers: FORM,
    body: stripeForm({
      mode: 'setup',
      currency: 'usd',
      customer: r.customerRef,
      payment_method_types: Object.fromEntries(types.map((t, i) => [String(i), t])),
      success_url: withReturnQuery(r.returnUrl, { outcome: 'complete', ref: '{CHECKOUT_SESSION_ID}' }),
      cancel_url: withReturnQuery(r.cancelUrl, { outcome: 'cancel' }),
      metadata: { te_operation: r.idempotencyKey },
    }),
    idempotencyKey: r.idempotencyKey,
  }
}

/** What became of a setup session (`setupSessionStatus`): the session with its SetupIntent expanded. Pure. */
export function stripeCheckoutSessionRequest(sessionRef: string): VendorRequest {
  return { vendor: 'stripe', method: 'GET', url: `${STRIPE_API}/v1/checkout/sessions/${encodeURIComponent(sessionRef)}?${stripeForm({ expand: { 0: 'setup_intent' } })}`, headers: {} }
}

/** A Checkout Session → `setupSessionStatus`'s answer. The method is the SetupIntent's (expanded or bare). Pure. */
export function stripeSetupSessionOf(session: unknown): { state: 'open' | 'complete' | 'expired'; customerRef: string; methodRef: string | null } {
  const s = obj(session) ?? {}
  const status = s.status === 'complete' || s.status === 'expired' ? s.status : 'open'
  const intent = s.setup_intent
  const pm = obj(intent)?.payment_method
  const methodRef = strOf(obj(pm)?.id) ?? strOf(pm)
  return { state: status, customerRef: strOf(s.customer) ?? strOf(obj(s.customer)?.id) ?? '', methodRef: status === 'complete' ? methodRef : null }
}

/** A stored method (`paymentMethodStatus`). Pure. */
export function stripePaymentMethodRequest(methodRef: string): VendorRequest {
  return { vendor: 'stripe', method: 'GET', url: `${STRIPE_API}/v1/payment_methods/${encodeURIComponent(methodRef)}`, headers: {} }
}

/** A PaymentMethod → `paymentMethodStatus`'s answer. A card that Checkout stored is chargeable; a US bank account is,
 *  unless Stripe reports it blocked. To confirm in stage F: a bank account still waiting on micro-deposits is a
 *  SetupIntent in `requires_action`, which the session read sees — it should read `pending` here. Pure. */
export function stripeMethodStatusOf(method: unknown): { state: 'verified' | 'pending' | 'failed'; kind: PaymentMethodKind; brand?: string; last4?: string } {
  const m = obj(method) ?? {}
  if (m.type === 'us_bank_account') {
    const bank = obj(m.us_bank_account) ?? {}
    const blocked = obj(bank.status_details)?.blocked
    const last4 = strOf(bank.last4)
    // `ach` is the brand the app has always shown for a US bank debit (lib/actions/market-buyer/steps.ts's brands).
    return { state: blocked ? 'failed' : 'verified', kind: 'bank_debit', brand: 'ach', ...(last4 ? { last4 } : {}) }
  }
  const card = obj(m.card) ?? {}
  const last4 = strOf(card.last4)
  const brand = strOf(card.brand)
  return { state: m.type === 'card' ? 'verified' : 'failed', kind: 'card', ...(brand ? { brand } : {}), ...(last4 ? { last4 } : {}) }
}

/** The payer's own step for an off-session payment the bank wants to authenticate (`actionLink`): the PaymentIntent is
 *  confirmed again with a return URL and no SDK, so Stripe answers a `redirect_to_url` the person is sent to by
 *  navigation (never an embed). On the connected account the charge lives on. Pure. */
export function stripeActionConfirmRequest(r: { paymentId: string; returnUrl: string; linkKey: string }): VendorRequest {
  const { account, object } = splitRef(r.paymentId)
  return {
    vendor: 'stripe',
    method: 'POST',
    url: `${STRIPE_API}/v1/payment_intents/${encodeURIComponent(object)}/confirm`,
    headers: { ...FORM, 'Stripe-Account': account },
    body: stripeForm({ return_url: withReturnQuery(r.returnUrl, { ref: r.paymentId }), use_stripe_sdk: 'false' }),
    idempotencyKey: r.linkKey,
  }
}

/** The confirm's answer → the page's URL, or null when the bank asked for nothing a page can do. Pure. */
export function stripeActionUrlOf(intent: unknown): string | null {
  return strOf(obj(obj(obj(intent)?.next_action)?.redirect_to_url)?.url)
}

/** iyzico's sub-merchant type for the payee's account kind (first draft: a person, or a limited / joint-stock
 *  company; a sole proprietorship is `PRIVATE_COMPANY`). */
export type IyzicoSubMerchantType = 'PERSONAL' | 'PRIVATE_COMPANY' | 'LIMITED_OR_JOINT_STOCK_COMPANY'

/** The stable reference of an IBAN without keeping it: `iban_<first 24 hex of sha256(the normalised IBAN)>` — what the
 *  app stores as the destination's processor reference, with the last four digits beside it. Pure. */
export function ibanRef(iban: string): { ref: string; last4: string } {
  const n = iban.replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/.test(n)) throw new PaymentRequestRefusedError('unknown_payee', 'not an IBAN')
  return { ref: `iban_${createHash('sha256').update(n).digest('hex').slice(0, 24)}`, last4: n.slice(-4) }
}

/** iyzico onboarding: the sub-merchant created through the API from the IBAN the payee gave (iyzico has no hosted
 *  onboarding page). `subMerchantExternalId` is the tenant id. Identity fields (identity or tax number, tax office,
 *  address, phone) are added in stage F against the sandbox's required set — first draft. Pure. */
export function iyzicoSubMerchantRequest(r: { idempotencyKey: string; tenantId: string; iban: string; legalName: string; email?: string; type: IyzicoSubMerchantType }, env: Env = process.env): VendorRequest {
  ibanRef(r.iban)
  return {
    vendor: 'iyzico',
    method: 'POST',
    url: `${iyzicoBase(env)}/onboarding/submerchant`,
    headers: JSON_HEADERS,
    body: JSON.stringify({
      locale: 'en',
      conversationId: r.idempotencyKey,
      subMerchantExternalId: r.tenantId,
      subMerchantType: r.type,
      name: r.legalName,
      ...(r.type === 'PERSONAL' ? {} : { legalCompanyTitle: r.legalName }),
      ...(r.email ? { email: r.email } : {}),
      iban: r.iban.replace(/\s+/g, '').toUpperCase(),
      currency: 'TRY',
    }),
  }
}

/** iyzico's sub-merchant, looked up by OUR external id (iyzico has no lookup by its key). Pure. */
export function iyzicoSubMerchantDetailRequest(subMerchantExternalId: string, env: Env = process.env): VendorRequest {
  return { vendor: 'iyzico', method: 'POST', url: `${iyzicoBase(env)}/onboarding/submerchant/detail`, headers: JSON_HEADERS, body: JSON.stringify({ locale: 'en', subMerchantExternalId }) }
}

/** iyzico's sub-merchant detail → `PayeeStatus`. The IBAN in the answer is reduced at once to its reference and last
 *  four digits and never kept. A created sub-merchant can be paid (first draft: iyzico's own approval of a new
 *  sub-merchant, if any, is to be confirmed in stage F). Pure. */
export function iyzicoPayeeStatusOf(detail: unknown): PayeeStatus {
  const d = obj(detail) ?? {}
  const ok = d.status === 'success' && strOf(d.subMerchantKey) !== null
  const iban = strOf(d.iban)
  let externalAccount: PayeeStatus['externalAccount'] = null
  if (ok && iban) {
    try {
      const { ref, last4 } = ibanRef(iban)
      externalAccount = { ref, last4, holderName: strOf(d.legalCompanyTitle) ?? strOf(d.name) ?? '', country: iban.slice(0, 2).toUpperCase(), bankName: '' }
    } catch {
      externalAccount = null
    }
  }
  return { payoutsEnabled: ok, requirementsDue: ok ? [] : ['sub_merchant'], externalAccount }
}

/** What became of an iyzico checkout form (`setupSessionStatus`): the form's detail by its token. A stored card is the
 *  pair (cardUserKey, cardToken) — the customer and the method. Pure. */
export function iyzicoCheckoutFormDetailRequest(token: string, env: Env = process.env): VendorRequest {
  return { vendor: 'iyzico', method: 'POST', url: `${iyzicoBase(env)}/payment/iyzipos/checkoutform/auth/ecom/detail`, headers: JSON_HEADERS, body: JSON.stringify({ locale: 'en', token }) }
}

export function iyzicoSetupSessionOf(detail: unknown): { state: 'open' | 'complete' | 'expired'; customerRef: string; methodRef: string | null } {
  const d = obj(detail) ?? {}
  const done = d.status === 'success' && strOf(d.cardToken) !== null
  return { state: done ? 'complete' : 'open', customerRef: strOf(d.cardUserKey) ?? '', methodRef: done ? strOf(d.cardToken) : null }
}

/* ── the adapter ─────────────────────────────────────────────────────────────────────────────────────────────────── */

/** Stage F replaces this body (header): `vendorFetch(req)` with the key, then the answer mapped. Until then the request
 *  is built — so a shape that cannot be built (a fraction of a cent, an id without its account) fails here first — and
 *  refused by name. */
async function send(req: VendorRequest): Promise<never> {
  void req
  throw new AdapterNotBuiltError('ADAPTER_PAYMENTS', 'real')
}

/** The processor a bare reference belongs to: Stripe's carry their prefix (`acct_`, `cs_`, `pm_`, `ba_`, and a payment
 *  id `<acct_…>/<pi_…>`); anything else is iyzico's. Pure. */
export function stripeOwns(ref: string): boolean {
  return /^(acct|cs|pm|ba|card|seti)_/.test(ref)
}

/** Stage F's open questions, refused by name until they are answered (no shape is guessed): iyzico stores a card only
 *  inside a payment (its checkout form needs a price, and a verification charge is a figure nobody gave), its
 *  sub-merchant is looked up by our external id (not by the account reference the interface carries), and its 3-D
 *  Secure answers an HTML page to embed, which decision 2 forbids — a navigable page is to be confirmed with iyzico. */
const iyzicoQuestion = async (): Promise<never> => {
  throw new AdapterNotBuiltError('ADAPTER_PAYMENTS', 'real')
}

export function createRealPayments(env: Env = process.env): Payments {
  return {
    async onboardPayee(r) {
      if (r.processor === 'iyzico') {
        if (!r.prefill?.iban) throw new PaymentRequestRefusedError('unknown_payee', 'iyzico onboards a sub-merchant from an IBAN the payee gives')
        return send(iyzicoSubMerchantRequest({ idempotencyKey: r.idempotencyKey, tenantId: r.tenantId, iban: r.prefill.iban, legalName: r.prefill.legalName ?? '', email: r.prefill.email, type: 'PRIVATE_COMPANY' }, env))
      }
      if (!r.accountRef) await send(stripeCreateAccountRequest({ idempotencyKey: r.idempotencyKey, tenantId: r.tenantId, country: r.country, email: r.prefill?.email }))
      return send(stripeAccountLinkRequest({ accountRef: r.accountRef ?? '', returnUrl: r.returnUrl, refreshUrl: r.refreshUrl, type: r.accountRef ? 'account_update' : 'account_onboarding', linkKey: `${r.idempotencyKey}:link:${randomUUID()}` }))
    },
    async payeeStatus(accountRef) {
      if (!stripeOwns(accountRef)) return iyzicoQuestion()
      return send(stripeAccountRequest(accountRef))
    },
    async addPaymentMethod(r) {
      if (r.processor === 'iyzico') return iyzicoQuestion()
      if (!r.customerRef) await send(stripeCreateCustomerRequest({ idempotencyKey: r.idempotencyKey, tenantId: r.tenantId }))
      return send(stripeCheckoutSetupRequest({ idempotencyKey: r.idempotencyKey, customerRef: r.customerRef ?? '', methods: r.methods, returnUrl: r.returnUrl, cancelUrl: r.cancelUrl }))
    },
    async setupSessionStatus(sessionRef) {
      return send(stripeOwns(sessionRef) ? stripeCheckoutSessionRequest(sessionRef) : iyzicoCheckoutFormDetailRequest(sessionRef, env))
    },
    async paymentMethodStatus(methodRef) {
      if (!stripeOwns(methodRef)) return iyzicoQuestion()
      return send(stripePaymentMethodRequest(methodRef))
    },
    async actionLink(r) {
      if (!r.paymentId.startsWith('acct_')) return iyzicoQuestion()
      return send(stripeActionConfirmRequest({ paymentId: r.paymentId, returnUrl: r.returnUrl, linkKey: `action:${r.paymentId}:${randomUUID()}` }))
    },

    async collect(r): Promise<CollectResult> {
      if (r.payer.processor === 'stripe') {
        await send(stripeCloneMethodRequest(r))
        return send(stripeCollectRequest({ idempotencyKey: r.idempotencyKey, payee: r.payee, clonedMethodRef: r.payer.methodRef, amount: r.amount, currency: r.currency, ref: r.ref }))
      }
      return send(iyzicoCollectRequest(r, env))
    },
    async paymentStatus(paymentId): Promise<CollectResult> {
      return send(paymentId.startsWith('acct_') ? stripePaymentStatusRequest(paymentId) : iyzicoPaymentStatusRequest(paymentId, null, env))
    },
    async release(r) {
      return send(r.payee.processor === 'stripe' ? stripeReleaseRequest(r) : iyzicoReleaseRequest(r, env))
    },
    async refund(r) {
      return send(r.paymentId.startsWith('acct_') ? stripeRefundRequest(r) : iyzicoRefundRequest({ ...r, currency: 'TRY' }, env))
    },
    async balanceTransactions(r): Promise<{ txns: BalanceTx[]; nextCursor: string | null }> {
      return send(r.accountRef?.startsWith('acct_') || !r.accountRef ? stripeBalanceRequest(r) : iyzicoBalanceRequest(r, env))
    },
  }
}
