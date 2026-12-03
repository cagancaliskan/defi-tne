/* Documents and signatures for the seller side.

   critic C28: a countersignature reference is the DOCUMENT's sha256, so a third party
   reading the evidence pack can recompute it from the bytes. That makes the document the
   unit of evidence: every schedule, declaration, distress attestation and probe receipt is
   stored as bytes in `BlobStore` and as a `core.document` row carrying their sha256, and a
   signature is an envelope over that sha256.

   The bytes of a generated document are the RFC 8785 canonical JSON of what was signed
   (`domain/audit.canonicalJson`) — the same canonical form the audit chain hashes — so two
   renderings of one schedule cannot hash differently.

   Storage keys follow `listing/<listingId>/<kind>` so P5-E can find the seller's signed
   slice schedule when it assembles the evidence pack (reported as a request). */
import { createHash } from 'node:crypto'

import { adapters } from '@/adapters'
import type { Signer } from '@/adapters/types'
import { canonicalJson, type Json } from '@/domain/audit'
import type { TenantContext } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { asSeller, raw, rows, toIso, type Tx } from './sql'

export const SELLER_DOCUMENT_KINDS = [
  'seller_slice_schedule',
  'provenance_declaration',
  'distress_attestation',
  'seller_probe_receipt',
  'seller_quote',
] as const

export type SellerDocumentKind = (typeof SELLER_DOCUMENT_KINDS)[number]

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export function canonicalBytes(body: Json): Uint8Array {
  return new TextEncoder().encode(canonicalJson(body))
}

/** Put the bytes in the blob store (outside the transaction — the store is not enlisted in
 *  it) and write the `core.document` row inside the seller's transaction. */
export async function storeDocument(
  tx: Tx,
  input: { tenantId: string; userId: string; kind: SellerDocumentKind; key: string; bytes: Uint8Array; mime: string },
): Promise<{ id: string; sha256: string; storageKey: string; byteSize: number }> {
  const a = await adapters()
  const put = await a.blobs.put(input.key, input.bytes, input.mime)
  const found = await rows<{ id: string }>(
    tx,
    raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
        values (${input.tenantId}::uuid, ${input.kind}, ${put.storageKey}, ${put.sha256}, ${put.byteSize}, ${input.mime}, ${input.userId}::uuid)
        returning id::text`,
  )
  return { id: found[0].id, sha256: put.sha256, storageKey: put.storageKey, byteSize: put.byteSize }
}

/** The signer entry for the acting person, from the session (never typed by the client). */
export function signerFor(person: { userId: string; name: string; email: string }, role: Signer['role']): Signer {
  return { userId: person.userId, name: person.name, email: person.email, role }
}

/* ── the /signatures inbox ───────────────────────────────────────────────────────────── */

export type InboxKind =
  | 'baseline'
  | 'seller_slice_schedule'
  | 'buyer_slice_schedule'
  | 'acknowledgement'
  | 'distress_attestation'
  | 'provenance_declaration'
  | 'other'

export interface InboxRow {
  documentId: string | null
  kind: InboxKind
  rawKind: string
  title: string | null
  sha256: string | null
  uploadedAt: string
  envelopeId: string | null
  envelopeState: 'sent' | 'signed' | 'countersigned' | 'declined' | 'unsigned'
  /** The acting person's own part on the envelope, if any. */
  myRole: 'signer' | 'countersigner' | null
  iHaveSigned: boolean
  countersignatureRef: string | null
  /** For acknowledgements: kind + version, signed at. */
  acknowledgement: { kind: string; version: string; signedAt: string } | null
}

/* THE READER WAS LOOKING FOR A KIND NOTHING WRITES (21 Sep 2026).

   `INBOX_KINDS` filters `core.document.kind`, and it listed `buyer_slice_schedule`. Nothing
   in the repository has ever written that. The actual rows, counted in the seeded database:

     seller_slice_schedule   7   lib/actions/market-seller/wizard.ts:711   ✓ matched
     slice_schedule         15   lib/actions/transfers/core/consent.ts:74  ✗ missed
     slice_schedule_buyer    5   lib/actions/transfers/core/evidence.ts:119 ✗ missed

   So twenty of twenty-seven slice schedules never reached /signatures, and the buyer's
   countersigned one never did at all — on the page whose whole job is "documents you are a
   party to". It reads as "nothing to sign", which is the same lie as an empty queue.

   THE READER IS FIXED, NOT THE WRITERS. Those rows exist with those kinds; renaming what
   `evidence.ts` and `consent.ts` write would orphan every document already filed. The
   normalised `InboxKind` keeps `buyer_slice_schedule` — it is a UI label both locales
   already gloss (messages/<locale>/market-common.json) — and only the RAW kinds change. */
function inboxKind(kind: string): InboxKind {
  if (kind.includes('baseline')) return 'baseline'
  if (kind === 'slice_schedule_buyer') return 'buyer_slice_schedule'
  if (kind === 'slice_schedule' || kind === 'seller_slice_schedule') return 'seller_slice_schedule'
  if (kind === 'distress_attestation' || kind === 'provenance_declaration') return kind
  if (kind.startsWith('acknowledgement')) return 'acknowledgement'
  return 'other'
}

/** RAW `core.document.kind` values, which are not the normalised `InboxKind` above. */
export const INBOX_KINDS = ['seller_slice_schedule', 'slice_schedule', 'slice_schedule_buyer', 'distress_attestation', 'provenance_declaration', 'baseline', 'desk_baseline', 'baseline_countersign', 'acknowledgement']

/** Documents this organisation can read (RLS) that belong to a signing flow, joined to the
 *  envelope over their sha256. The envelopes are the first-party e-signature's (0053), read
 *  through the tenant's own window — only for sha256s the tenant-scoped read already returned,
 *  and for envelopes that name this person as a party. */
export async function inboxOf(ctx: TenantContext): Promise<InboxRow[]> {
  const { docs, acks } = await asSeller(ctx, async (tx) => ({
    docs: await rows<{ id: string; kind: string; sha256: string; uploaded_at: Date | string }>(
      tx,
      raw`select id::text, kind, sha256, uploaded_at from core.document
           where tenant_id = core.current_tenant() and kind = any(string_to_array(${INBOX_KINDS.join(',')}, ','))
           order by uploaded_at desc limit 200`,
    ),
    acks: await rows<{ id: string; kind: string; version: string; signed_at: Date | string; document_id: string | null }>(
      tx,
      raw`select id::text, kind::text as kind, version, signed_at, document_id::text as document_id
            from core.acknowledgement where tenant_id = core.current_tenant() order by signed_at desc`,
    ),
  }))

  // A desk baseline countersigned before envelopes existed (or seeded) records its signature
  // on `desk.deal.baseline_signed_at` (P5-B); the deal is the truth, so the inbox reads it
  // rather than calling a countersigned baseline "unsigned".
  const baselineSigned = new Map<string, string>(
    (
      await asSeller(ctx, (tx) =>
        rows<{ document_id: string; signed_at: Date | string }>(
          tx,
          raw`select baseline_document_id::text as document_id, baseline_signed_at as signed_at from desk.deal
               where tenant_id = core.current_tenant() and baseline_document_id is not null and baseline_signed_at is not null`,
        ),
      ).catch((e: unknown) => {
        log.error('market_seller.inbox.baselines_unreadable', { error: e })
        return [] as { document_id: string; signed_at: Date | string }[]
      })
    ).map((r) => [r.document_id, toIso(r.signed_at) ?? ''] as const),
  )

  const shas = docs.map((d) => d.sha256.trim())
  // The envelopes over those documents, and every envelope that names this person (a desk baseline sent for
  // countersignature), through the tenant's one window on the first-party e-signature (0053
  // core.esign_envelopes_visible: bound to the session's own person and organisation; only its own signature).
  type Env = { id: string; title: string; document_sha256: string; signers: unknown; state: InboxRow['envelopeState']; countersignature_ref: string | null; signed_by_me: boolean }
  const envelopes: Env[] = await asSeller(ctx, (tx) =>
    rows<Env>(
      tx,
      raw`select o_id::text as id, o_title as title, o_document_sha256 as document_sha256, o_signers as signers, o_state as state,
                 o_countersignature_ref as countersignature_ref, o_signed_by_me as signed_by_me
            from core.esign_envelopes_visible(null, ${shas}::text[], true)`,
    ),
  ).catch((e: unknown) => {
    // An unreadable envelope window is logged with a code, and the inbox still lists the documents (unsigned) rather
    // than pretending there are none.
    log.error('market_seller.inbox.envelopes_unreadable', { error: e })
    return [] as Env[]
  })

  const signedByMe: Set<string> = new Set(envelopes.filter((e) => e.signed_by_me).map((e) => e.id))

  const bySha = new Map<string, Env>()
  for (const e of envelopes) bySha.set(e.document_sha256.trim(), e)

  const out: InboxRow[] = []
  const seenEnvelopes = new Set<string>()
  for (const d of docs) {
    const sha = d.sha256.trim()
    const env = bySha.get(sha) ?? null
    if (env) seenEnvelopes.add(env.id)
    const signers = parseSigners(env?.signers)
    const mine = signers.find((s) => s.userId === ctx.userId) ?? null
    out.push({
      documentId: d.id,
      kind: inboxKind(d.kind),
      rawKind: d.kind,
      title: env?.title ?? null,
      sha256: sha,
      uploadedAt: toIso(d.uploaded_at) ?? '',
      envelopeId: env?.id ?? null,
      envelopeState: env?.state ?? (baselineSigned.has(d.id) ? 'countersigned' : 'unsigned'),
      myRole: mine?.role ?? null,
      iHaveSigned: env ? signedByMe.has(env.id) : false,
      countersignatureRef: env?.countersignature_ref?.trim() ?? null,
      acknowledgement: null,
    })
  }
  // Envelopes naming this person over a document another organisation holds (a desk
  // baseline sent for countersignature): shown with the envelope's own sha256.
  for (const env of envelopes) {
    if (seenEnvelopes.has(env.id)) continue
    const signers = parseSigners(env.signers)
    const mine = signers.find((s) => s.userId === ctx.userId) ?? null
    if (!mine) continue
    out.push({
      documentId: null,
      kind: inboxKind(env.title.split(' · ')[0].trim()),
      rawKind: 'envelope',
      title: env.title,
      sha256: env.document_sha256.trim(),
      uploadedAt: '',
      envelopeId: env.id,
      envelopeState: env.state,
      myRole: mine.role,
      iHaveSigned: signedByMe.has(env.id),
      countersignatureRef: env.countersignature_ref?.trim() ?? null,
      acknowledgement: null,
    })
  }
  for (const a of acks) {
    out.push({
      documentId: a.document_id,
      kind: 'acknowledgement',
      rawKind: a.kind,
      title: null,
      sha256: null,
      uploadedAt: toIso(a.signed_at) ?? '',
      envelopeId: null,
      envelopeState: 'countersigned',
      myRole: null,
      iHaveSigned: true,
      countersignatureRef: null,
      acknowledgement: { kind: a.kind, version: a.version, signedAt: toIso(a.signed_at) ?? '' },
    })
  }
  return out
}

/** A person an envelope names: their id, their role and the name the envelope named them by. */
export type EnvelopeSigner = Pick<Signer, 'userId' | 'role' | 'name'>

function parseSigners(v: unknown): EnvelopeSigner[] {
  if (Array.isArray(v)) return v as EnvelopeSigner[]
  if (typeof v === 'string') {
    try {
      const p = JSON.parse(v) as unknown
      return Array.isArray(p) ? (p as EnvelopeSigner[]) : []
    } catch {
      return []
    }
  }
  return []
}

export interface EnvelopeForAction {
  id: string
  signers: EnvelopeSigner[]
  state: InboxRow['envelopeState']
  documentSha256: string
}

/** The envelope a countersign action names, as this person's session sees it (0053 core.esign_envelopes_visible: an
 *  envelope that names them, or over their organisation's document) — null otherwise. The signers carry the name the
 *  envelope named them by. */
export async function envelopeById(id: string, ctx: TenantContext): Promise<EnvelopeForAction | null> {
  const found = await asSeller(ctx, (tx) =>
    rows<{ id: string; signers: unknown; state: InboxRow['envelopeState']; document_sha256: string }>(
      tx,
      raw`select o_id::text as id, o_signers as signers, o_state as state, o_document_sha256 as document_sha256
            from core.esign_envelopes_visible(array[${id}]::uuid[], null, false)
           where o_id = ${id}::uuid`,
    ),
  )
  const r = found[0]
  return r ? { id: r.id, signers: parseSigners(r.signers), state: r.state, documentSha256: r.document_sha256.trim() } : null
}

export interface DocumentView {
  id: string
  kind: string
  sha256: string
  mime: string | null
  byteSize: number | null
  uploadedAt: string
  /** The bytes as text when they are text; null when the blob is missing. */
  text: string | null
  /** sha256 recomputed over the stored bytes. */
  recomputed: string | null
}

/** Open one document the organisation can read, and re-hash its bytes. */
export async function documentView(ctx: TenantContext, id: string): Promise<DocumentView | null> {
  const found = await asSeller(ctx, (tx) =>
    rows<{ id: string; kind: string; sha256: string; mime: string | null; byte_size: string | number | null; uploaded_at: Date | string; storage_key: string }>(
      tx,
      raw`select id::text, kind, sha256, mime, byte_size, uploaded_at, storage_key from core.document where id = ${id}::uuid`,
    ),
  )
  const d = found[0]
  if (!d) return null
  const a = await adapters()
  const bytes = await a.blobs.get(d.storage_key)
  const isText = (d.mime ?? '').startsWith('text/') || (d.mime ?? '').includes('json')
  return {
    id: d.id,
    kind: d.kind,
    sha256: d.sha256.trim(),
    mime: d.mime,
    byteSize: d.byte_size === null ? null : typeof d.byte_size === 'number' ? d.byte_size : parseInt(d.byte_size, 10),
    uploadedAt: toIso(d.uploaded_at) ?? '',
    text: bytes && isText ? new TextDecoder().decode(bytes) : null,
    recomputed: bytes ? sha256Hex(bytes) : null,
  }
}
