/* resolveTransfer — what `?sheet=transfer&id=…` points at, asked of the READER's own session
   (plan v4.1 §1.1 "Depth = RouteSheet", 22 Sep 2026).

   ONE NOUN, TWO TABLES. The founder's word is "transfer"; the schema's are a listing and the
   slices carved out of it (`slice_listing_idx` is NOT unique — a divisible listing carries
   several). The workspace hands out one kind of link, `?sheet=transfer&id=`, whose id is a
   slice id when a slice exists and a listing id otherwise (workspace-types.ts TransferRow
   `sheetId`). This module turns that id back into the one row the reader may open.

   THE WALK, AND WHY EVERY STEP RUNS UNDER THE READER'S SESSION. `tx` is the reader's tenant
   transaction (`withSession` / `asBuyerTenant` / `asSeller`) — never `asMarketReader`, whose
   staff role reads every organisation's rows and would turn this into an oracle for "does
   this id exist". Row-level security is the whole permission model here:

     1. `market.slice` by id        — `party_rw`: the seller OR the buyer of that slice.
     2. `market.listing` by id      — the seller's `tenant_id` only (0007_market.sql:109-111).
     3. a listing miss is not the end. A BUYER cannot read the listing row even when it holds
        slices of it, so the slices under that listing id are asked for — and RLS returns
        only the reader's own:
          · one     → canonicalise to that slice (the buyer's transfer IS its slice);
          · several → the parent: kind `listing`, the reader's slices listed under it;
          · none    → null.

   NULL IS THE ONLY REFUSAL, AND IT IS THE SAME ANSWER FOR BOTH REASONS. "Not visible to you"
   and "does not exist" must be indistinguishable, or the sheet leaks which ids are real
   (lib/queries/transfers/slice.ts states the same rule for the widgets). The sheet renders
   one E0 sentence for null, whatever the reason.

   NOTHING UNVALIDATED REACHES `::uuid`. A pasted `?id=abc`, an array from a repeated
   parameter, an empty string or a missing value returns null WITHOUT a query — a malformed
   uuid cast raises 22P02, which would abort the reader's transaction and take whatever else
   shares it down too. tests/unit/queries/market/transfer.test.ts proves it with a `tx` that
   throws on any use.

   This file imports no database module at runtime — only drizzle's `sql` tag and the `Tx`
   type — so the unit test can load it without a connection string. */
import { sql, type SQL } from 'drizzle-orm'

import type { Tx } from '@/lib/db/withSession'
import { isUuid } from '@/lib/ids'
import { confirmationForSheet, type SheetConfirmation, type SheetConfirmationReader } from './buyer-confirmation'

export type ResolvedTransfer = {
  /** `slice` — one transfer; `listing` — the seller's own offer, or a buyer's parent over
   *  several slices of one divisible offer. */
  kind: 'slice' | 'listing'
  /** The canonical id: a slice id, or the listing id. */
  id: string
  /** The enum code the reader can see: the slice's state, the listing's state for its seller,
   *  and for a buyer's parent (which cannot read the listing row) the newest slice's state.
   *  Never translated (rule 10). */
  state: string
  /** Which enum `state` belongs to — NOT always `kind`: a buyer's parent is a `listing` whose
   *  state is its newest SLICE's, and glossing that as a listing state throws (22 Sep 2026,
   *  the M2 review). */
  stateOf: 'slice' | 'listing'
}

async function rows<T>(tx: Tx, query: SQL): Promise<T[]> {
  return (await tx.execute(query)) as unknown as T[]
}

export async function resolveTransfer(tx: Tx, id: unknown): Promise<ResolvedTransfer | null> {
  if (!isUuid(id)) return null

  const slice = await rows<{ id: string; state: string }>(tx, sql`select id::text as id, state::text as state from market.slice where id = ${id}::uuid`)
  if (slice[0]) return { kind: 'slice', id: slice[0].id, state: slice[0].state, stateOf: 'slice' }

  const listing = await rows<{ id: string; state: string }>(tx, sql`select id::text as id, state::text as state from market.listing where id = ${id}::uuid`)
  if (listing[0]) return { kind: 'listing', id: listing[0].id, state: listing[0].state, stateOf: 'listing' }

  const children = await slicesUnder(tx, id)
  if (children.length === 0) return null
  if (children.length === 1) return { kind: 'slice', id: children[0].id, state: children[0].state, stateOf: 'slice' }
  return { kind: 'listing', id, state: children[children.length - 1].state, stateOf: 'slice' }
}

export type ChildSlice = { id: string; state: string; units: string; matchedAt: string }

/** The slices under one listing id that THIS reader may see, oldest match first. Under a
 *  seller's session that is every slice of its listing; under a buyer's, only its own; under a
 *  stranger's, none. `units` leaves as a decimal string (rule 3). */
export async function slicesUnder(tx: Tx, listingId: unknown): Promise<ChildSlice[]> {
  if (!isUuid(listingId)) return []
  const found = await rows<{ id: string; state: string; units: string; matched_at: string }>(
    tx,
    sql`select id::text as id, state::text as state, units::text as units,
               to_char(matched_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as matched_at
          from market.slice
         where listing_id = ${listingId}::uuid
         order by matched_at asc, id asc`,
  )
  return found.map((r) => ({ id: r.id, state: r.state, units: r.units, matchedAt: r.matched_at }))
}

/* ── the transfer sheet's other two reads (W2-L5) ──────────────────────────────────────── */

/** Who reads a slice's buyer confirmation (DECISIONS-SPEC D4): the seller; at the buyer, a
 *  person who can buy for it (`holder`, the one who confirms) or anyone else (`buyer`). An
 *  offer with no slice has no confirmation to read. */
export function confirmationReaderOf(side: 'offer' | 'buying' | 'selling', mayBuy: boolean): SheetConfirmationReader | null {
  if (side === 'selling') return 'seller'
  if (side === 'buying') return mayBuy ? 'holder' : 'buyer'
  return null
}

/** The slice's buyer confirmation as `reader` may see it, in the reader's own transaction
 *  (`confirmationForSheet`, W2-L8's read; null while nothing asks for one). */
export async function sheetConfirmation(tx: Tx, sliceId: string, reader: SheetConfirmationReader | null): Promise<SheetConfirmation | null> {
  if (!reader || !isUuid(sliceId)) return null
  return confirmationForSheet(tx, sliceId, reader)
}

export type SheetDocument = { id: string; kind: string; sha256: string }

/** The documents behind a transfer's proof, as THIS reader's session may read them (RLS on
 *  `core.document`): the pack's items name their documents by sha256, and each one the reader
 *  holds opens its own page. Hashes are hex; anything else is dropped before the query. */
export async function documentsBySha(tx: Tx, shas: readonly string[]): Promise<SheetDocument[]> {
  const wanted = [...new Set(shas.map((x) => x.trim()))].filter((x) => /^[0-9a-f]{64}$/.test(x))
  if (wanted.length === 0) return []
  const found = await rows<{ id: string; kind: string; sha256: string }>(
    tx,
    sql`select id::text as id, kind, sha256 from core.document
         where sha256 = any(string_to_array(${wanted.join(',')}, ','))
         order by uploaded_at asc, id asc`,
  )
  return found.map((d) => ({ id: d.id, kind: d.kind, sha256: d.sha256.trim() }))
}
