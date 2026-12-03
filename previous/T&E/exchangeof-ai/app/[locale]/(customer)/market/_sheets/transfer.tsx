/* <TransferSheet> — one transfer, opened over the Market (`?sheet=transfer&id=`), as a RECORD
   (W2-L5; BUILD-SPEC §3.5 "Transfer sheet — the record"; DESIGN-DIRECTION T3, AM-W2-11;
   DECISIONS-SPEC §3.3 L5 buyer confirmation).

   ONE NOUN. The founder's word is "transfer", so this is one sheet whatever the id points at —
   `resolveTransfer` (lib/queries/market/transfer.ts) turns the id into the row THIS reader may
   open, under the reader's own session, and returns null for anything else: an unknown, a
   malformed and a stranger's id read the same one sentence, so the sheet never says which ids
   are real.

   THE T3 ANATOMY, top to bottom — detail is one step away, never on the first screen:
     1. the title is the record's name, `{instrument} · {region} · {side}`, and the line under it
        its ONE state chip (Round 4 · polish §1.9: RouteSheet `status`; a title carries no chip;
        the description is for screen readers only);
     2. the progress line: On offer · Buyer found · Waiting for provider · Provider approved ·
        Delivered · Paid to seller · Complete — no links, 8px hairlines, an exit ends the line
        at the exit word (components/transfers/progress-line.tsx);
     3. ONE number at 24/32, no box: the agreed price per unit (amber once settled — a
        transacted price, ADR-07), the asking price of an unmatched offer, or the units of a
        desk-brokered one; quiet, its provenance in its popover;
     4. ONE next-step sentence naming who acts, a date only when the data has one;
     5. the one action for this seat, directly under the sentence (§0.4) — or "Nothing for you
        to do." and never a disabled button. Round 4 (polish §1.9): a link act (Continue selling,
        Sign why the price is low) and the ask form's button sit in the sheet's footer
        (`footerSlot`, <SheetFooter>); the forms of components/transfers and the buyer's
        confirmation keep their place under the sentence:
            draft                          Continue selling → Sell (`resume-wizard`)
            posted, listed, listing.create Change the price (the ask form)
            amber hold, statement unsigned Sign why the price is low → Sell screen 2
            buyer, the collection failed   Retry payment
            settled, the price unsigned    Sign the agreed price
            buyer confirmation pending     the confirmation act (W2-L8's <BuyerConfirmAct>)
            rejected                       the refusal sentence; its basis in Details
     6. closed folds, each with a hint in words: Details · Proof and documents · Money ·
        History · More (the legal exits, then "Withdraw this offer…" behind its confirm).

   THE LISTING'S PANELS ARE THE SELLER'S (v4.3). The corridor, the book and the price-check
   basis are drawn from `model.listing`, which exists only when `listingDetail` answered under
   the seller's own session (`asSeller`, RLS on `market.listing`). A buyer never holds that
   row, so a buyer never sees them (`listingPanels`, unit-tested).

   PRIVACY (AM-W2-11). Before `consented` the buyer's organisation is named nowhere in this
   sheet: the seller's Details say "Named once the provider approves" (`buyerNameAfterConsent`
   answers null until then), and the history carries states and amounts, never a party name.

   Server components throughout; <RouteSheet> is the only client island and receives all of
   this as rendered children, so no gloss function and no Decimal crosses the boundary. The
   record is read once per request (`cache`): the title and the body share it. */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense, type ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { Refusal } from '@/components/app/refusal'
import { RouteSheet, SheetFooter } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { CorridorEmpty, CorridorPreview, type CorridorLabels } from '@/components/market/corridor-preview'
import { ExitsPanel } from '@/components/market/exits-panel'
import { AskForm } from '@/components/market/quote-form'
import { VendorDoor, goDoorHref } from '@/components/market/vendor-door'
import { TransferActionForm } from '@/components/transfers/action-form'
import { BuyerConfirmAct } from '@/components/transfers/buyer-confirm-act'
import { ConsentStatus } from '@/components/transfers/consent-status'
import { DeclineTransfer } from '@/components/transfers/decline-transfer'
import { EvidencePackView } from '@/components/transfers/evidence-pack-view'
import { ExecutionChecklist } from '@/components/transfers/execution-checklist'
import { ProgressLine, progressOf, type ProgressStation } from '@/components/transfers/progress-line'
import { JournalTable } from '@/components/transfers/settlements-table'
import { SettlementSummary } from '@/components/transfers/settlement-summary'
import { transferActionLabels } from '@/components/transfers/table-labels'
import { dec } from '@/domain/decimal'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { isMarketSellerRefusalCode, marketRefusalRule } from '@/lib/actions/market-seller/refusals'
import { FINAL_SLICE_STATES, legalExits } from '@/lib/actions/market-seller/rules'
import { retryFundingAction } from '@/lib/actions/transfers/consent'
import { signSettledPriceAction } from '@/lib/actions/transfers/evidence'
import { can } from '@/lib/auth/access'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { payerFundingStep, pendingPaymentAction } from '@/lib/payments/action'
import type { AppObservation } from '@/lib/fmt/figure'
import { count, withUnit, type Currency } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { LEDGER_ENTRY_KIND } from '@/lib/ledger/rules'
import { getMatch, type MatchDetail } from '@/lib/queries/market-buyer/matches'
import { asBuyerTenant, asMarketReader } from '@/lib/queries/market-buyer/sql'
import { confirmationReaderOf, documentsBySha, resolveTransfer, sheetConfirmation, slicesUnder } from '@/lib/queries/market/transfer'
import { listingPanels } from '@/lib/queries/market/transfer-listing'
import { inboxOf } from '@/lib/queries/market-seller/documents'
import { buyerNameAfterConsent, listingDetail, screenHoldOf, slicesOf, type ListingDetail, type SliceRow } from '@/lib/queries/market-seller/listings'
import { obs, priceDecimals, priceUnit, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { withdrawnAfterMatchFee } from '@/lib/queries/market-seller/reference'
import { asSeller } from '@/lib/queries/market-seller/sql'
import { chainOf, type Chain as ThreadChain } from '@/lib/queries/thread'
import { orgSettlements, type OrgJournalLine } from '@/lib/queries/transfers/org'
import { consentView, evidenceView, executionView, readerOf, settlementView } from '@/lib/queries/transfers/slice'
import { routes, withQuery } from '@/lib/routes'
import { instrumentLabel, providerLabel, regionLabel } from '@/lib/ui/labels'
import { bannerLabels, figureLabels, glosses, listingTone, sliceTone, tableLabels, type Glosses } from '../_components/labels'

type Tr = Awaited<ReturnType<typeof getTranslations>>

type SheetProps = { id: string; closeHref: string; locale: string; session: AppSession; tenant: TenantContext }

export async function TransferSheet({ id, closeHref, locale, session, tenant }: SheetProps) {
  const x = await getTranslations('transfers')
  const c = await getTranslations('common')
  return (
    <RouteSheet
      kind="transfer"
      id={id}
      closeHref={closeHref}
      /* The record's name is read before the sheet opens (one cached read, shared with the
         body): a sheet is named by what it holds, and a title has no ghost frame to stand in. */
      title={<TransferTitle id={id} tenant={tenant} />}
      status={<TransferStatus id={id} tenant={tenant} />}
      description={x('sheet.description')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      footerSlot
    >
      <Suspense key={`transfer:${id}`} fallback={<GhostRecord rows={8} cols={1} />}>
        <TransferBody id={id} closeHref={closeHref} locale={locale} session={session} tenant={tenant} />
      </Suspense>
    </RouteSheet>
  )
}

/* ── the model ────────────────────────────────────────────────────────────────────────
   Three readings of one id meet in one shape, so the render below has one path:
     · a slice, read by either party (`getMatch` — staff-shaped, filtered on the tenant);
     · the seller's own listing (`listingDetail` under the seller's session), with its live
       slice when one exists;
     · a buyer's parent over several slices of one divisible listing (the buyer cannot read
       the listing row, only its own slices). */
type Focus = {
  id: string
  state: string
  units: string
  matchedAt: string
  settledAt: string | null
  printedAt: string | null
  exitedAt: string | null
  exitReason: string | null
  fundingPending: boolean
  price: string | null
  priceCurrency: string | null
}

type Model = {
  anchor: { kind: 'slice' | 'listing'; id: string }
  side: 'offer' | 'buying' | 'selling'
  instrument: string
  provider: string | null
  region: string | null
  unit: string
  currency: string
  /** The seller's own listing, when this reader may read it. */
  listing: ListingDetail | null
  hold: Awaited<ReturnType<typeof screenHoldOf>> | null
  fee: Awaited<ReturnType<typeof withdrawnAfterMatchFee>> | null
  /** The one slice this sheet is about, if any. */
  slice: Focus | null
  /** Set only for a buyer's parent: the reader's own slices under one offer. */
  children: MatchDetail[] | null
}

function fromSliceRow(s: SliceRow): Focus {
  return {
    id: s.id, state: s.state, units: s.units, matchedAt: s.matchedAt, settledAt: s.settledAt, printedAt: s.printedAt,
    exitedAt: s.exitedAt, exitReason: s.exitReason, fundingPending: s.fundingPending, price: s.price, priceCurrency: s.priceCurrency,
  }
}

function fromMatch(m: MatchDetail): Focus {
  return {
    id: m.id, state: m.state, units: m.units, matchedAt: m.matchedAt, settledAt: m.settledAt, printedAt: m.printedAt,
    exitedAt: m.exitedAt, exitReason: m.exitReason, fundingPending: m.fundingPending, price: m.pricePerUnit, priceCurrency: m.priceCurrency,
  }
}

/** The seller's side of a listing: the row, its slices, the amber hold and the withdraw fee. */
async function sellerListing(tenant: TenantContext, listingId: string) {
  return asSeller(tenant, async (tx) => {
    const listing = await listingDetail(tx, listingId)
    if (!listing) return null
    return { listing, slices: await slicesOf(tx, listingId), hold: await screenHoldOf(tx, listingId), fee: await withdrawnAfterMatchFee(tx) }
  })
}

async function load(id: string, tenant: TenantContext): Promise<Model | null> {
  const found = await asBuyerTenant(tenant, (tx) => resolveTransfer(tx, id))
  if (!found) return null

  if (found.kind === 'slice') {
    const m = await asMarketReader((tx) => getMatch(tx, found.id, tenant.tenantId))
    if (!m) return null
    const own = m.side === 'seller' ? await sellerListing(tenant, m.listingId) : null
    return {
      anchor: { kind: 'slice', id: m.id },
      side: m.side === 'buyer' ? 'buying' : 'selling',
      instrument: m.instrument,
      provider: m.provider,
      region: own?.listing.region ?? null,
      unit: m.unit,
      currency: m.settlementCurrency,
      listing: own?.listing ?? null,
      hold: own?.hold ?? null,
      fee: own?.fee ?? null,
      slice: fromMatch(m),
      children: null,
    }
  }

  const own = await sellerListing(tenant, found.id)
  if (own) {
    const l = own.listing
    const live = own.slices.find((s) => s.exitedAt === null) ?? own.slices[own.slices.length - 1] ?? null
    return {
      anchor: { kind: 'listing', id: l.id },
      side: live ? 'selling' : 'offer',
      instrument: l.instrument,
      provider: l.provider,
      region: l.region,
      unit: l.unit,
      currency: l.settlementCurrency,
      listing: l,
      hold: own.hold,
      fee: own.fee,
      slice: live ? fromSliceRow(live) : null,
      children: null,
    }
  }

  // A buyer's parent: its own slices under one divisible offer it cannot read.
  const mine = await asBuyerTenant(tenant, (tx) => slicesUnder(tx, found.id))
  const details = (await asMarketReader((tx) => Promise.all(mine.map((s) => getMatch(tx, s.id, tenant.tenantId))))).filter((d): d is MatchDetail => d !== null)
  const first = details[0]
  if (!first) return null
  return {
    anchor: { kind: 'listing', id: found.id },
    side: 'buying',
    instrument: first.instrument,
    provider: first.provider,
    region: null,
    unit: first.unit,
    currency: first.settlementCurrency,
    listing: null,
    hold: null,
    fee: null,
    slice: null,
    children: details,
  }
}

/** One read per request: the title and the body share it. */
const loadOnce = cache(load)

/* THE BUYER'S TWO EXITS, AS THE SELLER READS THEM (SECURITY-R2 SEC2-036, hand-off H-10). A seller
   learns only that the buyer did not go ahead — never whether it declined or let the time lapse
   (D4, answer 5). The slice ends `withdrawn` after a decline and `expired` after a lapse, so the
   title chip, the progress line, the history and the sheet's own `data-state` told the seller
   exactly that. For those two exits the seller reads one word and one code everywhere. */
const BUYER_EXIT_CODE = 'buyer_did_not_go_ahead'

function buyerExitHidden(model: Model): boolean {
  const reason = model.slice?.exitReason
  return model.side === 'selling' && (reason === 'buyer_declined' || reason === 'confirmation_lapsed')
}

/** The record's current state, with its enum: the slice's when there is one, else the listing's. */
function currentOf(model: Model): { code: string; lane: 'slice' | 'listing' } | null {
  if (model.slice) return { code: model.slice.state, lane: 'slice' }
  if (model.listing) return { code: model.listing.state, lane: 'listing' }
  const last = model.children?.[model.children.length - 1]
  return last ? { code: last.state, lane: 'slice' } : null
}

/* ── the title: the record's name and its one chip ───────────────────────────────── */

/** The sheet's NAME, and nothing else (Round 4 · polish §1.9). */
async function TransferTitle({ id, tenant }: { id: string; tenant: TenantContext }) {
  const [x, root] = await Promise.all([getTranslations('transfers'), getTranslations()])
  const model = await loadOnce(id, tenant)
  if (!model) return <>{x('sheet.title')}</>
  return <>{[instrumentLabel(root, model.instrument), model.region ? regionLabel(root, model.region) : null, x(`sheet.side.${model.side}`)].filter(Boolean).join(' · ')}</>
}

/** The line under the name: the record's ONE state chip (RouteSheet `status`, Round 4 · §1.9). */
async function TransferStatus({ id, tenant }: { id: string; tenant: TenantContext }) {
  const [x, g] = await Promise.all([getTranslations('transfers'), glosses()])
  const model = await loadOnce(id, tenant)
  const now = model ? currentOf(model) : null
  if (!model || !now) return null
  if (buyerExitHidden(model)) return <StateChip code={BUYER_EXIT_CODE} gloss={x('exitReason.buyerDidNotGoAhead')} tone={sliceTone('withdrawn')} />
  return now.lane === 'slice' ? <StateChip code={now.code} gloss={g.slice(now.code)} tone={sliceTone(now.code)} /> : <StateChip code={now.code} gloss={g.listing(now.code)} tone={listingTone(now.code)} />
}

/* ── the body ─────────────────────────────────────────────────────────────────────────── */

/** A template with `{key}` placeholders, each filled with a node — word order is the locale's. */
function fill(template: string, parts: Record<string, ReactNode>): ReactNode {
  const out: ReactNode[] = []
  let rest = template
  let i = 0
  for (;;) {
    const m = /\{([A-Za-z0-9_]+)\}/.exec(rest)
    if (!m) break
    out.push(rest.slice(0, m.index))
    out.push(<span key={`p${i++}`}>{parts[m[1]!] ?? m[0]}</span>)
    rest = rest.slice(m.index + m[0].length)
  }
  out.push(rest)
  return <>{out}</>
}

async function TransferBody({ id, closeHref, locale, session, tenant }: SheetProps) {
  const methodHref = `/${locale}${routes.method}`
  const [x, c, m, sell, st, g, fl, root] = await Promise.all([
    getTranslations('transfers'),
    getTranslations('common'),
    getTranslations('market-common'),
    getTranslations('market-seller'),
    getTranslations('states'),
    glosses(),
    figureLabels(),
    getTranslations(),
  ])

  const model = await loadOnce(id, tenant)
  // Not found is still the record sheet: it carries the record's marker (e2e/budgets.ts S03).
  if (!model) {
    return (
      <div data-template="record">
        <EmptyState sentence={m('sheet.notFound')} />
      </div>
    )
  }

  const may = (p: Parameters<typeof can>[1]) => can(session, p)
  const now = clock().iso()
  const { listing: l, slice } = model
  const reader = readerOf(session)
  const confirmReader = slice ? confirmationReaderOf(model.side, may('quote.accept')) : null

  const [chain, consent, execution, settlement, evidence, buyerName, confirmation, org] = await Promise.all([
    chainOf(model.anchor, tenant),
    slice && reader ? consentView(reader, slice.id) : null,
    slice && reader ? executionView(reader, slice.id) : null,
    slice && reader ? settlementView(reader, slice.id) : null,
    slice && reader ? evidenceView(reader, { sliceId: slice.id }) : null,
    slice && model.side === 'selling' ? buyerNameAfterConsent(tenant, slice.id) : null,
    slice ? asBuyerTenant(tenant, (tx) => sheetConfirmation(tx, slice.id, confirmReader)) : null,
    slice && reader ? orgSettlements(reader) : null,
  ])
  const documents = evidence ? await asBuyerTenant(tenant, (tx) => documentsBySha(tx, evidence.items.map((i) => i.sha256 ?? ''))) : []

  /* ── 3 · the one number ─────────────────────────────────────────────────────────── */
  const qd = quantityDecimals(model.unit)
  const qu = quantityUnit(model.unit)
  const pd = priceDecimals(model.unit)
  const unitsText = (v: string) => `${withUnit(v, qu, qd)}${model.unit !== 'USD' ? ` ${model.unit}` : ''}`
  let head: AppObservation
  let caption: string
  if (slice) {
    const cur = slice.priceCurrency ?? model.currency
    // Only a SETTLED price is a transaction (ADR-07: amber means we saw it); until then it is
    // the agreed quote. A transacted figure carries n = 1 — one transaction.
    head = obs(slice.price, {
      unit: priceUnit(model.unit, cur),
      decimals: pd,
      observedAt: slice.settledAt ?? slice.matchedAt,
      sourceKind: slice.settledAt ? 'transacted' : 'quote',
      method: '#corridor',
      n: slice.settledAt ? 1 : undefined,
    })
    caption = x('sheet.priceCaption', { units: unitsText(slice.units) })
  } else if (l && l.ask) {
    head = obs(l.ask, { unit: priceUnit(l.unit, l.askCurrency ?? l.settlementCurrency), decimals: pd, observedAt: l.screenedAt ?? l.intakeAt, sourceKind: 'quote', method: '#screen' })
    caption = x('sheet.askCaption')
  } else if (l) {
    head = obs(l.units, { unit: qu, decimals: qd, observedAt: l.intakeAt, sourceKind: 'derived', quality: 'measured', method: '#market' })
    caption = x('sheet.unitsCaption')
  } else {
    // A buyer's parent: the units it holds across its parts of the offer — a sum of its own
    // slices in one instrument unit (Decimal, never a JS number — rule 3), `n` = the parts.
    const parts = model.children ?? []
    const total = parts.reduce((sum, d) => sum.plus(dec(d.units)), dec(0))
    head = obs(parts.length > 0 ? total.toString() : null, { unit: qu, decimals: qd, observedAt: now, sourceKind: 'derived', quality: 'measured', method: '#market', n: parts.length })
    caption = x('sheet.partsCaption')
  }

  /* ── 4 and 5 · the next step and the one action ─────────────────────────────────── */
  const liveSlice = slice && slice.exitedAt === null ? slice : null
  const exits = l ? legalExits(l.state, liveSlice ? { state: liveSlice.state as SliceRow['state'] } : null) : []
  const final = slice ? FINAL_SLICE_STATES.includes(slice.state as SliceRow['state']) : false
  const exitGloss: Record<string, string> = {}
  for (const e of exits) exitGloss[`${e.kind}:${e.to}`] = e.kind === 'listing' ? g.listing(e.to) : g.slice(e.to)
  const panels = l ? listingPanels(l) : null
  const corridor = panels?.corridor ?? null
  const corridorLabels = corridor ? corridorLabelsOf(sell, c) : null
  const refusalLabels = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }
  /* Every date this sheet's sentences name is an INSTANT (timestamptz → ISO ending in Z), never a
     civil date: the buyer's deadline (`due_at`, the end of `due_on` in the buyer's own time zone,
     0606), the payout hold, and when the buyer decided. `dateOnly` throws on an instant, and the
     sheet fell to the error page for every pending confirmation. A deadline and a hold are read to
     the minute — as Home's row and the reminder mail print the same deadline, and because the UTC
     day of the end of a day elsewhere can be the next one; a decision by its UTC day, as the
     commitment page prints a check's decision. */
  const until = (iso: string) => <Stamp iso={iso} />
  const onDay = (iso: string) => <Stamp iso={iso} mode="date" />

  const amberHeld = l !== null && l.screenBand === 'amber' && model.hold?.reviewId && !model.hold.outcome
  /* The settled price is SIGNED when both parties have signed it (20 §9: its envelope is
     countersigned) — not when its document exists. `settle` creates the document and its
     two-party envelope at payout (ensureSettledPriceEnvelope), so the pack's `settledPrice` item
     is present before anyone has signed, and reading presence as "signed" meant no party was
     ever offered Sign (closing gate, the walkthrough's step 8). The envelope is read the way
     /market/documents/[id] reads it — the person's own inbox row for it (`inboxOf`): whether it
     names this person, and whether they have signed. A printed slice's pack was completed,
     which needs the countersignature (completeEvidencePack), so it is signed by definition. */
  const priceSha = evidence?.items.find((i) => i.key === 'settledPrice')?.sha256?.trim() || null
  const priceEnvelope =
    priceSha && slice?.state === 'settled' ? ((await inboxOf(tenant)).find((r) => r.envelopeId !== null && r.sha256 === priceSha) ?? null) : null
  const settledPriceSigned = slice?.state === 'printed' || evidence?.complete === true || priceEnvelope?.envelopeState === 'countersigned'
  const mySettledPriceTurn = priceEnvelope !== null && priceEnvelope.myRole !== null && !priceEnvelope.iHaveSigned && priceEnvelope.envelopeState !== 'declined'
  const pending = confirmation?.state === 'pending' ? confirmation : null

  let next: ReactNode = null
  let action: ReactNode = null
  if (!l && !slice) {
    // A buyer's parent: each part is its own transfer, listed in Details.
    next = null
  } else if (!slice && l) {
    if (l.state === 'intake') {
      next = x('sheet.next.draft')
      if (may('listing.create')) {
        action = (
          <SheetFooter>
            <Button asChild>
              <Link href={withQuery(routes.market.transferNew, { listing: l.id })} data-testid="resume-wizard">
                {x('sheet.continueSale')}
              </Link>
            </Button>
          </SheetFooter>
        )
      }
    } else if (amberHeld) {
      const unsigned = model.hold?.distressSignedAt === null
      next = unsigned ? x('sheet.next.amber') : x('sheet.next.amberReview')
      if (unsigned && may('listing.create')) {
        action = (
          <SheetFooter>
            <Button asChild>
              <Link href={withQuery(routes.market.transferNew, { listing: l.id, step: 'price' })} data-testid="explain-price">
                {c('work.action.explainPrice')}
              </Link>
            </Button>
          </SheetFooter>
        )
      }
    } else if (l.state === 'listed') {
      next = x('sheet.next.listed')
      if (l.priceMode === 'posted' && may('listing.create')) {
        action = (
          <AskForm
            listingId={l.id}
            defaultAsk={l.ask ?? undefined}
            labels={{ submit: x('sheet.changePrice'), submitting: sell('wizard.submitting'), banner: await bannerLabels(), price: sell('wizard.screen.priceAsk'), priceHint: sell('wizard.screen.priceHint') }}
          />
        )
      }
    } else if (l.state === 'rejected') {
      next = x('sheet.next.rejected')
      if (l.exitReason) {
        action = (
          <div data-testid="rejection">
            <Refusal
              code={l.exitReason}
              rule={isMarketSellerRefusalCode(l.exitReason) ? marketRefusalRule(l.exitReason) : l.exitReason}
              message={isMarketSellerRefusalCode(l.exitReason) ? sell(`refusals.${l.exitReason}`) : sell('codes.fallback')}
              labels={refusalLabels}
            />
          </div>
        )
      }
    } else if (l.state === 'withdrawn' || l.state === 'expired') {
      next = x('sheet.next.ended')
    } else {
      next = x('sheet.next.checks')
    }
  } else if (slice) {
    if (slice.exitedAt !== null || ['withdrawn', 'expired', 'refused', 'failed_execution', 'refunded'].includes(slice.state)) {
      next = x('sheet.next.ended')
    } else if (slice.state === 'matched' && pending) {
      /* The seller reads the buyer's deadline as a DATE (SEC2-036, 0608): the instant is the end
         of that day in the buyer's own time zone, and would tell the seller where the buyer is. */
      const due = pending.reader === 'seller' ? <Stamp iso={pending.dueOn} mode="dateOnly" /> : until(pending.dueAt)
      if (pending.reader === 'holder') {
        next = fill(x.raw('sheet.next.confirmTerms') as string, { date: due })
        action = <BuyerConfirmAct confirmation={pending} sliceId={slice.id} locale={locale as Locale} />
      } else if (pending.reader === 'buyer') {
        next = fill(x.raw('sheet.next.awaitingYourCompany') as string, { date: due, names: listOf(pending.names ?? [], locale as Locale, 'disjunction') })
      } else {
        next = fill(x.raw('sheet.next.awaitingBuyer') as string, { date: due })
      }
    } else if (slice.state === 'matched') {
      next = x('sheet.next.matched')
    } else if (payerFundingStep(slice.state, slice.fundingPending, model.side)) {
      /* Round 4 · Part 3 (lane L3b): a collection the bank wants the payer to confirm (3-D Secure, `requires_action`)
         is not retried — the payer confirms it on the processor's page, by a plain anchor to `/go/payment-action`
         (lib/payments/action.ts), and comes back to this sheet. The slice WAITS at `consent_requested` with
         `funding_pending` (0606: `consented` only once the funds are collected), so this is tested before the plain
         `consent_requested` step. */
      const confirm = may('quote.accept') ? await pendingPaymentAction(slice.id, tenant.tenantId, session.userId) : null
      if (confirm) {
        next = x('sheet.next.fundingAction')
        action = (
          <VendorDoor href={goDoorHref(locale as Locale, 'payment-action', slice.id)} purpose="payment-action" size="default" variant="default">
            {x('sheet.confirmPayment')}
          </VendorDoor>
        )
      } else {
        next = x('sheet.next.funding')
        if (may('quote.accept')) {
          const retry = await transferActionLabels(c('work.action.retryPayment'))
          action = <TransferActionForm action={retryFundingAction} sliceId={slice.id} labels={retry.labels} reasons={retry.reasons} />
        }
      }
    } else if (slice.state === 'consent_requested') {
      next = x('sheet.next.consentRequested')
    } else if (slice.state === 'consented') {
      next = x('sheet.next.consented')
    } else if (slice.state === 'executed') {
      const hold = settlement?.holdUntil && settlement.holdUntil > now ? settlement.holdUntil : null
      next = hold ? fill(x.raw('sheet.next.held') as string, { date: until(hold) }) : x('sheet.next.executed')
    } else if ((slice.state === 'settled' || slice.state === 'printed') && !settledPriceSigned) {
      // Offered only to a person the envelope names who has not signed yet — the action refuses
      // anyone else (`not_a_signer`, SEC-005), so a button for them would only lead to a refusal.
      const maySign = mySettledPriceTurn && (may('signature.sign') || may('quote.accept'))
      next = maySign ? x('sheet.next.sign') : x('sheet.next.settled')
      if (maySign) {
        const sign = await transferActionLabels(x('settlement.sign'))
        action = <TransferActionForm action={signSettledPriceAction} sliceId={slice.id} labels={sign.labels} reasons={sign.reasons} />
      }
    } else if (slice.state === 'settled') {
      next = x('sheet.next.settled')
    } else if (slice.state === 'printed') {
      next = x('sheet.next.printed')
    }
  }

  /* ── 6 · the folds ────────────────────────────────────────────────────────────────── */
  const details: KeyValueItem[] = []
  if (model.provider) details.push({ label: x('sheet.provider'), value: providerLabel(root, model.provider) })
  details.push({ label: x('sheet.currency'), value: model.currency })
  if (l && l.book === 'try_domestic') details.push({ label: sell('wizard.sign.book'), value: <span data-code={l.book}>{g.book(l.book)}</span> })
  if (slice) {
    details.push({ label: x('sheet.units'), value: <Figure o={obs(slice.units, { unit: qu, decimals: qd, observedAt: slice.matchedAt, sourceKind: 'derived', quality: 'measured', method: '#market' })} where="market:sheet:transfer:units" labels={fl} methodHref={methodHref} /> })
    details.push({ label: sell('detail.matchedAt'), value: <Stamp iso={slice.matchedAt} /> })
  } else if (l) {
    // "Units available" only while nothing is matched (AM-W2-11).
    details.push({ label: sell('detail.unitsAvailable'), value: <Figure o={obs(l.unitsAvailable, { unit: qu, decimals: qd, observedAt: now, sourceKind: 'derived', quality: 'measured', method: '#market' })} where="market:sheet:transfer:available" labels={fl} methodHref={methodHref} /> })
  }
  if (l) {
    details.push({ label: sell('listings.col.transferBy'), value: l.transferBy ? <Stamp iso={l.transferBy} mode="dateOnly" /> : '—' })
    details.push({ label: sell('listings.col.priceMode'), value: g.priceMode(l.priceMode) })
    if (l.corridorStatus) details.push({ label: sell('listings.col.corridor'), value: g.corridor(l.corridorStatus) })
  }
  if (slice && model.side === 'selling') {
    details.push({
      label: sell('detail.buyer'),
      value: buyerName ? <span data-testid="buyer-name">{buyerName}</span> : <span className="text-muted-foreground" data-testid="buyer-anonymised">{sell('detail.buyerAnonymised')}</span>,
    })
  }
  if (slice?.exitReason) {
    /* The buyer's confirmation (D4): a seller learns only that the buyer did not go ahead —
       never whether it declined or let the time lapse, nor why (answer 5). */
    const buyerExit = slice.exitReason === 'buyer_declined' || slice.exitReason === 'confirmation_lapsed'
    const word = buyerExit ? (model.side === 'selling' ? x('exitReason.buyerDidNotGoAhead') : x(`exitReason.${slice.exitReason}`)) : g.reason(slice.exitReason)
    details.push({ label: x('sheet.exitReason'), value: <span data-code={model.side === 'selling' && buyerExit ? BUYER_EXIT_CODE : slice.exitReason}>{word}</span> })
  }

  const detailsHint = model.provider ? providerLabel(root, model.provider) : null
  const lastEvent = chain ? [...chain.events].sort((a, b) => (a.at < b.at ? 1 : -1))[0] : undefined
  // SEC2-036: the seller's reading of the buyer's two exits is one word and one code (above).
  const hideBuyerExit = buyerExitHidden(model)
  const stations = progressOf({ listing: l?.state ?? null, slice: slice?.state ?? (model.children?.[model.children.length - 1]?.state ?? null), reached: chain ? chain.events.filter((e) => e.lane === 'slice' || e.lane === 'listing').map((e) => e.to) : [] })

  return (
    <div className="flex flex-col gap-5" data-transfer-sheet data-template="record" data-kind={model.anchor.kind} data-state={hideBuyerExit ? BUYER_EXIT_CODE : (currentOf(model)?.code ?? undefined)}>
      <ProgressLine
        stations={hideBuyerExit ? stations.map((s) => (s.state === 'exit' ? { ...s, key: BUYER_EXIT_CODE } : s)) : stations}
        labels={{
          label: x('sheet.progress.label'),
          word: (s: ProgressStation) =>
            s.key === BUYER_EXIT_CODE ? x('exitReason.buyerDidNotGoAhead') : s.lane === 'progress' ? x(`sheet.progress.${PROGRESS_WORD[s.key] ?? 'onOffer'}`) : s.lane === 'slice' ? g.slice(s.key) : g.listing(s.key),
          stepOf: (n, total, station) => x('sheet.progress.stepOf', { n: count(n), total: count(total), station }),
          next: (station) => x('sheet.progress.next', { station }),
        }}
      />

      <div data-sheet-number="">
        <div className="text-display font-semibold">
          <Figure o={head} where="market:sheet:transfer:headline" labels={fl} methodHref={methodHref} />
        </div>
        <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{caption}</p>
      </div>

      {next !== null || action !== null ? (
        <div className="flex flex-col gap-3" data-sheet-actions>
          {action === null ? <p className="m-0 text-body" data-sheet-nothing="">{x('sheet.nothing')}</p> : null}
          {next !== null ? (
            <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
              {next}
            </p>
          ) : null}
          {action}
          {confirmation?.state === 'confirmed' && confirmation.decidedByName && confirmation.decidedAt ? (
            /* The buyer's side reads who confirmed and when, with the signed document; the
               seller's reading carries neither (lib/queries/market/buyer-confirmation.ts). */
            <p className="m-0 text-footnote text-muted-foreground" data-buyer-confirmed="">
              {fill(x.raw('buyerConfirm.done') as string, { name: confirmation.decidedByName, date: onDay(confirmation.decidedAt) })}
              {confirmation.documentId ? (
                <>
                  {' '}
                  <InlineLink href={routes.market.document(confirmation.documentId)}>{x('buyerConfirm.viewDocument')}</InlineLink>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="details" summary={x('sheet.fold.details')} hint={detailsHint}>
          <div className="flex flex-col gap-4">
            <KeyValueList bordered={false} items={details} />
            {model.children ? <Children rows={model.children} closeHref={closeHref} g={g} fl={fl} x={x} /> : null}
            {l && corridor?.status === 'open' && corridorLabels ? (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-footnote text-muted-foreground">{sell('detail.corridorAtListing')}</p>
                <CorridorPreview basis={corridor.basis} settlementCurrency={l.settlementCurrency} unit={l.unit} computedAt={corridor.computedAt} labels={corridorLabels} figureLabels={fl} where="market:sheet:transfer:corridor" methodHref={methodHref} />
              </div>
            ) : null}
            {l && l.state === 'rejected' && corridor?.status === 'empty' && corridorLabels ? (
              <CorridorEmpty basis={corridor.basis} settlementCurrency={l.settlementCurrency} unit={l.unit} computedAt={corridor.computedAt} labels={corridorLabels} figureLabels={fl} where="market:sheet:transfer:corridor-empty" methodHref={methodHref} />
            ) : null}
            {panels?.screenBasis ? (
              <Fold name="screen-basis" summary={m('sheet.screenBasisFold')}>
                {/* Wrapped, never scrolled sideways (ui-rules §2). */}
                <pre className="m-0 font-mono text-caption whitespace-pre-wrap break-words" data-testid="screen-basis">
                  {panels.screenBasis}
                </pre>
              </Fold>
            ) : null}
          </div>
        </Fold>

        {slice ? (
          <Fold name="proof" summary={x('sheet.fold.proof')} hint={evidence?.complete ? x('sheet.hint.proofComplete') : x('sheet.hint.proofPending')}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-4" data-testid="transfer-widgets">
                <ConsentStatus view={consent} methodHref={methodHref} />
                <ExecutionChecklist view={execution} />
              </div>
              <EvidencePackView
                view={evidence}
                methodHref={methodHref}
                variant="summary"
                jsonHref={evidence ? `/${locale}${routes.market.evidenceJson(evidence.packId)}` : undefined}
                documents={documents.map((d) => ({ id: d.id, name: g.document(d.kind), href: routes.market.document(d.id) }))}
              />
            </div>
          </Fold>
        ) : null}

        {slice && settlement ? (
          <Fold name="money" summary={x('sheet.fold.money')}>
            <div className="flex flex-col gap-4">
              <SettlementSummary view={settlement} methodHref={methodHref} />
              <SliceLedger lines={(org?.journal ?? []).filter((j) => j.sliceId === slice.id)} observedAt={org?.observedAt ?? now} x={x} st={st} />
            </div>
          </Fold>
        ) : null}

        {chain && chain.events.length > 0 ? (
          <Fold name="history" summary={x('sheet.fold.history')} hint={lastEvent ? <Stamp iso={lastEvent.at} mode="date" /> : null}>
            <History chain={chain} c={c} x={x} gloss={(lane, code) => st(`${lane}.${code}`)} hideBuyerExit={hideBuyerExit} />
          </Fold>
        ) : null}

        {l || (pending && pending.reader === 'holder' && slice) ? (
          <Fold name="more" summary={x('sheet.fold.more')}>
            <div className="flex flex-col gap-4">
              {pending && pending.reader === 'holder' && slice ? <DeclineTransfer confirmation={pending} sliceId={slice.id} locale={locale as Locale} /> : null}
              {l ? (
                <ExitsPanel
                  bare
                  listingId={l.id}
                  exits={exits}
                  final={final}
                  canWithdraw={may('listing.withdraw')}
                  buyerCosts={model.fee ? { amount: model.fee.amount, currency: model.fee.currency, provenanceTag: model.fee.provenanceTag } : null}
                  labels={{
                    title: sell('exits.title'), none: sell('exits.none'), final: sell('exits.final'),
                    money: {
                      nothing_collected: m('exitMoney.nothing_collected'), free: m('exitMoney.free'), seller_pays_buyer_costs: m('exitMoney.seller_pays_buyer_costs'),
                      refund_in_full_no_fee: m('exitMoney.refund_in_full_no_fee'), no_fee: m('exitMoney.no_fee'), buyer_refunded_seller_no_fee: m('exitMoney.buyer_refunded_seller_no_fee'),
                    },
                    gloss: exitGloss,
                    withdraw: x('withdraw.trigger'), withdrawConfirm: x('withdraw.confirm'), withdrawing: sell('wizard.submitting'),
                    costsTitle: sell('exits.costsTitle'), costsConfirm: sell('exits.costsConfirm'), costsTag: sell('exits.costsTag'),
                    notFinal: c('figure.founderInput'),
                    confirmTitle: x('withdraw.title'), confirmConsequence: sell('exits.confirmConsequence'), cancel: sell('exits.cancel'),
                    banner: await bannerLabels(),
                  }}
                />
              ) : null}
            </div>
          </Fold>
        ) : null}
      </div>
    </div>
  )
}

/** The progress stations' words (`transfers.sheet.progress.*`), by the code each stands for. */
const PROGRESS_WORD: Record<string, string> = {
  listed: 'onOffer',
  matched: 'buyerFound',
  consent_requested: 'waiting',
  consented: 'approved',
  executed: 'delivered',
  settled: 'paid',
  printed: 'complete',
}

/** The corridor's words — the same keys the retired listing record passed. */
function corridorLabelsOf(sell: Tr, c: Tr): CorridorLabels {
  return {
    corridor: { floor: c('corridor.floor'), ceiling: c('corridor.ceiling'), fee: c('corridor.fee'), empty: c('corridor.empty'), settlement: c('corridor.settlement'), usdRef: c('corridor.usdRef') },
    ceiling: sell('corridor.ceiling'), floor: sell('corridor.floor'), sellerFee: sell('corridor.sellerFee'), buyerFee: sell('corridor.buyerFee'),
    providerBilling: sell('corridor.providerBilling'), netAtCeiling: sell('corridor.netAtCeiling'), netAtFloor: sell('corridor.netAtFloor'),
    allInAtCeiling: sell('corridor.allInAtCeiling'), allInAtFloor: sell('corridor.allInAtFloor'), listRate: sell('corridor.listRate'),
    perUnit: sell('corridor.perUnit'), basisTitle: sell('corridor.basisTitle'), basisKind: sell('corridor.basisKind'), basisRate: sell('corridor.basisRate'),
    basisDate: sell('corridor.basisDate'), basisSource: sell('corridor.basisSource'), derivedWidens: sell('corridor.derivedWidens'), fx: sell('corridor.fx'),
    exitCostUnknown: sell('corridor.exitCostUnknown'), useValue: sell('corridor.useValue'), feeSchedule: sell('corridor.feeSchedule'),
    emptyMessage: sell('refusals.corridor_empty'), gap: sell('corridor.gap'), moversTitle: sell('corridor.moversTitle'), moverWaiver: sell('corridor.moverWaiver'),
    moverWaiverOpens: sell('corridor.moverWaiverOpens'), moverWaiverStillEmpty: sell('corridor.moverWaiverStillEmpty'), moverList: sell('corridor.moverList'),
    moverExit: sell('corridor.moverExit'), moverExitNotApplicable: sell('corridor.moverExitNotApplicable'),
    refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
  }
}

/* ── the money: this transfer's ledger lines ─────────────────────────────────────────── */

async function SliceLedger({ lines, observedAt, x, st }: { lines: OrgJournalLine[]; observedAt: string; x: Tr; st: Tr }) {
  if (lines.length === 0) return null
  const kind = Object.fromEntries(LEDGER_ENTRY_KIND.map((k) => [k, x(`entryKind.${k}`)])) as Record<(typeof LEDGER_ENTRY_KIND)[number], string>
  const reason = Object.fromEntries(['withdrawn', 'expired', 'refused', 'failed_execution', 'refunded'].map((k) => [k, st(`slice.${k}`)]))
  return (
    <div data-slice-ledger="">
      <JournalTable
        rows={lines}
        observedAt={observedAt}
        where="market:sheet:transfer:ledger"
        density="compact"
        labels={{
          posted: x('settlementsPage.col.posted'),
          entry: x('settlementsPage.col.entry'),
          account: x('settlementsPage.col.account'),
          debit: x('settlementsPage.col.debit'),
          credit: x('settlementsPage.col.credit'),
          reversal: x('settlementsPage.reversal'),
          caption: x('settlementsPage.journalCaption'),
        }}
        tableLabels={await tableLabels()}
        entryGlosses={{ kind, reason, refundBecause: x.raw('settlementsPage.refundBecause') as string }}
      />
    </div>
  )
}

/* ── the history ─────────────────────────────────────────────────────────────────────────
   Grey rows, newest first (T3): every transition writes a ladder row AND an audit row named
   `…transition…`; the ladder row is the better telling, so the audit copies go. A state is its
   word, never a chip (a timeline is grey, ui-rules §9); an audit row with no word of its own
   reads as its lane ("Record"), the code in `title` and `data-code`. */
function History({
  chain,
  c,
  x,
  gloss,
  hideBuyerExit = false,
}: {
  chain: ThreadChain
  c: Tr
  x: Tr
  gloss: (lane: 'listing' | 'slice', code: string) => string
  /** SEC2-036: the seller's history names the buyer's exit, never which of the two it was. */
  hideBuyerExit?: boolean
}) {
  const events = chain.events
    .filter((e) => !(e.lane === 'audit' && /^(listing|slice)\.transition\./.test(e.to)))
    .map((e) =>
      hideBuyerExit && ((e.lane === 'slice' && (e.to === 'withdrawn' || e.to === 'expired')) || (e.lane === 'audit' && e.to.startsWith('slice.buyer_')))
        ? { ...e, to: BUYER_EXIT_CODE }
        : e,
    )
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
  const word = (lane: string, code: string): string => {
    if (code === BUYER_EXIT_CODE) return x('exitReason.buyerDidNotGoAhead')
    if (lane === 'listing' || lane === 'slice') return gloss(lane, code)
    if (lane === 'payment' && x.has(`state.${code}`)) return x(`state.${code}`)
    return c(`thread.lane.${lane}`)
  }
  return (
    <ol className="m-0 list-none p-0" data-history="">
      {events.map((e, i) => (
        <li key={`${e.lane}-${e.subjectId}-${e.at}-${e.to}-${i}`} className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 text-footnote text-muted-foreground last:border-b-0">
          <span className="text-foreground" data-code={e.to} title={e.to}>
            {word(e.lane, e.to)}
          </span>
          {e.amount && e.currency ? <Money v={e.amount} currency={e.currency as Currency} decimals={2} /> : null}
          <span className="ml-auto whitespace-nowrap">
            <Stamp iso={e.at} />
          </span>
        </li>
      ))}
    </ol>
  )
}

/* ── a buyer's parent ────────────────────────────────────────────────────────────────────
   One divisible offer the buyer took more than one part of. Each part is its own transfer
   and opens its own sheet; the link keeps the Market's state (`closeHref` is the current URL
   without sheet/id). The figure is a SIBLING of the link — a figure inside a link is
   nested-interactive. */
function Children({
  rows,
  closeHref,
  g,
  fl,
  x,
}: {
  rows: MatchDetail[]
  closeHref: string
  g: Glosses
  fl: Awaited<ReturnType<typeof figureLabels>>
  x: Tr
}) {
  return (
    <section aria-labelledby="transfer-children" className="flex flex-col gap-2">
      <h3 id="transfer-children" className="m-0 text-footnote font-medium">
        {x('sheet.slices')}
      </h3>
      <ul className="m-0 list-none rounded-lg border p-0">
        {rows.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 border-b px-3 py-2 last:border-b-0 hover:bg-muted">
            <Link href={withQuery(closeHref, { sheet: 'transfer', id: d.id })} scroll={false} data-slice-id={d.id} className="font-medium text-foreground transition-colors hover:text-muted-foreground">
              {x('sheet.sliceOf', { instrument: g.instrument(d.instrument) })} · <Stamp iso={d.matchedAt} mode="date" />
            </Link>
            <FigureCell
              o={obs(d.units, { unit: quantityUnit(d.unit), decimals: quantityDecimals(d.unit), observedAt: d.matchedAt, sourceKind: 'derived', quality: 'measured', method: '#market' })}
              column={{ unit: quantityUnit(d.unit), decimals: quantityDecimals(d.unit) }}
              where="market:sheet:transfer:child-units"
              labels={fl}
            />
            <span className="ml-auto text-footnote text-muted-foreground">{g.slice(d.state)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
