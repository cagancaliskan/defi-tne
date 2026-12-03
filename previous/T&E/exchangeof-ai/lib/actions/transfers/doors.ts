/* Doors: how another area's form reaches a Transfers operation.

   WAVE3-FIX: every match, consent, funding, execution, settlement, fee, evidence pack and
   print goes through `./core/*`. The desk (`lib/actions/desk/{matching,consents,executions}.ts`)
   and the buyer side (`lib/actions/market-buyer/{rfq,browse}.ts`) keep their own Server
   Action names — their forms, registries and audit rows point at them — but each is now a
   door: session and permission (their own guard), zod at the boundary (the schemas below),
   then the core operation with the person as the actor. None of them inserts a slice or a
   match, writes a consent row or moves a `state` column.

   Money and rates cross the boundary as DECIMAL STRINGS (CLAUDE.md rule 3; COMMON §4):
   `z.string().regex(...)`, never `z.coerce.number()` — a JS number is a float, and a
   float is not a price.

   Not `"use server"`: this module exports schemas and pure adapters. */
import { z } from 'zod'
import type { DeskActionState } from '@/components/desk/action-state'
import type { MarketBuyerState } from '@/components/market/action-state'
import type { MarketBuyerRefusalCode } from '@/components/market/refusals'
import type { TransferState } from './state'

/** A signed price or rate: numeric(20,10). A negative transfer price is a real price (20 §5). */
export const SIGNED_DECIMAL = /^-?\d{1,10}(\.\d{1,10})?$/
/** Units: numeric(20,6), never negative. */
export const UNITS_DECIMAL = /^\d{1,14}(\.\d{1,6})?$/

export const signedDecimal = z.string().trim().regex(SIGNED_DECIMAL, 'a signed decimal with at most ten places')
export const unitsDecimal = z.string().trim().regex(UNITS_DECIMAL, 'a non-negative decimal with at most six places')
const key = z.string().min(8)
const uuid = z.string().uuid()
/** An optional field a form posts as an empty string when left blank. */
const blankToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)

// ── desk ────────────────────────────────────────────────────────────────────────────────

/** `/desk/matching/[listingId]`. No `uboOverlap` field: the overlap is recomputed inside
 *  `createMatch` from UBO hashes, payout destination and corporate domain (20 §8 A6) — a
 *  client-supplied boolean is stripped here and never reaches the write. */
export const DeskMatchInput = z.object({
  idempotencyKey: key,
  listingId: uuid,
  buyerTenantId: uuid,
  pricePerUnit: signedDecimal,
  units: z.preprocess(blankToUndefined, unitsDecimal.optional()),
})

/** `/desk/consents/new`: the letter goes to an authority on the register (19 §5). */
export const DeskConsentRequestInput = z.object({
  idempotencyKey: key,
  sliceId: uuid,
  authorityId: uuid,
  channel: z.enum(['email', 'portal', 'mail']).default('email'),
})

/** `/desk/consents/[id]`: the desk records a WRITTEN response received out of band. A
 *  recorded CONSENT carries the provider's own written document (SEC-006): a
 *  `consent_instrument` document filed under the seller's tenant whose JSON body names this
 *  slice — the core refuses `consent_needs_document` without one and `document_mismatch` for
 *  any other. Optional here only so a refusal can still be recorded from its text. */
export const DeskConsentResponseInput = z.object({
  idempotencyKey: key,
  consentRequestId: uuid,
  outcome: z.enum(['accepted', 'refused']),
  responseText: z.string().trim().min(1).max(2000),
  documentId: z.preprocess(blankToUndefined, uuid.optional()),
})

/** `/desk/executions/[sliceId]`: a checkbox that is not ticked is absent from the form. */
export const DeskExecutionInput = z.object({
  idempotencyKey: key,
  sliceId: uuid,
  opProvisioned: z.literal('true').optional(),
  opBillingReattributed: z.literal('true').optional(),
  opObligationNetted: z.literal('true').optional(),
  buyerProviderTenantRef: z.string().trim().min(1).max(200),
  // The provider's statement (lane L10, 0612), entered by the desk on the provider's behalf: both or neither.
  statementAmount: z.string().trim().max(32).optional(),
  statementUnits: z.string().trim().max(32).optional(),
})

export const DeskExecutionFailureInput = z.object({
  idempotencyKey: key,
  sliceId: uuid,
  reason: z.string().trim().min(1).max(500),
})

// ── buyer ───────────────────────────────────────────────────────────────────────────────

export const BuyerAcceptQuoteInput = z.object({
  idempotencyKey: z.string().min(1),
  quoteId: uuid,
  units: z.preprocess(blankToUndefined, unitsDecimal.optional()),
})

/** A Mode 3 lift. `expectedAsk` is the ask the buyer was shown and `maxTotal` the most it
 *  agreed to pay; the match trades at the ask read under the listing lock and refuses
 *  `ask_changed` when that is not the one shown (SEC-026).
 *
 *  REQUIRED since the fix round (verifier 2 #2). While it was optional the door filled the gap
 *  with its own fresh read of the ask, so a lift bound at whatever the ask was at submit time —
 *  the seller could move it between the buyer's look and the buyer's click. A lift without the
 *  ask it was shown is `invalid`, and nothing is matched. The Buy sheet / ticket posts both
 *  (UI hand-off: components/market/buy-sheet-form.tsx). */
export const BuyerBidLiftInput = z.object({
  idempotencyKey: z.string().min(1),
  listingId: uuid,
  units: unitsDecimal,
  expectedAsk: z.preprocess(blankToUndefined, signedDecimal),
  maxTotal: z.preprocess(blankToUndefined, z.string().trim().regex(/^-?\d{1,20}(\.\d{1,10})?$/, 'a signed decimal').optional()),
})

// ── state adapters ──────────────────────────────────────────────────────────────────────

type AnyData = Record<string, unknown> | undefined

function dataRef(data: AnyData, field: string): string | undefined {
  const v = data?.[field]
  return typeof v === 'string' ? v : undefined
}

/** A Transfers outcome as the desk's form state. The refusal keeps the core reason code —
 *  `components/desk/refusals.anyRefusalRule` falls back to the lifecycle catalogue, so the
 *  rule shown is the one the operation enforced. `refField` names the id a successful
 *  outcome hands back as `ref` (a slice id, a consent request id). */
export function toDeskState<T extends AnyData>(s: TransferState<T>, refField?: string): DeskActionState {
  switch (s.status) {
    case 'ok':
      return { status: 'ok', code: s.code, ref: (refField ? dataRef(s.data, refField) : undefined) ?? s.ref }
    case 'refused':
      return { status: 'refused', code: s.code, ref: s.ref, detail: s.detail ?? s.rule }
    case 'error':
      return { status: 'error', code: s.code, ref: s.ref }
    case 'invalid':
      return { status: 'invalid', fields: s.fields }
    default:
      return { status: 'idle' }
  }
}

/** Core reason codes that the buyer-side catalogue already names under its own code. */
const BUYER_CODE: Record<string, MarketBuyerRefusalCode> = {
  buyer_tier_required: 'tier_required',
  buyer_payment_method_missing: 'payment_method_missing',
  buyer_acknowledgement_missing: 'mirror_acknowledgement_missing',
  buyer_nda_missing: 'nda_not_accepted',
  buyer_provider_ref_missing: 'provider_account_unverified',
  permission_denied: 'permission_denied',
}

/** The core refusals whose `detail` a buyer may read (SEC-042). The core's details are
 *  written for the audit row and the desk: `listing_not_listed` names the seller's listing
 *  state, `attestation_failed` the provider's poll status, `buyer_concentration` a ratio from
 *  which the market's quarterly volume follows, `price_outside_corridor` the corridor the
 *  buyer's book redacts without the NDA, `quote_not_acceptable` the seller's quote and
 *  listing binding. None of that is the buyer's. So the list is EMPTY: a buyer reads the code
 *  and its corpus rule, never the detail. A code added here must carry only the buyer's own
 *  facts. */
export const BUYER_VISIBLE_DETAIL: ReadonlySet<string> = new Set<string>()

/** A Transfers outcome as the buyer's form state. Codes the buyer catalogue does not carry
 *  (`buyer_concentration`, `attestation_failed`, `price_outside_corridor`, …) keep the core
 *  code; their corpus rule travels in `detail`, and the core's own detail only for a code in
 *  BUYER_VISIBLE_DETAIL (none today). The buyer catalogue's type is closed
 *  (components/market/refusals.ts, not this package's file); the security round's new codes
 *  (`ask_changed`, `quote_not_acceptable`, `book_mismatch`, `party_suspended`, …) are mapped
 *  there by W1-L4 (SECURITY-R1 §5). */
export function toBuyerState<T extends AnyData>(s: TransferState<T>, refField?: string): MarketBuyerState {
  switch (s.status) {
    case 'ok':
      return { status: 'ok', code: s.code, ref: (refField ? dataRef(s.data, refField) : undefined) ?? s.ref }
    case 'refused':
      return {
        status: 'refused',
        code: (BUYER_CODE[s.code] ?? s.code) as MarketBuyerRefusalCode,
        ref: s.ref,
        detail: s.detail && BUYER_VISIBLE_DETAIL.has(s.code) ? `${s.rule} · ${s.detail}` : s.rule,
      }
    case 'error':
      return { status: 'error', code: s.code, ref: s.ref }
    case 'invalid':
      return { status: 'invalid', fields: s.fields }
    default:
      return { status: 'idle' }
  }
}
