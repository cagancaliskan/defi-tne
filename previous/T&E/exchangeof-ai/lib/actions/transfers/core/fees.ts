/* Fees. 20 §6 (a schedule, not a negotiation; invoiced separately; never netted from the
   payout; never a spread; the launch waiver for the first three prints, logged with what
   the fee would have been), 19 §4 rung 5 (a provider share only at native depth, never
   more than half the seller fee), 03 §4 and Invariant 7 (a TR-resident party is invoiced
   in TRY by the TR entity, with a USD reference).

   Three moments:
     · assessed at MATCH (`match.ts`) from the schedule — the number both parties see;
     · FINALISED at EXECUTION (`finaliseFees`) — the waiver is decided here, once the trade
       is known to have happened and known to be a print (a UBO-overlap trade is not a print
       and does not consume one of the three);
     · INVOICED after SETTLEMENT — one invoice per side, in the party's invoice currency: planned in the
       settlement (`planFeeInvoices`, which refuses before the money moves), issued through the Invoicing
       adapter after the commit and inserted issued (`issuePendingFeeInvoices`; Round 4 · Part 3, lane L3a).
       The payout is untouched by it. */
import { dec } from '@/domain/decimal'
import { invoiceTax, taxRegimeFor, toCents, type InvoiceTax } from '@/domain/fees/tax'
import { invoiceCurrencyForParty } from '@/domain/fx'
import { clock } from '@/lib/clock'
import { invoiceCustomerOf, taxIdentityGap } from '@/lib/invoicing/customer'
import { invoiceCtx, issueInvoice } from '@/lib/invoicing/issue'
import { stripeTaxEnabled } from '@/lib/invoicing/stripe-tax'
import { withSession } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'
import type { Actor } from '../actor'
import { TransferRefusal } from '../state'
import { money6, usdReference, type SliceFull } from './common'

/** 20 §6: the launch waiver covers the first three prints, ever. */
export const LAUNCH_WAIVER_COUNT = 3

interface Assessment {
  id: string
  tenant_id: string
  buyer_tenant_id: string | null
  base_face_value: string
  base_currency: string
  seller_fee: string
  buyer_fee: string
  provider_share: string
  provider_tenant_id: string | null
  invoice_currency: string
  waived: boolean
  finalised_at: string | Date | null
  status: string
}

export async function loadAssessment(tx: Tx, sliceId: string): Promise<Assessment | null> {
  return one<Assessment>(
    tx,
    raw`select id, tenant_id, buyer_tenant_id, base_face_value::text as base_face_value, base_currency,
               seller_fee::text as seller_fee, buyer_fee::text as buyer_fee, provider_share::text as provider_share,
               provider_tenant_id, invoice_currency, waived, finalised_at, status
          from market.fee_assessment where slice_id = ${sliceId}::uuid for update`,
  )
}

/** Finalise the assessment: apply the launch waiver when this is one of the first three
 *  prints, logging the would-have-been; set the provider share only at native depth. */
export async function finaliseFees(tx: Tx, s: SliceFull, actor: Actor): Promise<{ waived: boolean }> {
  const fa = await loadAssessment(tx, s.id)
  if (!fa) throw new TransferRefusal('fee_not_finalised', `no fee assessment for slice ${s.id}`)
  if (fa.finalised_at) return { waived: fa.waived }

  let waived = false
  if (s.is_print) {
    // SEC-067: two finalisations at once must not both read "two used" and both take the
    // third waiver; the count and the insert are one unit per venue.
    await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('market.fee_waiver:launch_first_three', 0))`)
    const used = await one<{ n: number }>(
      tx,
      raw`select count(*)::int as n from market.fee_waiver where reason = 'launch_first_three'`,
    )
    // A launch waiver is a desk decision (fee.waive is desk_lead's verb): the approver is the
    // person finalising when they hold it, otherwise the desk lead of record.
    const approver =
      actor.role === 'desk_lead' && actor.userId
        ? actor.userId
        : (
            await one<{ user_id: string }>(
              tx,
              raw`select m.user_id from auth.member m join core.tenant t on t.id = m.organization_id
                   where t.org_type = 'te_staff' and m.role = 'desk_lead' order by m.created_at limit 1`,
            )
          )?.user_id ?? null
    if ((used?.n ?? 0) < LAUNCH_WAIVER_COUNT && dec(fa.seller_fee).gt(0) && approver) {
      const waiver = await one<{ id: string }>(
        tx,
        raw`insert into market.fee_waiver (fee_assessment_id, reason, would_have_been, currency, approved_by, at)
            values (${fa.id}::uuid, 'launch_first_three', ${fa.seller_fee}::numeric, ${fa.base_currency}, ${approver}::uuid, ops.now())
            on conflict (fee_assessment_id) do nothing
            returning id`,
      )
      if (waiver) {
        await rows(
          tx,
          raw`update market.fee_assessment set seller_fee = 0, waived = true, waiver_id = ${waiver.id}::uuid where id = ${fa.id}::uuid`,
        )
        waived = true
      }
    }
  }

  // 19 §4 rung 5: a provider share exists only at native depth, capped at half the seller
  // fee. Every instrument in this build is `consented`, so the share is zero and the
  // trigger (`fee_assessment_rules`) would refuse anything else.
  if (s.integration_depth === 'native' && !waived) {
    const cap = dec(fa.seller_fee).times('0.5')
    const provider = await one<{ id: string }>(
      tx,
      raw`select a.provider_tenant_id as id from market.consent_request cr
            join market.consent_authority a on a.id = cr.authority_id
           where cr.slice_id = ${s.id}::uuid and a.provider_tenant_id is not null limit 1`,
    )
    if (provider) {
      await rows(
        tx,
        raw`update market.fee_assessment set provider_share = ${money6(cap)}::numeric, provider_tenant_id = ${provider.id}::uuid
             where id = ${fa.id}::uuid`,
      )
    }
  }

  await rows(tx, raw`update market.fee_assessment set finalised_at = ops.now(), status = 'finalised' where id = ${fa.id}::uuid`)
  return { waived }
}

export interface IssuedInvoice {
  side: 'seller' | 'buyer' | 'provider'
  number: string
  amount: string
  currency: string
}

/** One side's invoice as planned: who, what, in which currency, under which issuer key — and (lane L9) the issuer and
 *  the tax it carries (domain/fees/tax.ts). */
export interface InvoicePlan {
  side: IssuedInvoice['side']
  assessmentId: string
  partyTenantId: string
  customer: string
  amount: string
  currency: 'USD' | 'TRY'
  usdRef: string | null
  /** Invariant 7: the TR entity for a TR-resident party, the US entity for everyone else. */
  issuer: 'US' | 'TR'
  partyResidency: string
  tax: InvoiceTax
}

/**
 * One invoice per side with a non-zero fee, in the invoiced party's currency (03 §4): a
 * TR-resident party gets a TRY invoice from the TR entity with the USD reference beside
 * it. The fee is converted from the settlement currency through the dated USD reference —
 * never a spread, never deducted from the payout (Invariant 2).
 *
 * Round 4 · Part 3 (lane L3a; plan "invoices issued after commit by a job"): this is the PLAN only, read inside a
 * transaction — the sides of the assessment that have no `fee_invoice` row yet. `settle` asks for the plan before the
 * release, so a fee that cannot be invoiced (no dated USD/TRY rate) is refused with no money moved, as before.
 * Lane L9 (0611, domain/fees/tax.ts): each plan carries its issuer and its tax — KDV for a TR party, none (or Stripe
 * Tax) for the US entity; the fee is the NET and the tax is added on top.
 */
export async function planFeeInvoices(tx: Tx, sliceId: string, opts: { requireFinalised?: boolean } = {}): Promise<InvoicePlan[]> {
  const fa = await loadAssessment(tx, sliceId)
  if (!fa) throw new TransferRefusal('fee_not_finalised', `no fee assessment for slice ${sliceId}`)
  if ((opts.requireFinalised ?? true) && !fa.finalised_at) throw new TransferRefusal('fee_not_finalised')
  const today = clock().today()
  const issued = await rows<{ side: string }>(tx, raw`select side from market.fee_invoice where fee_assessment_id = ${fa.id}::uuid`)
  const done = new Set(issued.map((r) => r.side))
  const out: InvoicePlan[] = []

  // The provider share is NOT planned (orchestrator decision, pending the founder's line — batch 5 checker): it is money
  // T&E PAYS the provider, not an invoice the provider pays, so it gets no sales invoice, no tax on top and no
  // `tax_identity_missing` wait. Whether it is documented by T&E's self-billing or by the provider's own invoice to T&E
  // is stage G's question (F9/F23). The share stays on market.fee_assessment; lib/jobs/invoice-issue.ts plans the same
  // two sides and lib/invoicing never issues or counts a provider row.
  const sides: { side: IssuedInvoice['side']; tenant: string | null; amount: string }[] = [
    { side: 'seller', tenant: fa.tenant_id, amount: fa.seller_fee },
    { side: 'buyer', tenant: fa.buyer_tenant_id, amount: fa.buyer_fee },
  ]

  for (const side of sides) {
    if (!side.tenant || dec(side.amount).lte(0) || done.has(side.side)) continue
    const party = await one<{ tax_residency: string; display_name: string }>(
      tx,
      raw`select btrim(tax_residency) as tax_residency, display_name from core.tenant where id = ${side.tenant}::uuid`,
    )
    const residency = party?.tax_residency ?? 'US'
    const currency = invoiceCurrencyForParty(residency)
    const usd = await usdReference(tx, side.amount, fa.base_currency, today)
    let invoiceAmount = dec(side.amount)
    if (currency !== fa.base_currency) {
      // base → USD → invoice currency, each leg through the dated USD/<ccy> rate.
      const rate = await one<{ rate: string }>(
        tx,
        raw`select rate::text as rate from register.fx_rate where base = 'USD' and quote = ${currency}
             and rate_date <= ${today}::date order by rate_date desc limit 1`,
      )
      if (currency !== 'USD' && !rate) throw new TransferRefusal('invoice_currency_refused', `no USD/${currency} rate`)
      invoiceAmount = currency === 'USD' ? usd.usdRef : usd.usdRef.times(dec(rate?.rate ?? '1'))
    }
    const issuer = currency === 'TRY' ? 'TR' : 'US'
    // A fee that rounds to nothing at the cent is not an invoice anybody can be sent.
    if (toCents(invoiceAmount).lte(0)) continue
    out.push({
      side: side.side,
      assessmentId: fa.id,
      partyTenantId: side.tenant,
      // The display name is for logs and the settle answer only; the invoice is addressed by invoiceCustomerOf (L9).
      customer: party?.display_name ?? '',
      amount: money6(invoiceAmount),
      currency: currency as 'USD' | 'TRY',
      usdRef: currency === 'USD' ? null : money6(usd.usdRef),
      issuer,
      partyResidency: residency,
      tax: invoiceTax(invoiceAmount, taxRegimeFor({ issuer, partyResidency: residency, stripeTax: stripeTaxEnabled() })),
    })
  }
  return out
}

/**
 * Lane L9 (0611): write the slice's PENDING invoice rows — one per planned side, everything the invoice will say and
 * nothing about its issuing — in one staff transaction, before any issuer is asked (deviation 4). A TR party whose tax
 * details are missing is written waiting `tax_identity_missing`. Idempotent: a side with a row is not planned again
 * (UNIQUE (fee_assessment_id, side)). Returns the ids written now.
 */
export async function recordPendingFeeInvoices(sliceId: string, ctx = invoiceCtx()): Promise<string[]> {
  return withSession(ctx, async (tx) => {
    const plan = await planFeeInvoices(tx, sliceId)
    const ids: string[] = []
    for (const p of plan) {
      const gap = taxIdentityGap(p.issuer, await invoiceCustomerOf(tx, p.partyTenantId))
      const row = await one<{ id: string }>(
        tx,
        raw`insert into market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency, usd_ref, issued_at, status,
                                            issuer, net_amount, tax_amount, gross_amount, tax_rate, tax_regime, tax_exemption_code, waiting_on)
            values (${p.assessmentId}::uuid, ${p.partyTenantId}::uuid, ${p.side}, ${p.amount}::numeric, ${p.currency}, ${p.usdRef}::numeric,
                    null, 'pending', ${p.issuer}, ${p.tax.net.toString()}::numeric, ${p.tax.tax?.toString() ?? null}::numeric,
                    ${p.tax.gross?.toString() ?? null}::numeric, ${p.tax.rate?.toString() ?? null}::numeric, ${p.tax.regime},
                    ${p.tax.exemptionCode}, ${gap === null ? null : 'tax_identity_missing'})
            on conflict (fee_assessment_id, side) do nothing
            returning id::text as id`,
      )
      if (row) ids.push(row.id)
    }
    return ids
  })
}

/**
 * After the settlement's commit: write the pending rows (`recordPendingFeeInvoices`), then issue every invoice of the
 * slice that is not issued yet through the invoicing adapter — outside any transaction, by its idempotency key
 * `fee:<assessment>:<side>` (lib/invoicing/issue.ts). Idempotent: an issued row is never asked again; the issuer answers
 * the same number for the same key. Returns the slice's ISSUED invoices; a side the issuer could not take, or whose
 * party has not given its tax details, stays pending for the invoice_issue job (lane L9).
 */
export async function issuePendingFeeInvoices(sliceId: string): Promise<IssuedInvoice[]> {
  const ctx = invoiceCtx()
  await recordPendingFeeInvoices(sliceId, ctx)
  const open = await withSession(ctx, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`select fi.id::text as id from market.fee_invoice fi join market.fee_assessment fa on fa.id = fi.fee_assessment_id
           where fa.slice_id = ${sliceId}::uuid and fi.side <> 'provider' and fi.status <> 'issued' and fi.waiting_on is null`,
    ),
  )
  for (const r of open) {
    try {
      await issueInvoice('market', r.id, ctx)
    } catch (e) {
      log.warn('transfers.fees.invoice_pending', { sliceId, invoiceId: r.id, error: e })
    }
  }
  return withSession(ctx, (tx) =>
    rows<IssuedInvoice>(
      tx,
      raw`select fi.side, coalesce(fi.stripe_invoice_ref, '') as number, fi.amount::text as amount, btrim(fi.currency) as currency
            from market.fee_invoice fi join market.fee_assessment fa on fa.id = fi.fee_assessment_id
           where fa.slice_id = ${sliceId}::uuid and fi.status = 'issued'
           order by fi.side`,
    ),
  )
}

/** No fee on an exit (20 §3): the assessment is voided with the exit named. */
export async function voidFees(tx: Tx, sliceId: string, why: string): Promise<void> {
  await rows(
    tx,
    raw`update market.fee_assessment set status = ${`void_${why}`}
         where slice_id = ${sliceId}::uuid and finalised_at is null`,
  )
}

