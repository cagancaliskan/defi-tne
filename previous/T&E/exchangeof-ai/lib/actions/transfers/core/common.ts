/* Shared pieces of the Transfers operations: the slice as one row with everything a step
   needs, the USD reference, evidence documents, and the rule that a refused inner
   transition stops the whole operation (and rolls it back). */
import { createHash } from 'node:crypto'
import { canonicalJson, type Json } from '@/domain/audit'
import { dec, type Decimal, type DecimalLike } from '@/domain/decimal'
import { usdRef, type FxRateRow } from '@/domain/fx'
import { adapters } from '@/adapters'
import type { TransitionResult } from '@/lib/actions/lifecycle/types'
import { one, raw, type Tx } from '@/lib/queries/transfers/sql'
import { TransferRefusal } from '../state'

/** A refused inner move becomes a thrown refusal: the operation's transaction rolls back
 *  and the caller sees the transition's own reason code. */
export function mustTransition(r: TransitionResult): void {
  if (!r.ok) throw new TransferRefusal(r.reasonCode, r.detail)
}

export interface SliceFull {
  id: string
  listing_id: string
  seller_tenant_id: string
  buyer_tenant_id: string
  state: string
  units: string
  funding_pending: boolean
  consented_at: string | Date | null
  settled_at: string | Date | null
  listing_intake_at: string | Date
  listing_unit: string
  listing_divisible: boolean
  expires_on: string | Date
  transfer_by: string | Date | null
  settlement_currency: string
  jurisdiction_pair: string
  committed_rate: string
  economic_structure: string
  provider_billing_to_buyer: string
  instrument: string
  provider: string
  region: string
  integration_depth: string
  instrument_price_mode: string
  buyer_guarantee: boolean
  match_id: string | null
  price_per_unit: string | null
  price_mode: string | null
  ubo_overlap: boolean | null
  is_print: boolean | null
  corridor_snapshot: unknown
  seller_residency: string
  buyer_residency: string
  seller_name: string
  buyer_name: string
}

export async function loadSliceFull(tx: Tx, sliceId: string, lock = false): Promise<SliceFull | null> {
  return one<SliceFull>(
    tx,
    lock
      ? raw`select s.id, s.listing_id, s.tenant_id as seller_tenant_id, s.buyer_tenant_id, s.state::text as state,
                   s.units::text as units, s.funding_pending, s.consented_at, s.settled_at,
                   l.intake_at as listing_intake_at, l.unit as listing_unit, l.divisible as listing_divisible,
                   l.expires_on, l.transfer_by, l.settlement_currency, l.jurisdiction_pair,
                   l.committed_rate::text as committed_rate, l.economic_structure::text as economic_structure,
                   l.provider_billing_to_buyer::text as provider_billing_to_buyer,
                   r.instrument::text as instrument, r.provider::text as provider, r.region,
                   r.integration_depth::text as integration_depth, r.price_mode::text as instrument_price_mode, r.buyer_guarantee,
                   m.id as match_id, m.price_per_unit::text as price_per_unit, m.price_mode::text as price_mode,
                   m.ubo_overlap, m.is_print, m.corridor_snapshot,
                   ts.tax_residency as seller_residency, tb.tax_residency as buyer_residency,
                   ts.display_name as seller_name, tb.display_name as buyer_name
              from market.slice s
              join market.listing l on l.id = s.listing_id
              join market.instrument_rule r on r.id = l.instrument_rule_id
              join core.tenant ts on ts.id = s.tenant_id
              join core.tenant tb on tb.id = s.buyer_tenant_id
              left join market.match m on m.slice_id = s.id
             where s.id = ${sliceId}::uuid
             for update of s`
      : raw`select s.id, s.listing_id, s.tenant_id as seller_tenant_id, s.buyer_tenant_id, s.state::text as state,
                   s.units::text as units, s.funding_pending, s.consented_at, s.settled_at,
                   l.intake_at as listing_intake_at, l.unit as listing_unit, l.divisible as listing_divisible,
                   l.expires_on, l.transfer_by, l.settlement_currency, l.jurisdiction_pair,
                   l.committed_rate::text as committed_rate, l.economic_structure::text as economic_structure,
                   l.provider_billing_to_buyer::text as provider_billing_to_buyer,
                   r.instrument::text as instrument, r.provider::text as provider, r.region,
                   r.integration_depth::text as integration_depth, r.price_mode::text as instrument_price_mode, r.buyer_guarantee,
                   m.id as match_id, m.price_per_unit::text as price_per_unit, m.price_mode::text as price_mode,
                   m.ubo_overlap, m.is_print, m.corridor_snapshot,
                   ts.tax_residency as seller_residency, tb.tax_residency as buyer_residency,
                   ts.display_name as seller_name, tb.display_name as buyer_name
              from market.slice s
              join market.listing l on l.id = s.listing_id
              join market.instrument_rule r on r.id = l.instrument_rule_id
              join core.tenant ts on ts.id = s.tenant_id
              join core.tenant tb on tb.id = s.buyer_tenant_id
              left join market.match m on m.slice_id = s.id
             where s.id = ${sliceId}::uuid`,
  )
}

export function requireSlice(s: SliceFull | null, sliceId: string): SliceFull {
  if (!s) throw new TransferRefusal('slice_unknown', `no slice ${sliceId}`)
  return s
}

export function requireState(s: SliceFull, states: readonly string[]): void {
  if (!states.includes(s.state)) {
    throw new TransferRefusal('state_mismatch', `slice ${s.id} is at ${s.state}; this step needs ${states.join(' | ')}`)
  }
}

/** The dated USD reference for a non-USD amount (05 §6). USD passes through. The rate is
 *  the latest `register.fx_rate` on or before `onDate`; a missing rate refuses rather than
 *  pretending 1:1. */
export async function usdReference(
  tx: Tx,
  amountValue: DecimalLike,
  currency: string,
  onDate: string,
): Promise<{ usdRef: Decimal; fxRateId: string | null }> {
  if (currency === 'USD') return { usdRef: dec(amountValue), fxRateId: null }
  const row = await one<{ id: string; base: string; quote: string; rate_date: string | Date; rate: string }>(
    tx,
    raw`select id, base, quote, rate_date, rate::text as rate from register.fx_rate
         where base = 'USD' and quote = ${currency} and rate_date <= ${onDate}::date
         order by rate_date desc limit 1`,
  )
  if (!row) throw new TransferRefusal('invoice_currency_refused', `no USD/${currency} rate on or before ${onDate}`)
  const r = usdRef(amountValue, currency, {
    id: row.id,
    base: row.base,
    quote: row.quote,
    rateDate: typeof row.rate_date === 'string' ? row.rate_date.slice(0, 10) : row.rate_date.toISOString().slice(0, 10),
    rate: row.rate,
  })
  return { usdRef: r.usdRef.toDP(6), fxRateId: r.fxRateId }
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/**
 * An evidence document: the canonical JSON of what was recorded, stored content-addressed
 * (BlobStore) and registered in `core.document`, whose sha256 IS the evidence (integrity
 * §4.2). Used where the corpus requires a document and the mock world has no uploaded PDF:
 * a consent instrument, a written refusal, an execution confirmation, the settled price.
 */
export async function recordDocument(
  tx: Tx,
  input: { tenantId: string | null; kind: string; uploadedBy: string | null; body: Record<string, Json> },
): Promise<{ id: string; sha256: string }> {
  const text = canonicalJson(input.body)
  const a = await adapters()
  const blob = await a.blobs.put(`transfers/${input.kind}`, new TextEncoder().encode(text), 'application/json')
  const row = await one<{ id: string }>(
    tx,
    raw`insert into core.document (tenant_id, kind, storage_key, sha256, mime, byte_size, uploaded_by, uploaded_at)
        values (${input.tenantId}::uuid, ${input.kind}, ${blob.storageKey}, ${blob.sha256}, 'application/json',
                ${blob.byteSize}, ${input.uploadedBy}::uuid, ops.now())
        returning id`,
  )
  if (!row) throw new Error(`core.document insert returned nothing for ${input.kind}`)
  return { id: row.id, sha256: blob.sha256 }
}

export async function documentSha(tx: Tx, documentId: string): Promise<string | null> {
  const row = await one<{ sha256: string }>(tx, raw`select sha256 from core.document where id = ${documentId}::uuid`)
  return row?.sha256 ?? null
}

/** The document kind each step accepts as its evidence (SECURITY-R1 SEC-006). */
export const EVIDENCE_KIND = {
  letter: 'consent_letter',
  schedule: 'slice_schedule',
  consent: 'consent_instrument',
  refusal: 'consent_refusal',
  execution: 'execution_confirmation',
} as const
export type EvidenceKind = (typeof EVIDENCE_KIND)[keyof typeof EVIDENCE_KIND]

/**
 * A document handed to a step is evidence for THIS slice and nothing else (SEC-006; crypto
 * C5: the foreign key used to be the only check, so slice B could be consented with slice A's
 * signed instrument and its pack would "complete" on a document that names A). It must be:
 *   · of the step's kind (`EVIDENCE_KIND`),
 *   · filed under the slice's seller tenant, as every transfer document is,
 *   · bytes that still hash to the recorded sha256,
 *   · canonical JSON whose `slice_id` is this slice.
 * Anything else — including a document that does not exist — is `document_mismatch`, one
 * answer for all of them.
 */
export async function requireBoundDocument(
  tx: Tx,
  documentId: string,
  expect: { kind: EvidenceKind; tenantId: string; sliceId: string },
): Promise<{ id: string; sha256: string }> {
  const doc = await one<{ kind: string; tenant_id: string | null; storage_key: string; sha256: string }>(
    tx,
    raw`select kind, tenant_id, storage_key, sha256 from core.document where id = ${documentId}::uuid`,
  )
  const mismatch = (why: string) => new TransferRefusal('document_mismatch', `document ${documentId}: ${why}`)
  if (!doc) throw mismatch('not found')
  if (doc.kind !== expect.kind) throw mismatch(`kind ${doc.kind}, expected ${expect.kind}`)
  if (doc.tenant_id !== expect.tenantId) throw mismatch('not filed under this transfer')
  const a = await adapters()
  const bytes = await a.blobs.get(doc.storage_key)
  const sha = doc.sha256.trim()
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== sha) throw mismatch('bytes do not hash to the recorded sha256')
  let body: unknown
  try {
    body = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw mismatch('not a canonical JSON document')
  }
  const slice = typeof body === 'object' && body !== null ? (body as { slice_id?: unknown }).slice_id : undefined
  if (slice !== expect.sliceId) throw mismatch('names a different transfer')
  return { id: documentId, sha256: sha }
}

/** The dated FX row a listing's committed rate is converted with into its settlement
 *  currency (SECURITY-R1 SEC-010), or null when the two currencies are the same. In order:
 *  the row the corridor itself used (`corridor_reference_basis.fx`), the listing's
 *  `usd_ref_fx_rate_id`, the latest USD rate for the other currency on or before `onDate`.
 *  None of them ⇒ `fx_rate_missing` — never 1:1. */
export async function fxForListing(
  tx: Tx,
  l: { committed_rate_currency: string; settlement_currency: string; corridor_basis_fx_id: string | null; usd_ref_fx_rate_id: string | null },
  onDate: string,
): Promise<FxRateRow | null> {
  const from = l.committed_rate_currency.trim()
  const to = l.settlement_currency.trim()
  if (from === to) return null
  const other = from === 'USD' ? to : to === 'USD' ? from : null
  if (!other) throw new TransferRefusal('fx_rate_missing', `${from}→${to} is not priced against USD`)
  const prices = (r: { base: string; quote: string }) =>
    (r.base.trim() === 'USD' && r.quote.trim() === other) || (r.quote.trim() === 'USD' && r.base.trim() === other)
  type Row = { id: string; base: string; quote: string; rate_date: string | Date; rate: string }
  const byId = async (id: string | null) =>
    id ? one<Row>(tx, raw`select id, base, quote, rate_date, rate::text as rate from register.fx_rate where id = ${id}::uuid`) : null
  let row = await byId(l.corridor_basis_fx_id)
  if (!row || !prices(row)) row = await byId(l.usd_ref_fx_rate_id)
  if (!row || !prices(row)) {
    row = await one<Row>(
      tx,
      raw`select id, base, quote, rate_date, rate::text as rate from register.fx_rate
           where base = 'USD' and quote = ${other} and rate_date <= ${onDate}::date
           order by rate_date desc limit 1`,
    )
  }
  if (!row || !prices(row)) throw new TransferRefusal('fx_rate_missing', `no dated USD/${other} rate on or before ${onDate}`)
  return {
    id: row.id,
    base: row.base.trim(),
    quote: row.quote.trim(),
    rateDate: typeof row.rate_date === 'string' ? row.rate_date.slice(0, 10) : row.rate_date.toISOString().slice(0, 10),
    rate: row.rate,
  }
}

/** Six decimal places, banker's rounding — the `numeric(20,6)` column's own precision. */
export function money6(v: DecimalLike): string {
  return dec(v).toDP(6).toString()
}
