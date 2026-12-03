/* WHAT THE SELL SCREEN READS (W2 R1, R19; BUILD-SPEC §3.4; one screen since Round 3 · Stage 4).

   `sellPreview` is the one read behind /market/transfers/new: the commitment (or the draft) and
   its instrument rule, the commitment's checklist rows, the cap the provider confirms, the
   corridor and the fee the seller would pay per unit, the draft's own rows (declaration, hold,
   probe receipts) and an unfinished draft to resume. The organisation's standing rows come from
   `sellerStanding()` (C0), so the Market header, Home and this page agree (R5).

   NOTHING IS WRITTEN ON A GET. Two reads here reach beyond the seller's own tables, and both are
   read-only: the attestation adapter's `poll` (a SELECT on the mock's record — the cap the page
   shows is what the provider says now; the BROKER records a poll only inside an action), and
   `corridorFactsOf` (reference tables). The corridor is a preview until `sellAction`
   computes it; once computed, the stored basis is what the page shows (the record, not a guess
   at it). A third, `cheapestOfferNow`, is its own export the page calls beside the preview: the
   Market's posted book as THIS reader sees it, for the one line "Cheapest offer now".

   Since 9 Oct 2026 (plan 3a/3b) the checklist asks an unverified commitment's committed rate
   against the list rate (`rateSanityListRate`, the same input `sellAction` passes), and the
   preview says three more things: whether the commitment has a provider account linked (the
   declaration's channel is then `direct_provider` and not asked), whether the offer has been
   signed (a desk-held offer is signed and still at `intake`), and whether compliance is still
   reviewing its declaration (0402's `provenance_review_pending`).

   `namesWhoCan` answers "who can do this" for a checklist row the viewer cannot fix: the names
   of the organisation's active people whose seat carries the verb — names only (answer 5).
   Staff-shaped with the tenant filter first, like `authorityHoldersOf` (a customer session
   cannot read its colleagues' user rows); a caller passes its own session's tenant id. */
import { adapters } from '@/adapters'
import { dec, type Decimal } from '@/domain/decimal'
import type { EconomicStructure } from '@/domain/enums'
import type { IsoDate } from '@/domain/lifecycle'
import {
  commitmentChecks,
  corridorBasisOf,
  corridorFor,
  listingCap,
  sellStructureOf,
  settlementFor,
  type CheckState,
  type CorridorBasis,
  type CorridorView,
  type DraftFacts,
} from '@/lib/actions/market-seller/rules'
import { PERMS, type Permission, type Role } from '@/lib/auth/roles'
import { listBrowse } from '@/lib/queries/market-buyer/browse'
import { asMarketReader } from '@/lib/queries/market-buyer/sql'
import { asStaff, raw as authRaw, readBootstrap, rows as authRows } from '@/lib/queries/auth/sql'
import { corridorFactsOf, toSettlement } from './corridor'
import { fixed } from './fixed'
import {
  capInputs,
  commitmentById,
  declarationOf,
  draftFacts,
  finalityAcknowledgement,
  listingDetail,
  newestIntakeDraft,
  probeReceiptsOf,
  screenHoldOf,
  sellerRow,
  type CommitmentRow,
  type DeclarationRow,
  type ListingDetail,
  type ScreenHoldRow,
  type SellerRow,
} from './listings'
import { consentAuthorityKnown, feeRatesFor, instrumentRuleById, instrumentRuleFor, listRateFor, rateSanityListRate, usdTryRate, type InstrumentRuleRow } from './reference'
import { raw, rows, toIso } from './sql'
import type { Tx } from './sql'

export type SellCorridor =
  | { kind: 'open' | 'empty'; view: CorridorView; basis: CorridorBasis; stored: boolean }
  | { kind: 'reference_missing' }

export type SellPreview = {
  seller: SellerRow | null
  finalitySignedAt: string | null
  commitment: CommitmentRow | null
  rule: InstrumentRuleRow | null
  authority: { known: boolean; name: string | null }
  /** The commitment's rows, then `ownership` and `corridor` when they can be asked. */
  checks: CheckState[]
  /** Units the provider confirms can still be offered (attested − listed − delivered), 6 dp. */
  cap: string | null
  /** When the provider answered the read-only poll behind `cap`. */
  capAt: string | null
  /** How it is paid: the verified commitment's (SEC-024), or the draft's frozen copy. */
  structure: EconomicStructure | null
  draft: ListingDetail | null
  facts: DraftFacts | null
  declaration: DeclarationRow | null
  hold: ScreenHoldRow | null
  receipts: number
  corridor: SellCorridor | null
  /** The seller's fee per unit in the settlement currency (10 dp) and its provenance tag. */
  feePerUnit: string | null
  feeProvenance: string | null
  /** The price the check screened, once screened: the ask in posted mode, else the lowest price
   *  the seller accepts (`seller_floor_price`, SEC2-004). */
  checkedPrice: string | null
  /** An unfinished offer on this commitment, when the page was opened on the commitment. */
  resume: { listingId: string; startedAt: string } | null
  /** A provider account is linked to the commitment: the declaration's channel is
   *  `direct_provider` and the screen does not ask it. */
  providerLinked: boolean
  /** When the seller schedule was signed (a desk-held offer is signed and still at `intake`). */
  offerSignedAt: string | null
  /** The declaration is with compliance and not cleared (0402's `provenance_review_pending`). */
  sourceReviewOpen: boolean
  /** The commitment has no committed rate, so Sell asks for the rate itself (`sellAction` saves
   *  it first through the term flow). */
  rateEntry: boolean
  /** The commitment has not said whether it is model-locked — the other sell term — so Sell asks
   *  that too (saved first the same way). */
  modelEntry: boolean
  /** The commitment has no committed rate yet, so the provider's record cannot count its units
   *  (`fallbackRemaining` → no remaining): the cap waits for the rate Sell asks, instead of
   *  reading as "nothing left" (walk loop 2, Z5). `cap` is null and no ownership row is drawn;
   *  `sellAction` saves the rate first and `createDraft` polls again with it. */
  capAwaitsRate: boolean
  /** Where "How it is paid" comes from: the commitment's entered term, or — while that term is
   *  "Not entered yet" — its kind (`sellStructureOf`), which the screen says out loud. */
  structureFrom: 'entered' | 'kind'
  /** What a buyer pays per unit on top of the seller's price, and what it is compared with, in
   *  the settlement currency (10 dp), from the corridor's own facts (the transfer walk, Z9): the
   *  provider bill the buyer takes over (the committed rate on a take-or-pay commitment, 0 on a
   *  prepaid one), the buyer fee, the list rate, and the ceiling — above it the buyer's total is
   *  over the list rate and `sellAction` refuses `price_outside_corridor`. Null with no corridor. */
  buyer: { billing: string; fee: string; listRate: string; ceiling: string } | null
  /** The same buyer side BEFORE the committed rate is known (`rateEntry`: no corridor yet, so
   *  `buyer` is null), as the parts the form needs to compute it while the seller types the rate:
   *  how it is paid, the list rate in the settlement currency, the buyer fee as a fraction of the
   *  rate, and what one unit of the rate's currency is in the settlement currency (`factor`).
   *  The press stays the authority (`offerCorridor`); this is the screen telling the truth
   *  early (walk loop 2 re-walk: the $120 detour). Null when any input is missing. */
  byRate: { structure: EconomicStructure; listRate: string; buyerRate: string; factor: string } | null
}

type Opts = { commitmentId?: string | null; listingId?: string | null; book?: 'try_domestic' | 'usd_cross_border' | null; today: IsoDate }

export async function sellPreview(tx: Tx, o: Opts): Promise<SellPreview> {
  const seller = await sellerRow(tx)
  const finality = await finalityAcknowledgement(tx)
  const out: SellPreview = {
    seller,
    finalitySignedAt: finality?.signedAt ?? null,
    commitment: null,
    rule: null,
    authority: { known: false, name: null },
    checks: [],
    cap: null,
    capAt: null,
    structure: null,
    draft: null,
    facts: null,
    declaration: null,
    hold: null,
    receipts: 0,
    corridor: null,
    feePerUnit: null,
    feeProvenance: null,
    checkedPrice: null,
    resume: null,
    providerLinked: false,
    offerSignedAt: null,
    sourceReviewOpen: false,
    rateEntry: false,
    modelEntry: false,
    capAwaitsRate: false,
    structureFrom: 'entered',
    buyer: null,
    byRate: null,
  }

  if (o.listingId) {
    const draft = await listingDetail(tx, o.listingId)
    if (!draft) return out
    out.draft = draft
    out.facts = await draftFacts(tx, draft.id)
    out.commitment = await commitmentById(tx, draft.commitmentId)
    out.rule = await instrumentRuleById(tx, draft.instrumentRuleId)
    out.declaration = await declarationOf(tx, draft.id)
    out.hold = await screenHoldOf(tx, draft.id)
    out.receipts = (await probeReceiptsOf(tx, draft.id)).length
    out.structure = draft.economicStructure
    // SEC2-004: screen 3 prints the floor the seller signs, from the column that binds a match.
    out.checkedPrice = draft.priceMode === 'posted' ? draft.ask : (draft.sellerFloorPrice ?? priceScreened(draft.screenBasis))
    out.offerSignedAt = await offerSignedAt(tx, draft.id)
    out.sourceReviewOpen = await sourceReviewOpen(tx, draft.id)
    const stored = corridorBasisOf(draft.corridorReferenceBasis)
    if (stored) {
      const view = corridorFor(stored.facts)
      out.corridor = { kind: view.status === 'empty' ? 'empty' : 'open', view, basis: stored, stored: true }
    } else if (draft.state === 'intake' && out.commitment && out.rule) {
      out.corridor = await previewCorridor(tx, draft, out.commitment, out.rule)
    }
  } else if (o.commitmentId) {
    out.commitment = await commitmentById(tx, o.commitmentId)
    if (!out.commitment) return out
    out.rule = out.commitment.instrument ? await instrumentRuleFor(tx, out.commitment.instrument) : null
    out.structure = sellStructureOf(out.commitment)
    const resume = await newestIntakeDraft(tx, out.commitment.id)
    out.resume = resume ? { listingId: resume.id, startedAt: resume.intakeAt } : null
  }

  const c = out.commitment
  if (!c) return out
  out.structureFrom = c.economicStructure === null ? 'kind' : 'entered'
  const rule = out.rule
  out.authority = rule ? await consentAuthorityKnown(tx, c.provider, rule.instrument) : { known: false, name: null }
  out.providerLinked = await providerLinked(tx, c.id)
  const listRate = rule && c.committedRate !== null ? await rateSanityListRate(tx, rule.instrument, rule.region, c.committedRateCurrency ?? c.currency) : null
  out.checks = commitmentChecks({ ...c, listRate }, rule, o.today, out.authority.known)
  out.rateEntry = !out.draft && c.committedRate === null && rule !== null
  out.modelEntry = !out.draft && rule !== null && c.termsPending.includes('model_locked')

  // The cap the provider confirms NOW (a read-only poll; nothing is recorded on a GET).
  const a = await adapters()
  const snap = await a.attestation.poll(c.id, null)
  const listedAndDelivered = await capInputs(tx, c.id, out.draft?.id ?? null)
  const attested = snap.remaining ? fixed(snap.remaining, 6) : '0'
  const cap = listingCap(attested, listedAndDelivered.alreadyListed, listedAndDelivered.delivered)
  const confirmed = snap.status === 'active' && !snap.hardFail
  // Walk loop 2, Z5: a commitment saved with the basics only is active at the provider, but with
  // no committed rate its record cannot count the units (no remaining, so the cap reads 0). That
  // is not "nothing left": the form asks the rate (`rateEntry`), `sellAction` saves it FIRST and
  // `createDraft` polls again with it. A real nothing-left — a remaining of 0 — still refuses.
  out.capAwaitsRate = out.rateEntry && confirmed && snap.remaining === undefined
  out.cap = confirmed && !out.capAwaitsRate ? fixed(cap, 6) : null
  out.capAt = snap.polledAt ?? null

  if (!out.draft) {
    // Screen 1 asks the provider and the corridor BEFORE the declaration is signed, so a seller
    // never signs a legal act for an offer the next screen would end.
    if (!out.capAwaitsRate) {
      out.checks.push(confirmed && cap.gt(0) ? { row: 'ownership', met: true } : { row: 'ownership', met: false, detail: confirmed ? 'none' : undefined })
    }
    if (rule && c.committedRate !== null && out.seller) {
      const preview = await offerCorridor(tx, c, rule, out.seller.jurisdiction, (o.book ?? 'try_domestic') === 'try_domestic')
      out.corridor = preview
      out.checks.push(preview.kind === 'open' ? { row: 'corridor', met: true } : { row: 'corridor', met: false, detail: preview.kind === 'reference_missing' ? 'noReference' : undefined })
    }
  }

  if (!out.draft && out.rateEntry && rule && out.seller) {
    out.byRate = await buyerSideByRate(tx, c, rule, out.seller.jurisdiction, (o.book ?? 'try_domestic') === 'try_domestic')
  }

  if (out.corridor && out.corridor.kind !== 'reference_missing') {
    const v = out.corridor.view
    out.feePerUnit = fixed(v.sellerFeePerUnit, 10)
    out.feeProvenance = out.corridor.basis.fee_provenance
    out.buyer = { billing: fixed(v.providerBillingPerUnit, 10), fee: fixed(v.buyerFeePerUnit, 10), listRate: fixed(out.corridor.basis.facts.listRate, 10), ceiling: fixed(v.ceiling, 10) }
  }
  return out
}

/** The rate-independent parts of the buyer's side, for a commitment with no committed rate yet:
 *  the ceiling is `list − provider billing − buyer fee`, where billing is the typed rate (0 when
 *  prepaid) and the fee is the schedule's buyer fraction of it — `corridor()`'s own arithmetic,
 *  finished in the form as the rate is typed. Null when a reference row or the conversion is
 *  missing (then the screen says nothing early and the press answers, as before). */
async function buyerSideByRate(tx: Tx, c: CommitmentRow, rule: InstrumentRuleRow, sellerJurisdiction: string, domestic: boolean): Promise<SellPreview['byRate']> {
  const S = settlementFor(sellerJurisdiction, domestic).settlementCurrency
  const list = await listRateFor(tx, rule.instrument, rule.region)
  const fees = await feeRatesFor(tx, rule.priceMode, rule.buyerGuarantee)
  if (!list || !fees) return null
  const rateCurrency = c.committedRateCurrency ?? c.currency
  const fx = list.currency !== S || rateCurrency !== S ? await usdTryRate(tx) : null
  const listS = toSettlement(list.rate, list.currency, S, fx)
  const factor = toSettlement('1', rateCurrency, S, fx)
  if (!listS || !factor) return null
  return { structure: sellStructureOf(c), listRate: fixed(listS, 10), buyerRate: fees.buyerRate, factor: fixed(factor, 10) }
}

/** The corridor a NEW offer on this commitment would get, before any draft exists: the
 *  commitment's committed rate and structure (`sellStructureOf`, SEC-024), in the settlement
 *  currency the seller's book gives (`settlementFor`). One body for the Sell screen's preview and
 *  `sellAction`'s ceiling check before the draft (lib/actions/market-seller/wizard.ts), so the
 *  number the seller reads is the number the press is held to. `reference_missing` also when the
 *  commitment has no committed rate yet. */
export async function offerCorridor(tx: Tx, c: CommitmentRow, rule: InstrumentRuleRow, sellerJurisdiction: string, domestic: boolean): Promise<SellCorridor> {
  if (c.committedRate === null) return { kind: 'reference_missing' }
  const s = settlementFor(sellerJurisdiction, domestic)
  return previewCorridor(
    tx,
    {
      settlementCurrency: s.settlementCurrency,
      instrument: rule.instrument,
      priceMode: rule.priceMode,
      committedRate: c.committedRate,
      committedRateCurrency: c.committedRateCurrency ?? c.currency,
      economicStructure: sellStructureOf(c),
    },
    c,
    rule,
  )
}

async function previewCorridor(tx: Tx, l: Parameters<typeof corridorFactsOf>[1], c: CommitmentRow, rule: InstrumentRuleRow): Promise<SellCorridor> {
  const built = await corridorFactsOf(tx, l, c, rule)
  if ('refusal' in built) return { kind: 'reference_missing' }
  const view = corridorFor(built.facts)
  return { kind: view.status === 'empty' ? 'empty' : 'open', view, basis: built.basis, stored: false }
}

/** What a buyer pays per unit for the cheapest offer on the Market NOW on this instrument, in
 *  this settlement currency (10 dp), or null when there is none (walk loop 2, S4: Zeynep's $0
 *  offer cost a buyer $150 beside a $95 one, and her screen never said so). The Market's own
 *  read — `listBrowse`, the posted book, redacted for THIS reader exactly as the Market redacts
 *  it (a billing row's all-in is null without the confidentiality agreement, so it is not
 *  counted) — filtered by instrument as the Market's offers table filters it, without the
 *  reader's own offers (a seller does not compete with herself) and across every book (it asks what
 *  buyers in general can take). Read-only, its
 *  own market-wide session, as the Market workspace reads the book (`asMarketReader`). */
export async function cheapestOfferNow(reader: { tenantId: string }, o: { instrument: string; settlementCurrency: string }, observedAt: string): Promise<string | null> {
  // Any book: it asks what buyers in general can take, not what this seller could buy.
  const { book, own } = await asMarketReader(async (tx) => ({
    book: await listBrowse(tx, observedAt, { tenantId: reader.tenantId, anyBook: true }),
    own: new Set((await rows<{ id: string }>(tx, raw`select l.id::text from market.listing l where l.tenant_id = ${reader.tenantId}::uuid and l.state = 'listed'`)).map((r) => r.id)),
  }))
  let best: Decimal | null = null
  for (const r of book) {
    // The seller's own offers are not what she competes with (re-walk: she "competed" with her $0).
    if (own.has(r.id)) continue
    if (r.instrument !== o.instrument || r.settlementCurrency.trim() !== o.settlementCurrency || r.effectiveAllInPerUnit === null) continue
    const v = dec(r.effectiveAllInPerUnit)
    if (best === null || v.lt(best)) best = v
  }
  return best === null ? null : fixed(best, 10)
}

/** Is a provider account linked to the commitment? */
async function providerLinked(tx: Tx, commitmentId: string): Promise<boolean> {
  const found = await rows<{ linked: boolean }>(tx, raw`select provider_account_id is not null as linked from register.commitment where id = ${commitmentId}::uuid`)
  return found[0]?.linked === true
}

/** When the seller schedule of this listing was stored (`listing/<id>/seller-schedule/<sha>`,
 *  the content-addressed key `storeDocument` writes), or null. */
async function offerSignedAt(tx: Tx, listingId: string): Promise<string | null> {
  const found = await rows<{ at: Date | string }>(
    tx,
    raw`select d.uploaded_at as at from core.document d
         where d.tenant_id = core.current_tenant() and d.kind = 'seller_slice_schedule'
           and d.storage_key like ${`listing/${listingId}/seller-schedule/%`}
         order by d.uploaded_at desc limit 1`,
  )
  return toIso(found[0]?.at ?? null)
}

/** 0402's hold: the declaration routes to review, or carries a decision, and is not cleared. */
async function sourceReviewOpen(tx: Tx, listingId: string): Promise<boolean> {
  const found = await rows<{ open: boolean }>(
    tx,
    raw`select exists (select 1 from compliance.provenance_declaration d
         where d.listing_id = ${listingId}::uuid and (d.manual_review or d.decision is not null)
           and d.decision is distinct from 'cleared') as open`,
  )
  return found[0]?.open === true
}

/** The price the screen read, from the stored screen basis (desk and RFQ modes keep no ask). */
function priceScreened(basis: Record<string, unknown> | null): string | null {
  const v = basis?.screenedPrice
  return typeof v === 'string' ? v : null
}

/** The names of the organisation's active people whose seat carries `permission` — who can
 *  fix a checklist row the viewer cannot. Names only; the tenant is the first predicate. */
export async function namesWhoCan(tenantId: string, permission: Permission): Promise<string[]> {
  const found = await readBootstrap('auth.member names by verb', () =>
    asStaff(null, (tx) =>
      authRows<{ name: string; role: Role }>(
        tx,
        authRaw`select u.name, m.role
              from auth.member m
              join auth."user" u on u.id = m.user_id
             where m.organization_id = ${tenantId}::uuid
               and u.status = 'active'
             order by u.name nulls last, m.created_at`,
      ),
    ),
  )
  return (found ?? []).filter((r) => (PERMS[r.role] as readonly string[] | undefined)?.includes(permission)).map((r) => r.name)
}
