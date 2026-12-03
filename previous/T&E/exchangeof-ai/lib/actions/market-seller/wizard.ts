'use server'
/* Sell in one screen (Round 3 · Stage 4, plan 3b; founder, 9 Oct 2026: "every paperwork step
   goes", "mostly full-autonomous") — the Server Actions behind /market/transfers/new.

   20 §2: "Nothing on a listing is free text; if the seller wants terms the record cannot
   express, the slice cannot be listed." Every step writes a column or a row of the record and
   nothing else, and every step re-validates the steps before it (a URL can be typed). The one
   free-text field is the declaration's NOTE (0913), which is compliance's to read, never the
   listing's.

   THE ACTS AND THEIR ORDER DID NOT CHANGE. The eight steps are still the server's, each with the
   body and the audit row it always had. What changed is that the seller meets ONE screen and ONE
   button, "Put it on offer", and `sellAction` runs the steps behind it in order, stopping at the
   first refusal — a SEQUENCE of the existing steps, never one transaction:

     the committed rate   only when the commitment has none yet: saved first, through the term
                          flow's own `saveTermIn` (audit `register.commitment.save`)
     2 · slice            the draft (`listing.create`), under the commitment's lock
     3 · declaration      "Anything unusual about where this capacity came from?" — "No" fills
                          the seven answers from the commitment and the provider's answer; "Yes"
                          names the unusual ones and/or a note. Signed (`listing.provenance.declare`)
     4b · 4 · 5 · 6 · 7   the probe receipt, the ownership poll, the corridor, the price screen
                          and the consent precheck (each its own transaction and audit row)
     the low-price statement  only on amber, and only on the press AFTER the screen showed it
                          (`lowPrice`), the precheck after it
     8 · the offer        the seller schedule, signed, then `advanceListing`

   Every sub-step writes its own audit row with `{ via: 'listing.sell' }`; the action writes
   `listing.sell`. The declaration stays FIRST (the plan's C1 fallback, R1): a draft the price
   screen ends (red) still has its signed declaration on file, kept eight years (08 §2.3). The
   platform role still writes what the seller may not (the poll 0031, the corridor and the screen
   0023), and the adapters are called outside any transaction. The one tick signs both documents
   through the mock e-sign, each its own envelope, as before.

   WHAT HAPPENS IN THE BACKGROUND, in place on the same screen:
     · an empty corridor or a red price: the refusal's sentence, and nothing is offered;
     · a price above the corridor's ceiling (the buyer would pay more than the list rate, and the
       match refuses it): `price_outside_corridor` at the price field, before the draft is
       written or, on a draft, before the screen — nothing is written, and the price can be fixed;
     · amber: the one-sentence low-price statement appears inline and the next press signs it;
       the offer then waits for compliance's four-business-hour review (unchanged);
     · a weak instrument with no probe receipt (`attestationVerdict` → `needs_probe_receipt`):
       HELD FOR THE DESK instead of refused — every check still runs, the offer is signed, and it
       parks at `intake`, where Desk › Today's `desk.listing.attest` row picks it up. Nothing here
       moves it on; the desk's attest does (`StepCtx.deskHold`);
     · a declaration compliance must review: the offer is made and waits (0402's
       `provenance_review_pending` hold on `listed`);
     · otherwise: on offer, and the transfer sheet opens.

   THE OLD THREE-SCREEN ACTIONS (`declareProvenanceAction`, `checkPriceAction`,
   `signDistressAttestationAction`, `signAndSubmitAction`) are gone: `sellAction` is the one
   action a form posts, and the step bodies below are reached only through it.

   SECURITY-R1: how the capacity is paid for, the committed rate and its currency are the
   commitment's, frozen on the listing at intake (SEC-024); every price screen is an attempt
   recorded append-only in `compliance.screen_attempt`, the red ladder counts attempts, and a
   draft's band is written ONCE (SEC-025) — a price that has been screened is not re-screened to
   shop for a better band. `market.listing.commitment_check` ('verified' | 'auto', 0402) is the
   DATABASE's, derived at insert from the commitment; nothing here writes it.

   SECURITY-R2:
     · SEC2-008 the ladder is one database trigger on the attempt log (0910), for the listing,
       ask and quote surfaces together, serialised per seller; nothing here counts, and the
       seller is never told its count;
     · SEC2-004 the "lowest price you accept" of a desk or RFQ offer is written with the band,
       once (`seller_floor_price`), signed in the seller schedule, and binds a Mode 1 match
       (createMatch and 0607's trigger refuse `below_seller_floor`);
     · SEC2-037 the screen's comparator is `screenComparatorOf`, the ask update's too;
     · SEC2-038 a draft is started under the commitment's lock (the key createMatch takes), and
       the seller can discard one (`discardDraftAction`, intake → withdrawn), which frees its
       units.

   A refusal that must leave evidence behind is RETURNED after its transaction commits (see
   `guard.ts`); only refusals that write nothing are thrown. */
import { revalidatePath } from 'next/cache'

import { adapters } from '@/adapters'
import { secretPrefix } from '@/adapters/shared/providers'
import { dec, type Decimal } from '@/domain/decimal'
import { diffDays } from '@/domain/lifecycle'
import { can } from '@/lib/auth/access'
import { bindingTextKey, requirePersonalTextsSignable } from '@/lib/auth/personal-texts'
import { consentWordsOf, signingActOf, type ConsentCatalogue, type ConsentWords } from '@/lib/auth/signing-act'
import { lockForTermIn, saveTermIn, termValueFrom } from '@/lib/actions/register/commitment-core'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { tellFollowersAfter } from '@/lib/market/wants'
import { routes, withQuery } from '@/lib/routes'
import { transition } from '@/lib/actions/lifecycle/transition'
import type { TransitionCtx } from '@/lib/actions/lifecycle/types'
import { readingOf, recordAttestationPoll } from '@/lib/actions/transfers/attestation'
import { corridorFactsOf, screenComparatorOf } from '@/lib/queries/market-seller/corridor'
import {
  capInputs,
  commitmentById,
  declarationOf,
  draftFacts,
  freshOkPoll,
  latestPoll,
  listingDetail,
  probeReceiptsOf,
  screenHoldOf,
  sellerRow,
  type ListingDetail,
} from '@/lib/queries/market-seller/listings'
import { canonicalBytes, signerFor, storeDocument } from '@/lib/queries/market-seller/documents'
import { consentAuthorityKnown, instrumentRuleById, instrumentRuleFor, rateSanityListRate } from '@/lib/queries/market-seller/reference'
import { offerCorridor } from '@/lib/queries/market-seller/sell'
import { sellerStanding } from '@/lib/queries/market-seller/standing'
import { asSeller, raw, rows, type Tx } from '@/lib/queries/market-seller/sql'
import { asStaff } from '@/lib/queries/auth/sql'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { advanceListing, rejectListing } from './advance'
import { MarketRefused, marketGuarded, type MarketHandler } from './guard'
import { isMarketSellerRefusalCode } from './refusals'
import {
  AMBER_REVIEW_BUSINESS_HOURS,
  addBusinessHours,
  attestationVerdict,
  commitmentRefusal,
  completedSteps,
  corridorFor,
  corridorPriceRefusal,
  isForwardDeliveryRequest,
  keyMaterialIn,
  listingCap,
  parseProbeReceipt,
  precheck,
  retainUntil,
  routeDeclaration,
  screenBasisRecord,
  screenFor,
  sellStructureOf,
  sellerRefusal,
  settlementFor,
  sliceRefusal,
  type DeclarationAnswers,
  type DraftFacts,
  type Refusal,
  type WizardStep,
} from './rules'
import { invalid, ok, refused, type MarketActionState } from './state'
import { DeliveryStartSchema, SellSchema, UNUSUAL_CHIPS, WithdrawSchema } from './schemas'
import { fixed } from '@/lib/queries/market-seller/fixed'
import enMarketSeller from '@/messages/en/market-seller.json'
import trMarketSeller from '@/messages/tr/market-seller.json'

/* The Sell page's own URL — every `next` below is built here. An offer that goes on the market
   lands the seller on the listing's TRANSFER SHEET over the Market (`routes.market.sheet`); one
   that waits (the desk, compliance) stays on the Sell page, which says what it waits for. */
function sellHref(q: { listing?: string; commitment?: string }): string {
  return withQuery(routes.market.transferNew, { commitment: q.commitment, listing: q.listing })
}

function transitionCtx(tenant: TenantContext, session: AppSession, key: string | undefined): TransitionCtx {
  return { tenantId: tenant.tenantId, userId: tenant.userId, orgType: tenant.orgType, role: tenant.role, idempotencyKey: key, ip: session.ip }
}

/** R32: a personal account signs its own texts only while they are in force — provisional on
 *  the mock bundle, refused in production until counsel approves them (lib/auth/personal-texts.ts). */
function requireSignableTexts(tenant: TenantContext): void {
  requirePersonalTextsSignable(tenant, (code) => {
    throw new MarketRefused(code)
  })
}

/** Q2 (founder, 11 Oct 2026; debt register #48): a person given a seller or trader seat, or an
 *  owner's grant, after T1 sells only once compliance clears the 0106 authority review — refused
 *  `authority_review_pending` ("We decide within two business days.") before anything is written.
 *  `core.authority_review_pending` (0113) is the one answer: false at T0 (`tier_required` answers),
 *  for a personal account and for a person compliance has seen. 0113's trigger holds
 *  `listing → listed` on the same answer, for the desk's attest and the listing_advance job too. */
async function requireAuthorityReviewed(tenant: TenantContext): Promise<void> {
  const r = await asSeller(tenant, (tx) =>
    rows<{ pending: boolean }>(tx, raw`select core.authority_review_pending(${tenant.tenantId}::uuid, ${tenant.userId}::uuid) as pending`),
  )
  if (r[0]?.pending === true) throw new MarketRefused('authority_review_pending')
}

/** Sign a document this seller wrote, through `Esign` (critic C17: the click is the event).
 *  A one-party envelope over the document's sha256, clicked by the signing person, under the
 *  words of the tick the screen showed (`consent`; lib/auth/signing-act.ts). */
async function signOwn(title: string, sha256: string, session: AppSession, consent: ConsentWords): Promise<void> {
  const a = await adapters()
  const signer = signerFor({ userId: session.userId, name: session.name, email: session.email }, 'signer')
  const { envelopeId } = await a.esign.createEnvelope({ title, sha256, signers: [signer] })
  await a.esign.sign(envelopeId, await signingActOf(session, 'signer', { documentSha256: sha256, consent }))
}

/** The Sell screen's one tick signs the declaration, the low-price statement and the offer together
 *  (schemas.ts SellSchema `confirm`). Its words are `market-seller.sell.act.confirm` — a personal
 *  account's own text for a personal account (lib/auth/personal-texts.ts) — in the language the
 *  form posted (`locale`, the hidden field every signing form carries; the account's language when
 *  an older form posts none). Read from the message files, never from the request (lane L5). */
const SELL_WORDS: ConsentCatalogue = { namespace: 'market-seller', en: enMarketSeller, tr: trMarketSeller }
function sellConsentOf(tenant: TenantContext, session: AppSession, locale: 'en' | 'tr' | undefined): ConsentWords {
  return consentWordsOf(SELL_WORDS, bindingTextKey('market-seller.sell.act.confirm', tenant), locale ?? session.locale)
}

/** Load a draft the seller owns, at `intake`, with every step before `step` complete.
 *  `deskHold` (Sell in one screen only): a weak poll with no probe receipt counts as the
 *  ownership step for ORDERING — the desk checks ownership instead — so the price checks and the
 *  signature still run; such a draft is never advanced from here (`finishOffer`). */
async function requireDraft(tx: Tx, listingId: string, step: WizardStep, deskHold = false): Promise<ListingDetail> {
  const l = await listingDetail(tx, listingId)
  if (!l) throw new MarketRefused('listing_not_found')
  if (l.state !== 'intake') throw new MarketRefused('listing_not_draft', l.state)
  const facts = await draftFacts(tx, listingId)
  const done = completedSteps(deskHold && facts?.attestation === 'needs_probe_receipt' ? { ...facts, attestation: 'ok' } : facts)
  const order: WizardStep[] = ['commitment', 'slice', 'declaration', 'attestation', 'corridor', 'screen', 'precheck', 'sign']
  for (const s of order.slice(0, order.indexOf(step))) {
    if (!done.has(s)) throw new MarketRefused('step_out_of_order', s)
  }
  return l
}

/* ── the sub-steps ────────────────────────────────────────────────────────────────────────
   Not exported: a `"use server"` module exports only the actions a form may post. Each is
   today's body of the screen it replaced, with the same writes. `sellAction` runs one through
   `subStep`, which writes the step's OWN audit row (the name it always had, plus `via` — the
   action whose button ran it), whether it answers or refuses. */

type StepCtx = {
  session: AppSession
  tenant: TenantContext
  key: string | undefined
  audit: Parameters<MarketHandler<unknown>>[0]['audit']
  /** The words of the tick the screen showed, recorded with every signature the press makes (`sellConsentOf`). */
  consent: ConsentWords
  /** Sell in one screen: a weak poll with no receipt is held for the desk, not refused (`requireDraft`). */
  deskHold?: boolean
}
type Via = 'listing.sell'

async function subStep(ctx: StepCtx, via: Via, action: string, id: string, run: () => Promise<MarketActionState>, kind: 'listing' | 'commitment' = 'listing'): Promise<MarketActionState> {
  const resource = `${kind}:${id}`
  try {
    const state = await run()
    await ctx.audit(action, resource, {
      via,
      outcome: state.status,
      code: 'code' in state && typeof state.code === 'string' ? state.code : null,
      detail: state.status === 'refused' ? (state.detail ?? null) : null,
    })
    return state
  } catch (e) {
    if (e instanceof MarketRefused) await ctx.audit(action, resource, { via, outcome: 'refused', code: e.code, detail: e.detail ?? null })
    throw e
  }
}

/** 2 · slice — the draft, at `intake` (the record exists from here: the declaration, the poll
 *  and the screen all FK to it). Refusals write nothing. Returns the new listing's id.
 *  With `price`, a price above the corridor's ceiling is refused here, after the commitment's
 *  and the slice's own refusals and before anything is written (`corridorPriceRefusal`), against
 *  the corridor the Sell screen previewed (`offerCorridor`) — so a new offer the match could
 *  never fill leaves no draft and no signed declaration behind. */
async function createDraft(tenant: TenantContext, input: { commitmentId: string; units: string; book?: 'try_domestic' | 'usd_cross_border'; price?: string }): Promise<string> {
  const today = clock().today()
  // R5: the organisation's standing, asked of the server as the page asked it — the same four
  // facts the listing guards refuse on later (a URL can be posted without the page).
  const standing = sellerRefusal(await sellerStanding(tenant))
  if (standing) throw new MarketRefused(standing.code)
  const a = await adapters()
  return asSeller(tenant, async (tx) => {
    const seller = await sellerRow(tx)
    if (!seller) throw new MarketRefused('permission_denied')
    const c = await commitmentById(tx, input.commitmentId)
    if (!c) throw new MarketRefused('commitment_not_found')
    // SEC2-038 (SEC-067 residual): the cap is read and the draft written one at a time per
    // commitment — the key createMatch takes (core/match.ts) — so two declarations sent at once
    // cannot both list the whole of it. Held until this transaction commits the insert.
    await rows(tx, raw`select pg_advisory_xact_lock(hashtextextended(${`commitment:${c.id}`}, 0))`)
    const rule = c.instrument ? await instrumentRuleFor(tx, c.instrument) : null
    // 19 §5: the consent authority is decided by the commitment's provider and instrument, so
    // it is asked at the choice, beside the other refusals.
    const authority = rule ? await consentAuthorityKnown(tx, c.provider, rule.instrument) : { known: false }
    // Plan 3a: an unverified commitment's committed rate is checked against the list rate, in
    // the committed rate's currency (`committedRateCheck`); a verified one skips the check.
    const listRate = rule && c.committedRate !== null ? await rateSanityListRate(tx, rule.instrument, rule.region, c.committedRateCurrency ?? c.currency) : null
    const refusal = commitmentRefusal({ ...c, listRate }, rule, today, authority.known)
    if (refusal || !rule) throw new MarketRefused(refusal?.code ?? 'instrument_unmapped', refusal?.detail)

    // 08 §2.3: listed ≤ attested − already-listed − delivered. The attested figure is what
    // the provider's read-only surface says NOW; no poll row is written until screen 2.
    const snapshot = await a.attestation.poll(c.id, null)
    const attested = snapshot.remaining ? fixed(snapshot.remaining, 6) : '0'
    const { alreadyListed, delivered } = await capInputs(tx, c.id, null)
    const cap = listingCap(attested, alreadyListed, delivered)
    const slice = sliceRefusal({ units: input.units, cap, minLot: rule.minLot })
    if (slice) throw new MarketRefused(slice.code, slice.detail)

    // 20 §5: never on offer above the ceiling (the transfer walk, Z9). An empty corridor or a
    // missing reference is the corridor step's to answer, with its own record, as before.
    if (input.price !== undefined) {
      const preview = await offerCorridor(tx, c, rule, seller.jurisdiction, input.book === 'try_domestic')
      const above = preview.kind === 'open' ? corridorPriceRefusal(input.price, preview.view.ceiling) : null
      if (above) throw new MarketRefused(above.code, above.detail)
    }

    const settlement = settlementFor(seller.jurisdiction, input.book === 'try_domestic')
    const divisible = rule.divisible && rule.priceMode !== 'desk'
    const constraints = {
      model_lock: c.lockedModels,
      region: rule.region,
      data_class: rule.dataClass,
      workload_restriction: null,
    }
    const remainingTermDays = Math.max(0, diffDays(today, c.endsOn))
    // SEC-024: structure, committed rate and its currency are the commitment's — the seller
    // chooses none of them here — and the listing freezes them (0023: no seller UPDATE).
    const structure = sellStructureOf(c)

    const inserted = await rows<{ id: string }>(
      tx,
      raw`insert into market.listing (
            tenant_id, commitment_id, instrument_rule_id, units, units_available, unit, min_lot, divisible,
            price_mode_at_listing, constraints, economic_structure, committed_rate, committed_rate_currency,
            remaining_term_days, expires_on, consent_status, seller_kyb_tier, settlement_currency,
            jurisdiction_pair, book, created_by)
          values (
            core.current_tenant(), ${c.id}::uuid, ${rule.id}::uuid, ${fixed(dec(input.units), 6)}::numeric, ${fixed(dec(input.units), 6)}::numeric,
            ${rule.unit}, ${rule.minLot}::numeric, ${divisible}, ${rule.priceMode}::market.price_mode,
            ${JSON.stringify(constraints)}::jsonb, ${structure}::market.economic_structure,
            ${fixed(dec(c.committedRate ?? '0'), 10)}::numeric, ${c.committedRateCurrency ?? c.currency},
            ${remainingTermDays}, ${c.endsOn}::date, ${rule.consentStatus}::market.consent_status,
            ${seller.kybTier}::core.kyb_tier, ${settlement.settlementCurrency}, ${settlement.jurisdictionPair},
            ${settlement.book}::market.book, ${tenant.userId}::uuid)
          returning id::text`,
    )
    return inserted[0].id
  })
}

/** 4b · the probe receipt (08 §2.2; Invariant 1: never a key). Throws on a refusal. */
async function receiptStep(ctx: StepCtx, listingId: string, receipt: string): Promise<MarketActionState> {
  // Invariant 1, first: a receipt that carries anything shaped like a key is refused WHOLE and
  // the value is discarded — only its vendor prefix reaches the log.
  const key = keyMaterialIn(receipt)
  if (key) {
    log.warn('market_seller.probe_receipt.key_refused', { prefix: secretPrefix(key), listingId })
    throw new MarketRefused('key_material_refused', secretPrefix(key))
  }
  const headroom = parseProbeReceipt(receipt)
  if (!headroom) throw new MarketRefused('probe_receipt_invalid')

  const a = await adapters()
  const now = clock().iso()
  const { tenant } = ctx
  const filed = await asSeller(tenant, async (tx) => {
    const draft = await requireDraft(tx, listingId, 'attestation')
    const doc = await storeDocument(tx, {
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      kind: 'seller_probe_receipt',
      key: `listing/${draft.id}/probe-receipt`,
      bytes: new TextEncoder().encode(receipt),
      mime: 'application/json',
    })
    await rows(
      tx,
      raw`insert into market.seller_probe_receipt (tenant_id, listing_id, document_id, observed_at, headroom)
          values (core.current_tenant(), ${draft.id}::uuid, ${doc.id}::uuid, ${now}::timestamptz, ${JSON.stringify(headroom)}::jsonb)`,
    )
    return { draft, doc }
  })
  // The receipt on file is the application's record (0212 register.probe_receipt, lane L5), written by the broker — not
  // the seller — after the seller's transaction committed the document it names, so the poll below reads it.
  await asStaff(tenant.userId, (stx) =>
    rows(
      stx,
      raw`insert into register.probe_receipt (commitment_ref, tenant_id, listing_id, document_id, document_sha256, observed_at, headroom)
          values (${filed.draft.commitmentId}, ${tenant.tenantId}::uuid, ${filed.draft.id}::uuid, ${filed.doc.id}::uuid, ${filed.doc.sha256},
                  ${now}::timestamptz, ${JSON.stringify(headroom)}::jsonb)
          on conflict (commitment_ref) do update
            set tenant_id = excluded.tenant_id, listing_id = excluded.listing_id, document_id = excluded.document_id,
                document_sha256 = excluded.document_sha256, observed_at = excluded.observed_at, headroom = excluded.headroom,
                origin = 'app', updated_at = ops.now()`,
    ),
  )
  const snap = await a.attestation.poll(filed.draft.commitmentId, null)
  const l = { draft: filed.draft, reading: readingOf(snap) }
  // A receipt on file upgrades `weak` to `strong` (critic A1), but the upgrade is still the
  // provider's answer to a fresh poll — so the broker records it, not the seller.
  await recordAttestationPoll(l.draft.id, l.reading)
  return ok('probe_receipt_recorded')
}

/** 4 · the ownership poll (08 §2.2, §2.5). A hard fail, a promotional grant or a slice larger
 *  than the provider confirms is RETURNED (the poll row is evidence). */
async function attestationStep(ctx: StepCtx, listingId: string): Promise<MarketActionState> {
  const { session, tenant } = ctx
  const a = await adapters()
  const outcome = await asSeller(tenant, async (tx) => {
    const l = await requireDraft(tx, listingId, 'attestation')
    const snap = await a.attestation.poll(l.commitmentId, null)
    const receipts = await probeReceiptsOf(tx, l.id)
    const remaining = snap.remaining ? fixed(snap.remaining, 6) : null
    const verdict = attestationVerdict(
      { status: snap.status, hardFail: snap.hardFail, strength: snap.strength, remaining },
      l.units,
      l.instrument,
      receipts.length > 0,
    )
    return { l, verdict, reading: readingOf(snap) }
  })
  // The seller's session asked; the BROKER records what the provider said (08 §2.5, 19 §2).
  // app_tenant holds no INSERT on market.attestation_poll (0031), and the row is written
  // whatever the verdict — a hard fail is evidence, and the guards read it.
  await recordAttestationPoll(outcome.l.id, outcome.reading)

  const { l, verdict } = outcome
  // 0213 (the SEAMS lane, item 15): the provider could not be asked because the commitment names no provider id — a
  // fixable gap, so the listing is HELD with its own sentence, never rejected as an attestation failure.
  if (verdict.kind === 'refused' && outcome.reading.raw.reason === 'provider_commitment_ref_missing') return refused('provider_commitment_ref_missing')
  if (verdict.kind === 'refused') {
    if (verdict.code === 'attestation_failed' || verdict.code === 'promotional') {
      await rejectListing(l.id, verdict.code, transitionCtx(tenant, session, ctx.key))
    }
    return refused(verdict.code, undefined, verdict.detail)
  }
  if (verdict.kind === 'needs_probe_receipt') return refused('probe_receipt_required')
  return ok(`attested_${verdict.strength}`)
}

/** 5 · the corridor (20 §5). The seller's session reads and computes; the PLATFORM writes
 *  (0023 — app_tenant holds no UPDATE on the corridor columns). Empty → `rejected`. */
async function corridorStep(ctx: StepCtx, listingId: string): Promise<MarketActionState> {
  const { session, tenant } = ctx
  const now = clock().iso()
  const outcome = await asSeller(tenant, async (tx) => {
    const l = await requireDraft(tx, listingId, 'corridor', ctx.deskHold)
    const c = await commitmentById(tx, l.commitmentId)
    const rule = await instrumentRuleById(tx, l.instrumentRuleId)
    if (!c || !rule) throw new MarketRefused('commitment_not_found')
    const built = await corridorFactsOf(tx, l, c, rule)
    if ('refusal' in built) throw new MarketRefused(built.refusal)
    return { l, r: corridorFor(built.facts), built }
  })
  const { l, r, built } = outcome
  const written = await asStaff(tenant.userId, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`update market.listing set
            corridor_ceiling = ${fixed(r.ceiling, 10)}::numeric,
            corridor_floor = ${fixed(r.floor, 10)}::numeric,
            corridor_status = ${r.status}::market.corridor_status,
            corridor_gap = ${r.gap ? fixed(r.gap, 10) : null}::numeric,
            corridor_reference_basis = ${JSON.stringify(built.basis)},
            corridor_computed_at = ${now}::timestamptz,
            use_value = ${fixed(dec(built.facts.useValuePerUnit), 6)}::numeric,
            exit_cost = ${built.facts.exitCostPerUnit ? fixed(dec(built.facts.exitCostPerUnit), 6) : null}::numeric,
            exit_cost_currency = ${built.facts.exitCostPerUnit ? l.settlementCurrency : null},
            usd_ref_fx_rate_id = ${built.basis.fx?.id ?? null}::uuid
          where id = ${l.id}::uuid and tenant_id = ${tenant.tenantId}::uuid and 'intake'::market.listing_state = state
          returning id::text`,
    ),
  )
  if (!written[0]) throw new MarketRefused('listing_not_draft')
  if (r.status === 'empty') {
    // 20 §5: an empty corridor is a `rejected` exit — no override in v0 (ADR-18).
    await rejectListing(l.id, 'corridor_empty', transitionCtx(tenant, session, ctx.key))
    return refused('corridor_empty', undefined, r.gap ? fixed(r.gap, 10) : undefined)
  }
  return ok('corridor_open')
}

/** 6 · the price screen (ADR-02; 08 §2.4). Answers `screen_green` or `screen_amber`; red is
 *  RETURNED after the draft is rejected (the attempt is evidence, and 0910 steps the ladder on
 *  it). The refusal carries the red reason, never the seller's count (SEC2-008). */
async function screenStep(ctx: StepCtx, listingId: string, price: string): Promise<MarketActionState> {
  const { session, tenant } = ctx
  const now = clock().iso()
  const screened = await asSeller(tenant, async (tx) => {
    const l = await requireDraft(tx, listingId, 'screen', ctx.deskHold)
    const c = await commitmentById(tx, l.commitmentId)
    const rule = await instrumentRuleById(tx, l.instrumentRuleId)
    if (!c || !rule) throw new MarketRefused('commitment_not_found')
    const built = await corridorFactsOf(tx, l, c, rule)
    if ('refusal' in built) throw new MarketRefused(built.refusal)

    // ADR-02: the index comparator once an unflagged point exists, in the settlement currency;
    // list-rate-equivalent until then. One builder, the ask update's too (SEC2-037).
    const pick = await screenComparatorOf(tx, l, rule, built.basis)
    const s = screenFor(price, built.facts, pick.comparator)
    const ratio = clampRatio(s.ratio)
    const basis = screenBasisRecord(s, price, l.settlementCurrency, pick)
    const posted = l.priceMode === 'posted'
    return { l, s, basis, ratio, posted, comparatorRef: pick.comparatorRef }
  })

  // The band, the seller's floor and the amber hold are the platform's (08 §2.4): the seller's
  // session screened, the platform records (0023 — app_tenant holds no UPDATE on the screen
  // columns and no write on compliance.screen_review). One staff transaction, scoped to the
  // seller's own draft; the attempt row it writes steps the red ladder (0910).
  const { l, s, basis, ratio, posted, comparatorRef } = screened
  const outcome = await asStaff(tenant.userId, async (tx) => {
    /* SEC-025: the band is written ONCE per listing (`screen_band is null`). A screened price
       is not screened again to look for a better band: the check skips a screened draft, and a
       race that screens it twice finds no row to write here.
       SEC2-004: so is the seller's floor. A desk or RFQ seller's price on this screen is the
       lowest it accepts; posted mode's is its ask. */
    const written = await rows<{ id: string }>(
      tx,
      raw`update market.listing set
            screen_band = ${s.band}::market.screen_band,
            screen_basis = ${JSON.stringify(basis)}::jsonb,
            screen_comparator_kind = ${s.screenBasis.comparatorKind}::market.comparator_kind,
            screen_comparator_ref = ${comparatorRef}::uuid,
            screen_ratio = ${ratio}::numeric,
            screened_at = ${now}::timestamptz,
            ask = ${posted ? fixed(dec(price), 10) : null}::numeric,
            ask_currency = ${posted ? l.settlementCurrency : null},
            seller_floor_price = ${posted ? null : fixed(dec(price), 10)}::numeric
          where id = ${l.id}::uuid and tenant_id = ${tenant.tenantId}::uuid and 'intake'::market.listing_state = state
            and screen_band is null
          returning id::text`,
    )
    if (!written[0]) throw new MarketRefused('listing_not_draft')
    /* SEC-025 (fix round; verifier 3 #5): every screen is an ATTEMPT, recorded append-only in
       compliance.screen_attempt (0906) in this same staff transaction, and the red ladder counts
       attempts — never the drafts' current bands. SEC2-008: the count is 0910's trigger on this
       insert, under the seller's ladder lock, over the listing and quote surfaces together:
       three reds in thirty days open the re-audit and five the suspension. */
    await rows(
      tx,
      raw`insert into compliance.screen_attempt
            (tenant_id, surface, listing_id, band, ratio, price_per_unit, currency, comparator_kind, screen_basis, attempted_by, attempted_at)
          values (${tenant.tenantId}::uuid, 'listing', ${l.id}::uuid, ${s.band}::market.screen_band, ${ratio}::numeric,
                  ${fixed(dec(price), 10)}::numeric, ${l.settlementCurrency}, ${s.screenBasis.comparatorKind}::market.comparator_kind,
                  ${JSON.stringify(basis)}::jsonb, ${tenant.userId}::uuid, ${now}::timestamptz)`,
    )
    if (s.band === 'amber') {
      const already = await screenHoldOf(tx, l.id)
      if (!already.reviewId) {
        await rows(
          tx,
          raw`insert into compliance.screen_review (tenant_id, listing_id, band, opened_at, due_at)
              values (${tenant.tenantId}::uuid, ${l.id}::uuid, 'amber', ${now}::timestamptz,
                      ${addBusinessHours(now, AMBER_REVIEW_BUSINESS_HOURS, l.settlementCurrency === 'TRY' ? 'TR' : 'US')}::timestamptz)`,
        )
      }
    }
    return { l, s }
  })

  if (outcome.s.band === 'red') {
    await rejectListing(outcome.l.id, 'stolen_inventory_red', transitionCtx(tenant, session, ctx.key))
    // The reason, never the count: a seller told "…:3" knows how far the suspension is (SEC2-008).
    return refused('stolen_inventory_red', undefined, outcome.s.reasonCode ?? 'red')
  }
  return ok(outcome.s.band === 'amber' ? 'screen_amber' : 'screen_green')
}

function clampRatio(r: Decimal): string {
  const max = dec('9999.9999')
  const v = r.gt(max) ? max : r.lt(max.negated()) ? max.negated() : r
  return fixed(v, 4)
}

/** 7 · the consent precheck (20 §3; 19 §5): `transfer_by` once the authority is known and the
 *  class not refused. A class refused in writing or a short term rejects the draft. */
async function precheckStep(ctx: StepCtx, listingId: string): Promise<MarketActionState> {
  const { session, tenant } = ctx
  const outcome = await asSeller(tenant, async (tx) => {
    const l = await requireDraft(tx, listingId, 'precheck', ctx.deskHold)
    const rule = await instrumentRuleById(tx, l.instrumentRuleId)
    if (!rule) throw new MarketRefused('commitment_not_found')
    const authority = await consentAuthorityKnown(tx, rule.provider, rule.instrument)
    const r = precheck({
      today: clock().today(),
      expiresOn: l.expiresOn,
      refusedInWriting: rule.refusedInWriting,
      consentCycleDaysP50: rule.consentCycleDaysP50,
      authorityKnown: authority.known,
    })
    if (!r.refusal) {
      await rows(tx, raw`update market.listing set transfer_by = ${r.transferBy}::date where id = ${l.id}::uuid`)
    }
    return { l, r }
  })
  const { l, r } = outcome
  if (r.refusal) {
    if (r.refusal.code === 'class_refused_in_writing' || r.refusal.code === 'under_120_days') {
      await rejectListing(l.id, r.refusal.code, transitionCtx(tenant, session, ctx.key))
    }
    return refused(r.refusal.code, undefined, r.refusal.detail)
  }
  return ok('precheck_passed')
}

async function factsOf(tenant: TenantContext, listingId: string): Promise<DraftFacts> {
  const f = await asSeller(tenant, (tx) => draftFacts(tx, listingId))
  if (!f) throw new MarketRefused('listing_not_found')
  return f
}

/* ── the source declaration (act 1), shared by both paths ─────────────────────────────── */

/** What the declaration records: the seven answers, where and when the capacity was acquired,
 *  and the seller's own words (0913). */
type DeclarationInput = {
  answers: DeclarationAnswers
  acquisitionDate: string | null
  channel: string
  counterparty: string | null
  note: string | null
  /** The seller's answer to "Anything unusual …?". */
  unusual: 'yes' | 'no' | null
}

/** 3 · the declaration, filed on the draft and signed. A credit broker is rejected by P1's
 *  trigger on the insert itself; the promotional exit goes through the transition service with
 *  its documented reason. A note routes the declaration to review like any other unusual
 *  answer (0913 widens `manual_review` to it). */
async function declareStep(ctx: StepCtx, listingId: string, d: DeclarationInput): Promise<MarketActionState> {
  const { session, tenant } = ctx
  const now = clock().iso()
  const routed = routeDeclaration(d.answers)
  const route = routed.kind === 'clear' && d.note ? { kind: 'manual_review' as const, reasons: ['note'] } : routed
  const written = await asSeller(tenant, async (tx) => {
    const l = await requireDraft(tx, listingId, 'declaration')
    if (await declarationOf(tx, l.id)) return { listing: l, sha256: null as string | null }
    const body = {
      document: 'source_of_inventory_declaration',
      rule: '08 §2.3',
      listing_id: l.id,
      commitment_id: l.commitmentId,
      instrument: l.instrument,
      attestation_reference: l.commitmentId,
      acquisition_date: d.acquisitionDate,
      channel: d.channel,
      counterparty: d.counterparty,
      answers: { ...d.answers },
      ...(d.unusual ? { unusual: d.unusual } : {}),
      ...(d.note ? { note: d.note } : {}),
      signed_by: session.userId,
      signed_at: now,
    }
    const doc = await storeDocument(tx, {
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      kind: 'provenance_declaration',
      key: `listing/${l.id}/provenance-declaration`,
      bytes: canonicalBytes(body),
      mime: 'application/json',
    })
    await rows(
      tx,
      raw`insert into compliance.provenance_declaration (
            tenant_id, listing_id, signed_by, signed_at, acquisition_date, channel, counterparty,
            promotional_any, granted_any, third_party_acquired, from_credit_broker, no_dispute,
            agreement_permits_delivery, not_encumbered, note, document_id, retain_until)
          values (core.current_tenant(), ${l.id}::uuid, ${tenant.userId}::uuid, ${now}::timestamptz,
            ${d.acquisitionDate}::date, ${d.channel}, ${d.counterparty},
            ${d.answers.promotionalAny}, ${d.answers.grantedAny}, ${d.answers.thirdPartyAcquired}, ${d.answers.fromCreditBroker},
            ${d.answers.noDispute}, ${d.answers.agreementPermitsDelivery}, ${d.answers.notEncumbered},
            ${d.note}, ${doc.id}::uuid, ${retainUntil(now.slice(0, 10))}::date)`,
    )
    return { listing: l, sha256: doc.sha256 as string | null }
  })
  if (written.sha256) await signOwn(`provenance_declaration · ${written.listing.id}`, written.sha256, session, ctx.consent)

  if (route.kind === 'reject') {
    if (route.code === 'promotional') await rejectListing(written.listing.id, 'promotional', transitionCtx(tenant, session, ctx.key))
    return refused(route.code)
  }
  return ok(route.kind === 'manual_review' ? 'manual_review' : 'declared', undefined, sellHref({ listing: written.listing.id }))
}

/* ── the checks the platform runs (4b · 4 · 5 · 6 · 7), in order ─────────────────────── */

type Checked = { kind: 'stop'; state: MarketActionState } | { kind: 'amber' } | { kind: 'done' }

/** Every check the platform runs, in order, each only while its step is incomplete — so a
 *  second press after a refusal that holds (an unknown consent authority) resumes where the
 *  first stopped. With `ctx.deskHold`, a weak poll with no probe receipt does not stop the
 *  checks: the desk checks ownership instead. Amber stops before the precheck: the low-price
 *  statement comes first. */
async function runChecks(ctx: StepCtx, via: Via, id: string, price: string | undefined, receipt: string | undefined): Promise<Checked> {
  const { tenant } = ctx
  let facts = await factsOf(tenant, id)
  const stop = (state: MarketActionState): Checked => ({ kind: 'stop', state })
  const r = receipt?.trim()
  if (r && facts.attestation !== 'ok') {
    await subStep(ctx, via, 'attestation.probe_receipt', id, () => receiptStep(ctx, id, r))
    facts = await factsOf(tenant, id)
  }
  const deskHeld = (f: DraftFacts) => Boolean(ctx.deskHold) && f.attestation === 'needs_probe_receipt'
  if (facts.attestation !== 'ok' && !deskHeld(facts)) {
    const s = await subStep(ctx, via, 'attestation.poll', id, () => attestationStep(ctx, id))
    facts = await factsOf(tenant, id)
    if (s.status !== 'ok' && !(s.status === 'refused' && s.code === 'probe_receipt_required' && deskHeld(facts))) return stop(s)
  }
  if (facts.corridorStatus !== 'open') {
    const s = await subStep(ctx, via, 'spread.compute', id, () => corridorStep(ctx, id))
    if (s.status !== 'ok') return stop(s)
    facts = await factsOf(tenant, id)
  }
  // SEC-025: a draft is screened once. Amber waits for the seller's statement and
  // compliance's review — the page draws the hold from the database.
  if (facts.screenBand === null) {
    if (price === undefined) return stop(invalid({ price: 'decimal' }))
    // 20 §5: a price above the ceiling the corridor step recorded is refused BEFORE the screen
    // (the transfer walk, Z9): nothing is written, the draft stays at intake unscreened, and the
    // next press with a price inside the corridor is screened as usual. A low price is never
    // refused here — the screen answers it, and records the attempt (SEC2-008).
    const ceiling = await asSeller(tenant, async (tx) => (await listingDetail(tx, id))?.corridorCeiling ?? null)
    const above = ceiling !== null ? corridorPriceRefusal(price, ceiling) : null
    if (above) throw new MarketRefused(above.code, above.detail)
    const s = await subStep(ctx, via, 'screen.run', id, () => screenStep(ctx, id, price))
    if (s.status !== 'ok') return stop(s)
    facts = await factsOf(tenant, id)
  }
  if (facts.screenBand === 'amber' && !facts.distressSigned) return { kind: 'amber' }
  if (facts.transferBy === null) {
    const s = await subStep(ctx, via, 'listing.wizard.precheck', id, () => precheckStep(ctx, id))
    if (s.status !== 'ok') return stop(s)
  }
  return { kind: 'done' }
}

/** The low-price statement (08 §2.4), signed. The days left on the offer are read from its own
 *  end date, never asked of the seller. */
async function distressStep(ctx: StepCtx, listingId: string): Promise<MarketActionState> {
  const { session, tenant } = ctx
  const now = clock().iso()
  const signed = await asSeller(tenant, async (tx) => {
    const draft = await requireDraft(tx, listingId, 'screen', ctx.deskHold)
    if (draft.screenBand !== 'amber') throw new MarketRefused('distress_not_required', draft.screenBand ?? 'none')
    const hold = await screenHoldOf(tx, draft.id)
    if (hold.distressSignedAt) return { draft, sha256: null as string | null }
    const poll = await latestPoll(tx, draft.id)
    const within = Math.max(0, diffDays(clock().today(), draft.expiresOn))
    const body = {
      document: 'distress_attestation',
      rule: '08 §2.4',
      listing_id: draft.id,
      expiry_within_days: within,
      attestation_poll_id: poll?.id ?? null,
      screen_basis: draft.screenBasis,
      signed_by: session.userId,
      signed_at: now,
    }
    const doc = await storeDocument(tx, {
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      kind: 'distress_attestation',
      key: `listing/${draft.id}/distress-attestation`,
      bytes: canonicalBytes(body as never),
      mime: 'application/json',
    })
    await rows(
      tx,
      raw`insert into compliance.distress_attestation (tenant_id, listing_id, expiry_within_days, attestation_poll_id, signed_by, document_id, at)
          values (core.current_tenant(), ${draft.id}::uuid, ${within}, ${poll?.id ?? null}::uuid, ${tenant.userId}::uuid, ${doc.id}::uuid, ${now}::timestamptz)`,
    )
    return { draft, sha256: doc.sha256 as string | null }
  })
  if (signed.sha256) await signOwn(`distress_attestation · ${signed.draft.id}`, signed.sha256, session, ctx.consent)
  return ok('distress_signed')
}

/* ── the offer (act 2): the seller schedule, signed, then the move to the market ─────── */

/** 08 §2.5: an ownership answer older than a day is not an answer, and the listing guard
 *  (g_attested) would refuse it. Ask the provider again first. A desk-held draft's weak answer
 *  stands (the desk asks again when it checks). */
async function freshPoll(ctx: StepCtx, via: Via, listingId: string): Promise<MarketActionState | null> {
  if (await asSeller(ctx.tenant, (tx) => freshOkPoll(tx, listingId))) return null
  const s = await subStep(ctx, via, 'attestation.poll', listingId, () => attestationStep(ctx, listingId))
  if (s.status === 'ok') return null
  if (ctx.deskHold && s.status === 'refused' && s.code === 'probe_receipt_required') return null
  return s
}

/** 8 · the seller slice schedule: the record itself, canonical, no free text (20 §2), stored
 *  and signed through `Esign` (one envelope, the signing person). Signed ONCE: a draft whose
 *  schedule is on file (a desk-held offer pressed again, a hold that kept it at intake) keeps
 *  the schedule it signed. */
async function signOfferStep(ctx: StepCtx, listingId: string): Promise<MarketActionState> {
  const { session, tenant } = ctx
  const a = await adapters()
  const now = clock().iso()
  const signed = await asSeller(tenant, async (tx) => {
    const l = await requireDraft(tx, listingId, 'sign', ctx.deskHold)
    const onFile = await rows<{ present: boolean }>(
      tx,
      raw`select exists (
             select 1 from core.document
              where tenant_id = core.current_tenant() and kind = 'seller_slice_schedule'
                and storage_key like ${`listing/${l.id}/seller-schedule/%`}) as present`,
    )
    if (onFile[0]?.present) return { l, doc: null }
    const finality = await rows<{ present: boolean }>(
      tx,
      raw`select exists (select 1 from core.acknowledgement where tenant_id = core.current_tenant() and kind = 'finality') as present`,
    )
    if (!finality[0]?.present) throw new MarketRefused('finality_ack_missing')
    const declaration = await declarationOf(tx, l.id)
    const check = await rows<{ commitment_check: string }>(tx, raw`select commitment_check from market.listing where id = ${l.id}::uuid`)
    const schedule = {
      document: 'seller_slice_schedule',
      rule: '20 §2; 20 §9',
      listing_id: l.id,
      seller_tenant_id: l.tenantId,
      commitment_id: l.commitmentId,
      provider: l.provider,
      instrument: l.instrument,
      constraints: l.constraints,
      unit: l.unit,
      units: l.units,
      min_lot: l.minLot,
      divisible: l.divisible,
      expires_on: l.expiresOn,
      transfer_by: l.transferBy,
      economic_structure: l.economicStructure,
      price_mode: l.priceMode,
      // Sell in one screen: the posted ask the buyers see, in the bytes the seller signs (null
      // on a desk or RFQ offer, whose price is the floor below).
      ask: l.ask,
      ask_currency: l.askCurrency,
      // SEC2-004: the lowest price the seller accepts — in the bytes it signs, and binding on a
      // Mode 1 match (null on a posted offer, whose ask is the price).
      seller_floor_price: l.sellerFloorPrice,
      settlement_currency: l.settlementCurrency,
      jurisdiction_pair: l.jurisdictionPair,
      book: l.book,
      delivery_basis: 'immediate',
      corridor: { ceiling: l.corridorCeiling, floor: l.corridorFloor, status: l.corridorStatus, engine: l.corridorEngineVersion, computed_at: l.corridorComputedAt },
      screen: { band: l.screenBand, comparator: l.screenComparatorKind, ratio: l.screenRatio, screened_at: l.screenedAt },
      // 0402: what stood behind the offer — a person's verification, or the automatic check.
      commitment_check: check[0]?.commitment_check ?? null,
      provenance_declaration_id: declaration?.id ?? null,
      signed_by: session.userId,
      signed_at: now,
    }
    const doc = await storeDocument(tx, {
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      kind: 'seller_slice_schedule',
      key: `listing/${l.id}/seller-schedule`,
      bytes: canonicalBytes(schedule as never),
      mime: 'application/json',
    })
    return { l, doc: doc as { sha256: string } | null }
  })
  if (!signed.doc) return ok('schedule_signed')

  const signer = signerFor({ userId: session.userId, name: session.name, email: session.email }, 'signer')
  const { envelopeId } = await a.esign.createEnvelope({ title: `seller_slice_schedule · ${signed.l.id}`, sha256: signed.doc.sha256, signers: [signer] })
  await a.esign.sign(envelopeId, await signingActOf(session, 'signer', { documentSha256: signed.doc.sha256, consent: ctx.consent }))
  return ok('schedule_signed')
}

/** The holds an offer WAITS on rather than is refused by: the desk's ownership check,
 *  compliance's low-price review and its review of the declaration. */
const WAITS: readonly string[] = ['amber_review_pending', 'provenance_review_pending']

/** After the signature: a desk-held draft parks at `intake` (the desk's attest moves it); any
 *  other goes as far along the chain as the guards allow. */
async function finishOffer(ctx: StepCtx, listingId: string, deskHeld: boolean): Promise<MarketActionState> {
  if (deskHeld) return ok('held_for_desk', undefined, sellHref({ listing: listingId }))
  const out = await advanceListing(listingId, 'intake', transitionCtx(ctx.tenant, ctx.session, ctx.key))
  if (out.kind === 'listed') {
    // Round 3 · Stage 6 (0915): the buyers who follow this instrument are told, after the response.
    tellFollowersAfter({ kind: 'offered', listingId, actorUserId: ctx.session.userId })
    return ok('listed', undefined, routes.market.sheet('transfer', listingId))
  }
  if (out.kind === 'not_advanceable') return ok(`state_${out.state}`, undefined, sellHref({ listing: listingId }))
  if (out.kind === 'held' && WAITS.includes(out.code)) return ok('offer_waiting', undefined, sellHref({ listing: listingId }))
  const code = isMarketSellerRefusalCode(out.code) ? out.code : 'transition_refused'
  return { status: 'refused', code, detail: `${out.kind}:${out.state}:${out.code}${out.detail ? `:${out.detail}` : ''}` }
}

/* ── Sell in one screen: "Put it on offer" ───────────────────────────────────────────── */

/** What "No" to "Anything unusual …?" means, and what each "Yes" chip changes. Promotional and
 *  granted are also read from the commitment and the provider's answer whatever the seller says
 *  (a promotional poll is never "nothing unusual"). */
function declarationAnswers(input: { unusual?: 'yes' | 'no' } & Partial<Record<(typeof UNUSUAL_CHIPS)[number], 'on'>>, c: { promotional: boolean }, pollPromotional: boolean): DeclarationAnswers {
  const yes = input.unusual === 'yes'
  const chip = (k: (typeof UNUSUAL_CHIPS)[number]) => yes && input[k] === 'on'
  return {
    promotionalAny: c.promotional || pollPromotional || chip('promotional'),
    grantedAny: c.promotional || chip('granted'),
    thirdPartyAcquired: chip('thirdParty'),
    fromCreditBroker: chip('creditBroker'),
    noDispute: !chip('dispute'),
    agreementPermitsDelivery: !chip('notPermitted'),
    notEncumbered: !chip('pledged'),
  }
}

/** The committed rate, when the commitment has none yet — saved first, through the term flow's
 *  own `saveTermIn` (the same column, clause and `terms_pending` removal; a verified commitment
 *  re-opens). Only by a seat that edits commitments; a rate already on file is never replaced
 *  from here. */
async function committedRateStep(ctx: StepCtx, commitmentId: string, value: string): Promise<MarketActionState> {
  const { session, tenant } = ctx
  if (!can(session, 'register.commitment.write')) throw new MarketRefused('committed_rate_missing')
  return asSeller(tenant, async (tx) => {
    const found = await rows<{ version: number; committed_rate: string | null; currency: string; provider: string }>(
      tx,
      raw`select version, committed_rate::text as committed_rate, currency, provider::text as provider from register.commitment where id = ${commitmentId}::uuid`,
    )
    const c = found[0]
    if (!c) throw new MarketRefused('commitment_not_found')
    if (c.committed_rate !== null) return ok('committed_rate_on_file')
    const commitment = await commitmentById(tx, commitmentId)
    const rule = commitment?.instrument ? await instrumentRuleFor(tx, commitment.instrument) : null
    if (!rule) throw new MarketRefused('instrument_unmapped')
    const read = termValueFrom('committed_rate', { value, unit: rule.unit, currency: c.currency.trim() })
    if (!read.ok) {
      if ('refusal' in read) return invalid({ committedRate: read.refusal })
      return invalid({ committedRate: Object.values(read.fields)[0] ?? 'decimal' })
    }
    try {
      const locked = await lockForTermIn(tx, commitmentId, Number.parseInt(String(c.version), 10))
      await saveTermIn(tx, commitmentId, 'committed_rate', read.value, undefined, locked)
    } catch (e) {
      if (e instanceof Error && e.message === 'commitment_not_found') throw new MarketRefused('commitment_not_found')
      throw e
    }
    return ok('committed_rate_saved')
  })
}

/** The model lock, when the commitment has not said yet — the other sell term (SELL_TERMS),
 *  saved first through the same `saveTermIn` as the committed rate. Only by a seat that edits
 *  commitments; an answer already on file is never replaced from here. */
async function modelLockStep(ctx: StepCtx, commitmentId: string, answer: 'yes' | 'no', models: string | undefined): Promise<MarketActionState> {
  const { session, tenant } = ctx
  if (!can(session, 'register.commitment.write')) throw new MarketRefused('terms_not_entered', 'model_locked')
  return asSeller(tenant, async (tx) => {
    const found = await rows<{ version: number; pending: boolean }>(
      tx,
      raw`select version, 'model_locked' = any(terms_pending) as pending from register.commitment where id = ${commitmentId}::uuid`,
    )
    const c = found[0]
    if (!c) throw new MarketRefused('commitment_not_found')
    if (!c.pending) return ok('model_locked_on_file')
    const read = termValueFrom('model_locked', { value: answer, models })
    if (!read.ok) return invalid({ [answer === 'yes' ? 'lockedModels' : 'modelLocked']: 'refusal' in read ? read.refusal : (Object.values(read.fields)[0] ?? 'required') })
    try {
      const locked = await lockForTermIn(tx, commitmentId, Number.parseInt(String(c.version), 10))
      await saveTermIn(tx, commitmentId, 'model_locked', read.value, undefined, locked)
    } catch (e) {
      if (e instanceof Error && e.message === 'commitment_not_found') throw new MarketRefused('commitment_not_found')
      throw e
    }
    return ok('model_locked_saved')
  })
}

/** The sell terms typed on Sell are saved on the COMMITMENT, which outlives a refused press —
 *  so before either is saved, the refusals the draft would meet are asked as if they were
 *  (the seller's standing, then `commitmentRefusal` with the typed rate in its sanity check).
 *  A press that would be refused saves nothing. Null when the draft may be started. */
async function typedTermsRefusal(tenant: TenantContext, commitmentId: string, typed: { committedRate?: string; modelLocked: boolean }): Promise<Refusal | null> {
  const standing = sellerRefusal(await sellerStanding(tenant))
  if (standing) return standing
  return asSeller(tenant, async (tx) => {
    const c = await commitmentById(tx, commitmentId)
    if (!c) return { code: 'commitment_not_found' as const }
    const rule = c.instrument ? await instrumentRuleFor(tx, c.instrument) : null
    const authority = rule ? await consentAuthorityKnown(tx, c.provider, rule.instrument) : { known: false }
    // A rate that is not above zero is the term flow's own refusal (committedRateStep).
    const rate = c.committedRate === null && typed.committedRate && dec(typed.committedRate).gt(0) ? typed.committedRate : null
    const as = {
      ...c,
      committedRate: c.committedRate ?? rate,
      committedRateCurrency: c.committedRateCurrency ?? (rate ? c.currency : null),
      termsPending: c.termsPending.filter((t) => !(t === 'committed_rate' && rate) && !(t === 'model_locked' && typed.modelLocked)),
    }
    const listRate = rule && as.committedRate !== null ? await rateSanityListRate(tx, rule.instrument, rule.region, as.committedRateCurrency ?? as.currency) : null
    const refusal = commitmentRefusal({ ...as, listRate }, rule, clock().today(), authority.known)
    return refusal ? { code: refusal.code, detail: refusal.detail } : null
  })
}

/** The declaration Sell files: "No" fills it, "Yes" names what is unusual. The channel is
 *  `direct_provider` when a provider account is linked, else the seller's choice. */
async function sellDeclaration(tenant: TenantContext, listingId: string, input: SellInput): Promise<DeclarationInput | MarketActionState> {
  const facts = await asSeller(tenant, async (tx) => {
    const l = await listingDetail(tx, listingId)
    if (!l) throw new MarketRefused('listing_not_found')
    const c = await commitmentById(tx, l.commitmentId)
    if (!c) throw new MarketRefused('commitment_not_found')
    const linked = await rows<{ linked: boolean }>(tx, raw`select provider_account_id is not null as linked from register.commitment where id = ${c.id}::uuid`)
    return { c, linked: linked[0]?.linked === true }
  })
  const channel = facts.linked ? 'direct_provider' : input.channel
  if (!channel) return invalid({ channel: 'required' })
  const a = await adapters()
  const snap = await a.attestation.poll(facts.c.id, null)
  return {
    answers: declarationAnswers(input, facts.c, snap.status === 'promotional'),
    acquisitionDate: facts.c.startsOn || null,
    channel,
    counterparty: null,
    note: input.unusual === 'yes' ? (input.note ?? null) : null,
    unusual: input.unusual ?? null,
  }
}

type SellInput = ReturnType<typeof SellSchema.parse>

export async function sellAction(_prev: MarketActionState, form: FormData): Promise<MarketActionState> {
  return marketGuarded({ action: 'listing.sell', permission: 'listing.create', schema: SellSchema, form }, async ({ session, tenant, input, audit }) => {
    requireSignableTexts(tenant)
    // The one button lists the offer, so the seat must hold both verbs (the old screen 3 asked
    // `listing.transition.listed` of its own action).
    if (!can(session, 'listing.transition.listed')) throw new MarketRefused('permission_denied', 'listing.transition.listed')
    await requireAuthorityReviewed(tenant)
    const via: Via = 'listing.sell'
    const ctx: StepCtx = { session, tenant, key: input.idempotencyKey, audit, deskHold: true, consent: sellConsentOf(tenant, session, input.locale) }

    let id = input.listingId
    if (!id) {
      const commitmentId = input.commitmentId as string
      if (input.committedRate || input.modelLocked) {
        const pre = await typedTermsRefusal(tenant, commitmentId, { committedRate: input.committedRate, modelLocked: input.modelLocked !== undefined })
        if (pre) throw new MarketRefused(pre.code, pre.detail)
      }
      if (input.modelLocked) {
        const answer = input.modelLocked
        const s = await subStep(ctx, via, 'register.commitment.save', commitmentId, () => modelLockStep(ctx, commitmentId, answer, input.lockedModels), 'commitment')
        if (s.status !== 'ok') return s
      }
      if (input.committedRate) {
        const s = await subStep(ctx, via, 'register.commitment.save', commitmentId, () => committedRateStep(ctx, commitmentId, input.committedRate as string), 'commitment')
        if (s.status !== 'ok') return s
      }
      // A saved sell term outlives a refused press (the price above the ceiling, most often):
      // the screen re-reads, so the answer arrives with the corridor and what the buyer pays
      // that the new rate gives, and without the questions the commitment has now answered.
      if (input.committedRate || input.modelLocked) revalidatePath(routes.market.transferNew)
      id = await createDraft(tenant, { commitmentId, units: input.units as string, book: input.book, price: input.price })
      await audit('listing.create', `listing:${id}`, { via, outcome: 'ok', code: 'slice_created' })
      // Every row after this one — the action's own included — names the listing (`resourceOf`).
      input.listingId = id
    }
    const listingId = id

    let facts = await factsOf(tenant, listingId)
    if (facts.state !== 'intake') throw new MarketRefused('listing_not_draft', facts.state)
    if (!facts.declared) {
      if (!input.unusual) return invalid({ unusual: 'required' })
      const d = await sellDeclaration(tenant, listingId, input)
      if ('status' in d) return d
      const s = await subStep(ctx, via, 'listing.provenance.declare', listingId, () => declareStep(ctx, listingId, d))
      if (s.status !== 'ok') return s
    }

    const checked = await runChecks(ctx, via, listingId, input.price, input.receipt)
    if (checked.kind === 'stop') return checked.state
    if (checked.kind === 'amber') {
      // The statement is signed only from the screen that showed it.
      if (input.lowPrice !== 'on') return ok('low_price_hold', undefined, sellHref({ listing: listingId }))
      const s = await subStep(ctx, via, 'screen.distress_attestation', listingId, () => distressStep(ctx, listingId))
      if (s.status !== 'ok') return s
      facts = await factsOf(tenant, listingId)
      if (facts.transferBy === null) {
        const p = await subStep(ctx, via, 'listing.wizard.precheck', listingId, () => precheckStep(ctx, listingId))
        if (p.status !== 'ok') return p
      }
    }

    const stale = await freshPoll(ctx, via, listingId)
    if (stale) return stale
    const signed = await subStep(ctx, via, 'listing.schedule.sign', listingId, () => signOfferStep(ctx, listingId))
    if (signed.status !== 'ok') return signed
    facts = await factsOf(tenant, listingId)
    return finishOffer(ctx, listingId, facts.attestation === 'needs_probe_receipt')
  })
}

/* ── discard a draft (SECURITY-R2 SEC2-038) ─────────────────────────────────────────────
   A draft at `intake` counts against the commitment's cap (08 §2.3) and had no exit the seller
   could take: one parked by a refusal that holds, or abandoned at manual review, kept its units
   out of the cap for good. `intake → withdrawn` is a free exit (0607; domain/lifecycle), taken
   through the transition service like every other move (ADR-01), in the seller's own session.
   What was filed stays filed: the signed declaration, the attempts and any review. Only a
   draft: an offer on its way to the market or listed is withdrawn by `withdrawListingAction`. */

export async function discardDraftAction(_prev: MarketActionState, form: FormData): Promise<MarketActionState> {
  return marketGuarded({ action: 'market.listing.discard', permission: 'listing.withdraw', schema: WithdrawSchema, form }, async ({ session, tenant, input }) => {
    const draft = await asSeller(tenant, (tx) => listingDetail(tx, input.listingId))
    if (!draft) throw new MarketRefused('listing_not_found')
    if (draft.state !== 'intake') throw new MarketRefused('listing_not_draft', draft.state)
    const r = await transition('listing', draft.id, 'withdrawn', transitionCtx(tenant, session, input.idempotencyKey))
    if (!r.ok) {
      const code = isMarketSellerRefusalCode(r.reasonCode) ? r.reasonCode : 'transition_refused'
      return refused(code, undefined, r.detail ? `${r.reasonCode}:${r.detail}` : r.reasonCode)
    }
    return ok('draft_discarded', undefined, sellHref({ commitment: draft.commitmentId }))
  })
}

/* ── the forward-date tripwire (20 §10; Invariant 4) ─────────────────────────────────── */

export async function requestDeliveryStartAction(_prev: MarketActionState, form: FormData): Promise<MarketActionState> {
  return marketGuarded({ action: 'listing.delivery_start.request', permission: 'listing.create', schema: DeliveryStartSchema, form }, async ({ tenant, input }) => {
    const today = clock().today()
    if (!isForwardDeliveryRequest(input.requestedOn, today)) return ok('immediate')
    await asSeller(tenant, (tx) =>
      rows(
        tx,
        raw`insert into market.future_delivery_request_log (tenant_id, requested_on, surface, note)
            values (core.current_tenant(), ${input.requestedOn}::date, 'market.listing_wizard',
                    ${`delivery start ${input.requestedOn} requested${input.listingId ? ` on listing ${input.listingId}` : ''}; refused — the market is spot (20 §10)`})`,
      ),
    )
    return refused('future_delivery_requested', undefined, input.requestedOn)
  })
}

export type { MarketActionState }
