/* CHUNKED UPLOADS — THE SERVER HALF (Round 4 · Part 3 · Stage A, lane L7; plan deviation 2; ADR-0017 §3 decision 10;
   migration 1303 `ops.upload`, `ops.upload_part`).

   Three steps, each in the person's own tenant session (withSession: `app.tenant_id`, `app.user_id`), so the database
   doors bind every upload to its tenant AND its person without trusting a parameter:

     open     → `ops.upload_open(purpose, byteSize, mime)`: a session id, one hour, at most eight open per tenant;
     put part → the part's bytes go to the blob store under `tmp/uploads/<id>/<n>` (content-addressed below that, so the
                key ends in the part's sha256), then `ops.upload_part_put` records key, sha256 and size — exactly 4 MiB
                but the last; a resent part replaces the earlier one;
     consume  → the handler of the purpose (order form, usage CSV) reads every part back, re-hashes each against the
                sha256 its key names, concatenates them, checks the total against the session's size, and only then
                calls `ops.upload_consume`, which checks the purpose, the person, completeness and one use, and returns
                the parts again — compared with what was read, so a part replaced in between is refused, not mixed in.

   A refusal is an `UploadRefusal` with a stable code (the database's `upload_<code>:` message prefix, or this module's
   own), which the routes answer with a status and the handlers answer as their own file refusal. Nothing here logs a
   byte. Server only. */
import { createHash } from 'node:crypto'

import { adapters } from '@/adapters'
import type { TenantContext } from '@/lib/auth/session'
import { asTenant, raw, rows, type Tx } from '@/lib/queries/auth/sql'
import { normaliseMime, openRefusal, partBytesOf, UPLOAD_PART_BYTES, type UploadPurpose } from './plan'

export type UploadRefusalCode =
  | 'upload_purpose_unknown'
  | 'upload_empty'
  | 'upload_too_large'
  | 'upload_invalid'
  | 'upload_no_session'
  | 'upload_too_many_open'
  | 'upload_not_found'
  | 'upload_consumed'
  | 'upload_expired'
  | 'upload_part_invalid'
  | 'upload_part_size'
  | 'upload_incomplete'
  | 'upload_corrupt'

/** The HTTP status each refusal answers with on the upload routes. */
export const UPLOAD_REFUSAL_STATUS: Readonly<Record<UploadRefusalCode, number>> = {
  upload_purpose_unknown: 422,
  upload_empty: 422,
  upload_too_large: 413,
  upload_invalid: 422,
  upload_no_session: 401,
  upload_too_many_open: 429,
  upload_not_found: 404,
  upload_consumed: 409,
  upload_expired: 410,
  upload_part_invalid: 422,
  upload_part_size: 422,
  upload_incomplete: 409,
  upload_corrupt: 422,
}

export class UploadRefusal extends Error {
  constructor(readonly code: UploadRefusalCode) {
    super(code)
    this.name = 'UploadRefusal'
  }
}

const DB_CODES = new Set<UploadRefusalCode>(['upload_invalid', 'upload_no_session', 'upload_too_many_open', 'upload_not_found', 'upload_consumed', 'upload_expired', 'upload_part_invalid', 'upload_part_size', 'upload_incomplete'])

/** A refusal the 1303 doors raised, by the code their message starts with; anything else is rethrown as itself. */
export function refusalOf(e: unknown): UploadRefusal | null {
  if (e instanceof UploadRefusal) return e
  const msg = typeof e === 'object' && e !== null && typeof (e as { message?: unknown }).message === 'string' ? (e as { message: string }).message : ''
  const m = /^(upload_[a-z_]+):/.exec(msg)
  const code = m?.[1] as UploadRefusalCode | undefined
  return code && DB_CODES.has(code) ? new UploadRefusal(code) : null
}

async function inSession<T>(tenant: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await asTenant({ tenantId: tenant.tenantId, userId: tenant.userId, orgType: tenant.orgType, role: tenant.role }, fn)
  } catch (e) {
    throw refusalOf(e) ?? e
  }
}

export type UploadRow = { id: string; purpose: UploadPurpose; mime: string; byte_size: string; part_count: number; state: 'open' | 'consumed'; user_id: string; live: boolean }

/** Open a session. */
export async function openUpload(tenant: TenantContext, input: { purpose: unknown; byteSize: unknown; mime?: unknown }): Promise<{ uploadId: string; partBytes: number; partCount: number }> {
  const why = openRefusal(input.purpose, input.byteSize)
  if (why) throw new UploadRefusal(why)
  const purpose = input.purpose as UploadPurpose
  const byteSize = input.byteSize as number
  const made = await inSession(tenant, (tx) => rows<{ id: string }>(tx, raw`select ops.upload_open(${purpose}, ${byteSize}::bigint, ${normaliseMime(input.mime)})::text as id`))
  const id = made[0]?.id
  if (!id) throw new UploadRefusal('upload_invalid')
  return { uploadId: id, partBytes: UPLOAD_PART_BYTES, partCount: Math.ceil(byteSize / UPLOAD_PART_BYTES) }
}

/** The session as its own person sees it (tenant RLS), with `live` = open and not expired by the business clock. */
export async function uploadOf(tenant: TenantContext, uploadId: string): Promise<UploadRow | null> {
  const found = await inSession(tenant, (tx) =>
    rows<UploadRow>(
      tx,
      raw`select id::text, purpose, mime, byte_size::text, part_count, state, user_id::text, (state = 'open' and expires_at > ops.now()) as live
            from ops.upload where id = ${uploadId}::uuid`,
    ),
  )
  const row = found[0]
  // Another person of the same organisation sees the row (tenant RLS) but it is not theirs to fill or use.
  return row && row.user_id === tenant.userId ? row : null
}

/** Store and record one part. The caller has already capped the body at `UPLOAD_PART_BYTES`. */
export async function putPart(tenant: TenantContext, upload: UploadRow, n: number, bytes: Uint8Array): Promise<{ n: number; sha256: string }> {
  if (upload.state !== 'open') throw new UploadRefusal('upload_consumed')
  if (!upload.live) throw new UploadRefusal('upload_expired')
  const want = partBytesOf(Number(upload.byte_size), n)
  if (want === null) throw new UploadRefusal('upload_part_invalid')
  if (bytes.byteLength !== want) throw new UploadRefusal('upload_part_size')
  const put = await (await adapters()).blobs.put(`tmp/uploads/${upload.id}/${n}`, bytes, 'application/octet-stream')
  await inSession(tenant, (tx) =>
    rows(tx, raw`select ops.upload_part_put(${upload.id}::uuid, ${n}::integer, ${put.storageKey}, ${put.sha256}, ${put.byteSize}::integer)`),
  )
  return { n, sha256: put.sha256 }
}

type PartRow = { n: number; storage_key: string; sha256: string; byte_size: number }

/** The whole file of a complete session, once: read, verified, concatenated, then consumed. */
export async function consumeUpload(tenant: TenantContext, uploadId: string, purpose: UploadPurpose): Promise<{ bytes: Uint8Array; mime: string; sha256: string }> {
  const upload = await uploadOf(tenant, uploadId)
  if (!upload || upload.purpose !== purpose) throw new UploadRefusal('upload_not_found')
  if (upload.state !== 'open') throw new UploadRefusal('upload_consumed')
  if (!upload.live) throw new UploadRefusal('upload_expired')
  const listed = await inSession(tenant, (tx) =>
    rows<PartRow>(tx, raw`select n, storage_key, sha256::text as sha256, byte_size from ops.upload_part where upload_id = ${uploadId}::uuid order by n`),
  )
  if (listed.length !== upload.part_count) throw new UploadRefusal('upload_incomplete')

  const blobs = (await adapters()).blobs
  const total = Number(upload.byte_size)
  const out = new Uint8Array(total)
  let at = 0
  for (const p of listed) {
    const bytes = await blobs.get(p.storage_key)
    if (!bytes || bytes.byteLength !== p.byte_size || at + bytes.byteLength > total) throw new UploadRefusal('upload_corrupt')
    if (createHash('sha256').update(bytes).digest('hex') !== p.sha256) throw new UploadRefusal('upload_corrupt')
    out.set(bytes, at)
    at += bytes.byteLength
  }
  if (at !== total) throw new UploadRefusal('upload_corrupt')

  // One use, in the database: the door re-checks the person, the purpose, completeness and expiry.
  const consumed = await inSession(tenant, (tx) =>
    rows<PartRow & { mime: string }>(tx, raw`select n, storage_key, sha256, byte_size, mime from ops.upload_consume(${uploadId}::uuid, ${purpose})`),
  )
  const same = consumed.length === listed.length && consumed.every((c, i) => c.n === listed[i]!.n && c.sha256 === listed[i]!.sha256)
  if (!same) throw new UploadRefusal('upload_corrupt')
  return { bytes: out, mime: upload.mime, sha256: createHash('sha256').update(out).digest('hex') }
}
