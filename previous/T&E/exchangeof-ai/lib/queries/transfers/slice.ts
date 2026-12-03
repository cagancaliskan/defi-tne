/* Read models for the transfer widgets other areas embed (`components/transfers/*`):
   consent status, execution checklist, settlement summary, evidence pack.

   Every read runs through the READER's own session (`withSession` with the person's org
   and role), so RLS decides what comes back: a seller and a buyer read their own slice
   (`party_rw`), the provider's authority reads the consent rows addressed to it
   (`provider_r`), staff read everything, the index administrator reads the evidence pack
   and nothing else of the market (0012). A widget that receives `null` renders its E0 —
   "not visible to you" and "does not exist" are deliberately the same answer.

   Timestamps leave here as ISO-Z strings, amounts as decimal strings: no Date and no
   number crosses into a component (Invariant 9; CLAUDE.md rule 3). */
import { payoutDeadline, executionDeadline } from '@/domain/lifecycle'
import type { OrgType } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { withSession, withStaff, type Tx } from '@/lib/db/withSession'
import { carveOutCoverage } from '@/lib/actions/transfers/core/consent'
import { settlementBlockers } from '@/lib/actions/transfers/core/settlement'
import { hasPermission, roleFits, type Permission, type Role } from '@/lib/auth/roles'
import { ReadRefused } from '@/lib/queries/read-refused'
import { one, raw, rows, toIso } from './sql'

export interface ReaderCtx {
  tenantId: string | null
  userId: string | null
  orgType: OrgType
  role: string | null
}

/** The reader context from an app session (`lib/auth/session.ts`), or null for a person
 *  with no organisation seat — the widgets render their E0 for null. */
export function readerOf(session: { organizationId: string | null; userId: string; orgType: OrgType | null; role: string | null } | null): ReaderCtx | null {
  if (!session || !session.orgType) return null
  return { tenantId: session.organizationId, userId: session.userId, orgType: session.orgType, role: session.role }
}

/* THE STAFF BRANCH NAMES ITS VERB (25 Sep 2026, founder answer 5; ADR-0012 staff least
   privilege). A te_staff reader used to read every slice's consent, execution, money and
   evidence because it was staff. It reads them now because its seat holds a verb that needs
   them: the desk seats run the transfer (`desk.read`), the compliance seats investigate it
   (`desk.transfer.read`) — the two groups /desk/consents/[id] and /desk/executions/[sliceId]
   open for (lib/auth/page-read.ts). Reconciliation runs are the desk's and the finance
   officer's (`desk.reconciliation.read`). A staff seat holding none of them is refused with
   `ReadRefused` BEFORE a transaction opens, never answered empty: an empty settlement reads
   as "nothing owed" (lib/queries/read-refused.ts, "throw, don't answer empty"). The index
   administrator and the regulator are not te_staff and keep their own grants. */
const TRANSFER_READ: readonly Permission[] = ['desk.read', 'desk.transfer.read']
const RECON_READ: readonly Permission[] = ['desk.read', 'desk.reconciliation.read']

/** The belt for a te_staff reader: its role fits its organisation and holds one of `need`.
 *  No-op for every other organisation type. */
function requireStaffRead(ctx: ReaderCtx, need: readonly Permission[]): void {
  if (ctx.orgType !== 'te_staff') return
  const role = ctx.role
  if (role !== null && roleFits(ctx.orgType, role) && need.some((p) => hasPermission(role as Role, p))) return
  throw new ReadRefused(need, role as Role | null)
}

/**
 * Who may read a slice's transfer record, decided by the reader's OWN session, then read.
 *
 * A slice is two-sided (`party_rw`: seller OR buyer), but the rows around it are not: the
 * listing, the consent request and its documents carry only the seller's `tenant_id`, so a
 * buyer reading them through its own session gets nothing, and a widget that says "no
 * consent requested" to the buyer of a consented slice is a false statement. So:
 *
 *   1. visibility is asked of the reader's session — `market.slice` under RLS answers it
 *      (seller, buyer, or — for the consent/execution widgets only — the provider whose
 *      authority the request names, `provider_r`);
 *   2. a customer reader must additionally BE the seller or the buyer for the money and the
 *      evidence (a provider sees its consent and execution rows, never the settlement);
 *   3. only then is the detail read staff-shaped, scoped to that one slice id.
 *
 * Staff read with their own role once their seat holds a transfer verb (`requireStaffRead`);
 * the index administrator and the regulator read with their own role unchanged.
 */
async function readAsParty<T>(
  ctx: ReaderCtx,
  sliceId: string,
  scope: 'consent' | 'money',
  fn: (tx: Tx) => Promise<T | null>,
): Promise<T | null> {
  if (ctx.orgType !== 'customer' && ctx.orgType !== 'provider') {
    requireStaffRead(ctx, TRANSFER_READ)
    return withSession(ctx, fn)
  }
  const visible = await withSession(ctx, (tx) =>
    one<{ seller: string; buyer: string }>(tx, raw`select tenant_id as seller, buyer_tenant_id as buyer from market.slice where id = ${sliceId}::uuid`),
  )
  if (!visible) return null
  const party = ctx.tenantId !== null && (visible.seller === ctx.tenantId || visible.buyer === ctx.tenantId)
  if (!party && (scope === 'money' || ctx.orgType === 'customer')) return null
  return withStaff({ userId: ctx.userId, role: ctx.role }, fn)
}

export interface ConsentView {
  sliceId: string
  sliceState: string
  fundingPending: boolean
  requestState: string | null
  authorityName: string | null
  sentAt: string | null
  respondedAt: string | null
  daysToConsent: number | null
  instrumentDocumentSha: string | null
  refusalDocumentSha: string | null
  /** What the recorded consent stands on (0609, Round 4 · Part 2): the provider's answer to this
   *  letter, or the standing carve-out it signed. Null until a consent instrument is recorded. */
  basis: ConsentBasis | null
  /** When `basis` is the carve-out: the day the provider signed it (ISO-Z). */
  carveOutSignedAt: string | null
  /** Before any letter: a standing carve-out on file covers this slice NOW (`market.carve_out_gap`),
   *  so the desk's letter will record the consent at once and the provider gets a notice, not a
   *  request. Advisory — the send asks the database again under the carve-out's lock. */
  carveOutCovers: boolean
  observedAt: string
}

export type ConsentBasis = 'per_transaction' | 'standing_carve_out'

export interface ExecutionView {
  sliceId: string
  sliceState: string
  consentedAt: string | null
  deadline: string | null
  confirmedAt: string | null
  opProvisioned: boolean
  opBillingReattributed: boolean
  opObligationNetted: boolean
  buyerProviderTenantRef: string | null
  observedAt: string
}

export interface SettlementView {
  sliceId: string
  sliceState: string
  pricePerUnit: string | null
  unit: string
  units: string
  currency: string
  transferAmount: string | null
  usdRef: string | null
  payerIsBuyer: boolean | null
  fundsCollectedAt: string | null
  payoutDeadline: string | null
  holdUntil: string | null
  payoutAt: string | null
  payoutAmount: string | null
  refundedAt: string | null
  state: string | null
  blockers: string[]
  /** The reader's own side only (20 §6): a seller reader gets `buyerFee: null`, a buyer reader
   *  `sellerFee: null` and no waiver (the launch waiver is on the seller's fee). Staff see both.
   *  Null here is "not yours", not zero — the JSON download carries the same shape. */
  fee: {
    sellerFee: string | null
    buyerFee: string | null
    currency: string
    waived: boolean
    wouldHaveBeen: string | null
    status: string
  } | null
  invoices: { side: string; amount: string; currency: string; usdRef: string | null; number: string | null; issuedAt: string }[]
  /** A customer reader's own side. The fee lines and invoices are that party's only: a
   *  seller's fee is the seller's business, and shown to the buyer it reveals the seller's
   *  net recovery (20 §6). Null for staff, who see both. */
  readerSide: 'seller' | 'buyer' | null
  observedAt: string
}

/* SEC-008 (tipping-off): a customer reading its own payout's blockers is told the payout is
   under review, never WHY. A halt on its payout is a sanctions or compliance matter about one
   of the two parties, and a reconciliation break names a counterparty (0020 revoked the table
   from tenants for exactly that); both are `payout_under_review` to a customer. A hold on the
   payee's own destination, or its missing account, is the payee's own fact and is said to the
   payee as it is — to the other party it is the same neutral word. Staff read every code. */
// `party_suspended` (fix round): a payee that may not trade is a compliance fact about one of the
// two parties — to either of them it is the same neutral word.
// Round 4 · Part 3 (0610): an open dispute is the payer's act at the processor — to either party the neutral word;
// the payee's own processor account not yet able to receive is the payee's own fact, said to it as it is.
const REVIEW_CODES: ReadonlySet<string> = new Set(['halt_open', 'recon_break_open', 'party_suspended', 'dispute_open', 'dispute_lost'])
const PAYEE_OWN_CODES: ReadonlySet<string> = new Set(['payout_held', 'payee_account_missing', 'payee_payouts_disabled'])

export function blockersForCustomer(codes: readonly string[], readerIsPayee: boolean): string[] {
  const out: string[] = []
  for (const code of codes) {
    const shown = REVIEW_CODES.has(code) || (PAYEE_OWN_CODES.has(code) && !readerIsPayee) ? 'payout_under_review' : code
    if (!out.includes(shown)) out.push(shown)
  }
  return out
}

export interface EvidenceView {
  packId: string
  sliceId: string
  complete: boolean
  items: { key: string; present: boolean; sha256: string | null }[]
  uboOverlap: boolean | null
  hoursToClose: string | null
  packSha256: string | null
  completedAt: string | null
  instrument?: string | null
  units?: string | null
  unit?: string | null
  remainingTermBucket?: string | null
  /** SEC-063: what `packSha256` covers — sha256 of its RFC 8785 canonical JSON. Null for a
   *  pack completed before 0604 stored it. */
  manifest?: unknown
  observedAt: string
}

export async function consentView(ctx: ReaderCtx, sliceId: string): Promise<ConsentView | null> {
  return readAsParty(ctx, sliceId, 'consent', async (tx) => {
    const s = await one<{ state: string; funding_pending: boolean; provider: string; instrument: string }>(
      tx,
      raw`select s.state::text as state, s.funding_pending, r.provider::text as provider, r.instrument::text as instrument
            from market.slice s
            join market.listing l on l.id = s.listing_id
            join market.instrument_rule r on r.id = l.instrument_rule_id
           where s.id = ${sliceId}::uuid`,
    )
    if (!s) return null
    const cr = await one<{
      state: string
      person_name: string | null
      sent_at: string | Date
      responded_at: string | Date | null
      days_to_consent: number | null
      instrument_sha: string | null
      refusal_sha: string | null
      basis: string | null
      carve_out_signed_at: string | Date | null
    }>(
      tx,
      raw`select cr.state, a.person_name, cr.sent_at, cr.responded_at, cr.days_to_consent,
                 di.sha256 as instrument_sha, dr.sha256 as refusal_sha,
                 ci.basis, p.signed_at as carve_out_signed_at
            from market.consent_request cr
            left join market.consent_authority a on a.id = cr.authority_id
            left join market.consent_instrument ci on ci.consent_request_id = cr.id
            left join market.carve_out_proposal p on p.id = ci.carve_out_proposal_id
            left join core.document di on di.id = ci.document_id
            left join core.document dr on dr.id = cr.refusal_document_id
           where cr.slice_id = ${sliceId}::uuid
           order by cr.sent_at desc limit 1`,
    )
    // Only a slice still waiting for its letter asks whether a carve-out would cover it; most have
    // none on file, and carveOutCoverage asks the database only when one is.
    const coverage = !cr && s.state === 'matched' ? await carveOutCoverage(tx, sliceId, s.provider, s.instrument) : null
    const basis = cr?.basis === 'standing_carve_out' || cr?.basis === 'per_transaction' ? cr.basis : null
    return {
      sliceId,
      sliceState: s.state,
      fundingPending: s.funding_pending,
      requestState: cr?.state ?? null,
      authorityName: cr?.person_name ?? null,
      sentAt: toIso(cr?.sent_at ?? null),
      respondedAt: toIso(cr?.responded_at ?? null),
      daysToConsent: cr?.days_to_consent ?? null,
      instrumentDocumentSha: cr?.instrument_sha ?? null,
      refusalDocumentSha: cr?.refusal_sha ?? null,
      basis,
      carveOutSignedAt: basis === 'standing_carve_out' ? toIso(cr?.carve_out_signed_at ?? null) : null,
      carveOutCovers: coverage?.covered === true,
      observedAt: clock().iso(),
    }
  })
}

export async function executionView(ctx: ReaderCtx, sliceId: string): Promise<ExecutionView | null> {
  return readAsParty(ctx, sliceId, 'consent', async (tx) => {
    const s = await one<{ state: string; consented_at: string | Date | null }>(
      tx,
      raw`select state::text as state, consented_at from market.slice where id = ${sliceId}::uuid`,
    )
    if (!s) return null
    const e = await one<{
      confirmed_at: string | Date
      op_provisioned: boolean
      op_billing_reattributed: boolean
      op_obligation_netted: boolean
      buyer_provider_tenant_ref: string
    }>(
      tx,
      raw`select confirmed_at, op_provisioned, op_billing_reattributed, op_obligation_netted, buyer_provider_tenant_ref
            from market.execution_confirmation where slice_id = ${sliceId}::uuid`,
    )
    const consentedAt = toIso(s.consented_at)
    return {
      sliceId,
      sliceState: s.state,
      consentedAt,
      deadline: consentedAt ? executionDeadline(consentedAt, 'US') : null,
      confirmedAt: toIso(e?.confirmed_at ?? null),
      opProvisioned: e?.op_provisioned ?? false,
      opBillingReattributed: e?.op_billing_reattributed ?? false,
      opObligationNetted: e?.op_obligation_netted ?? false,
      buyerProviderTenantRef: e?.buyer_provider_tenant_ref ?? null,
      observedAt: clock().iso(),
    }
  })
}

/** 20 §6: each party sees the fee charged to it, and only that one. `null` side = staff. */
export function feeForReader(
  readerSide: 'seller' | 'buyer' | null,
  fee: NonNullable<SettlementView['fee']>,
): NonNullable<SettlementView['fee']> {
  if (readerSide === 'seller') return { ...fee, buyerFee: null }
  if (readerSide === 'buyer') return { ...fee, sellerFee: null, waived: false, wouldHaveBeen: null }
  return fee
}

export async function settlementView(ctx: ReaderCtx, sliceId: string): Promise<SettlementView | null> {
  return readAsParty(ctx, sliceId, 'money', async (tx) => {
    const s = await one<{
      state: string
      units: string
      unit: string
      currency: string
      price: string | null
      seller: string
      buyer: string
    }>(
      tx,
      raw`select s.state::text as state, s.units::text as units, l.unit, l.settlement_currency as currency,
                 m.price_per_unit::text as price, s.tenant_id as seller, s.buyer_tenant_id as buyer
            from market.slice s join market.listing l on l.id = s.listing_id
            left join market.match m on m.slice_id = s.id
           where s.id = ${sliceId}::uuid`,
    )
    if (!s) return null
    const readerSide: 'seller' | 'buyer' | null =
      ctx.orgType === 'customer' ? (ctx.tenantId === s.seller ? 'seller' : ctx.tenantId === s.buyer ? 'buyer' : null) : null
    const st = await one<{
      transfer_amount: string
      usd_ref: string | null
      payer_tenant_id: string
      payee_tenant_id: string
      funds_collected_at: string | Date
      first_settlement_hold_until: string | Date | null
      payout_at: string | Date | null
      payout_amount: string | null
      refunded_at: string | Date | null
      state: string
    }>(
      tx,
      raw`select transfer_amount::text as transfer_amount, usd_ref::text as usd_ref, payer_tenant_id, payee_tenant_id, funds_collected_at,
                 first_settlement_hold_until, payout_at, payout_amount::text as payout_amount, refunded_at, state::text as state
            from market.settlement where slice_id = ${sliceId}::uuid`,
    )
    const fa = await one<{ seller_fee: string; buyer_fee: string; base_currency: string; waived: boolean; would: string | null; status: string }>(
      tx,
      raw`select fa.seller_fee::text as seller_fee, fa.buyer_fee::text as buyer_fee, fa.base_currency, fa.waived,
                 fw.would_have_been::text as would, fa.status
            from market.fee_assessment fa left join market.fee_waiver fw on fw.fee_assessment_id = fa.id
           where fa.slice_id = ${sliceId}::uuid`,
    )
    const invoices = await rows<{ side: string; amount: string; currency: string; usd_ref: string | null; number: string | null; issued_at: string | Date }>(
      tx,
      raw`select fi.side, fi.amount::text as amount, fi.currency, fi.usd_ref::text as usd_ref, fi.stripe_invoice_ref as number, fi.issued_at
            from market.fee_invoice fi join market.fee_assessment fa on fa.id = fi.fee_assessment_id
           where fa.slice_id = ${sliceId}::uuid
             and (${readerSide}::text is null or fi.party_tenant_id = ${ctx.tenantId}::uuid)
             and fi.status = 'issued' -- 0611 (lane L9): a pending or failed row is not an invoice yet
           order by fi.side`,
    )
    const collected = toIso(st?.funds_collected_at ?? null)
    /* AN EMPTY BLOCKER LIST MEANS "NOTHING IS STOPPING THIS" (21 Sep 2026).

       components/transfers/settlement-summary.tsx draws the Blockers section only when the
       list is non-empty, so `.catch(() => [])` did not merely lose a reason — it removed the
       whole section, and the page then read as "this transfer is clear to settle" on a check
       that never ran. That is the most dangerous shape of this bug in the product: the
       reader acts on it.

       A failed check is reported AS a blocker, under its own code, so the section still
       draws and says what it does not know. `settlement_check_failed` is not an enum on a
       table — `blockers` is a string[] of reason codes the page glosses — so this adds no
       migration and no state. */
    const checked = st && !st.payout_at && !st.refunded_at && s.state === 'executed'
      ? await settlementBlockers(tx, { id: sliceId, seller_tenant_id: s.seller, buyer_tenant_id: s.buyer }).catch((e: unknown) => {
          log.error('query.swallowed', { where: 'settlementBlockers', sliceId, message: String((e as Error)?.message ?? e) })
          return ['settlement_check_failed']
        })
      : []
    const blockers = ctx.orgType === 'customer' ? blockersForCustomer(checked, st?.payee_tenant_id === ctx.tenantId) : checked
    return {
      sliceId,
      sliceState: s.state,
      pricePerUnit: s.price,
      unit: s.unit,
      units: s.units,
      currency: s.currency,
      transferAmount: st?.transfer_amount ?? null,
      usdRef: st?.usd_ref ?? null,
      payerIsBuyer: st ? st.payer_tenant_id === s.buyer : null,
      fundsCollectedAt: collected,
      payoutDeadline: collected ? payoutDeadline(collected) : null,
      holdUntil: toIso(st?.first_settlement_hold_until ?? null),
      payoutAt: toIso(st?.payout_at ?? null),
      payoutAmount: st?.payout_amount ?? null,
      refundedAt: toIso(st?.refunded_at ?? null),
      state: st?.state ?? null,
      blockers,
      fee: fa
        ? feeForReader(readerSide, { sellerFee: fa.seller_fee, buyerFee: fa.buyer_fee, currency: fa.base_currency, waived: fa.waived, wouldHaveBeen: fa.would, status: fa.status })
        : null,
      invoices: invoices.map((i) => ({
        side: i.side,
        amount: i.amount,
        currency: i.currency,
        usdRef: i.usd_ref,
        number: i.number,
        issuedAt: toIso(i.issued_at) as string,
      })),
      readerSide,
      observedAt: clock().iso(),
    }
  })
}

/** By pack id (`/market/evidence/[packId]`, `/index/intake`) or by slice id. The pack row is
 *  the one market table the index administrator is granted (0012). */
export async function evidenceView(ctx: ReaderCtx, ref: { packId?: string; sliceId?: string }): Promise<EvidenceView | null> {
  // A te_staff reader reaches the pack through the same verb as the rest of the record.
  requireStaffRead(ctx, TRANSFER_READ)
  // The pack is two-sided (`party_rw`) and the index administrator's one market grant; a
  // customer's pack id resolves to its slice through its own session first.
  let sliceId = ref.sliceId ?? null
  if (ref.packId && (ctx.orgType === 'customer' || ctx.orgType === 'provider')) {
    const own = await withSession(ctx, (tx) => one<{ slice_id: string }>(tx, raw`select slice_id from market.evidence_pack where id = ${ref.packId}::uuid`))
    if (!own) return null
    sliceId = own.slice_id
  }
  const read = (fn: (tx: Tx) => Promise<EvidenceView | null>) =>
    sliceId && (ctx.orgType === 'customer' || ctx.orgType === 'provider') ? readAsParty(ctx, sliceId, 'money', fn) : withSession(ctx, fn)
  return read(async (tx) => {
    const p = await one<{
      id: string
      slice_id: string
      complete: boolean
      seller_schedule_document_id: string | null
      buyer_schedule_document_id: string | null
      consent_instrument_id: string | null
      execution_confirmation_id: string | null
      settlement_id: string | null
      settled_price_document_id: string | null
      ubo_overlap_result: boolean | null
      broker_not_principal_attested_at: string | Date | null
      hours_to_close: string | null
      pack_sha256: string | null
      completed_at: string | Date | null
      instrument: string | null
      units: string | null
      unit: string | null
      remaining_term_bucket: string | null
      manifest: unknown
      seller_schedule_sha: string | null
      buyer_schedule_sha: string | null
      consent_instrument_sha: string | null
      execution_sha: string | null
      settled_price_sha: string | null
    }>(
      tx,
      raw`select p.id, p.slice_id, p.complete, p.seller_schedule_document_id, p.buyer_schedule_document_id, p.consent_instrument_id,
                 p.execution_confirmation_id, p.settlement_id, p.settled_price_document_id, p.ubo_overlap_result,
                 p.broker_not_principal_attested_at, p.hours_to_close::text as hours_to_close, p.pack_sha256, p.completed_at,
                 p.instrument::text as instrument, p.units::text as units, p.unit, p.remaining_term_bucket, p.manifest,
                 dss.sha256 as seller_schedule_sha, dbs.sha256 as buyer_schedule_sha, dci.sha256 as consent_instrument_sha,
                 dex.sha256 as execution_sha, dsp.sha256 as settled_price_sha
            from market.evidence_pack p
            left join core.document dss on dss.id = p.seller_schedule_document_id
            left join core.document dbs on dbs.id = p.buyer_schedule_document_id
            left join market.consent_instrument ci on ci.id = p.consent_instrument_id
            left join core.document dci on dci.id = ci.document_id
            left join market.execution_confirmation ec on ec.id = p.execution_confirmation_id
            left join core.document dex on dex.id = ec.document_id
            left join core.document dsp on dsp.id = p.settled_price_document_id
           where ${ref.packId ? raw`p.id = ${ref.packId}::uuid` : raw`p.slice_id = ${ref.sliceId ?? ''}::uuid`}`,
    )
    if (!p) return null
    const present = (v: unknown) => v !== null && v !== undefined
    return {
      packId: p.id,
      sliceId: p.slice_id,
      complete: p.complete,
      items: [
        { key: 'sellerSchedule', present: present(p.seller_schedule_document_id), sha256: p.seller_schedule_sha },
        { key: 'buyerSchedule', present: present(p.buyer_schedule_document_id), sha256: p.buyer_schedule_sha },
        { key: 'consentInstrument', present: present(p.consent_instrument_id), sha256: p.consent_instrument_sha },
        { key: 'executionConfirmation', present: present(p.execution_confirmation_id), sha256: p.execution_sha },
        { key: 'settlement', present: present(p.settlement_id), sha256: null },
        { key: 'settledPrice', present: present(p.settled_price_document_id), sha256: p.settled_price_sha },
        { key: 'uboOverlap', present: present(p.ubo_overlap_result), sha256: null },
        { key: 'brokerAttestation', present: present(p.broker_not_principal_attested_at), sha256: null },
      ],
      uboOverlap: p.ubo_overlap_result,
      hoursToClose: p.hours_to_close,
      packSha256: p.pack_sha256,
      completedAt: toIso(p.completed_at),
      instrument: p.instrument,
      units: p.units,
      unit: p.unit,
      remainingTermBucket: p.remaining_term_bucket,
      manifest: typeof p.manifest === 'string' ? (JSON.parse(p.manifest) as unknown) : (p.manifest ?? null),
      observedAt: clock().iso(),
    }
  })
}

export interface ReconRunRow {
  id: string
  kind: string
  ranAt: string
  status: string
  breakCount: number
  maxBreakAbs: string
  currency: string
  counterparty: string | null
  counterpartyName: string | null
  sev: number | null
  slices: string[]
}

/* `ops.reconciliation_run` is staff-and-regulator only BY GRANT: 0012_grants.sql grants the
   SELECT to `app_staff` and `app_regulator`, and 0020_tenant_read_perimeter.sql §(c) REVOKEs
   ALL from `app_tenant`, because a break names the counterparty it blocks (Invariant 22).
   `app_index` was never granted it either. So a customer, a provider or the index
   administrator arriving at `/desk/reconciliation` — which the smoke sweep does — gets
   Postgres 42501 out of this query, and a 42501 inside a Server Component is a 500, not a
   refusal. The grant is the perimeter and it stays exactly as it is; what is fixed here is
   the page asking a question its own role is not allowed to ask. The reader is checked
   first, and a reader the grant excludes gets the same empty answer as "no run yet" — the
   convention this whole file is written to (see the header: "not visible to you" and "does
   not exist" are deliberately the same answer). Nothing is shown to them either way:
   `<DeskFrame>` refuses every non-desk role before the children render. */
const RECON_READER_ORG_TYPES: ReadonlySet<OrgType> = new Set<OrgType>(['te_staff', 'regulator_readonly'])

/** `/desk/reconciliation`: staff read every run (RLS `staff_r`); the grant excludes everyone
 *  else, so everyone else reads nothing rather than a permission error. */
export async function reconciliationRuns(ctx: ReaderCtx, limit = 50): Promise<ReconRunRow[]> {
  if (!RECON_READER_ORG_TYPES.has(ctx.orgType)) return []
  requireStaffRead(ctx, RECON_READ)
  return withSession(ctx, async (tx) => {
    const list = await rows<{
      id: string
      kind: string
      ran_at: string | Date
      status: string
      break_count: number
      max_break_abs: string
      currency: string
      blocks_counterparty_tenant_id: string | null
      display_name: string | null
      sev: number | null
      breaks: unknown
    }>(
      tx,
      raw`select r.id, r.kind::text as kind, r.ran_at, r.status, r.break_count, r.max_break_abs::text as max_break_abs, r.currency,
                 r.blocks_counterparty_tenant_id, t.display_name, r.sev, r.breaks
            from ops.reconciliation_run r left join core.tenant t on t.id = r.blocks_counterparty_tenant_id
           order by (r.status = 'breaks_open') desc, r.ran_at desc limit ${limit}`,
    )
    return list.map((r) => {
      const breaks = typeof r.breaks === 'string' ? (JSON.parse(r.breaks) as { slice_id?: string }[]) : ((r.breaks as { slice_id?: string }[]) ?? [])
      return {
        id: r.id,
        kind: r.kind,
        ranAt: toIso(r.ran_at) as string,
        status: r.status,
        breakCount: r.break_count,
        maxBreakAbs: r.max_break_abs,
        currency: r.currency,
        counterparty: r.blocks_counterparty_tenant_id,
        counterpartyName: r.display_name,
        sev: r.sev,
        slices: breaks.map((b) => b.slice_id).filter((x): x is string => typeof x === 'string'),
      }
    })
  })
}
