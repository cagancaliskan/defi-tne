/* The buyer's confirmation of a Mode 1 price and units — the core (founder decision 4, D4;
   founder answer Q-F5; decisions/buyer-confirm.md §4.3; migration 0606).

   A buyer organisation may choose — an option, off by default — that the desk asks the provider
   only after a person who can BUY for it has confirmed the exact price, units and currency of a
   Mode 1 match. When it is on, three layers hold the line: the 0606 trigger on
   `market.consent_request`, the `g_consent_requested` guard, and `requireBuyerConfirmed` at the
   consent door (./consent.ts). This file is everything else:

     · the three seams `createMatch` (./match.ts, never edited here) calls — `buyerConfirmationGate`
       after the buyer's eligibility (under the policy's shared advisory lock; `buyer_confirmer_missing`
       when it is on and nobody can buy now), `openBuyerConfirmation` in the match's transaction
       (due in two business days, the buyer's calendar) and `noticeMatched` after the commit (the
       information mail on the off path, the request to confirm on the on path);
     · `confirmBuyerTerms` — the signed act: the terms and the exact words the buyer saw, checked
       again; a canonical document under the BUYER carrying the terms, the words, their version,
       locale and sha256 and the signer; a one-party Esign envelope clicked by that same person;
     · `declineBuyerTerms` — `matched → withdrawn` (`buyer_declined`): no cost, fees voided, the
       units back on offer; one neutral mail to the seller;
     · the mails of the three reminders (Q-F5) and of the lapse (./exits.ts `lapseConfirmation`,
       lib/jobs/transfers.ts).

   DESK DEALS ONLY (Round 3 · Stage 5, founder 9 Oct 2026; ADR-0015). Posted offers are the
   default now, and on a posted offer pressing Buy is the confirmation: `buyerConfirmationApplies`
   answers false for every mode but `desk`, so a lift opens no window, sends no reminder and the
   letter goes to the provider inside the buyer's own request (`liftPostedOffer`, ./match.ts).

   LEAST DATA (answer 5). Both acts run on the BUYER's audit chain (the operation's actor is the
   buyer's person); the seller learns only that the buyer did not go ahead, never who decided or
   why. No mail carries a price, a counterparty or a name other than the recipient's own, and none
   carries a link to act on (SEC-039): "open Exchange of AI yourself". */
import type { Json } from '@/domain/audit'
import { dec, type Decimal } from '@/domain/decimal'
import type { PriceMode } from '@/domain/enums'
import { calendarForResidency, confirmationDueOn, confirmationLapsed } from '@/domain/lifecycle/clocks'
import type { ConfirmationReminderStage } from '@/domain/lifecycle/clocks'
import { DECLINE_REASONS, type BuyerConfirmationState, type DeclineReason } from '@/domain/lifecycle/buyer-confirmation'
import { adapters } from '@/adapters'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { stamp } from '@/lib/fmt/fmt-v0'
import { log } from '@/lib/log'
import { authorityFor } from '@/lib/auth/roles'
import { transition } from '@/lib/actions/lifecycle/transition'
import { signerFor } from '@/lib/queries/market-seller/documents'
import { one, raw, rows, toIso, toIsoDate, type Tx } from '@/lib/queries/transfers/sql'
import { confirmationText, type ConfirmationLocale } from '@/lib/transfers/confirmation-text'
import enMarket from '@/messages/en/market-common.json'
import trMarket from '@/messages/tr/market-common.json'
import { assertSliceActor, jobActor, sliceParties, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { loadSliceFull, money6, mustTransition, recordDocument, requireSlice } from './common'
import { buyerConfirmationConsent, signEnvelope } from './signing'
import { voidFees } from './fees'
import { onePersonBothSides } from './settlement'

type Out = Record<string, string | number | boolean | null>

/** The document kind the signed act is filed as, under the buyer (0606 §4 checks it). */
export const BUYER_CONFIRMATION_DOCUMENT_KIND = 'buyer_price_confirmation'

/** The advisory lock `createMatch` (shared) and the setting (exclusive) take for one buyer. */
export function policyLockKey(buyerTenantId: string): string {
  return `buyer_confirmation_policy:${buyerTenantId}`
}

/* ── who is told ───────────────────────────────────────────────────────────────────────── */

/** `audience` (#49, Round 4 · Part 2): who the mail speaks to — a person acting for themselves
 *  (`core.tenant.account_kind = 'personal'`) or an organisation. The four transfer.* mails with an
 *  `{audience, select, personal {…} other {…}}` branch read it; absent reads as the company. */
export type Person = { userId: string; name: string; email: string; locale: 'en' | 'tr'; audience?: MailAudience }

export type MailAudience = 'personal' | 'company'

type PersonRow = { user_id: string; name: string | null; email: string; locale: string | null; account_kind?: string | null }
const person = (r: PersonRow): Person => ({
  userId: r.user_id,
  name: r.name ?? '',
  email: r.email,
  locale: r.locale === 'tr' ? 'tr' : 'en',
  audience: r.account_kind === 'personal' ? 'personal' : 'company',
})

/** The people who can BUY for `tenantId` now (`core.v_member_authority`, active persons only),
 *  as the broker: name, email and locale — nothing else is read. */
export async function buyHolders(tx: Tx, tenantId: string): Promise<Person[]> {
  const found = await rows<PersonRow>(
    tx,
    raw`select distinct u.id::text as user_id, u.name, auth.email_for_mail(u.id) as email, u.locale, t.account_kind::text as account_kind
          from core.v_member_authority a join auth."user" u on u.id = a.user_id join core.tenant t on t.id = a.tenant_id
         where a.tenant_id = ${tenantId}::uuid and a.authority = 'buy' and u.status = 'active'
         order by 1`,
  )
  return found.map(person)
}

/** The people who can SIGN for `tenantId` now — or, when nobody can, its owners (a seller always
 *  hears that its transfer ended). */
export async function signHolders(tx: Tx, tenantId: string): Promise<Person[]> {
  const signers = await rows<PersonRow>(
    tx,
    raw`select distinct u.id::text as user_id, u.name, auth.email_for_mail(u.id) as email, u.locale, t.account_kind::text as account_kind
          from core.v_member_authority a join auth."user" u on u.id = a.user_id join core.tenant t on t.id = a.tenant_id
         where a.tenant_id = ${tenantId}::uuid and a.authority = 'sign' and u.status = 'active'
         order by 1`,
  )
  if (signers.length > 0) return signers.map(person)
  const owners = await rows<PersonRow>(
    tx,
    raw`select distinct u.id::text as user_id, u.name, auth.email_for_mail(u.id) as email, u.locale, t.account_kind::text as account_kind
          from auth.member m join auth."user" u on u.id = m.user_id join core.tenant t on t.id = m.organization_id
         where m.organization_id = ${tenantId}::uuid and m.role = 'owner' and u.status = 'active'
         order by 1`,
  )
  return owners.map(person)
}

const INSTRUMENT_NAMES: Record<'en' | 'tr', Record<string, string>> = {
  en: ((enMarket as { instrument?: Record<string, string> }).instrument ?? {}),
  tr: ((trMarket as { instrument?: Record<string, string> }).instrument ?? {}),
}

/** The instrument's name in the reader's words ("Azure provisioned throughput"); a code with no
 *  name yet comes back as itself. */
export function instrumentName(code: string, locale: 'en' | 'tr'): string {
  return INSTRUMENT_NAMES[locale][code] ?? code
}

export type ConfirmationMail = 'transfer.matched' | 'transfer.confirm_requested' | 'transfer.confirm_due' | 'transfer.confirm_lapsed' | 'transfer.ended_before_consent'

/** The four mails whose bodies branch on `audience` (#49; adapters/mock/templates.ts). The seller's
 *  `transfer.ended_before_consent` has one neutral sentence and takes no audience. */
export const AUDIENCE_MAILS: ReadonlySet<ConfirmationMail> = new Set<ConfirmationMail>([
  'transfer.matched', 'transfer.confirm_requested', 'transfer.confirm_due', 'transfer.confirm_lapsed',
])

/** The vars one person's mail carries. Pure. */
export function mailVars(p: Person, template: ConfirmationMail, facts: { instrument: string; dueAt?: string | null }): Record<string, string> {
  const vars: Record<string, string> = { name: p.name, instrument: instrumentName(facts.instrument, p.locale) }
  if (facts.dueAt) vars.dueAt = stamp(facts.dueAt)
  if (AUDIENCE_MAILS.has(template)) vars.audience = p.audience === 'personal' ? 'personal' : 'company'
  return vars
}

/** One mail per person, in their own locale, keyed `<key>:<person>` so a retry queues nothing
 *  twice. Never throws: the act has happened by the time this runs; a mail that could not be
 *  queued is logged with its key. Returns how many were queued. */
export async function mailPeople(
  people: readonly Person[],
  template: ConfirmationMail,
  facts: { instrument: string; dueAt?: string | null },
  key: string,
): Promise<number> {
  const a = await adapters()
  let sent = 0
  for (const p of people) {
    const vars = mailVars(p, template, facts)
    try {
      await a.mailer.send({ to: p.email, template, locale: p.locale, vars, idempotencyKey: `${key}:${p.userId}` })
      sent++
    } catch (err) {
      log.error('transfers.buyer_confirmation.mail_failed', { template, key, error: err })
    }
  }
  return sent
}

/* ── the three seams createMatch calls ─────────────────────────────────────────────────── */

/** Whether the buyer's confirmation can apply to a match in this price mode at all: DESK deals
 *  only (founder decision 4 is about a price the desk chose). On a posted offer the buyer pressed
 *  Buy at the ask it saw — pressing Buy IS the confirmation (Round 3 · Stage 5, founder 9 Oct
 *  2026; ADR-0015): no window opens, no reminder is sent, and the provider is asked at once. An
 *  RFQ acceptance is likewise the buyer's own act on the quote it accepted. */
export function buyerConfirmationApplies(priceMode: PriceMode | string | null | undefined): boolean {
  return priceMode === 'desk'
}

/** Whether this buyer confirms a Mode 1 match before the provider is asked. Takes the policy's
 *  advisory lock SHARED (the setting takes it exclusively), so a switch racing a match waits; the
 *  0606 insert trigger re-reads the option all the same. Refuses `buyer_confirmer_missing` when
 *  the option is on and nobody can buy for the buyer now: no seller's units are held for a window
 *  nobody could close. */
export async function buyerConfirmationGate(tx: Tx, a: { buyerTenantId: string; priceMode: PriceMode }): Promise<{ required: boolean }> {
  if (!buyerConfirmationApplies(a.priceMode)) return { required: false }
  await tx.execute(raw`select pg_advisory_xact_lock_shared(hashtextextended(${policyLockKey(a.buyerTenantId)}, 0))`)
  const r = await one<{ required: boolean; holders: number }>(
    tx,
    raw`select market.buyer_confirmation_required(${a.buyerTenantId}::uuid) as required,
               (select count(distinct a.user_id)::int from core.v_member_authority a join auth."user" u on u.id = a.user_id
                 where a.tenant_id = ${a.buyerTenantId}::uuid and a.authority = 'buy' and u.status = 'active') as holders`,
  )
  const required = r?.required === true
  if (required && (r?.holders ?? 0) === 0) throw new TransferRefusal('buyer_confirmer_missing')
  return { required }
}

export type OpenBuyerConfirmationInput = {
  sliceId: string
  matchId: string
  buyerTenantId: string
  price: Decimal
  currency: string
  units: Decimal
  unit: string
  /** The provider's billing for these units moves to the buyer (take-or-pay), so the act says so. */
  billingMoves: boolean
  /** The buyer's tax residency: its business-day calendar sets the deadline. */
  buyerResidency: string
}

/** Opens the confirmation on the match's exact terms, in `createMatch`'s transaction. Due at the
 *  end of the second business day after the match (the buyer's calendar, its own timezone — the
 *  trigger stamps `due_at`). */
export async function openBuyerConfirmation(tx: Tx, a: OpenBuyerConfirmationInput): Promise<{ id: string; dueOn: string; dueAt: string } | null> {
  const now = await one<{ at: string | Date }>(tx, raw`select ops.now() as at`)
  const matchedAt = toIso(now?.at ?? null) ?? clock().iso()
  const dueOn = confirmationDueOn(matchedAt, calendarForResidency(a.buyerResidency))
  const row = await one<{ id: string; due_on: string | Date; due_at: string | Date }>(
    tx,
    raw`insert into market.buyer_confirmation (buyer_tenant_id, slice_id, match_id, price_per_unit, currency, units, unit, billing_moves, due_on)
        values (${a.buyerTenantId}::uuid, ${a.sliceId}::uuid, ${a.matchId}::uuid, ${a.price.toDP(10).toString()}::numeric,
                ${a.currency}, ${money6(a.units)}::numeric, ${a.unit}, ${a.billingMoves}, ${dueOn}::date)
        returning id::text as id, due_on, due_at`,
  )
  if (!row) throw new Error('buyer_confirmation insert returned nothing')
  return { id: row.id, dueOn: toIsoDate(row.due_on) ?? dueOn, dueAt: toIso(row.due_at) as string }
}

/** What a committed Mode 1 match tells the buyer (`noticeMatched`). */
export type MatchNotice = {
  sliceId: string
  matchId: string
  sellerTenantId: string
  buyerTenantId: string
  priceMode: PriceMode
  instrument: string
  /** The confirmation `openBuyerConfirmation` opened, or null on the off path. */
  confirmation: { id: string; dueOn: string; dueAt: string } | null
}

/** After the commit: the buyer's buy holders hear of a Mode 1 match — once, with no price. On the
 *  off path it is information (`transfer.matched`); on the on path it asks for the confirmation by
 *  its deadline (`transfer.confirm_requested`), the first of the four notices (Q-F5). */
export async function noticeMatched(notice: MatchNotice): Promise<void> {
  if (!buyerConfirmationApplies(notice.priceMode)) return
  const people = await withSession(systemCtx(jobActor('buyer_confirmation')), (tx) => buyHolders(tx, notice.buyerTenantId))
  if (notice.confirmation) {
    await mailPeople(people, 'transfer.confirm_requested', { instrument: notice.instrument, dueAt: notice.confirmation.dueAt }, `bc.requested:${notice.sliceId}`)
  } else {
    await mailPeople(people, 'transfer.matched', { instrument: notice.instrument }, `matched:${notice.sliceId}`)
  }
}

/** The consent door's check: `buyer_confirmation_pending` unless no confirmation exists for the
 *  slice or it is confirmed (the 0606 trigger and the guard hold the same line). */
export async function requireBuyerConfirmed(tx: Tx, sliceId: string): Promise<void> {
  const bc = await one<{ state: BuyerConfirmationState }>(tx, raw`select state from market.buyer_confirmation where slice_id = ${sliceId}::uuid`)
  if (bc && bc.state !== 'confirmed') throw new TransferRefusal('buyer_confirmation_pending', `confirmation ${bc.state}`)
}

/* ── the act ───────────────────────────────────────────────────────────────────────────── */

type LockedConfirmation = {
  id: string
  buyer_tenant_id: string
  state: BuyerConfirmationState
  price_per_unit: string
  currency: string
  units: string
  unit: string
  billing_moves: boolean
  due_at: string | Date
}

async function lockPending(tx: Tx, sliceId: string): Promise<LockedConfirmation> {
  const bc = await one<LockedConfirmation>(
    tx,
    raw`select id::text as id, buyer_tenant_id::text as buyer_tenant_id, state, price_per_unit::text as price_per_unit,
               trim(currency) as currency, units::text as units, unit, billing_moves, due_at
          from market.buyer_confirmation where slice_id = ${sliceId}::uuid for update`,
  )
  if (!bc || bc.state !== 'pending') throw new TransferRefusal('confirmation_not_pending', bc ? `confirmation ${bc.state}` : 'no confirmation')
  if (confirmationLapsed(toIso(bc.due_at) as string, clock().iso())) throw new TransferRefusal('confirmation_lapsed')
  return bc
}

/** The checks both decisions share: the buyer's person who can buy, the pending confirmation
 *  (locked), the deadline, the slice still matched, a buyer that may trade.
 *
 *  SEC2-028: the act that BINDS — `confirm` — also asks createMatch's person rule again: nobody
 *  may hold `sign` for the seller and `buy` for the buyer (`self_match`), the confirming person
 *  included. A seat taken after the match is not seen by the match. `decline` does not ask it:
 *  it binds nothing, costs nobody anything and is the way out of such a transfer. */
async function decisionPreamble(tx: Tx, sliceId: string, actor: Actor, setAuditTenant: (t: string | null) => void, act: 'confirm' | 'decline') {
  const parties = await sliceParties(tx, sliceId)
  if (!parties) throw new TransferRefusal('slice_unknown')
  setAuditTenant(parties.buyerTenantId)
  // `quote.accept` is the buy authority: a buyer officer, or an owner holding the F1 `buy`
  // grant. An owner without it is `permission_denied`; a seller seat `not_party`; staff refused.
  assertSliceActor(actor, parties, ['buyer'], ['quote.accept'])
  const bc = await lockPending(tx, sliceId)
  const s = requireSlice(await loadSliceFull(tx, sliceId, true), sliceId)
  if (s.state !== 'matched') throw new TransferRefusal('state_mismatch', `slice ${s.id} is at ${s.state}`)
  const blocked = await one<{ hit: boolean }>(tx, raw`select market.party_trading_blocked(${parties.buyerTenantId}::uuid) as hit`)
  if (blocked?.hit) throw new TransferRefusal('party_suspended')
  if (act === 'confirm' && (await onePersonBothSides(tx, parties.sellerTenantId, parties.buyerTenantId))) {
    throw new TransferRefusal('self_match', 'one person can sign for the seller and buy for the buyer')
  }
  return { parties, bc, s }
}

export interface ConfirmInput {
  sliceId: string
  /** What the buyer saw: the terms, as decimal strings, and the words' version and sha256. */
  expectedPrice: string
  expectedUnits: string
  expectedCurrency: string
  textVersion: string
  textSha256: string
  locale: ConfirmationLocale
}

/** The body of a retried confirmation's document, when one was already filed for this slice by
 *  this person on the same terms and words: reused, so a retry after a failed signature files one
 *  document, not two. */
async function reusableDocument(tx: Tx, tenantId: string, userId: string, sliceId: string, textSha: string): Promise<{ id: string; sha256: string } | null> {
  const candidates = await rows<{ id: string; storage_key: string; sha256: string }>(
    tx,
    raw`select id::text as id, storage_key, trim(sha256) as sha256 from core.document
         where tenant_id = ${tenantId}::uuid and kind = ${BUYER_CONFIRMATION_DOCUMENT_KIND} and uploaded_by = ${userId}::uuid
         order by uploaded_at desc limit 5`,
  )
  if (candidates.length === 0) return null
  const a = await adapters()
  for (const c of candidates) {
    const bytes = await a.blobs.get(c.storage_key)
    if (!bytes) continue
    try {
      const body = JSON.parse(new TextDecoder().decode(bytes)) as { slice_id?: unknown; text?: { sha256?: unknown } }
      if (body.slice_id === sliceId && body.text?.sha256 === textSha) return { id: c.id, sha256: c.sha256 }
    } catch {
      continue
    }
  }
  return null
}

/**
 * The buyer confirms the price and units (X1, the signed act). One transaction checks everything
 * again and files the document; the signature is the Esign click, outside it as every Esign call
 * is; a second transaction records the decision, which the 0606 trigger re-checks (the deadline,
 * the slice still matched, the signer's `buy` authority) and stamps with the session's person.
 */
export async function confirmBuyerTerms(input: ConfirmInput, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'slice.buyer_confirm', actor, resource: `slice:${input.sliceId}` }, async ({ setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const filed = await withSession(ctx, async (tx) => {
      const { bc, s } = await decisionPreamble(tx, input.sliceId, actor, setAuditTenant, 'confirm')

      // What the buyer saw is what it signs (20 §4): the terms, compared as decimals.
      if (!dec(input.expectedPrice).eq(dec(bc.price_per_unit)) || !dec(input.expectedUnits).eq(dec(bc.units)) || input.expectedCurrency.trim() !== bc.currency) {
        throw new TransferRefusal('terms_changed')
      }
      // Belt: Mode 1 charges the buyer nothing (assignment_desk). If the match ever carried a
      // buyer fee, the words would be missing a charge — a new text version, never a silent one.
      const fee = await one<{ buyer_fee: string | null }>(tx, raw`select buyer_fee::text as buyer_fee from market.fee_assessment where slice_id = ${s.id}::uuid limit 1`)
      if (fee?.buyer_fee && !dec(fee.buyer_fee).isZero()) throw new TransferRefusal('confirmation_text_changed', 'a buyer fee on a Mode 1 match')

      const price = dec(bc.price_per_unit)
      const words = confirmationText(input.locale, { org: s.buyer_name, billingMoves: bc.billing_moves, priceBelowZero: price.lt(0) })
      if (input.textVersion !== words.version || input.textSha256 !== words.sha256) throw new TransferRefusal('confirmation_text_changed')

      const me = await one<{ name: string | null; email: string }>(tx, raw`select name, auth.email_for_mail(id) as email from auth."user" where id = ${actor.userId}::uuid`)
      if (!me || !actor.userId) throw new TransferRefusal('not_a_confirmer', 'no such person')
      const via = authorityFor(actor, 'quote.accept') === 'role' ? 'role' : 'grant'
      const now = await one<{ at: string | Date }>(tx, raw`select ops.now() as at`)

      const doc =
        (await reusableDocument(tx, bc.buyer_tenant_id, actor.userId, s.id, words.sha256)) ??
        (await recordDocument(tx, {
          tenantId: bc.buyer_tenant_id,
          kind: BUYER_CONFIRMATION_DOCUMENT_KIND,
          uploadedBy: actor.userId,
          // The counterparty stays unnamed until consent: the body names neither the seller nor
          // the seller's organisation.
          body: {
            document: BUYER_CONFIRMATION_DOCUMENT_KIND,
            rule: 'founder decision 4 (25 Sep 2026); 20 §4 Mode 1',
            slice_id: s.id,
            match_id: s.match_id ?? '',
            buyer_org: s.buyer_name,
            provider: s.provider,
            instrument: s.instrument,
            region: s.region,
            units: bc.units,
            unit: bc.unit,
            price_per_unit: bc.price_per_unit,
            currency: bc.currency,
            total: money6(price.times(dec(bc.units))),
            billing_moves: bc.billing_moves,
            text: { version: words.version, locale: words.locale, sha256: words.sha256, lines: words.lines },
            signed_by: actor.userId,
            signed_as: { name: me.name ?? '', via },
            signed_at: toIso(now?.at ?? null) ?? clock().iso(),
          } satisfies Record<string, Json>,
        }))
      return { bcId: bc.id, doc, me, words, sliceId: s.id }
    })

    // The click is the event (critic C17): a one-party envelope over the document's sha256,
    // clicked by the person confirming — the same shape as the seller's transfer terms.
    const a = await adapters()
    const userId = actor.userId as string
    const signer = signerFor({ userId, name: filed.me.name ?? '', email: filed.me.email }, 'signer')
    const { envelopeId } = await a.esign.createEnvelope({ title: `${BUYER_CONFIRMATION_DOCUMENT_KIND} · ${filed.sliceId}`, sha256: filed.doc.sha256, signers: [signer] })
    // What the screen showed: the document's sha256 and the whole act the buyer ticked (SEAMS item 1).
    await signEnvelope(envelopeId, actor, 'signer', { documentSha256: filed.doc.sha256, consent: buyerConfirmationConsent(filed.words) })

    await withSession(ctx, async (tx) => {
      const done = await one<{ id: string }>(
        tx,
        raw`update market.buyer_confirmation
               set state = 'confirmed', document_id = ${filed.doc.id}::uuid, envelope_id = ${envelopeId},
                   text_version = ${filed.words.version}, text_locale = ${filed.words.locale}, text_sha256 = ${filed.words.sha256}
             where id = ${filed.bcId}::uuid and state = 'pending'
            returning id::text as id`,
      )
      if (!done) throw new TransferRefusal('confirmation_not_pending')
    })
    return ok<Out>('buyer_confirmed', { sliceId: filed.sliceId, documentId: filed.doc.id })
  })
}

/** Why a buyer declined — optional, one of four codes, never free text. */
export function declineReasonOf(v: unknown): DeclineReason | null {
  return typeof v === 'string' && (DECLINE_REASONS as readonly string[]).includes(v) ? (v as DeclineReason) : null
}

/**
 * The buyer declines: `matched → withdrawn` (`buyer_declined`), nothing charged to anyone, the
 * fees voided, the units back on offer (0604's `slice_units_available`). `buyer_documented_costs`
 * stays null — the guard passes on the `declined` row. After the commit the seller's signers hear
 * one neutral sentence: the buyer did not go ahead.
 */
export async function declineBuyerTerms(input: { sliceId: string; reason?: DeclineReason | null }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'slice.buyer_decline', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const done = await withSession(ctx, async (tx) => {
      const { bc, s, parties } = await decisionPreamble(tx, input.sliceId, actor, setAuditTenant, 'decline')
      const reason = declineReasonOf(input.reason ?? null)
      const decided = await one<{ id: string }>(
        tx,
        raw`update market.buyer_confirmation set state = 'declined', decline_reason = ${reason}
             where id = ${bc.id}::uuid and state = 'pending' returning id::text as id`,
      )
      if (!decided) throw new TransferRefusal('confirmation_not_pending')
      await voidFees(tx, s.id, 'withdrawn')
      mustTransition(await transition('slice', s.id, 'withdrawn', ctx, { tx, auditSink: sink, reason: 'buyer_declined' }))
      return { sliceId: s.id, sellerTenantId: parties.sellerTenantId, instrument: s.instrument }
    })
    const sellers = await withSession(ctx, (tx) => signHolders(tx, done.sellerTenantId))
    await mailPeople(sellers, 'transfer.ended_before_consent', { instrument: done.instrument }, `bc.ended:${done.sliceId}`)
    return ok<Out>('buyer_declined', { sliceId: done.sliceId })
  })
}

/** A reminder of a confirmation still waiting (Q-F5: one business day left, four hours, one
 *  hour), to the buyer's buy holders, keyed on the stage — each stage is sent once. */
export async function remindBuyerConfirmation(c: { id: string; sliceId: string; buyerTenantId: string; instrument: string; dueAt: string }, stage: ConfirmationReminderStage): Promise<number> {
  const people = await withSession(systemCtx(jobActor('buyer_confirmation')), (tx) => buyHolders(tx, c.buyerTenantId))
  return mailPeople(people, 'transfer.confirm_due', { instrument: c.instrument, dueAt: c.dueAt }, `bc.due:${c.id}:${stage}`)
}
