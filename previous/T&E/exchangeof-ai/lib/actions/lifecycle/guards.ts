/* The TypeScript half of every entry guard.

   `db/migrations/0007_market.sql` runs the real guards inside a BEFORE UPDATE trigger,
   because the data lives in the database and a check that is not in the database is not a
   check. `domain/lifecycle/guards.ts` (P3d) holds the same predicates as pure functions
   over a plain context object. This file is the bridge: it LOADS that context from the
   locked row, runs the pure guards, and turns a failure into a reason code with its corpus
   rule.

   Why both halves exist, given the trigger cannot be bypassed:

     · the trigger raises ONE exception and stops; the mirror evaluates EVERY condition, so
       `/market/matches/[id]` can show the reader all four things that are still missing
       rather than one at a time;
     · the mirror's results are what goes into `slice_state_event.guard_results` — the row
       that lets somebody reconstruct, months later, what was true at the moment of the
       move;
     · a preflight (`preflight()` below) can answer "can this move be made?" without
       attempting it, which is how a page decides whether to render the button at all.

   The trigger stays authoritative. When the two disagree the trigger wins and the
   database's own reason code is what the caller sees (`reasonOf` in types.ts). */
import {
  gAttested,
  gConsentRequested,
  gConsented,
  gExecuted,
  gFailedExecution,
  gKyb,
  gListed,
  gListingExpired,
  gPrecheck,
  gPrinted,
  gRefunded,
  gRefused,
  gRejected,
  gSettled,
  gSliceExpired,
  gWithdrawnFromMatched,
  type GuardResult,
} from '@/domain/lifecycle'
import { executionDeadline, fundingLapsed, printDeadline } from '@/domain/lifecycle'
import { dec, type Decimal } from '@/domain/decimal'
import type { ListingState, SliceState } from '@/domain/enums'
import type { BuyerConfirmationState } from '@/domain/lifecycle/buyer-confirmation'
import { clock } from '@/lib/clock'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'
import { toIso, toIsoDate } from '@/lib/queries/transfers/sql'
import type { AnyState, LifecycleKind } from './types'

/* ── the locked rows ─────────────────────────────────────────────────────────────────── */

export interface ListingRow {
  id: string
  tenant_id: string
  commitment_id: string
  instrument_rule_id: string
  state: ListingState
  units: string
  units_available: string
  unit: string
  divisible: boolean
  expires_on: string
  transfer_by: string | null
  seller_kyb_tier: 'T0' | 'T1' | 'T2' | 'T3'
  corridor_status: 'open' | 'empty' | null
  corridor_floor: string | null
  corridor_ceiling: string | null
  screen_band: 'green' | 'amber' | 'red' | null
  settlement_currency: string
  jurisdiction_pair: string
  book: string
  committed_rate: string
  committed_rate_currency: string
  economic_structure: string
  price_mode_at_listing: string
  exit_reason: string | null
  listed_at: Date | string | null
  attestation_polled_at: Date | string | null
}

export interface SliceRow {
  id: string
  tenant_id: string
  buyer_tenant_id: string
  listing_id: string
  state: SliceState
  units: string
  funding_pending: boolean
  consent_requested_at: Date | string | null
  consented_at: Date | string | null
  executed_at: Date | string | null
  settled_at: Date | string | null
  printed_at: Date | string | null
  exit_reason: string | null
}

export async function loadListing(tx: Tx, id: string): Promise<ListingRow | null> {
  return one<ListingRow>(tx, raw`select * from market.listing where id = ${id}::uuid for update`)
}

export async function loadSlice(tx: Tx, id: string): Promise<SliceRow | null> {
  return one<SliceRow>(tx, raw`select * from market.slice where id = ${id}::uuid for update`)
}

/* ── guard context loaders ───────────────────────────────────────────────────────────── */

async function freshPoll(tx: Tx, listingId: string): Promise<{ polledAt: string; ok: boolean } | undefined> {
  const row = await one<{ polled_at: Date | string; result: string }>(
    tx,
    raw`select polled_at, result from market.attestation_poll
         where listing_id = ${listingId}::uuid order by polled_at desc limit 1`,
  )
  if (!row) return undefined
  const polledAt = toIso(row.polled_at)
  return polledAt ? { polledAt, ok: row.result === 'ok' } : undefined
}

/** Guard results for a listing entering `to`. Never throws: a missing input is a FAILED
 *  guard with its reason code, not an exception — "we could not check" and "the check
 *  failed" are the same answer to the person waiting. */
export async function listingGuards(tx: Tx, l: ListingRow, to: ListingState, reason?: string): Promise<GuardResult[]> {
  const now = clock().iso()
  const today = clock().today()

  switch (to) {
    case 'attested': {
      // 0402 (a): the fresh poll only — the Order Form and the second person no longer gate it.
      const poll = await freshPoll(tx, l.id)
      return gAttested({ now, attestationPoll: poll })
    }

    case 'kyb_cleared': {
      const trusted = await one<{ present: boolean }>(
        tx,
        raw`select exists (select 1 from compliance.trusted_payout_account t
              where t.tenant_id = ${l.tenant_id}::uuid and t.active) as present`,
      )
      return gKyb({ seller: { kybTier: l.seller_kyb_tier, hasActiveTrustedPayoutAccount: trusted?.present === true } })
    }

    case 'consent_precheck': {
      const r = await one<{ refused_in_writing: boolean; consent_cycle_days_p50: number | null; authority_active: boolean }>(
        tx,
        raw`select ir.refused_in_writing, ir.consent_cycle_days_p50,
                   exists (select 1 from market.consent_authority a
                            where a.provider = ir.provider
                              and (a.instrument is null or a.instrument = ir.instrument)
                              and a.active) as authority_active
              from market.instrument_rule ir where ir.id = ${l.instrument_rule_id}::uuid`,
      )
      const decl = await one<{ present: boolean; broker: boolean }>(
        tx,
        raw`select count(*) > 0 as present, coalesce(bool_or(d.from_credit_broker), false) as broker
              from compliance.provenance_declaration d where d.listing_id = ${l.id}::uuid`,
      )
      return gPrecheck({
        today,
        expiresOn: toIsoDate(l.expires_on) ?? today,
        consentCycleKnown: r?.consent_cycle_days_p50 != null,
        consentAuthorityActive: r?.authority_active === true,
        instrumentRefusedInWriting: r?.refused_in_writing === true,
        provenanceDeclaration: { present: decl?.present === true, routedToRejection: decl?.broker === true },
      })
    }

    case 'listed': {
      const poll = await freshPoll(tx, l.id)
      const review = await one<{ approved: boolean }>(
        tx,
        raw`select exists (select 1 from compliance.screen_review s
              where s.listing_id = ${l.id}::uuid and s.outcome = 'approved') as approved`,
      )
      const distress = await one<{ present: boolean }>(
        tx,
        raw`select exists (select 1 from compliance.distress_attestation d
              where d.listing_id = ${l.id}::uuid) as present`,
      )
      // `market.seller_is_suspended` — the same predicate `g_listed` runs in the database, so
      // an organisation suspended in /admin/orgs is refused here too (SEC-001, 0604), not only
      // one on the sanction ladder.
      const suspended = await one<{ suspended: boolean }>(
        tx,
        raw`select market.seller_is_suspended(${l.tenant_id}::uuid) as suspended`,
      )
      // 0402 (b): the same predicate `g_listed` runs — a declaration routed to review (or already
      // decided) holds the offer until compliance's decision is `cleared`.
      const provenance = await one<{ pending: boolean }>(
        tx,
        raw`select exists (select 1 from compliance.provenance_declaration d
              where d.listing_id = ${l.id}::uuid
                and (d.manual_review or d.decision is not null)
                and d.decision is distinct from 'cleared') as pending`,
      )
      const band = l.screen_band
      return gListed({
        now,
        attestationPoll: poll,
        corridorStatus: l.corridor_status ?? 'empty',
        screenBand: l.screen_band ?? 'red',
        screenReviewApproved: review?.approved === true,
        distressAttestationPresent: distress?.present === true,
        sellerSuspended: suspended?.suspended === true,
        provenanceReviewPending: provenance?.pending === true,
      }).map((g) =>
        g.guard === 'g_listed.screen_ok' && !g.passed
          ? {
              ...g,
              reasonCode: band === null ? 'not_screened' : band === 'red' ? 'stolen_inventory_red'
                : review?.approved !== true ? 'amber_review_pending' : 'distress_attestation_missing',
            }
          : g,
      )
    }

    case 'rejected':
      // The reason arrives with the move (`opts.reason`), not on the row: the row gets
      // `exit_reason` in the same UPDATE as `state` (listing_exit_reason_pairs CHECK).
      return gRejected({ reasonCode: (reason ?? l.exit_reason ?? '') as never })

    case 'expired':
      return gListingExpired({ today, transferBy: toIsoDate(l.transfer_by) ?? today })

    case 'withdrawn':
      // `free` in the matrix: a seller withdraws an unmatched listing at no cost (20 §3).
      return [{ guard: 'free', passed: true, detail: 'withdrawing an unmatched listing is free (20 §3)' }]

    default:
      return [{ guard: 'guard_unknown', passed: false, reasonCode: 'guard_unknown', detail: `no listing guard for ${to}` }]
  }
}

export async function sliceGuards(tx: Tx, s: SliceRow, to: SliceState, actorRole: string | null): Promise<GuardResult[]> {
  const now = clock().iso()
  const today = clock().today()

  switch (to) {
    case 'consent_requested': {
      const sent = await one<{ present: boolean }>(
        tx,
        raw`select exists (select 1 from market.consent_request cr
              where cr.slice_id = ${s.id}::uuid and cr.state = 'sent') as present`,
      )
      const poll = await freshPoll(tx, s.listing_id)
      // 0606 (founder decision 4): the buyer's confirmation, when its option was on at the match.
      const bc = await one<{ state: BuyerConfirmationState }>(
        tx,
        raw`select state from market.buyer_confirmation where slice_id = ${s.id}::uuid`,
      )
      return gConsentRequested({ now, attestationPoll: poll, consentRequestSent: sent?.present === true, buyerConfirmation: bc?.state ?? null })
    }

    case 'consented': {
      const ci = await one<{ present: boolean }>(
        tx,
        raw`select exists (select 1 from market.consent_instrument c where c.slice_id = ${s.id}::uuid) as present`,
      )
      const st = await one<{ funds_collected_at: Date | string | null }>(
        tx,
        raw`select funds_collected_at from market.settlement where slice_id = ${s.id}::uuid limit 1`,
      )
      return gConsented({
        consentInstrumentPresent: ci?.present === true,
        fundsCollectedAt: st ? toIso(st.funds_collected_at) : null,
      })
    }

    case 'executed': {
      const e = await one<{
        op_provisioned: boolean
        op_billing_reattributed: boolean
        op_obligation_netted: boolean
        confirmed_at: Date | string
      }>(tx, raw`select op_provisioned, op_billing_reattributed, op_obligation_netted, confirmed_at
                   from market.execution_confirmation where slice_id = ${s.id}::uuid
                  order by confirmed_at desc limit 1`)
      const consentedAt = toIso(s.consented_at) ?? now
      return gExecuted({
        now,
        consentedAt,
        executionConfirmation: e
          ? {
              present: true,
              threeOps: e.op_provisioned && e.op_billing_reattributed && e.op_obligation_netted,
              executedAt: toIso(e.confirmed_at),
            }
          : null,
        deadline: executionDeadline(consentedAt, 'US'),
      })
    }

    case 'settled': {
      const st = await one<{ payout_at: Date | string | null }>(
        tx,
        raw`select payout_at from market.settlement where slice_id = ${s.id}::uuid limit 1`,
      )
      const fee = await one<{ finalised_at: Date | string | null }>(
        tx,
        raw`select finalised_at from market.fee_assessment where slice_id = ${s.id}::uuid limit 1`,
      )
      return gSettled({
        payoutAt: st ? toIso(st.payout_at) : null,
        feeAssessmentFinalisedAt: fee ? toIso(fee.finalised_at) : null,
      })
    }

    case 'printed': {
      // `index.market_reference` is behind the barrier (0012): a staff or tenant session
      // cannot read it, and the index session cannot read market.slice. The move is made by
      // `market.print()` (SECURITY DEFINER, ADR-03), whose trigger runs `g_printed` against
      // the reference it has just inserted — so here the mirror checks what it can see.
      const pack = await one<{ complete: boolean }>(
        tx,
        raw`select complete from market.evidence_pack where slice_id = ${s.id}::uuid limit 1`,
      )
      const settledAt = toIso(s.settled_at) ?? now
      return gPrinted({
        evidencePackComplete: pack?.complete === true,
        marketReferenceExists: true,
        actorRole: actorRole ?? '',
        settledAt,
        printedAt: now,
        deadline: printDeadline(settledAt, 'US'),
      })
    }

    case 'withdrawn': {
      const m = await one<{ costs: string | null }>(
        tx,
        raw`select buyer_documented_costs::text as costs from market.match where slice_id = ${s.id}::uuid limit 1`,
      )
      // 0606: a buyer that declined its confirmation withdraws at no one's cost.
      const declined = await one<{ present: boolean }>(
        tx,
        raw`select exists (select 1 from market.buyer_confirmation bc
              where bc.slice_id = ${s.id}::uuid and bc.state = 'declined') as present`,
      )
      return gWithdrawnFromMatched({ buyerDocumentedCostsPaid: m?.costs != null, buyerDeclined: declined?.present === true })
    }

    case 'expired': {
      const l = await one<{ transfer_by: string | null }>(
        tx,
        raw`select transfer_by from market.listing where id = ${s.listing_id}::uuid`,
      )
      // SEC-028: a consented slice the buyer never funded also expires, once the two-business-
      // day funding window has closed (the 0604 `g_slice_expired` branch reads the same).
      let lapsed = false
      if (s.state === 'consent_requested' && s.funding_pending) {
        const cr = await one<{ responded_at: Date | string | null }>(
          tx,
          raw`select responded_at from market.consent_request
               where slice_id = ${s.id}::uuid and state = 'consented' order by sent_at desc limit 1`,
        )
        const consentedAt = toIso(cr?.responded_at ?? null)
        lapsed = consentedAt !== null && fundingLapsed(consentedAt, today)
      }
      // 0606: the buyer's confirmation window closed with no decision (pending or lapsed, past due).
      const unconfirmed = await one<{ present: boolean }>(
        tx,
        raw`select exists (select 1 from market.buyer_confirmation bc
              where bc.slice_id = ${s.id}::uuid and bc.state in ('pending', 'lapsed') and ops.now() >= bc.due_at) as present`,
      )
      return gSliceExpired({
        today,
        transferBy: toIsoDate(l?.transfer_by ?? null) ?? today,
        fundingLapsed: lapsed,
        confirmationLapsed: unconfirmed?.present === true,
      })
    }

    case 'refused': {
      const cr = await one<{ doc: string | null }>(
        tx,
        raw`select refusal_document_id::text as doc from market.consent_request
             where slice_id = ${s.id}::uuid and state = 'refused' order by sent_at desc limit 1`,
      )
      return gRefused({ writtenRefusalDocumentId: cr?.doc ?? null })
    }

    case 'failed_execution': {
      const e = await one<{ present: boolean }>(
        tx,
        raw`select exists (select 1 from market.execution_confirmation c where c.slice_id = ${s.id}::uuid) as present`,
      )
      const consentedAt = toIso(s.consented_at) ?? now
      return gFailedExecution({
        today,
        deadline: executionDeadline(consentedAt, 'US'),
        hasExecutionConfirmation: e?.present === true,
      })
    }

    case 'refunded': {
      const sums = await rows<{ collected: string | null; refunded: string | null }>(
        tx,
        raw`select coalesce(sum(case when pe.kind = 'collect' then pe.amount end), 0)::text as collected,
                   coalesce(sum(case when pe.kind = 'refund' then pe.amount end), 0)::text as refunded
              from market.payment_event pe
              join market.settlement st on st.id = pe.settlement_id
             where st.slice_id = ${s.id}::uuid`,
      )
      const collected: Decimal = dec(sums[0]?.collected ?? '0')
      const refunded: Decimal = dec(sums[0]?.refunded ?? '0')
      return gRefunded({ refundIssued: refunded.gt(0), refundAmount: refunded, collectedAmount: collected })
    }

    default:
      return [{ guard: 'guard_unknown', passed: false, reasonCode: 'guard_unknown', detail: `no slice guard for ${to}` }]
  }
}

/* A pure guard result names its CONDITION (`g_attested.fresh_poll`); the catalogue in
   types.ts names the RULE. This is the one table between them, so a refusal from the
   TypeScript mirror and one from the database trigger carry the same code. */
export const GUARD_REASON: Record<string, string> = {
  'g_attested.fresh_poll': 'attestation_stale',
  'g_kyb.tier_t2_plus': 'kyb_failed',
  'g_kyb.trusted_payout_account': 'no_trusted_payout_account',
  'g_precheck.consent_authority_active': 'authority_unknown',
  'g_precheck.not_refused_in_writing': 'class_refused_in_writing',
  'g_precheck.provenance_declaration': 'provenance_missing',
  min_remaining_days: 'under_120_days',
  'g_listed.corridor_open': 'corridor_empty',
  'g_listed.screen_ok': 'not_screened',
  'g_listed.provenance_review': 'provenance_review_pending',
  'g_listed.fresh_poll': 'attestation_stale',
  'g_listed.seller_not_suspended': 'seller_suspended',
  'g_rejected.reason_code': 'rejection_reason_unknown',
  'g_listing_expired.past_transfer_by': 'not_yet_expired',
  'g_consent_requested.sent': 'consent_request_missing',
  'g_consent_requested.fresh_poll': 'attestation_stale',
  'g_consent_requested.buyer_confirmed': 'buyer_confirmation_pending',
  'g_consented.consent_instrument': 'consent_instrument_missing',
  'g_consented.funds_collected': 'funds_not_collected',
  'g_executed.confirmation_present': 'execution_unconfirmed',
  'g_settled.payout_at': 'payout_missing',
  'g_settled.fee_finalised': 'fee_not_finalised',
  'g_printed.evidence_pack_complete': 'evidence_pack_incomplete',
  'g_printed.market_reference_exists': 'no_market_reference',
  'g_printed.actor_index_admin': 'actor_not_index_admin',
  'g_withdrawn_from_matched.costs_paid': 'buyer_costs_undocumented',
  'g_slice_expired.past_transfer_by': 'not_yet_expired',
  'g_refused.written_refusal': 'refusal_undocumented',
  'g_failed_execution.no_confirmation': 'already_executed',
  'g_failed_execution.past_deadline': 'execution_window_open',
  'g_refunded.issued': 'refund_missing',
  'g_refunded.full_amount': 'refund_not_full',
}

/** The first failed guard's reason code: its own `reasonCode` when the pure guard set one,
 *  otherwise the catalogue code for the condition it names. */
export function firstFailure(results: readonly GuardResult[]): { code: string; detail: string } | null {
  const failed = results.find((r) => !r.passed)
  if (!failed) return null
  return {
    code: failed.reasonCode ?? GUARD_REASON[failed.guard] ?? 'guard_unknown',
    detail: failed.detail ?? failed.guard,
  }
}

/** Run the guards for a move without attempting it — what a page asks before it renders
 *  the button. Read-only: no row is locked and nothing is written. */
export async function preflight(
  tx: Tx,
  kind: LifecycleKind,
  id: string,
  to: AnyState,
  actorRole: string | null,
  reason?: string,
): Promise<GuardResult[]> {
  if (kind === 'listing') {
    const l = await one<ListingRow>(tx, raw`select * from market.listing where id = ${id}::uuid`)
    if (!l) return [{ guard: 'row', passed: false, reasonCode: 'row_not_found' }]
    return listingGuards(tx, l, to as ListingState, reason)
  }
  const s = await one<SliceRow>(tx, raw`select * from market.slice where id = ${id}::uuid`)
  if (!s) return [{ guard: 'row', passed: false, reasonCode: 'row_not_found' }]
  return sliceGuards(tx, s, to as SliceState, actorRole)
}
