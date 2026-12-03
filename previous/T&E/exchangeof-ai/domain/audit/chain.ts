/* The per-tenant audit hash chain (ADR-05; integrity.md §4.1; 05 §2.9).

     genesisHash(tenantId)       = sha256(tenantId | zero-uuid)
     chainHash(prevHash, row)    = sha256(prevHash + canonicalJson(rowWithoutHashFields))
     verifyChain(rows, expect?)  = walks the chain, recomputing every hash, and reports every
                                   break — optionally against the chain's genesis, its stored
                                   head and its last external anchor (SEC-032)
     anchorDigest(heads)         = sha256 of every chain head, the value mailed each hour

   `row` passed to `chainHash` must already exclude `id` and `hash` and must carry
   `prev_hash` equal to the `prevHash` argument (integrity.md §4.1: "exclude id, hash;
   include prev_hash"). `at` must be an ISO Z instant at millisecond precision — this
   function does not itself format `at` (that is `lib/clock.ts`'s job); it only refuses a
   row whose `prev_hash` field disagrees with the hash argument, which is the one
   mistake that would silently break the chain rather than just fail verification later. */
import { createHash } from 'node:crypto'
import { canonicalJson, type Json } from './canonical'

const ZERO_UUID = '00000000-0000-0000-0000-000000000000'

function sha256Hex(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex')
}

/** sha256 of the tenant's uuid, or of the zero uuid for a tenant-less (platform) chain. */
export function genesisHash(tenantId: string | null): string {
  return sha256Hex(tenantId ?? ZERO_UUID)
}

export interface AuditRowFields {
  [k: string]: Json | undefined
  prev_hash: string
}

/** sha256(prevHash + canonicalJson(row)). `row` must not carry `id` or `hash`, and its
 *  own `prev_hash` field must equal `prevHash` — both are cheap guards against the two
 *  ways a caller could silently desynchronize the chain. */
export function chainHash(prevHash: string, row: AuditRowFields): string {
  if ('id' in row) throw new TypeError('domain/audit: chainHash row must not include `id` (ADR-05 excludes it from the hashed bytes)')
  if ('hash' in row) throw new TypeError('domain/audit: chainHash row must not include `hash` (ADR-05 excludes it from the hashed bytes)')
  if (row.prev_hash !== prevHash) {
    throw new TypeError(
      `domain/audit: chainHash row.prev_hash (${JSON.stringify(row.prev_hash)}) must equal the prevHash argument (${JSON.stringify(prevHash)})`,
    )
  }
  return sha256Hex(prevHash + canonicalJson(row as Json))
}

/** One `ops.audit_event` row, as `verifyChain` needs it: every column except the
 *  narrower `AuditRowFields` shape is passed through `...rest` into the hash. */
export interface AuditRow extends AuditRowFields {
  id?: string
  hash: string
}

/** Why a row, or the chain around it, does not verify (SECURITY-R1 SEC-032). */
export type ChainBreakReason =
  /** Row 0 does not link to `genesisHash(chainKey)`: the chain's first rows were removed. */
  | 'genesis'
  /** `prev_hash` is not the previous row's `hash`: a row was removed or the order changed. */
  | 'link'
  /** The stored `hash` is not the hash of the row: the row was edited. */
  | 'hash'
  /** The row cannot be hashed at all. */
  | 'malformed'
  /** The last row is not `ops.audit_chain_head`: the tail was removed, or the head moved. */
  | 'head'
  /** The row the last anchor named no longer carries the anchored hash, or is gone. */
  | 'anchor'

export interface ChainBreak {
  /** Position in `rows` (for `head` and `anchor`, where the missing row would be). */
  index: number
  reason: ChainBreakReason
  /** The row's own `id`, when the row exists and carried one. */
  id?: string
}

/** What the chain must also agree with, beyond its own internal linkage. Each part is
 *  checked only when it is passed, so a caller that has no head or anchor to hand (a
 *  tenant's own register page, a shipped file) still gets the linkage verdict. */
export interface ChainExpectations {
  /** The chain's key: a tenant uuid, or null / the zero uuid for the platform chain. Row 0
   *  must carry `genesisHash(chainKey)` as its `prev_hash` — the database trigger demands the
   *  same of the first row it ever links. */
  chainKey?: string | null
  /** `ops.audit_chain_head` for this chain, or null when the database holds none. The last
   *  row must be the head: same hash, and the same id when `lastId` is given. */
  head?: { lastHash: string; lastId?: string | null } | null
  /** The chain's entry in the last anchor sent outside the database (the hourly heads mail):
   *  the row with `lastId` must still exist and still carry `lastHash`. */
  anchor?: { lastId: string; lastHash: string } | null
}

export interface VerifyChainResult {
  ok: boolean
  /** Index of the first break (the lowest `breaks[].index`). Absent when `ok`. */
  brokenAt?: number
  /** EVERY break, in row order — not only the first. Empty when `ok`. */
  breaks: ChainBreak[]
}

/** Walks `rows` in order, recomputing each hash from `prevHash + canonicalJson(row)` and
 *  checking chain linkage (`rows[i].prev_hash === rows[i-1].hash`), and reports every row that
 *  fails, so one edit early in a chain does not hide a second one later.

    Without `expect`, the first row's own `prev_hash` is trusted as the chain's starting point:
    that proves internal consistency, not completeness. The three expectations close what that
    leaves open (SEC-032) — a chain whose first rows were deleted and the rest relinked
    (`chainKey`: genesis), a chain whose tail was cut off (`head`), and a chain rewritten from
    some row onwards with every later hash recomputed, head included (`anchor`: the heads were
    sent outside the database before the rewrite, and the rewritten row no longer matches). */
export function verifyChain(rows: readonly AuditRow[], expect: ChainExpectations = {}): VerifyChainResult {
  const breaks: ChainBreak[] = []
  const at = (index: number, reason: ChainBreakReason) => {
    const id = rows[index]?.id
    breaks.push(id === undefined ? { index, reason } : { index, reason, id })
  }

  if (expect.chainKey !== undefined && rows.length > 0 && rows[0]!.prev_hash !== genesisHash(expect.chainKey)) at(0, 'genesis')

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    if (i > 0 && row.prev_hash !== rows[i - 1]!.hash) at(i, 'link')
    const { id: _id, hash, ...rest } = row
    void _id
    let recomputed: string
    try {
      recomputed = chainHash(row.prev_hash, rest as AuditRowFields)
    } catch {
      at(i, 'malformed')
      continue
    }
    if (recomputed !== hash) at(i, 'hash')
  }

  if (expect.anchor) {
    const anchoredId = expect.anchor.lastId
    const found = rows.findIndex((r) => r.id === anchoredId)
    if (found === -1) {
      const after = rows.findIndex((r) => r.id !== undefined && compareIds(r.id, anchoredId) > 0)
      breaks.push({ index: after === -1 ? rows.length : after, reason: 'anchor' })
    } else if (rows[found]!.hash !== expect.anchor.lastHash) {
      at(found, 'anchor')
    }
  }

  if (expect.head !== undefined) {
    const last = rows.length - 1
    const head = expect.head
    if (head === null) {
      if (rows.length > 0) at(last, 'head')
    } else if (rows.length === 0) {
      breaks.push({ index: 0, reason: 'head' })
    } else {
      const lastRow = rows[last]!
      const idMismatch = head.lastId !== undefined && head.lastId !== null && lastRow.id !== undefined && lastRow.id !== head.lastId
      if (lastRow.hash !== head.lastHash || idMismatch) at(last, 'head')
    }
  }

  if (breaks.length === 0) return { ok: true, breaks }
  breaks.sort((a, b) => a.index - b.index)
  return { ok: false, brokenAt: breaks[0]!.index, breaks }
}

/** Compares two `ops.audit_event` ids (bigint identities, as decimal strings) numerically. */
function compareIds(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length
  return a < b ? -1 : a > b ? 1 : 0
}

/* ── the anchor (SEC-032) ─────────────────────────────────────────────────────────────────

   Unkeyed SHA-256 makes the chain tamper-EVIDENT only against someone who cannot also
   rewrite every later hash and the head — and the one actor who can write the table at all
   (the migrator, a restore, a database operator) can do exactly that. So once an hour the
   head of every chain is fixed somewhere that actor does not control: `anchorDigest` of the
   heads is mailed to compliance and the auditor (lib/jobs/audit.ts), and the list itself is
   kept with that run. Anyone holding the mail can later prove both that the kept list is the
   one that was sent (its digest matches) and that no anchored row has changed since
   (`verifyChain(rows, { anchor })`). A KMS-signed head in object-locked storage replaces the
   mail when the infrastructure exists (debt #5; SECURITY-R1 founder question 13). */

/** One chain's head as anchored. `last_id` is the bigint id as a decimal string. */
export interface AnchoredHead {
  chain_key: string
  last_id: string | null
  last_hash: string
}

/** The anchor's heads in their one canonical order (by chain key). */
export function canonicalHeads(heads: readonly AnchoredHead[]): AnchoredHead[] {
  return [...heads]
    .map((h) => ({ chain_key: h.chain_key, last_id: h.last_id, last_hash: h.last_hash }))
    .sort((a, b) => (a.chain_key < b.chain_key ? -1 : a.chain_key > b.chain_key ? 1 : 0))
}

/** sha256 of the canonical JSON of every head, sorted by chain key — the value the mail
 *  carries. Independent of the order the heads were read in. */
export function anchorDigest(heads: readonly AnchoredHead[]): string {
  return sha256Hex(canonicalJson(canonicalHeads(heads) as unknown as Json))
}

/* THE HEADS TRAVEL WITH THE MAIL (SECURITY-R1 SEC-032, fix round; verifier 3 #3). The mail used
   to carry only the digest; the list of heads the digest covers stayed in `ops.job_run` — inside
   the very database the anchor protects. So the attacker SEC-032 names (someone who can write the
   database) deleted a tail row, moved the head back, rewrote the stored anchor to match, and
   the nightly verify answered "intact". The mail now carries every head, one per line, in the
   canonical order, and `parseAnchorHeads` reads such a mail body back, so the database can be
   checked against what was mailed (`verifyAgainstMailedAnchor`, lib/jobs/audit.ts) rather than
   against its own copy. */

/** One head per line: `<chain key> <last id or -> <last hash>`, in the canonical order. */
export function formatAnchorHeads(heads: readonly AnchoredHead[]): string {
  return canonicalHeads(heads)
    .map((h) => `${h.chain_key} ${h.last_id ?? '-'} ${h.last_hash}`)
    .join('\n')
}

const HEAD = /(?:^|\s)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s+(\d+|-)\s+([0-9a-f]{64})(?=\s|$)/gi

/** Every head in `text` (a pasted mail body, a saved copy) — whatever else it holds is ignored,
 *  and a head that a mail client re-flowed onto one line with the next is still read. */
export function parseAnchorHeads(text: string): AnchoredHead[] {
  const out: AnchoredHead[] = []
  for (const m of text.matchAll(HEAD)) {
    out.push({ chain_key: m[1].toLowerCase(), last_id: m[2] === '-' ? null : m[2], last_hash: m[3].toLowerCase() })
  }
  return canonicalHeads(out)
}
