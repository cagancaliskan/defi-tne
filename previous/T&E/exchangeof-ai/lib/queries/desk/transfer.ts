/* THE DESK'S TRANSFER READS — Desk › Today and the transfer sheet (Wave 5, W5-L2, 26 Sep 2026;
   w5-staff-lists.md §4.2, §4.3, §5.2).

   ONE NOUN. A transfer is a listing and, once a buyer is found, a slice under it; the desk also
   holds consent-request ids from its letters. `resolveDeskTransfer` turns any of the three into
   the one record the sheet draws, so every old link (/desk/matching/:listing,
   /desk/consents/:id, /desk/executions/:slice — now 308s into the sheet) lands on the right
   thing, and anything else — a malformed id included — answers null without a query.

   FOUR READS, each naming its verbs (the belt, lib/queries/read-refused.ts):

     resolveDeskTransfer   id → { listingId, sliceId, consentRequestId }        TRANSFER
     deskTransferRecord    one record: the listing, its slice, the letter        TRANSFER
     payoutBlockers        `settlementBlockers()` for executed slices, one tx    DESK
     deskTodayFacts        every open transfer's step facts, the open deals,     DESK
                           the unconfirmed consent people, two counts, and the
                           desk lead's standing broker statement (Round 3 · Stage 5)

   TRANSFER is `desk.read`, `desk.pipeline.read` or `desk.transfer.read`: the sheet opens over
   Today (the desk) and over the pipeline (compliance, which prechecks and investigates there).
   DESK is `desk.read`: Today is the desk's own list.

   NOT SELECTED, RATHER THAN HIDDEN (least-privilege §4.3). The blockers leave as their CODES,
   plus the one fact the desk may read about a hold — when it ends. Which of the three holds it
   is, a halt's scope, reason or caller, a screening result: none is selected here, so none can
   reach Today or the sheet (A5 §4.3.1, F6, ADR-0012).

   Each read's verbs are its row in lib/queries/staff-reads.ts (`needOf('desk/transfer.<fn>')`,
   landed by W5-S with tests/perimeter/staff-reach.golden.json). */
import { executionDeadline, payoutDeadline, printDeadline } from '@/domain/lifecycle'
import type { ListingState, SliceState } from '@/domain/enums'
import { brokerStatementInForce } from '@/lib/actions/desk/standing-statement'
import { settlementBlockers } from '@/lib/actions/transfers/core/settlement'
import type { AppSession } from '@/lib/auth/session'
import { addBusinessDays } from '@/domain/clock'
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsDesk, rows, toIso, type Tx } from './sql'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A civil deadline (`YYYY-MM-DD`) read to the END of its day, UTC: a step due "on the 20th" is
 *  late from the 21st, never from midnight of the 20th. */
export function endOfDay(date: string | null): string | null {
  return date === null || date === '' ? null : `${date}T23:59:59.999Z`
}

// ── resolve ─────────────────────────────────────────────────────────────────────────────

export type DeskTransferRef = { listingId: string; sliceId: string | null; consentRequestId: string | null }

/** Which transfer an id names: a slice, a listing or a consent request. Null for anything else,
 *  and for a malformed id without a query. A listing still open for a buyer is the listing
 *  alone (the desk matches it); a listing whose buyer is found is its live slice, else its last. */
export async function resolveDeskTransfer(session: AppSession, id: string): Promise<DeskTransferRef | null> {
  if (!UUID.test(id)) return null
  return readAsDesk(session, needOf('desk/transfer.resolveDeskTransfer'), (tx) => resolveIn(tx, id))
}

async function resolveIn(tx: Tx, id: string): Promise<DeskTransferRef | null> {
  const slice = (await rows<{ id: string; listing_id: string }>(tx, raw`select id, listing_id from market.slice where id = ${id}::uuid`))[0]
  if (slice) return { listingId: slice.listing_id, sliceId: slice.id, consentRequestId: await lastRequest(tx, slice.id) }

  const request = (await rows<{ id: string; listing_id: string; slice_id: string }>(
    tx,
    raw`select id, listing_id, slice_id from market.consent_request where id = ${id}::uuid`,
  ))[0]
  if (request) return { listingId: request.listing_id, sliceId: request.slice_id, consentRequestId: request.id }

  const listing = (await rows<{ id: string; state: ListingState; open: boolean }>(
    tx,
    raw`select id, state, (state = 'listed' and units_available > 0) as open from market.listing where id = ${id}::uuid`,
  ))[0]
  if (!listing) return null
  if (listing.open) return { listingId: listing.id, sliceId: null, consentRequestId: null }
  const last = (await rows<{ id: string }>(
    tx,
    raw`select id from market.slice where listing_id = ${id}::uuid order by (exited_at is null) desc, matched_at desc limit 1`,
  ))[0]
  return { listingId: listing.id, sliceId: last?.id ?? null, consentRequestId: last ? await lastRequest(tx, last.id) : null }
}

async function lastRequest(tx: Tx, sliceId: string): Promise<string | null> {
  const r = (await rows<{ id: string }>(tx, raw`select id from market.consent_request where slice_id = ${sliceId}::uuid order by sent_at desc limit 1`))[0]
  return r?.id ?? null
}

// ── one record ──────────────────────────────────────────────────────────────────────────

export type DeskTransferListing = {
  id: string
  state: ListingState
  sellerTenantId: string
  sellerName: string
  instrument: string
  provider: string
  region: string
  unit: string
  units: string
  unitsAvailable: string
  settlementCurrency: string
  priceMode: string
  intakeAt: string
  corridorFloor: string | null
  corridorCeiling: string | null
  corridorStatus: 'open' | 'empty' | null
  exitReason: string | null
}

export type DeskTransferSlice = {
  id: string
  state: SliceState
  units: string
  buyerTenantId: string
  buyerName: string
  matchedAt: string
  consentedAt: string | null
  settledAt: string | null
  exitedAt: string | null
  exitReason: string | null
  pricePerUnit: string | null
  priceCurrency: string | null
  /** The buyer's confirmation of price and units, while it is pending: its deadline (0606). */
  buyerConfirmsBy: string | null
  packComplete: boolean
  /** The match's price mode (`market.match.price_mode`): a posted offer's letter, payout and proof
   *  happen on their own (Round 3 · Stage 5, lib/ui/desk-steps.ts). */
  priceMode: string | null
  /** The payout run's last try was refused or failed (`settlement.payout` on the chain). */
  payoutFailed: boolean
  /** The last try at sealing the pack was refused or failed (`evidence.complete` on the chain). */
  assemblyRefused: boolean
}

/** The latest outcome of an operation on a slice, from its audit row (`ops.audit_event`): the
 *  automatic path's only trace of a try that did not succeed. `refused` / `error` ⇒ a person is
 *  needed (Round 3 · Stage 5). */
const FAILED_OUTCOMES = ['refused', 'error']
const lastOutcome = (action: string) => raw`(select a.detail->>'outcome' from ops.audit_event a
   where a.action = ${action} and a.resource_type = 'slice' and a.resource_id = s.id::text
   order by a.id desc limit 1)`
const failedOutcome = (v: string | null): boolean => v !== null && FAILED_OUTCOMES.includes(v)
/** Collected, not paid, and the 28 days are over (Invariant 2): the run will not pay it. */
const pastPayoutDeadline = (collected: string | null, paid: string | null): boolean =>
  collected !== null && paid === null && payoutDeadline(collected as never) < clock().iso()

export type DeskTransferLetter = {
  id: string
  state: string
  sentAt: string | null
  respondedAt: string | null
  personName: string
  email: string | null
}

export type DeskTransferRecord = {
  listing: DeskTransferListing
  slice: DeskTransferSlice | null
  letter: DeskTransferLetter | null
}

/** The record the sheet draws. Names are the parties' (the desk's and compliance's job, A5
 *  §6.2); nothing about a hold, a halt or a screening is selected. */
export async function deskTransferRecord(session: AppSession, ref: DeskTransferRef): Promise<DeskTransferRecord | null> {
  return readAsDesk(session, needOf('desk/transfer.deskTransferRecord'), async (tx) => {
    const l = (await rows<{
      id: string; state: ListingState; tenant_id: string; seller_name: string; instrument: string; provider: string; region: string
      unit: string; units: string; units_available: string; settlement_currency: string; price_mode: string; intake_at: unknown
      corridor_floor: string | null; corridor_ceiling: string | null; corridor_status: 'open' | 'empty' | null; exit_reason: string | null
    }>(
      tx,
      raw`
        select l.id, l.state, l.tenant_id, t.display_name as seller_name, r.instrument::text as instrument, r.provider::text as provider,
               r.region, l.unit, l.units::text as units, l.units_available::text as units_available, l.settlement_currency,
               l.price_mode_at_listing::text as price_mode, l.intake_at,
               l.corridor_floor::text as corridor_floor, l.corridor_ceiling::text as corridor_ceiling,
               l.corridor_status::text as corridor_status, l.exit_reason
          from market.listing l
          join core.tenant t on t.id = l.tenant_id
          join market.instrument_rule r on r.id = l.instrument_rule_id
         where l.id = ${ref.listingId}::uuid
      `,
    ))[0]
    if (!l) return null
    const listing: DeskTransferListing = {
      id: l.id, state: l.state, sellerTenantId: l.tenant_id, sellerName: l.seller_name, instrument: l.instrument, provider: l.provider,
      region: l.region, unit: l.unit, units: l.units, unitsAvailable: l.units_available, settlementCurrency: l.settlement_currency,
      priceMode: l.price_mode, intakeAt: toIso(l.intake_at as never) ?? '', corridorFloor: l.corridor_floor, corridorCeiling: l.corridor_ceiling,
      corridorStatus: l.corridor_status, exitReason: l.exit_reason,
    }

    let slice: DeskTransferSlice | null = null
    if (ref.sliceId) {
      const s = (await rows<{
        id: string; state: SliceState; units: string; buyer_tenant_id: string; buyer_name: string; matched_at: unknown; consented_at: unknown
        settled_at: unknown; exited_at: unknown; exit_reason: string | null; price: string | null; price_currency: string | null
        confirms_by: unknown; complete: boolean | null; price_mode: string | null; payout_outcome: string | null; pack_outcome: string | null
        collected_at: unknown; paid_at: unknown
      }>(
        tx,
        raw`
          select s.id, s.state, s.units::text as units, s.buyer_tenant_id, bt.display_name as buyer_name, s.matched_at, s.consented_at,
                 s.settled_at, s.exited_at, s.exit_reason, m.price_per_unit::text as price, m.price_currency,
                 bc.due_at as confirms_by, ep.complete, m.price_mode::text as price_mode,
                 ${lastOutcome('settlement.payout')} as payout_outcome, ${lastOutcome('evidence.complete')} as pack_outcome,
                 (select se.funds_collected_at from market.settlement se where se.slice_id = s.id) as collected_at,
                 (select se.payout_at from market.settlement se where se.slice_id = s.id) as paid_at
            from market.slice s
            join core.tenant bt on bt.id = s.buyer_tenant_id
            left join market.match m on m.slice_id = s.id
            left join market.buyer_confirmation bc on bc.slice_id = s.id and bc.state = 'pending'
            left join market.evidence_pack ep on ep.slice_id = s.id
           where s.id = ${ref.sliceId}::uuid and s.listing_id = ${ref.listingId}::uuid
        `,
      ))[0]
      if (s) {
        slice = {
          id: s.id, state: s.state, units: s.units, buyerTenantId: s.buyer_tenant_id, buyerName: s.buyer_name,
          matchedAt: toIso(s.matched_at as never) ?? '', consentedAt: toIso(s.consented_at as never), settledAt: toIso(s.settled_at as never),
          exitedAt: toIso(s.exited_at as never), exitReason: s.exit_reason, pricePerUnit: s.price, priceCurrency: s.price_currency,
          buyerConfirmsBy: toIso(s.confirms_by as never), packComplete: s.complete === true, priceMode: s.price_mode,
          payoutFailed: s.state === 'executed' && (failedOutcome(s.payout_outcome) || pastPayoutDeadline(toIso(s.collected_at as never), toIso(s.paid_at as never))),
          assemblyRefused: s.state === 'settled' && failedOutcome(s.pack_outcome),
        }
      }
    }

    let letter: DeskTransferLetter | null = null
    if (ref.consentRequestId) {
      const c = (await rows<{ id: string; state: string; sent_at: unknown; responded_at: unknown; person_name: string; email: string | null }>(
        tx,
        raw`
          select cr.id, cr.state, cr.sent_at, cr.responded_at, a.person_name, a.email
            from market.consent_request cr
            join market.consent_authority a on a.id = cr.authority_id
           where cr.id = ${ref.consentRequestId}::uuid
        `,
      ))[0]
      if (c) letter = { id: c.id, state: c.state, sentAt: toIso(c.sent_at as never), respondedAt: toIso(c.responded_at as never), personName: c.person_name, email: c.email }
    }

    return { listing, slice, letter }
  })
}

// ── payout blockers ─────────────────────────────────────────────────────────────────────

/** A payout's blockers as the desk may read them: the codes, and when a hold ends (the one fact
 *  about a hold the desk reads — never which hold it is). */
export type PayoutBlock = { codes: string[]; until: string | null }

/** `settlementBlockers()` (the core's own pre-checks, read-only) for each EXECUTED slice among
 *  `sliceIds`, in one desk transaction. A slice that is not executed has no entry. A check that
 *  fails is reported as a blocker under its own code, never as "clear to pay" (the rule
 *  lib/queries/transfers/slice.ts states for `settlement_check_failed`). */
export async function payoutBlockers(session: AppSession, sliceIds: readonly string[]): Promise<Record<string, PayoutBlock>> {
  /* The ids go in as ONE comma-joined text parameter: drizzle expands a JS array into a
     parameter LIST, which `::uuid[]` cannot read (lib/queries/thread.ts). Each is a uuid by the
     test below, so the join cannot smuggle a comma. */
  const ids = [...new Set(sliceIds.filter((id) => UUID.test(id)))]
  if (ids.length === 0) return {}
  return readAsDesk(session, needOf('desk/transfer.payoutBlockers'), async (tx) => {
    const now = clock().iso()
    const slices = await rows<{ id: string; seller: string; buyer: string; hold: unknown; dest_hold: unknown }>(
      tx,
      raw`
        select s.id, s.tenant_id as seller, s.buyer_tenant_id as buyer, st.first_settlement_hold_until as hold,
               (select a.first_settlement_hold_until from compliance.trusted_payout_account a
                 where a.tenant_id = coalesce(st.payee_tenant_id, s.tenant_id) and a.active order by a.added_at desc limit 1) as dest_hold
          from market.slice s
          left join market.settlement st on st.slice_id = s.id
         where s.id = any(string_to_array(${ids.join(',')}, ',')::uuid[]) and s.state = 'executed'
      `,
    )
    const out: Record<string, PayoutBlock> = {}
    for (const s of slices) {
      const codes = await settlementBlockers(tx, { id: s.id, seller_tenant_id: s.seller, buyer_tenant_id: s.buyer }).catch(() => ['settlement_check_failed'])
      // The latest future end of the two dated holds; a re-verification hold has no end.
      const ends = [toIso(s.hold as never), toIso(s.dest_hold as never)].filter((x): x is string => x !== null && x > now).sort()
      out[s.id] = { codes, until: codes.includes('payout_held') ? (ends[ends.length - 1] ?? null) : null }
    }
    return out
  })
}

// ── Today's facts ───────────────────────────────────────────────────────────────────────

export type TodayListing = {
  id: string
  state: ListingState
  sellerName: string
  instrument: string
  provider: string
  priceMode: string
  unitsLeft: boolean
  created: string
  /** The desk's clock for this state (20 §3): five business days to ask the provider. */
  due: string | null
}

export type TodaySlice = {
  id: string
  listingId: string
  state: SliceState
  sellerName: string
  buyerName: string
  instrument: string
  provider: string
  created: string
  buyerConfirmsBy: string | null
  consentRequest: { state: string; sentAt: string | null } | null
  personOnFile: boolean
  packComplete: boolean
  /** The match's price mode; see DeskTransferSlice. */
  priceMode: string | null
  /** See DeskTransferSlice. */
  payoutFailed: boolean
  /** See DeskTransferSlice. */
  assemblyRefused: boolean
  due: string | null
}

export type TodayDeal = { id: string; customer: string; provider: string | null; stage: string; created: string }

export type TodayAuthority = { id: string; provider: string; personName: string; addedBy: string | null; addedByName: string | null; created: string }

export type DeskTodayFacts = {
  listings: TodayListing[]
  slices: TodaySlice[]
  deals: TodayDeal[]
  /** Active consent people nobody has confirmed yet. */
  unconfirmed: TodayAuthority[]
  newSellerLeads: number
  openBreaks: number
  /** The desk lead's standing broker statement (Round 3 · Stage 5): when the one in force ends
   *  (null: none in force), and how many settled posted-offer trades wait for a sealed proof. */
  statement: { validUntil: string | null; waiting: number }
}

/** Five business days from the day a listing cleared the business check (the pipeline's SLA). */
const ASK_BUSINESS_DAYS = 5

/** Every fact Today's step table reads, in one desk transaction: what the pipeline, consent and
 *  deal boards each carry a part of, with the parts none of them carry (the price mode, the
 *  units left, the provider, the buyer's confirmation, the pack). */
export async function deskTodayFacts(session: AppSession): Promise<DeskTodayFacts> {
  return readAsDesk(session, needOf('desk/transfer.deskTodayFacts'), async (tx) => {
    const listings = await rows<{
      id: string; state: ListingState; seller_name: string; instrument: string; provider: string; price_mode: string
      units_left: boolean; intake_at: unknown; kyb_cleared_at: unknown
    }>(
      tx,
      raw`
        select l.id, l.state, t.display_name as seller_name, r.instrument::text as instrument, r.provider::text as provider,
               l.price_mode_at_listing::text as price_mode, (l.units_available > 0) as units_left, l.intake_at, l.kyb_cleared_at
          from market.listing l
          join core.tenant t on t.id = l.tenant_id
          join market.instrument_rule r on r.id = l.instrument_rule_id
         where l.state in ('intake', 'kyb_cleared', 'listed')
         order by l.intake_at
         limit 200
      `,
    )
    const slices = await rows<{
      id: string; listing_id: string; state: SliceState; seller_name: string; buyer_name: string; instrument: string; provider: string
      matched_at: unknown; consented_at: unknown; settled_at: unknown; collected_at: unknown; confirms_by: unknown
      request_state: string | null; request_sent_at: unknown; person_on_file: boolean; complete: boolean | null
      price_mode: string | null; paid_at: unknown; payout_outcome: string | null; pack_outcome: string | null
    }>(
      tx,
      raw`
        select s.id, s.listing_id, s.state, st.display_name as seller_name, bt.display_name as buyer_name,
               r.instrument::text as instrument, r.provider::text as provider,
               s.matched_at, s.consented_at, s.settled_at, se.funds_collected_at as collected_at, bc.due_at as confirms_by,
               cr.state as request_state, cr.sent_at as request_sent_at,
               exists (select 1 from market.consent_authority a where a.provider = r.provider and a.active and a.verified_at is not null) as person_on_file,
               ep.complete, m.price_mode::text as price_mode, se.payout_at as paid_at,
               case when s.state = 'executed' then ${lastOutcome('settlement.payout')} end as payout_outcome,
               case when s.state = 'settled' then ${lastOutcome('evidence.complete')} end as pack_outcome
          from market.slice s
          left join market.match m on m.slice_id = s.id
          join market.listing l on l.id = s.listing_id
          join market.instrument_rule r on r.id = l.instrument_rule_id
          join core.tenant st on st.id = l.tenant_id
          join core.tenant bt on bt.id = s.buyer_tenant_id
          left join market.settlement se on se.slice_id = s.id
          left join market.buyer_confirmation bc on bc.slice_id = s.id and bc.state = 'pending'
          left join lateral (select c.state, c.sent_at from market.consent_request c where c.slice_id = s.id order by c.sent_at desc limit 1) cr on true
          left join market.evidence_pack ep on ep.slice_id = s.id
         where s.state in ('matched', 'consent_requested', 'consented', 'executed', 'settled')
         order by s.matched_at
         limit 200
      `,
    )
    const deals = await rows<{ id: string; customer: string; provider: string | null; stage: string; opened_at: unknown }>(
      tx,
      raw`
        select d.id, t.display_name as customer, c.provider::text as provider, d.stage::text as stage, d.opened_at
          from desk.deal d
          join core.tenant t on t.id = d.tenant_id
          left join register.commitment c on c.id = d.commitment_id
         where d.stage not in ('realised', 'closed_lost')
         order by d.opened_at
         limit 100
      `,
    )
    const unconfirmed = await rows<{ id: string; provider: string; person_name: string; created_by: string | null; added_by: string | null; created_at: unknown }>(
      tx,
      raw`
        select a.id, a.provider::text as provider, a.person_name, a.created_by::text as created_by, u.name as added_by, a.created_at
          from market.consent_authority a
          left join auth."user" u on u.id = a.created_by
         where a.active and a.verified_at is null
         order by a.created_at
         limit 50
      `,
    )
    const counts = (await rows<{ leads: number; breaks: number; proofs: number }>(
      tx,
      raw`
        select (select count(*)::int from desk.lead ld
                 where ld.side = 'seller' and ld.status = 'open'
                   and not exists (select 1 from desk.deal d where d.lead_id = ld.id)) as leads,
               (select count(*)::int from ops.reconciliation_run rr where rr.status = 'breaks_open') as breaks,
               (select count(*)::int from market.slice s join market.match m on m.slice_id = s.id
                  left join market.evidence_pack p on p.slice_id = s.id
                 where s.state = 'settled' and m.price_mode = 'posted' and (p.id is null or p.completed_at is null)) as proofs
      `,
    ))[0]
    const statement = await brokerStatementInForce(tx)

    const iso = (v: unknown) => toIso(v as never)
    return {
      listings: listings.map((l) => {
        const cleared = iso(l.kyb_cleared_at)
        return {
          id: l.id, state: l.state, sellerName: l.seller_name, instrument: l.instrument, provider: l.provider, priceMode: l.price_mode,
          unitsLeft: l.units_left, created: iso(l.intake_at) ?? '',
          due: l.state === 'kyb_cleared' && cleared ? endOfDay(addBusinessDays(cleared.slice(0, 10), ASK_BUSINESS_DAYS, 'US')) : null,
        }
      }),
      slices: slices.map((s) => {
        const consented = iso(s.consented_at)
        const collected = iso(s.collected_at)
        const settled = iso(s.settled_at)
        const due =
          s.state === 'consented' && consented
            ? endOfDay(executionDeadline(consented as never))
            : s.state === 'executed' && collected
              ? payoutDeadline(collected as never)
              : s.state === 'settled' && settled
                ? endOfDay(printDeadline(settled as never))
                : null
        return {
          id: s.id, listingId: s.listing_id, state: s.state, sellerName: s.seller_name, buyerName: s.buyer_name, instrument: s.instrument,
          provider: s.provider, created: iso(s.matched_at) ?? '', buyerConfirmsBy: iso(s.confirms_by),
          consentRequest: s.request_state === null ? null : { state: s.request_state, sentAt: iso(s.request_sent_at) },
          personOnFile: s.person_on_file, packComplete: s.complete === true, priceMode: s.price_mode,
          payoutFailed: s.state === 'executed' && (failedOutcome(s.payout_outcome) || pastPayoutDeadline(collected, iso(s.paid_at))),
          assemblyRefused: s.state === 'settled' && failedOutcome(s.pack_outcome),
          due,
        }
      }),
      deals: deals.map((d) => ({ id: d.id, customer: d.customer, provider: d.provider, stage: d.stage, created: iso(d.opened_at) ?? '' })),
      unconfirmed: unconfirmed.map((a) => ({ id: a.id, provider: a.provider, personName: a.person_name, addedBy: a.created_by, addedByName: a.added_by, created: iso(a.created_at) ?? '' })),
      newSellerLeads: counts?.leads ?? 0,
      openBreaks: counts?.breaks ?? 0,
      statement: { validUntil: statement?.validUntil ?? null, waiting: counts?.proofs ?? 0 },
    }
  })
}
