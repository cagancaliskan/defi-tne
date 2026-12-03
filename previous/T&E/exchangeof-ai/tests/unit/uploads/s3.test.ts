/* adapters/real/aws/s3.ts — the real blob store's request shapes and its integrity rules, through the one network path
   with a fake transport (Round 4 · Part 3 · Stage A, lane L7; CONNECT LIST rows 3 and 4). The live proof against MinIO
   is tests/contract/s3/ (a scrubbed recording, replayed); this file holds the rules a recording cannot vary. */
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { setTransportForTests } from '@/adapters/shared/http'
import { resetAwsCredentials } from '@/adapters/real/aws/credentials'
import { BlobIntegrityError, createS3AuditArchive, createS3Blobs, objectUrl, putHeaders, s3Config, shaOfKey } from '@/adapters/real/aws/s3'

type Sent = { method: string; url: string; headers: Record<string, string>; body: Uint8Array | null }

const MINIO = { APP_ENV: 'dev', S3_ENDPOINT: 'http://127.0.0.1:9000', S3_BUCKET_DOCUMENTS: 'te-documents', S3_BUCKET_AUDIT: 'te-audit' }
const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex')

/** A tiny S3: objects by URL path. `missing` is what a HEAD on an absent key answers: 404, or 403 for a role
 *  without s3:ListBucket (real S3's rule). */
function fakeS3(store = new Map<string, Uint8Array>(), missing: 403 | 404 = 404) {
  const sent: Sent[] = []
  setTransportForTests(async (url, init) => {
    const u = new URL(url)
    const body = init.body instanceof Uint8Array ? init.body : typeof init.body === 'string' ? new TextEncoder().encode(init.body) : null
    sent.push({ method: init.method, url, headers: Object.fromEntries(Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v])), body })
    if (u.hostname.startsWith('sts.')) {
      return new Response('<Credentials><AccessKeyId>ASIAX</AccessKeyId><SecretAccessKey>s</SecretAccessKey><SessionToken>t</SessionToken><Expiration>2999-01-01T00:00:00Z</Expiration></Credentials>', { status: 200 })
    }
    const have = store.get(u.pathname)
    if (init.method === 'HEAD') return new Response(null, { status: have ? 200 : missing })
    if (init.method === 'GET') return have ? new Response(Buffer.from(have), { status: 200, headers: { 'content-length': String(have.byteLength) } }) : new Response('<Error/>', { status: 404 })
    if (init.method === 'PUT') {
      store.set(u.pathname, body!)
      return new Response(null, { status: 200 })
    }
    return new Response(null, { status: 405 })
  })
  return { sent, store }
}

afterEach(() => {
  setTransportForTests(null)
  resetAwsCredentials()
})

describe('configuration', () => {
  it('needs its bucket, and a KMS key everywhere but the dev MinIO — refused at call time', () => {
    expect(() => s3Config({ APP_ENV: 'dev' })).toThrow(AdapterNotBuiltError)
    expect(() => s3Config({ APP_ENV: 'staging', S3_BUCKET_DOCUMENTS: 'te-documents' })).toThrow(/KMS_KEY_ID_DOCUMENTS/)
    expect(s3Config(MINIO)).toEqual({ endpoint: 'http://127.0.0.1:9000', region: 'eu-central-1', bucket: 'te-documents', kmsKeyId: null })
    expect(s3Config({ APP_ENV: 'production', S3_BUCKET_DOCUMENTS: 'te-documents', KMS_KEY_ID_DOCUMENTS: 'alias/te-docs', AWS_REGION: 'eu-central-1' })).toEqual({
      endpoint: 'https://s3.eu-central-1.amazonaws.com', region: 'eu-central-1', bucket: 'te-documents', kmsKeyId: 'alias/te-docs',
    })
  })

  it('builds path-style URLs and refuses a key that could walk out of its prefix', () => {
    const cfg = s3Config(MINIO)
    expect(objectUrl(cfg, `tenant/abc/order-forms/${'a'.repeat(64)}`)).toBe(`http://127.0.0.1:9000/te-documents/tenant/abc/order-forms/${'a'.repeat(64)}`)
    expect(objectUrl(cfg, 'desk/recovery/d1/key:1.txt/ab')).toBe('http://127.0.0.1:9000/te-documents/desk/recovery/d1/key%3A1.txt/ab')
    for (const bad of ['', 'a//b', 'a/../b', 'a/./b', 'a/b c', 'a/b?x', 'a/%2e%2e']) expect(() => objectUrl(cfg, bad), bad).toThrow(BlobIntegrityError)
    expect(shaOfKey(`x/${'0'.repeat(64)}`)).toBe('0'.repeat(64))
    expect(shaOfKey('x/y.txt')).toBeNull()
  })

  it('writes the checksum, SSE-KMS when it has a key, and Object Lock when asked', () => {
    const s = sha('x')
    const h = putHeaders({ endpoint: 'e', region: 'eu-central-1', bucket: 'b', kmsKeyId: 'alias/te-docs' }, { sha256: s, mime: 'application/pdf', lock: { mode: 'COMPLIANCE', retainUntil: '2033-01-01T00:00:00.000Z' } })
    expect(h).toEqual({
      'content-type': 'application/pdf',
      'x-amz-checksum-sha256': Buffer.from(s, 'hex').toString('base64'),
      'x-amz-sdk-checksum-algorithm': 'SHA256',
      'x-amz-server-side-encryption': 'aws:kms',
      'x-amz-server-side-encryption-aws-kms-key-id': 'alias/te-docs',
      'x-amz-server-side-encryption-bucket-key-enabled': 'true',
      'x-amz-object-lock-mode': 'COMPLIANCE',
      'x-amz-object-lock-retain-until-date': '2033-01-01T00:00:00.000Z',
    })
    expect(putHeaders({ endpoint: 'e', region: 'r', bucket: 'b', kmsKeyId: null }, { sha256: s, mime: 'text/csv' })).not.toHaveProperty('x-amz-server-side-encryption')
  })
})

describe('the blob store on MinIO (dev, loopback)', () => {
  it('stores content-addressed, once: a HEAD, then a signed PUT with the checksum', async () => {
    const { sent } = fakeS3()
    const blobs = createS3Blobs(MINIO)
    const bytes = new TextEncoder().encode('%PDF-1.7 order form')
    const put = await blobs.put('tenant/t1/order-forms', bytes, 'application/pdf')
    expect(put).toEqual({ storageKey: `tenant/t1/order-forms/${sha(bytes)}`, sha256: sha(bytes), byteSize: bytes.byteLength })
    expect(sent.map((s) => s.method)).toEqual(['HEAD', 'PUT'])
    const p = sent[1]!
    expect(p.url).toBe(`http://127.0.0.1:9000/te-documents/tenant/t1/order-forms/${sha(bytes)}`)
    expect(p.headers['x-amz-checksum-sha256']).toBe(Buffer.from(sha(bytes), 'hex').toString('base64'))
    expect(p.headers['x-amz-content-sha256']).toBe(sha(bytes))
    expect(p.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=minioadmin\/\d{8}\/eu-central-1\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-checksum-sha256;x-amz-content-sha256;x-amz-date;x-amz-sdk-checksum-algorithm, Signature=[0-9a-f]{64}$/)
    expect(p.headers['x-amz-server-side-encryption']).toBeUndefined()
    // The same bytes again: one HEAD, no second PUT.
    await blobs.put('tenant/t1/order-forms', bytes, 'application/pdf')
    expect(sent.map((s) => s.method)).toEqual(['HEAD', 'PUT', 'HEAD'])
  })

  it('reads back, re-hashing against the key; a mismatch is refused, never served', async () => {
    const { store } = fakeS3()
    const blobs = createS3Blobs(MINIO)
    const bytes = new TextEncoder().encode('usage,csv\n')
    const { storageKey } = await blobs.put('tenant/t1/usage-csv', bytes, 'text/csv')
    expect(new TextDecoder().decode((await blobs.get(storageKey))!)).toBe('usage,csv\n')
    expect(await blobs.exists(storageKey)).toBe(true)
    expect(await blobs.get(`tenant/t1/usage-csv/${'0'.repeat(64)}`)).toBeNull()
    expect(await blobs.exists(`tenant/t1/usage-csv/${'0'.repeat(64)}`)).toBe(false)
    store.set(`/te-documents/${storageKey}`, new TextEncoder().encode('tampered'))
    await expect(blobs.get(storageKey)).rejects.toMatchObject({ code: 'blob_hash_mismatch' })
  })

  it('streams a read', async () => {
    fakeS3()
    const blobs = createS3Blobs(MINIO)
    const bytes = new Uint8Array(9 * 1024 * 1024).fill(7) // over vendorFetch's 8 MiB buffer
    const { storageKey } = await blobs.put('tenant/t1/big', bytes, 'application/pdf')
    const s = await blobs.stream(storageKey)
    expect(s!.byteSize).toBe(bytes.byteLength)
    const got = new Uint8Array(await new Response(s!.body).arrayBuffer())
    expect(got.byteLength).toBe(bytes.byteLength)
    expect((await blobs.get(storageKey))!.byteLength).toBe(bytes.byteLength)
    expect(await blobs.stream(`tenant/t1/big/${'0'.repeat(64)}`)).toBeNull()
  })
})

describe('real S3 (a hardened tier)', () => {
  const PROD = {
    APP_ENV: 'production', AWS_REGION: 'eu-central-1', AWS_ROLE_ARN: 'arn:aws:iam::000000000000:role/te-app', VERCEL_OIDC_TOKEN: 'jwt',
    S3_BUCKET_DOCUMENTS: 'te-documents', S3_BUCKET_AUDIT: 'te-audit', KMS_KEY_ID_DOCUMENTS: 'alias/te-docs',
  }

  it('signs with the OIDC session and encrypts with SSE-KMS', async () => {
    const { sent } = fakeS3()
    await createS3Blobs(PROD).put('tenant/t1/order-forms', new Uint8Array([1, 2, 3]), 'application/pdf')
    const p = sent.find((s) => s.method === 'PUT')!
    expect(p.url.startsWith('https://s3.eu-central-1.amazonaws.com/te-documents/tenant/t1/order-forms/')).toBe(true)
    expect(p.headers['x-amz-security-token']).toBe('t')
    expect(p.headers['x-amz-server-side-encryption']).toBe('aws:kms')
    expect(p.headers['x-amz-server-side-encryption-aws-kms-key-id']).toBe('alias/te-docs')
    expect(p.headers.authorization).toContain('Credential=ASIAX/')
  })

  it('locks an audit ship file in COMPLIANCE mode and never overwrites one', async () => {
    const { sent } = fakeS3()
    const archive = createS3AuditArchive(PROD)
    const out = await archive.putLocked('audit-ship/audit-ship-2026-10-12T10-00-00-000Z.jsonl', new TextEncoder().encode('{}\n'), 'application/x-ndjson', '2033-10-12T10:00:00.000Z')
    expect(out.storageKey).toBe('audit-ship/audit-ship-2026-10-12T10-00-00-000Z.jsonl')
    const p = sent.find((s) => s.method === 'PUT')!
    expect(p.url).toBe('https://s3.eu-central-1.amazonaws.com/te-audit/audit-ship/audit-ship-2026-10-12T10-00-00-000Z.jsonl')
    expect(p.headers['x-amz-object-lock-mode']).toBe('COMPLIANCE')
    expect(p.headers['x-amz-object-lock-retain-until-date']).toBe('2033-10-12T10:00:00.000Z')
    expect(p.headers.authorization).toContain('x-amz-object-lock-mode;x-amz-object-lock-retain-until-date')
    await expect(archive.putLocked(out.storageKey, new Uint8Array([1]), 'application/x-ndjson', '2033-10-12T10:00:00.000Z')).rejects.toMatchObject({ code: 'blob_key_invalid' })
  })

  it('without s3:ListBucket: the content-addressed put still writes, exists() and putLocked refuse the 403', async () => {
    const { sent, store } = fakeS3(new Map(), 403)
    const bytes = new Uint8Array([4, 5, 6])
    const out = await createS3Blobs(PROD).put('tenant/t1/order-forms', bytes, 'application/pdf')
    expect(sent.filter((s) => s.method === 'PUT')).toHaveLength(1)
    expect(store.get(`/te-documents/${out.storageKey}`)).toEqual(bytes)
    await expect(createS3Blobs(PROD).exists(`tenant/t1/x/${'b'.repeat(64)}`)).rejects.toMatchObject({ code: 'vendor_http_error', status: 403 })
    await expect(createS3AuditArchive(PROD).putLocked('audit-ship/a.jsonl', new Uint8Array([1]), 'application/x-ndjson', '2033-10-12T10:00:00.000Z'))
      .rejects.toMatchObject({ code: 'vendor_http_error', status: 403 })
  })

  it('maps a refusal from S3 to the shared error, carrying no body', async () => {
    setTransportForTests(async (url) => (new URL(url).hostname.startsWith('sts.')
      ? new Response('<Credentials><AccessKeyId>ASIAX</AccessKeyId><SecretAccessKey>s</SecretAccessKey><SessionToken>t</SessionToken><Expiration>2999-01-01T00:00:00Z</Expiration></Credentials>')
      : new Response('<Error><Code>AccessDenied</Code><Message>secret detail</Message></Error>', { status: 403, headers: { 'x-amz-request-id': 'REQ1' } })))
    const e = await createS3Blobs(PROD).get(`tenant/t1/x/${'a'.repeat(64)}`).catch((x: unknown) => x)
    expect(e).toMatchObject({ code: 'vendor_http_error', status: 403, requestId: 'REQ1' })
    expect(String((e as Error).message)).not.toContain('secret detail')
  })
})
