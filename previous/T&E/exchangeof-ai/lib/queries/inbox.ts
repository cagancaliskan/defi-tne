/* THE INBOX — "what needs me" and "what changed" (plan v4.1 §1.4, 22 Sep 2026).

   One list for a customer seat, behind the bell in the header of every customer area. It is
   composed, never stored: every item is a fact the database already holds, read at render,
   and it disappears the moment the fact stops being true (the document is signed, the quote
   is answered, the draft is listed). There is no inbox table and no "mark as read" that could
   drift from the record.

   TWO HALVES, ONE PURE COMPOSER.
     fetchInboxSources(ctx, scope)  reads the sources — and only the ones this seat can use
     composeInbox(sources, may)     pure: which items exist, each carrying the PERMISSION that
                                    acting on it needs; an item whose verb the seat does not
                                    hold is never emitted (tests/unit/queries/inbox.test.ts
                                    runs every customer role through one fixture)
     composeChanges(sources, since) pure: the transfers that moved since the reader last opened
                                    the bell (`te-seen`), one row per transfer, repeats counted

   THE SESSION SHAPE OF EVERY SOURCE — asserted, source by source, by
   tests/perimeter/inbox-sessions.test.ts, which reads this file. Getting this wrong is not a
   performance bug: a tenant-scoped query under a STAFF session (`asMarketReader` →
   `app_staff`, `core.current_tenant()` NULL) returns every organisation's rows.

     TENANT SESSION (`withSession(tenant)`, one transaction, RLS decides):
       rfqsForSeller            requests this seller may quote — `seller_rfq_r` needs the tenant
       listingSummaries         this seller's listings (the intake drafts)
       draftFacts               where each draft stopped
       amberHoldsOf             amber screens waiting on a review (new aggregate)
       listCommitmentsIn        commitments still unverified (and the labels of lease reviews)
       termAuthorsIn            who authored each one's terms — a verifier must be a second
                                person (16 §4.4; 0101 widens it to every term author)
       latestLeasesIn           accounting checks nobody reviewed yet (W2 Home)
       pendingTermsIn           commitments whose terms are not all entered yet (0206; B1-S
                                N-5): the `terms` row, and what the verify, terms-check and
                                accounting rows leave out
       capacityNoticesIn        the reader's OWN followed instruments told about since their last
                                "Got it" (0915 `market.want`; Round 3 · Stage 6) — RLS answers
                                only the person's rows, and the statement says so too
     TENANT SESSION, opened by the source itself (each takes the TenantContext):
       inboxOf(ctx)             documents naming this person as a signer
       ingestHealth(ctx)        sources that stopped syncing
       alertsView(ctx)          alerts nobody acknowledged
       auditEvents(ctx)         the seller's own listing transitions (what changed)
       sellableCommitments(ctx) the commitments Home may offer to sell (W2 C0, `asSeller`)
       sellerStanding(ctx)      may this organisation sell at all (W2 C0, `asSeller`)
       termsCheckView(id, ids)  where each terms check stands (W2-L6; its own tenant read and
                                a names-only staff read with the tenant filter first)
     STAFF-SHAPED, THE TENANT PASSED AND FILTERED ON (`asMarketReader`):
       listMyMatches(tx, id)    every slice this organisation is either side of
       eligibilityFor(tx, ctx)  the buyer's four steps plus the NDA
       quotesAwaitingMe(tx, id) revealed quotes on this organisation's OWN requests (new
                                aggregate — the per-request `quotesFor` is unfiltered and
                                must never be called tenant-wide; it is not imported here)

   A SOURCE THAT FAILS IS SAID, NOT HIDDEN. Each group is caught separately and logged; the
   sources it would have filled stay null and `partial` is set, so the sheet can say its list
   may be short rather than presenting a quiet inbox as the truth (Nielsen 1, 9).

   Everything that leaves this module is plain data — strings, integers, ISO-Z instants —
   because the inbox renders inside a client sheet (CLAUDE.md rule 3: no Decimal crosses). */
import type { InstrumentKind } from '@/domain/enums'
import { sellTermsPending, type PendingTerm } from '@/domain/register/terms'
import { nextStep, type WizardStep } from '@/lib/actions/market-seller/rules'
import type { TenantContext } from '@/lib/auth/session'
import type { Permission } from '@/lib/auth/roles'
import { withSession, type Tx } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { eligibilityFor, type EligibilityStatus } from '@/lib/queries/market-buyer/eligibility'
import { listMyMatches, type MatchRow } from '@/lib/queries/market-buyer/matches'
import { asMarketReader, raw, rows, toIso } from '@/lib/queries/market-buyer/sql'
import { inboxOf, type InboxRow } from '@/lib/queries/market-seller/documents'
import { draftFacts, listingSummaries } from '@/lib/queries/market-seller/listings'
import { rfqsForSeller } from '@/lib/queries/market-seller/quotes'
import { sellableCommitments } from '@/lib/queries/market-seller/sellable'
import { sellerStanding } from '@/lib/queries/market-seller/standing'
import { sellerRefusal } from '@/lib/actions/market-seller/rules'
import type { IsoDate } from '@/domain/lifecycle'
import { clock } from '@/lib/clock'
import { listCommitmentsIn } from '@/lib/queries/register/commitments'
import { latestLeasesIn, termAuthorsIn } from '@/lib/queries/register/computations'
import { termsCheckView, type ReturnReason } from '@/lib/queries/register/terms-check'
import { alertsView, auditEvents } from '@/lib/queries/register/governance'
import { ingestHealth, type IngestHealth } from '@/lib/queries/register/sources'

/* ── the cursor ──────────────────────────────────────────────────────────────────────── */

/** `te-seen=<ISO Z>` — when the reader last opened the bell. Written by the bell's client
 *  island (components/app/inbox-sheet.tsx) with the business clock's instant of the render it
 *  opened; read by the customer frames. Absent → "since your first visit". */
export const SEEN_COOKIE = 'te-seen'

const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/

/** The cookie's value if it is exactly an ISO-8601 Z instant, else null. A cookie is input:
 *  garbage, a 4 KB string or a local time is ignored rather than reaching a comparison. */
export function readSeen(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string' || raw.length > 32 || !ISO_Z.test(raw)) return null
  return raw
}

/* ── the sources ─────────────────────────────────────────────────────────────────────── */

export type RequestToQuote = { rfqId: string; instrument: InstrumentKind; deadlineAt: string }
export type Draft = { listingId: string; instrument: InstrumentKind; label: string; intakeAt: string; step: WizardStep }
export type AmberHold = { listingId: string; instrument: InstrumentKind; dueAt: string | null; distressSigned: boolean }
export type Unverified = { commitmentId: string; label: string; updatedAt: string }
export type OpenAlert = { alertId: string; alertType: string; commitmentId: string | null; commitmentLabel: string | null; severity: string; firedAt: string }
export type QuotesAwaiting = { rfqId: string; instrument: InstrumentKind; quotes: number; deadlineAt: string }
export type ListingMove = { listingId: string; state: string; at: string }
/** A commitment whose latest accounting check nobody reviewed yet (W2 Home). */
export type LeaseReview = { commitmentId: string; label: string }
/** A commitment Home offers to sell: no refusal (or only a sell term missing that Sell asks
 *  itself — `askOnSell`, for a seat that enters terms; the transfer walk Z8, 10 Oct 2026),
 *  likely to go partly unused, no live offer, and the organisation may sell (W2 Home, R5). */
export type SellCandidate = {
  commitmentId: string
  label: string
  daysRemaining: number
  /** No forecast has said it will go unused: it is on Home only because its sell terms are in
   *  and nothing is on offer (walk loop 2, Z8 — the record's own "Put it on offer"). */
  fresh?: boolean
}
/** A sell prospect whose terms only Exchange of AI can check (D8, J34): nobody else here can
 *  verify it. `ask` — not asked yet; `waiting` — asked; `returned` — sent back with a reason. */
export type TermsCheckRow = { commitmentId: string; label: string; state: 'ask' | 'waiting' | 'returned'; reason: ReturnReason | null }
/** A commitment whose terms are not all entered yet (plan F5; 0206 `terms_pending`): the keys
 *  still "Not entered yet". Nothing is verified, checked, reviewed or listed until it is empty. */
export type TermsPendingRow = { commitmentId: string; label: string; pending: string[]; updatedAt: string }
/** A followed instrument the reader was told about and has not said "Got it" to (0915): `buy` —
 *  it was offered; `sell` — it was asked for. */
export type CapacityNotice = { wantId: string; instrument: InstrumentKind; side: 'buy' | 'sell'; notifiedAt: string }

export type InboxSources = {
  requestsToQuote: RequestToQuote[] | null
  documents: InboxRow[] | null
  drafts: Draft[] | null
  amberHolds: AmberHold[] | null
  unverified: Unverified[] | null
  ingest: IngestHealth | null
  alerts: OpenAlert[] | null
  matches: MatchRow[] | null
  eligibility: EligibilityStatus | null
  quotesAwaiting: QuotesAwaiting[] | null
  listingMoves: ListingMove[] | null
  /** W2 Home: unreviewed accounting checks (for a seat holding `register.lease.review`). */
  leaseReviews: LeaseReview[] | null
  /** W2 Home: the Sell rows (for a seat holding `listing.create`, market only). */
  sellCandidates: SellCandidate[] | null
  /** W2 Home: the terms-check rows (D8; J34 — sell prospects only for `ask`). */
  termsChecks: TermsCheckRow[] | null
  /** B1-S N-5: EVERY commitment with a term not entered yet (uncapped — the rows below leave
   *  these out, so a cut would let one through), read for a seat that keeps, verifies or reviews
   *  commitments. `composeInbox` draws at most CAP `terms` rows from it. Optional so a fixture
   *  written before it keeps its shape; absent reads as unread. */
  termsPending?: TermsPendingRow[] | null
  /** Walk loop 3: the ids of the commitments among `termsPending` that the Sell screen can finish
   *  (it asks the committed rate and the model lock itself): this seat sells, enters terms, and
   *  nothing but those terms stands in the way. Their `terms` row says what the record says — "Put
   *  it on offer". Optional like `termsPending`; absent reads as none. */
  termsSellable?: string[] | null
  /** Round 3 · Stage 6 (0915): the reader's own capacity notices not yet seen. Optional so a
   *  fixture written before it keeps its shape; absent reads as unread. */
  capacity?: CapacityNotice[] | null
  /** True when at least one source could not be read — the list may be short. */
  partial: boolean
}

export const NO_SOURCES: InboxSources = {
  requestsToQuote: null,
  documents: null,
  drafts: null,
  amberHolds: null,
  unverified: null,
  ingest: null,
  alerts: null,
  matches: null,
  eligibility: null,
  quotesAwaiting: null,
  listingMoves: null,
  leaseReviews: null,
  sellCandidates: null,
  termsChecks: null,
  termsPending: null,
  termsSellable: null,
  capacity: null,
  partial: false,
}

/** What the seat can use, so a source nobody here may act on is never read. */
export type InboxScope = {
  may: (p: Permission) => boolean
  /** The seat may enter the market area (lib/queries/auth/shell AREAS_BY_ROLE). */
  market: boolean
  /** `'market'`: read the market's sources only — the Market's "Your transfers" rows (W2-L3)
   *  need no commitment, billing source or alert, so those register reads are skipped. */
  only?: 'market'
}

/** At most this many rows per source: an inbox is a list of next actions, not a report. */
const CAP = 10

/** Revealed quotes on THIS organisation's own requests, still inside their 48-hour validity
 *  (ADR-12), grouped per request. Staff-shaped (a quote row is the seller's) — so the tenant
 *  filter is written into the statement, and it is the first predicate. Never a price: the
 *  inbox says that quotes are waiting and how many, the request sheet shows them. */
export async function quotesAwaitingMe(tx: Tx, tenantId: string): Promise<QuotesAwaiting[]> {
  const found = await rows<{ rfq_id: string; instrument: InstrumentKind; quotes: number; deadline_at: Date | string }>(
    tx,
    raw`select r.id::text as rfq_id, ir.instrument::text as instrument, count(q.id)::int as quotes, r.deadline_at
          from market.rfq r
          join market.instrument_rule ir on ir.id = r.instrument_rule_id
          join market.quote q on q.rfq_id = r.id
         where r.tenant_id = ${tenantId}::uuid
           and r.state = 'open'
           and r.deadline_at <= ops.now()
           and q.state in ('sealed', 'revealed')
           and q.valid_until > ops.now()
         group by r.id, ir.instrument, r.deadline_at
         order by r.deadline_at asc
         limit ${CAP}`,
  )
  return found.map((r) => ({ rfqId: r.rfq_id, instrument: r.instrument, quotes: r.quotes, deadlineAt: toIso(r.deadline_at) ?? '' }))
}

/** This seller's listings whose amber screen is waiting on a compliance review (08 §2.4),
 *  with whether the distress attestation that review needs is signed. Tenant session: the
 *  listing, the review and the attestation are all read under RLS. */
export async function amberHoldsOf(tx: Tx): Promise<AmberHold[]> {
  const found = await rows<{ listing_id: string; instrument: InstrumentKind; due_at: Date | string | null; distress_signed: boolean }>(
    tx,
    raw`select l.id::text as listing_id, ir.instrument::text as instrument, sr.due_at,
               exists (select 1 from compliance.distress_attestation d where d.listing_id = l.id) as distress_signed
          from market.listing l
          join market.instrument_rule ir on ir.id = l.instrument_rule_id
          join lateral (
            select r.due_at, r.outcome from compliance.screen_review r
             where r.listing_id = l.id order by r.opened_at desc limit 1
          ) sr on true
         where l.tenant_id = core.current_tenant()
           and l.screen_band = 'amber'
           and sr.outcome is null
           and l.state not in ('rejected', 'withdrawn', 'expired')
         order by sr.due_at asc nulls last
         limit ${CAP}`,
  )
  return found.map((r) => ({ listingId: r.listing_id, instrument: r.instrument, dueAt: toIso(r.due_at), distressSigned: r.distress_signed }))
}

/** This organisation's commitments with a term not entered yet (plan F5; 0206), oldest change
 *  first. Tenant session: `core.current_tenant()` is set only there, and RLS agrees. */
export async function pendingTermsIn(tx: Tx): Promise<TermsPendingRow[]> {
  const found = await rows<{ id: string; label: string; terms_pending: string[] | null; updated_at: Date | string | null }>(
    tx,
    raw`select c.id::text as id, c.label, c.terms_pending, c.updated_at
          from register.commitment c
         where c.tenant_id = core.current_tenant()
           and cardinality(c.terms_pending) > 0
         order by c.updated_at asc, c.id asc`,
  )
  return found.map((r) => ({ commitmentId: r.id, label: r.label, pending: [...(r.terms_pending ?? [])], updatedAt: toIso(r.updated_at) ?? '' }))
}

/** The reader's own followed instruments told about since their last "Got it" (0915), newest
 *  notice first. Tenant session: `market.want`'s tenant policy answers the person's own rows only,
 *  and the statement names the person as well, so a wider session would still read only theirs. */
export async function capacityNoticesIn(tx: Tx): Promise<CapacityNotice[]> {
  const found = await rows<{ id: string; instrument: InstrumentKind; side: 'buy' | 'sell'; notified_at: Date | string }>(
    tx,
    raw`select w.id::text as id, w.instrument::text as instrument, w.side, w.notified_at
          from market.want w
         where w.tenant_id = core.current_tenant() and w.user_id = core.current_user()
           and w.notified_at is not null
           and w.notified_at > coalesce(w.seen_at, '-infinity'::timestamptz)
         order by w.notified_at desc, w.id
         limit ${CAP}`,
  )
  return found.map((r) => ({ wantId: r.id, instrument: r.instrument, side: r.side, notifiedAt: toIso(r.notified_at) ?? '' }))
}

type TenantSide = Pick<InboxSources, 'requestsToQuote' | 'drafts' | 'amberHolds' | 'unverified' | 'leaseReviews' | 'termsPending' | 'capacity'>

/** Every tenant-session source in ONE transaction. Each is read only if the seat may act on
 *  what it would find. */
async function tenantSide(ctx: TenantContext, scope: InboxScope): Promise<TenantSide> {
  return withSession({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }, async (tx) => {
    const out: TenantSide = { requestsToQuote: null, drafts: null, amberHolds: null, unverified: null, leaseReviews: null, termsPending: null, capacity: null }

    // Round 3 · Stage 6 (0915): a seat that buys or sells hears about the instruments it follows.
    if (scope.market && (scope.may('quote.accept') || scope.may('listing.create'))) {
      out.capacity = await capacityNoticesIn(tx)
    }

    if (scope.market && scope.may('quote.submit')) {
      const open = (await rfqsForSeller(tx)).filter((r) => r.state === 'open' && r.quote === null)
      out.requestsToQuote = open.slice(0, CAP).map((r) => ({ rfqId: r.id, instrument: r.instrument, deadlineAt: r.deadlineAt }))
    }

    if (scope.market && scope.may('listing.create')) {
      out.amberHolds = await amberHoldsOf(tx)
      const intake = (await listingSummaries(tx)).filter((l) => l.state === 'intake').slice(0, CAP)
      const drafts: Draft[] = []
      for (const l of intake) {
        const facts = await draftFacts(tx, l.id)
        drafts.push({ listingId: l.id, instrument: l.instrument, label: l.commitmentLabel, intakeAt: l.intakeAt, step: nextStep(facts) })
      }
      out.drafts = drafts
    }

    const verifies = scope.only !== 'market' && scope.may('register.commitment.verify')
    const reviews = scope.only !== 'market' && scope.may('register.lease.review')
    const keeps = scope.only !== 'market' && scope.may('register.commitment.write')
    const commitments = verifies || reviews ? await listCommitmentsIn(tx) : []

    // B1-S N-5 (plan F5; 0206): a commitment with a term not entered yet is the keeper's
    // `terms` row, and nobody's verify, terms-check or accounting row — each of those would
    // lead to `terms_not_entered`.
    const termsPending = verifies || reviews || keeps ? await pendingTermsIn(tx) : null
    const notEntered = new Set((termsPending ?? []).map((t) => t.commitmentId))
    out.termsPending = termsPending

    if (verifies) {
      const pending = commitments.filter((c) => c.dataQuality === 'unverified' && !notEntered.has(c.id)).slice(0, CAP)
      const mine: Unverified[] = []
      for (const c of pending) {
        // "verifier_must_differ" (lib/actions/register/commitments.ts; 0101): a person who
        // authored any of its terms cannot verify them, so it is not their item — it is a second
        // person's.
        const authors = await termAuthorsIn(tx, c.id)
        if (authors.includes(ctx.userId)) continue
        mine.push({ commitmentId: c.id, label: c.label, updatedAt: c.updatedAt })
      }
      out.unverified = mine
    }

    if (reviews) {
      // An accounting check waits on a review until someone signs it off; the export reads
      // reviewed rows only (Invariant 18), so an unreviewed one holds the next report back.
      const leases = await latestLeasesIn(tx)
      out.leaseReviews = commitments
        .filter((c) => leases.get(c.id)?.reviewedBy === null && !notEntered.has(c.id))
        .map((c) => ({ commitmentId: c.id, label: c.label }))
    }

    return out
  })
}

type MarketSide = Pick<InboxSources, 'matches' | 'eligibility' | 'quotesAwaiting'>

/** Every staff-shaped source in ONE transaction, each filtered on the tenant it is handed. */
async function marketSide(ctx: TenantContext, scope: InboxScope): Promise<MarketSide> {
  // Eligibility is read for every market seat (W2): Home's buy-side setup rows are shown to an
  // owner or admin who clears them, not only to the buyer. `composeInbox` still emits its
  // eligibility items to a buyer seat alone.
  return asMarketReader(async (tx) => ({
    matches: await listMyMatches(tx, ctx.tenantId),
    eligibility: await eligibilityFor(tx, ctx),
    quotesAwaiting: scope.may('quote.accept') ? await quotesAwaitingMe(tx, ctx.tenantId) : null,
  }))
}

type SellSide = Pick<InboxSources, 'sellCandidates' | 'termsChecks' | 'termsSellable'>

/** A commitment Home may put a Sell or a terms-check row on: its forecast says it will likely go
 *  partly unused and nothing is on its way to the market already. */
function isSellProspect(c: { forecastQuality: string | null; strandedP50: string | null; hasLiveListing: boolean }): boolean {
  if (c.hasLiveListing || c.forecastQuality === null || c.forecastQuality === 'insufficient_history') return false
  // A positive decimal string — compared as text, never as a JavaScript number (rule 3).
  const p50 = c.strandedP50?.trim() ?? ''
  return /^\d+(?:\.\d+)?$/.test(p50) && /[1-9]/.test(p50)
}

/** Walk loop 2 (10 Oct 2026, Z8): a commitment whose sell terms are all entered, that nothing
 *  forbids selling and that has no offer yet is a Sell row too, with or without a forecast — the
 *  record offers "Put it on offer" on it, so Home must not say "Nothing needs you". A forecast
 *  that says the capacity will be used (or a live offer) keeps it off. Pure. */
export function isFreshSellable(c: { refusal: unknown; forecastQuality: string | null; strandedP50: string | null; hasLiveListing: boolean }): boolean {
  if (c.hasLiveListing || c.refusal !== null) return false
  return c.forecastQuality === null || c.forecastQuality === 'insufficient_history'
}

/** Home's Sell rows and terms-check rows (W2; R5, D8, J34). Each read opens its own tenant
 *  session: `sellableCommitments` and `sellerStanding` are the seller's (`asSeller`), and
 *  `termsCheckView` reads the organisation's own requests. */
async function sellSide(ctx: TenantContext, scope: InboxScope): Promise<SellSide> {
  const all = await sellableCommitments(ctx, clock().today() as IsoDate)
  const prospects = all.filter(isSellProspect).slice(0, CAP)
  const fresh = all.filter(isFreshSellable).slice(0, CAP)

  let sellCandidates: SellCandidate[] | null = null
  let termsSellable: string[] | null = null
  if (scope.may('listing.create')) {
    const standing = sellerRefusal(await sellerStanding(ctx))
    // Walk Z8 (10 Oct 2026): a commitment refused only for a missing sell term is a Sell row too
    // when this seat enters terms — the Sell screen asks the committed rate and the model lock
    // itself (`askOnSell`), the same rule the Sell picker offers it by.
    const writesTerms = scope.may('register.commitment.write')
    sellCandidates = standing === null
      ? [
          ...prospects
            .filter((c) => c.refusal === null || (writesTerms && c.askOnSell))
            .map((c) => ({ commitmentId: c.commitmentId, label: c.label, daysRemaining: c.daysRemaining })),
          ...fresh.map((c) => ({ commitmentId: c.commitmentId, label: c.label, daysRemaining: c.daysRemaining, fresh: true })),
        ].slice(0, CAP)
      : []
    // Walk loop 3: the same commitments, uncapped, as the ones whose `terms` row reads "Put it on
    // offer" — a basics-only commitment is sold from the Sell screen, which asks what is missing.
    termsSellable = standing === null && writesTerms ? all.filter((c) => !c.hasLiveListing && c.refusal !== null && c.askOnSell).map((c) => c.commitmentId) : []
  }

  // A terms check stands on an unverified commitment only; `termsCheckView` answers nothing
  // for any other. Since 9 Oct 2026 (plan 3a) the check unlocks a sale only where the automatic
  // check of the committed rate refused it — `committed_rate_out_of_range`, whose remedy is
  // "Ask us to check"; a commitment is no longer refused for being unverified.
  const unverified = all.filter((c) => c.refusal?.code === 'committed_rate_out_of_range')
  const views = unverified.length > 0 ? await termsCheckView(ctx.tenantId, unverified.map((c) => c.commitmentId)) : new Map()
  const prospect = new Set(prospects.map((c) => c.commitmentId))
  const termsChecks: TermsCheckRow[] = []
  for (const c of unverified) {
    const v = views.get(c.commitmentId)
    if (!v || v.colleagues.length > 0) continue
    if (v.state === 'open') termsChecks.push({ commitmentId: c.commitmentId, label: c.label, state: 'waiting', reason: null })
    else if (v.state === 'returned') termsChecks.push({ commitmentId: c.commitmentId, label: c.label, state: 'returned', reason: v.returnReason })
    // J34: Home asks only where a check unlocks a sale; every other commitment asks on its page.
    else if (v.state === 'none' && prospect.has(c.commitmentId)) termsChecks.push({ commitmentId: c.commitmentId, label: c.label, state: 'ask', reason: null })
  }
  return { sellCandidates, termsChecks, termsSellable }
}

/** The listing transitions this seller's own audit chain recorded, newest first. */
async function listingMovesOf(ctx: TenantContext): Promise<ListingMove[]> {
  const events = await auditEvents(ctx, 200)
  const out: ListingMove[] = []
  for (const e of events) {
    if (!e.action.startsWith('listing.transition.') || !e.resource?.startsWith('listing:')) continue
    out.push({ listingId: e.resource.slice('listing:'.length), state: e.action.slice('listing.transition.'.length), at: e.at })
  }
  return out
}

async function settle<T>(what: string, run: () => Promise<T>): Promise<{ value: T | null; failed: boolean }> {
  try {
    return { value: await run(), failed: false }
  } catch (error) {
    log.error('inbox.source_unreadable', { source: what, error })
    return { value: null, failed: true }
  }
}

export async function fetchInboxSources(ctx: TenantContext, scope: InboxScope): Promise<InboxSources> {
  const sells = scope.may('listing.create') || scope.may('listing.withdraw')
  // `only: 'market'` (W2 C0): the register's sources — commitments to verify, billing sources,
  // alerts — are not read at all.
  const register = scope.only !== 'market'
  // A seat that can act on none of the tenant-session sources opens no transaction for them.
  const tenantNeeded =
    (scope.market && (scope.may('quote.submit') || scope.may('listing.create') || scope.may('quote.accept'))) ||
    (register && (scope.may('register.commitment.verify') || scope.may('register.lease.review') || scope.may('register.commitment.write')))
  // Home's Sell and terms-check rows: a seller, or a person who keeps the commitments.
  const sellNeeded = register && scope.market && (scope.may('listing.create') || scope.may('register.commitment.write'))
  const [tenant, market, documents, ingest, alerts, moves, sell] = await Promise.all([
    tenantNeeded ? settle('tenant', () => tenantSide(ctx, scope)) : Promise.resolve({ value: null, failed: false }),
    scope.market ? settle('market', () => marketSide(ctx, scope)) : Promise.resolve({ value: null, failed: false }),
    scope.market && scope.may('signature.sign') ? settle('documents', () => inboxOf(ctx)) : Promise.resolve({ value: null, failed: false }),
    register && scope.may('register.source.connect') ? settle('ingest', () => ingestHealth(ctx)) : Promise.resolve({ value: null, failed: false }),
    register && scope.may('register.alert.prefs') ? settle('alerts', () => alertsView(ctx)) : Promise.resolve({ value: null, failed: false }),
    scope.market && sells ? settle('listing_moves', () => listingMovesOf(ctx)) : Promise.resolve({ value: null, failed: false }),
    sellNeeded ? settle('sell', () => sellSide(ctx, scope)) : Promise.resolve({ value: null, failed: false }),
  ])

  return {
    requestsToQuote: tenant.value?.requestsToQuote ?? null,
    drafts: tenant.value?.drafts ?? null,
    amberHolds: tenant.value?.amberHolds ?? null,
    unverified: tenant.value?.unverified ?? null,
    matches: market.value?.matches ?? null,
    eligibility: market.value?.eligibility ?? null,
    quotesAwaiting: market.value?.quotesAwaiting ?? null,
    documents: documents.value,
    ingest: ingest.value,
    // Every open alert (W2): Home groups them per commitment, and a group's "Got it" must reach
    // all of it — a cut here would leave a group short.
    alerts:
      alerts.value?.alerts
        .filter((a) => a.acknowledgedAt === null && a.suppressedReason === null)
        .map((a) => ({ alertId: a.id, alertType: a.alertType, commitmentId: a.commitmentId, commitmentLabel: a.commitmentLabel, severity: a.severity, firedAt: a.firedAt })) ?? null,
    listingMoves: moves.value,
    leaseReviews: tenant.value?.leaseReviews ?? null,
    sellCandidates: sell.value?.sellCandidates ?? null,
    termsChecks: sell.value?.termsChecks ?? null,
    termsSellable: sell.value?.termsSellable ?? null,
    termsPending: tenant.value?.termsPending ?? null,
    capacity: tenant.value?.capacity ?? null,
    partial: [tenant, market, documents, ingest, alerts, moves, sell].some((s) => s.failed),
  }
}

/* ── what needs me ───────────────────────────────────────────────────────────────────── */

/** The buyer's eligibility steps the inbox can name, and the verb that clears each. A step
 *  whose verb this seat does not hold is someone else's to clear, so it is not this seat's
 *  item (KYB tier: an owner or admin; the provider account: whoever connects sources). */
const ELIGIBILITY_VERB = {
  kyb_tier: 'settings.org.write',
  provider_account: 'register.source.connect',
  payment_method: 'payment_method.write',
  mirror_ack: 'acknowledgement.sign',
  nda: 'nda.accept',
} as const satisfies Record<string, Permission>

export type EligibilityGap = keyof typeof ELIGIBILITY_VERB

type Base = { key: string; permission: Permission; at: string | null }

export type InboxItem =
  /** `requiresAction` (Round 4 · Part 3, lane L3b): the bank wants the payer's own step — the row says "Confirm with
   *  your bank" and opens the transfer sheet, where the door to the processor's page is. */
  | (Base & { kind: 'funding'; sliceId: string; instrument: string; requiresAction: boolean })
  /** D4 (DECISIONS-SPEC; W2-L8): a Mode 1 match waiting for the buyer to confirm the price and
   *  units, by `dueAt`. Emitted from `MatchRow.confirmation`, which C0 leaves null — inert until
   *  W2-L8 reads `market.buyer_confirmation`. */
  | (Base & { kind: 'buyer_confirm'; sliceId: string; instrument: string; dueAt: string })
  | (Base & { kind: 'quotes'; rfqId: string; instrument: InstrumentKind; quotes: number })
  | (Base & { kind: 'document'; documentId: string | null; documentKind: string; title: string | null })
  | (Base & { kind: 'quote_request'; rfqId: string; instrument: InstrumentKind })
  | (Base & { kind: 'amber_hold'; listingId: string; instrument: InstrumentKind; distressSigned: boolean })
  | (Base & { kind: 'verify'; commitmentId: string; label: string })
  /** B1-S N-5 (plan F5; narrowed 9 Oct 2026): a commitment whose SELL terms are not all entered
   *  yet — `pending` of them (one or two), the flow opening on `first`, a sell term. The
   *  keeper's: `register.commitment.write`. */
  | (Base & { kind: 'terms'; commitmentId: string; label: string; pending: number; first: PendingTerm | null; sellable?: true })
  | (Base & { kind: 'draft'; listingId: string; instrument: InstrumentKind; label: string; step: WizardStep })
  | (Base & { kind: 'eligibility'; gap: EligibilityGap })
  | (Base & { kind: 'alert'; alertId: string; alertType: string; commitmentId: string | null; commitmentLabel: string | null })
  | (Base & { kind: 'stale_sources'; stale: number; blocked: number })
  /** Round 3 · Stage 6 (0915): a followed instrument was offered (`buy`) or asked for (`sell`)
   *  since the reader's last "Got it". The buyer's (`quote.accept`) or the seller's
   *  (`listing.create`), by side. */
  | (Base & { kind: 'capacity'; wantId: string; instrument: InstrumentKind; side: 'buy' | 'sell' })

export type InboxKind = InboxItem['kind']

/** The order the list reads in: money and deadlines first, housekeeping last. */
export const INBOX_ORDER: readonly InboxKind[] = [
  'funding', 'buyer_confirm', 'quotes', 'document', 'quote_request', 'amber_hold', 'verify', 'terms', 'draft', 'capacity', 'eligibility', 'alert', 'stale_sources',
]

/** Pure. The items this seat must act on, each carrying the verb acting on it needs. The
 *  permission filter is the LAST step and applies to every item without exception, so a new
 *  kind cannot forget it. */
export function composeInbox(sources: InboxSources, may: (p: Permission) => boolean): InboxItem[] {
  const out: InboxItem[] = []
  const buyerSeat = may('rfq.create') || may('quote.accept')

  for (const m of sources.matches ?? []) {
    if (m.side === 'buyer' && m.fundingPending && m.exitedAt === null) {
      out.push({ kind: 'funding', key: `funding:${m.id}`, permission: 'quote.accept', at: m.matchedAt, sliceId: m.id, instrument: m.instrument, requiresAction: m.requiresAction === true })
    }
  }

  // D4: a match whose buyer asked to confirm first waits on a person who can BUY (quote.accept).
  for (const m of sources.matches ?? []) {
    const c = m.confirmation
    if (m.side === 'buyer' && m.state === 'matched' && c !== null && c.state === 'pending' && m.exitedAt === null) {
      out.push({ kind: 'buyer_confirm', key: `buyer_confirm:${m.id}`, permission: 'quote.accept', at: c.dueAt, sliceId: m.id, instrument: m.instrument, dueAt: c.dueAt })
    }
  }

  for (const q of sources.quotesAwaiting ?? []) {
    out.push({ kind: 'quotes', key: `quotes:${q.rfqId}`, permission: 'quote.accept', at: q.deadlineAt, rfqId: q.rfqId, instrument: q.instrument, quotes: q.quotes })
  }

  for (const d of sources.documents ?? []) {
    // The same test the blotter's Documents count applies (blotterCounts): this person is a
    // party to the envelope, has not signed it, and nobody declined it.
    if (d.myRole === null || d.iHaveSigned || d.envelopeState === 'declined') continue
    const id = d.documentId ?? d.envelopeId ?? d.sha256 ?? d.rawKind
    out.push({ kind: 'document', key: `document:${id}`, permission: 'signature.sign', at: d.uploadedAt || null, documentId: d.documentId, documentKind: d.kind === 'other' ? d.rawKind : d.kind, title: d.title })
  }

  for (const r of sources.requestsToQuote ?? []) {
    out.push({ kind: 'quote_request', key: `quote_request:${r.rfqId}`, permission: 'quote.submit', at: r.deadlineAt, rfqId: r.rfqId, instrument: r.instrument })
  }

  const held = new Set((sources.amberHolds ?? []).map((h) => h.listingId))
  for (const h of sources.amberHolds ?? []) {
    out.push({ kind: 'amber_hold', key: `amber_hold:${h.listingId}`, permission: 'listing.create', at: h.dueAt, listingId: h.listingId, instrument: h.instrument, distressSigned: h.distressSigned })
  }

  for (const c of sources.unverified ?? []) {
    out.push({ kind: 'verify', key: `verify:${c.commitmentId}`, permission: 'register.commitment.verify', at: c.updatedAt || null, commitmentId: c.commitmentId, label: c.label })
  }

  // B1-S N-5 (A3 §4.8): one row per commitment with a term not entered yet, at most CAP —
  // narrowed 9 Oct 2026 (plan 3a) to the terms a sale reads (`SELL_TERMS`). Only those block
  // anything; the other terms are optional details, entered from the commitment's own page.
  const sellable = new Set(sources.termsSellable ?? [])
  for (const t of (sources.termsPending ?? []).filter((x) => sellTermsPending(x.pending).length > 0).slice(0, CAP)) {
    const sell = sellTermsPending(t.pending)
    out.push({
      kind: 'terms', key: `terms:${t.commitmentId}`, permission: 'register.commitment.write', at: t.updatedAt || null,
      commitmentId: t.commitmentId, label: t.label, pending: sell.length, first: sell[0] ?? null,
      ...(sellable.has(t.commitmentId) ? { sellable: true as const } : {}),
    })
  }

  for (const d of sources.drafts ?? []) {
    // An amber-held draft is ONE thing waiting, said once — as the hold, which is the reason.
    if (held.has(d.listingId)) continue
    out.push({ kind: 'draft', key: `draft:${d.listingId}`, permission: 'listing.create', at: d.intakeAt || null, listingId: d.listingId, instrument: d.instrument, label: d.label, step: d.step })
  }

  const e = sources.eligibility
  if (e && buyerSeat) {
    const gaps: EligibilityGap[] = []
    if (!e.kybTierOk) gaps.push('kyb_tier')
    if (!e.hasProviderAccount) gaps.push('provider_account')
    if (!e.paymentMethodVerified) gaps.push('payment_method')
    if (!e.mirrorAckSigned) gaps.push('mirror_ack')
    if (!e.ndaAccepted) gaps.push('nda')
    for (const gap of gaps) out.push({ kind: 'eligibility', key: `eligibility:${gap}`, permission: ELIGIBILITY_VERB[gap], at: null, gap })
  }

  for (const a of sources.alerts ?? []) {
    out.push({
      kind: 'alert', key: `alert:${a.alertId}`, permission: 'register.alert.prefs', at: a.firedAt || null,
      alertId: a.alertId, alertType: a.alertType, commitmentId: a.commitmentId, commitmentLabel: a.commitmentLabel,
    })
  }

  for (const c of sources.capacity ?? []) {
    out.push({
      kind: 'capacity', key: `capacity:${c.wantId}`, permission: c.side === 'buy' ? 'quote.accept' : 'listing.create', at: c.notifiedAt || null,
      wantId: c.wantId, instrument: c.instrument, side: c.side,
    })
  }

  const ingest = sources.ingest
  if (ingest && (ingest.stale > 0 || ingest.blockedMonths > 0)) {
    out.push({ kind: 'stale_sources', key: 'stale_sources', permission: 'register.source.connect', at: ingest.lastSuccessAt, stale: ingest.stale, blocked: ingest.blockedMonths })
  }

  // One row per key (a source cannot list the same thing twice), then the seat's verbs.
  const seen = new Set<string>()
  const unique = out.filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)))
  return unique
    .filter((i) => may(i.permission))
    .sort((a, b) => INBOX_ORDER.indexOf(a.kind) - INBOX_ORDER.indexOf(b.kind) || compareAt(a.at, b.at))
}

/** Oldest first inside a kind — what has waited longest is read first; undated rows last. */
function compareAt(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a < b ? -1 : 1
}

/* ── what changed ────────────────────────────────────────────────────────────────────── */

export type ChangeItem = {
  key: string
  /** `slice` — a transfer this organisation is party to; `listing` — the seller's own offer. */
  entity: 'slice' | 'listing'
  id: string
  instrument: string | null
  /** The state it moved to — an enum code, glossed by the page (rule 10). */
  state: string
  at: string
  /** How many moves since the cursor collapsed into this one row (≥ 1). */
  moves: number
}

const SLICE_STAMPS = ['matchedAt', 'consentedAt', 'executedAt', 'settledAt', 'printedAt', 'exitedAt'] as const

/** Pure. One row per transfer that moved after `since` (null → since the first visit),
 *  newest first. A slice's moves are its stamps — the five rungs plus the exit, because an exit
 *  is the change a party most needs to hear about. A seller's listing moves come from its own
 *  audit chain and collapse on the listing, so a listing that went attested → listed since the
 *  last visit is one row that says "2 updates". */
export function composeChanges(sources: Pick<InboxSources, 'matches' | 'listingMoves'>, since: string | null, limit = 12): ChangeItem[] {
  const after = (at: string | null): at is string => !!at && (since === null || at > since)
  const out: ChangeItem[] = []

  for (const m of sources.matches ?? []) {
    const moved = SLICE_STAMPS.map((k) => m[k]).filter(after)
    if (moved.length === 0) continue
    const latest = moved.reduce((a, b) => (a > b ? a : b))
    out.push({ key: `slice:${m.id}`, entity: 'slice', id: m.id, instrument: m.instrument, state: m.state, at: latest, moves: moved.length })
  }

  const byListing = new Map<string, ChangeItem>()
  for (const e of sources.listingMoves ?? []) {
    if (!after(e.at)) continue
    const prev = byListing.get(e.listingId)
    if (!prev) {
      byListing.set(e.listingId, { key: `listing:${e.listingId}`, entity: 'listing', id: e.listingId, instrument: null, state: e.state, at: e.at, moves: 1 })
    } else {
      prev.moves += 1
      if (e.at > prev.at) Object.assign(prev, { state: e.state, at: e.at })
    }
  }
  out.push(...byListing.values())

  return out.sort((a, b) => (a.at === b.at ? 0 : a.at > b.at ? -1 : 1)).slice(0, limit)
}

/** The contract's one-call form: read what "what changed" needs and compose it. */
export async function changesSince(ctx: TenantContext, since: string | null, scope: InboxScope): Promise<ChangeItem[]> {
  if (!scope.market) return []
  const sells = scope.may('listing.create') || scope.may('listing.withdraw')
  const [matches, listingMoves] = await Promise.all([
    asMarketReader((tx) => listMyMatches(tx, ctx.tenantId)),
    sells ? listingMovesOf(ctx) : Promise.resolve(null),
  ])
  return composeChanges({ matches, listingMoves }, since)
}
