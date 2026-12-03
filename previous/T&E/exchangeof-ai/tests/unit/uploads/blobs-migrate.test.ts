/* scripts/blobs-migrate.ts — the pure halves of the mock → S3 copy (Round 4 · Part 3 · Stage A, lane L7; CONNECT LIST
   row 3): a blob is copied only when its bytes hash to its sha256 column AND to the name its key ends in (so it lands
   on the very key core.document holds), and the copy is refused without the real adapter and an explicit confirm. */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { checkBlob, executeRefusal, planOf, type BlobRow } from '../../../scripts/blobs-migrate'

const enc = (s: string) => new TextEncoder().encode(s)
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
const row = (prefix: string, bytes: Uint8Array, over: Partial<BlobRow> = {}): BlobRow => ({ storage_key: `${prefix}/${sha(bytes)}`, sha256: sha(bytes), byte_size: bytes.byteLength, mime: 'application/pdf', ...over })

describe('checkBlob', () => {
  it('passes a content-addressed blob whose bytes match', () => {
    const b = enc('%PDF order form')
    expect(checkBlob(row('tenant/t1/order-forms', b), b)).toBeNull()
  })

  it('refuses a size or hash that disagrees, and a key that does not end in the hash', () => {
    const b = enc('bytes')
    expect(checkBlob(row('p', b, { byte_size: 99 }), b)?.problem).toBe('size_mismatch')
    expect(checkBlob(row('p', b, { sha256: '0'.repeat(64) }), b)?.problem).toBe('hash_mismatch')
    expect(checkBlob(row('p', b, { storage_key: 'desk/baseline/d1.txt' }), b)?.problem).toBe('key_not_content_addressed')
  })
})

describe('planOf', () => {
  it('counts by top-level prefix and keeps the refused apart', () => {
    const a = enc('a')
    const b = enc('bb')
    const plan = planOf([
      { ...row('tenant/t1/order-forms', a), problem: null },
      { ...row('tenant/t2/usage-csv', b), problem: null },
      { ...row('desk/baseline', a), problem: null },
      { ...row('index/x', b), problem: { key: 'index/x/y', problem: 'hash_mismatch' } },
    ])
    expect(plan).toEqual({ blobs: 3, bytes: 4, byPrefix: { tenant: { blobs: 2, bytes: 3 }, desk: { blobs: 1, bytes: 1 } }, problems: [{ key: 'index/x/y', problem: 'hash_mismatch' }] })
  })
})

describe('executeRefusal', () => {
  it('needs the real adapter, the bucket and an explicit confirm', () => {
    expect(executeRefusal({})).toMatch(/ADAPTER_BLOBS=real/)
    expect(executeRefusal({ ADAPTER_BLOBS: 'real' })).toMatch(/S3_BUCKET_DOCUMENTS/)
    expect(executeRefusal({ ADAPTER_BLOBS: 'real', S3_BUCKET_DOCUMENTS: 'te-documents' })).toMatch(/CONFIRM_BLOBS_MIGRATE=1/)
    expect(executeRefusal({ ADAPTER_BLOBS: 'real', S3_BUCKET_DOCUMENTS: 'te-documents', CONFIRM_BLOBS_MIGRATE: '1' })).toBeNull()
  })
})
