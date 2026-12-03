/* View-model for `/desk/deals` (kanban) and `/desk/deals/[id]` (P5B-desk.md build item 4).

   `desk.deal` carries the stage, the frozen baseline (forecast + document + signature) and
   the fee terms; `desk.playbook_step`, `desk.recovery_event` and `desk.fee_invoice` hang off
   it. The playbook shown is `domain/desk.playbookFor(commitment, today)` (P3f) evaluated
   against the linked commitment's own columns — the persisted `desk.playbook_step` rows are
   the desk's own progress log on TOP of that eligibility read, not a replacement for it. */
import { azureExchangeBudget, playbookFor, type PlaybookCommitment, type PlaybookStep } from '@/domain/desk'
import { baselineFreezeCheck, canAdvance, deskFee, invoiceDue, needsDeskHandoff, recompute, stageOrder, type DeskFeeResult, type RecomputeResult } from '@/domain/desk-fee'
import { Decimal, ZERO } from '@/domain/decimal'
import type { DealStage } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { raw, readAsDesk, rows, toIso, toIsoDate } from './sql'
import { needOf } from '@/lib/queries/staff-reads'
import type { AppSession } from '@/lib/auth/session'

export { stageOrder, canAdvance, needsDeskHandoff, playbookFor }
export type { PlaybookStep }

export interface DealCard {
  id: string
  tenantName: string
  stage: DealStage
  play: string | null
  ownerName: string | null
  baselineStranded: string | null
  currency: string
  intraGroup: boolean
}

export async function dealBoard(session: AppSession): Promise<DealCard[]> {
  return readAsDesk(session, needOf('desk/deals.dealBoard'), (tx) =>
    rows<{
      id: string; tenant_name: string; stage: DealStage; play: string | null; owner_name: string | null
      baseline_stranded: string | null; currency: string; intra_group: boolean
    }>(
      tx,
      raw`
        select d.id, t.display_name as tenant_name, d.stage, d.play, u.name as owner_name,
               d.baseline_stranded::text, d.baseline_currency as currency, d.intra_group
          from desk.deal d
          join core.tenant t on t.id = d.tenant_id
          left join auth."user" u on u.id = d.owner_user_id
         order by d.opened_at desc
      `,
    ).then((r) => r.map((x) => ({
      id: x.id, tenantName: x.tenant_name, stage: x.stage, play: x.play, ownerName: x.owner_name,
      baselineStranded: x.baseline_stranded, currency: x.currency, intraGroup: x.intra_group,
    }))),
  )
}

export interface DealDetail {
  id: string
  tenantId: string
  tenantName: string
  commitmentId: string | null
  commitmentLabel: string | null
  stage: DealStage
  play: string | null
  ownerName: string | null
  baselineForecastId: string | null
  baselineDocumentId: string | null
  baselineStranded: string | null
  baselineCurrency: string
  baselineSignedAt: string | null
  baselineSignedBy: string | null
  feeRate: string
  feeFloor: string | null
  feeCap: string | null
  realisedStranded: string | null
  realisedModelVersion: string | null
  measuredAt: string | null
  projectedStrandingUsd: string | null
  intraGroup: boolean
  listingId: string | null
  openedAt: string
  closedAt: string | null
  baselineGuard: ReturnType<typeof baselineFreezeCheck>
  handoffNeeded: boolean
  playbook: PlaybookStep[]
  /** Every recovery recorded on the deal. `confirmed` is whether a second desk person has
   *  confirmed it (0304 `desk.recovery_confirmation`); only confirmed ones count toward the fee.
   *  `recordedBy` / `confirmedBy` are user ids: the page offers Confirm to anyone but the
   *  recorder (SEC-009). */
  recoveryEvents: {
    id: string; kind: string; amount: string; currency: string; evidenceUri: string; occurredOn: string; recordedAt: string
    recordedBy: string | null; confirmed: boolean; confirmedBy: string | null; confirmedAt: string | null
  }[]
  /** `fee`/`currency` are the baseline's; `invoicedAmount`/`invoicedCurrency` what the processor
   *  billed the customer (0304 §3b, fix round) — null on an invoice written before it. */
  invoices: { id: string; recovered: string; fee: string; currency: string; invoicedAmount: string | null; invoicedCurrency: string | null; usdRef: string | null; recomputeFee: string | null; recomputeDeltaPct: string | null; blocked: boolean; issuedAt: string | null; createdAt: string }[]
  /** Σ of the CONFIRMED recoveries in the baseline's currency — what the fee is computed on. */
  recoveredToDate: string
  computedFee: DeskFeeResult | null
  /** True once the customer's countersignature is recorded: the baseline no longer changes. */
  baselineFrozen: boolean
  /** Σ of the fees already issued on this deal. */
  issuedToDate: string
  /** What an invoice issued now would bill (fee to date less everything issued), or null
   *  without a frozen baseline. Zero or less: nothing to invoice — the page hides Issue. */
  feeDue: string | null
}

export async function dealDetail(session: AppSession, id: string): Promise<DealDetail | null> {
  return readAsDesk(session, needOf('desk/deals.dealDetail'), async (tx) => {
    const deal = (await rows<{
      id: string; tenant_id: string; tenant_name: string; commitment_id: string | null; commitment_label: string | null
      stage: DealStage; play: string | null; owner_name: string | null
      baseline_forecast_id: string | null; baseline_document_id: string | null; baseline_stranded: string | null
      baseline_currency: string; baseline_signed_at: unknown; baseline_signed_by: string | null
      fee_rate: string; fee_floor: string | null; fee_cap: string | null
      realised_stranded: string | null; realised_model_version: string | null; measured_at: unknown
      projected_stranding_usd: string | null; intra_group: boolean; listing_id: string | null
      opened_at: unknown; closed_at: unknown
      exchangeable: boolean | null; final_exchange_used: boolean | null; exchange_policy_cliff: unknown
      scope_changeable: boolean | null; portable: boolean | null; ends_on: unknown
    }>(
      tx,
      raw`
        select d.id, d.tenant_id, t.display_name as tenant_name, d.commitment_id, c.label as commitment_label,
               d.stage, d.play, u.name as owner_name,
               d.baseline_forecast_id, d.baseline_document_id, d.baseline_stranded::text,
               d.baseline_currency, d.baseline_signed_at, d.baseline_signed_by,
               d.fee_rate::text, d.fee_floor::text, d.fee_cap::text,
               d.realised_stranded::text, d.realised_model_version, d.measured_at,
               d.projected_stranding_usd::text, d.intra_group, d.listing_id,
               d.opened_at, d.closed_at,
               c.exchangeable, c.final_exchange_used, c.exchange_policy_cliff,
               c.scope_changeable, c.portable, c.ends_on
          from desk.deal d
          join core.tenant t on t.id = d.tenant_id
          left join auth."user" u on u.id = d.owner_user_id
          left join register.commitment c on c.id = d.commitment_id
         where d.id = ${id}::uuid
      `,
    ))[0]
    if (!deal) return null

    const recovery = await rows<{
      id: string; kind: string; amount: string; currency: string; evidence_uri: string; occurred_on: unknown; recorded_at: unknown
      recorded_by: string | null; confirmed_by: string | null; confirmed_at: unknown
    }>(
      tx,
      raw`select e.id, e.kind::text, e.amount::text, e.currency, e.evidence_uri, e.occurred_on, e.recorded_at,
                 e.recorded_by::text, c.confirmed_by::text, c.confirmed_at
            from desk.recovery_event e left join desk.recovery_confirmation c on c.recovery_event_id = e.id
           where e.deal_id = ${id}::uuid order by e.occurred_on`,
    )
    const invoices = await rows<{
      id: string; recovered: string; fee: string; currency: string; invoiced_amount: string | null; invoiced_currency: string | null; usd_ref: string | null
      recompute_fee: string | null; recompute_delta_pct: string | null; blocked: boolean; issued_at: unknown; created_at: unknown
    }>(
      tx, raw`select id, recovered::text, fee::text, currency, invoiced_amount::text, invoiced_currency, usd_ref::text, recompute_fee::text, recompute_delta_pct::text, blocked, issued_at, created_at from desk.fee_invoice where deal_id = ${id}::uuid order by created_at desc`,
    )
    const budgetRow = (await rows<{ refunded_to_date: string }>(
      tx, raw`select refunded_to_date::text from desk.azure_exchange_budget where tenant_id = ${deal.tenant_id}::uuid order by window_start desc limit 1`,
    ))[0]

    const today = clock().today()
    const commitment: PlaybookCommitment | null = deal.ends_on
      ? {
          exchangeable: deal.exchangeable ?? false,
          finalExchangeUsed: deal.final_exchange_used ?? false,
          exchangePolicyCliff: toIsoDate(deal.exchange_policy_cliff as never) as never,
          finalExchangePurchasedBeforeCliff: false,
          scopeChangeable: deal.scope_changeable ?? false,
          portable: deal.portable ?? false,
          endsOn: toIsoDate(deal.ends_on as never) as never,
          azureRefundedLast12mUsd: budgetRow?.refunded_to_date ?? '0',
        }
      : null
    const playbook = commitment ? playbookFor(commitment, today) : []

    // The fee is earned on recoveries a second person confirmed, in the baseline's currency —
    // the same set lib/actions/desk/deals.ts invoices on (SEC-009).
    const counted = recovery.filter((r) => r.confirmed_by !== null && r.currency.trim() === deal.baseline_currency.trim())
    const recoveredToDate = counted.reduce((sum, r) => sum.plus(r.amount), ZERO).toFixed(6) // lint-fmt-allow: Decimal#toFixed (domain/decimal), numeric(20,6) column, not Number#toFixed
    const realised = deal.baseline_stranded ? (deal.realised_stranded ?? new Decimal(deal.baseline_stranded).minus(recoveredToDate).toString()) : null
    const computedFee = deal.baseline_stranded && realised !== null
      ? deskFee(deal.baseline_stranded, realised, deal.fee_rate, deal.fee_floor ?? '0', deal.fee_cap ?? undefined)
      : null
    // Round 4 · Part 3 (lane L9, 0611): a pending invoice is already billed (the invoice_issue job issues it), so every
    // row counts — the same set lib/actions/desk/deals.ts subtracts.
    const issuedFees = invoices.map((i) => i.fee)
    const issuedToDate = issuedFees.reduce((sum, f) => sum.plus(f), ZERO).toFixed(6) // lint-fmt-allow: Decimal#toFixed (domain/decimal), numeric(20,6) column, not Number#toFixed
    const feeDue = deal.baseline_stranded && deal.baseline_signed_at && realised !== null
      ? invoiceDue(deal.baseline_stranded, realised, issuedFees, deal.fee_rate, deal.fee_floor ?? '0', deal.fee_cap ?? undefined).due.toFixed(6) // lint-fmt-allow: Decimal#toFixed (domain/decimal), numeric(20,6) column, not Number#toFixed
      : null

    return {
      id: deal.id, tenantId: deal.tenant_id, tenantName: deal.tenant_name, commitmentId: deal.commitment_id, commitmentLabel: deal.commitment_label,
      stage: deal.stage, play: deal.play, ownerName: deal.owner_name,
      baselineForecastId: deal.baseline_forecast_id, baselineDocumentId: deal.baseline_document_id,
      baselineStranded: deal.baseline_stranded, baselineCurrency: deal.baseline_currency,
      baselineSignedAt: toIso(deal.baseline_signed_at as never), baselineSignedBy: deal.baseline_signed_by,
      feeRate: deal.fee_rate, feeFloor: deal.fee_floor, feeCap: deal.fee_cap,
      realisedStranded: deal.realised_stranded, realisedModelVersion: deal.realised_model_version, measuredAt: toIso(deal.measured_at as never),
      projectedStrandingUsd: deal.projected_stranding_usd, intraGroup: deal.intra_group, listingId: deal.listing_id,
      openedAt: toIso(deal.opened_at as never) ?? '', closedAt: toIso(deal.closed_at as never),
      baselineGuard: baselineFreezeCheck({ baselineForecastId: deal.baseline_forecast_id, baselineDocumentId: deal.baseline_document_id, baselineSignedAt: toIso(deal.baseline_signed_at as never) }),
      handoffNeeded: deal.projected_stranding_usd ? needsDeskHandoff(deal.projected_stranding_usd) : false,
      playbook,
      recoveryEvents: recovery.map((r) => ({
        id: r.id, kind: r.kind, amount: r.amount, currency: r.currency, evidenceUri: r.evidence_uri, occurredOn: toIsoDate(r.occurred_on as never) ?? '', recordedAt: toIso(r.recorded_at as never) ?? '',
        recordedBy: r.recorded_by, confirmed: r.confirmed_by !== null, confirmedBy: r.confirmed_by, confirmedAt: toIso(r.confirmed_at as never),
      })),
      invoices: invoices.map((i) => ({ id: i.id, recovered: i.recovered, fee: i.fee, currency: i.currency, invoicedAmount: i.invoiced_amount, invoicedCurrency: i.invoiced_currency?.trim() ?? null, usdRef: i.usd_ref, recomputeFee: i.recompute_fee, recomputeDeltaPct: i.recompute_delta_pct, blocked: i.blocked, issuedAt: toIso(i.issued_at as never), createdAt: toIso(i.created_at as never) ?? '' })),
      recoveredToDate,
      computedFee,
      baselineFrozen: Boolean(deal.baseline_signed_at),
      issuedToDate,
      feeDue,
    }
  })
}

export function recomputeDeal(baseline: string, realised: string, priorFee: string, rate: string, floor: string | null, cap: string | null): RecomputeResult {
  return recompute(baseline, realised, priorFee, rate, floor ?? '0', cap ?? undefined)
}

export { azureExchangeBudget }

/** Forecast rows available to freeze a deal's baseline from — the tenant's own, newest first. */
export async function forecastsForDeal(session: AppSession, tenantId: string): Promise<{ id: string; label: string }[]> {
  return readAsDesk(session, needOf('desk/deals.forecastsForDeal'), (tx) =>
    rows<{ id: string; as_of: unknown; stranded_p50: string | null; currency: string; quality: string }>(
      tx,
      raw`select id, as_of, stranded_p50::text, currency, quality::text from register.stranding_forecast where tenant_id = ${tenantId}::uuid order by computed_at desc limit 20`,
    ).then((r) => r.map((f) => ({ id: f.id, label: `${toIsoDate(f.as_of as never)} · p50 ${f.stranded_p50 ?? '—'} ${f.currency} · ${f.quality}` }))),
  )
}
