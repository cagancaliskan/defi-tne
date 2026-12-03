/* THE REAL BLOB STORE: AWS S3 (MinIO in dev and CI) (Round 4 · Part 3 · Stage A, lane L7; plan "Storage/secrets/audit
   (AWS)"; CONNECT LIST rows 3 and 4; ADR-0017 §3 decisions 9–10).

   Chosen by `ADAPTER_BLOBS=real` (adapters/index.ts REAL_FACTORIES). The bucket is private, versioned and encrypted with
   SSE-KMS under `KMS_KEY_ID_DOCUMENTS`; the bucket policy (the founder's CloudFormation stack, F17) refuses any PUT
   without that encryption, so the header here is belt and the policy braces. What this module promises:

     · CONTENT-ADDRESSED KEYS, the mock's rule unchanged: `put(prefix, bytes)` stores at `<prefix>/<sha256>`, and the
       same bytes stored twice are one object (a HEAD first; a PUT of the same key is idempotent anyway).
     · INTEGRITY ON THE WIRE AND AT REST: every PUT carries `x-amz-checksum-sha256` (S3 recomputes it and refuses a
       mismatch) and every read is re-hashed against the sha256 in its own key before a byte is handed back — a key whose
       bytes do not hash to its name is refused (`blob_hash_mismatch`), never served.
     · ONE NETWORK PATH: every request is SigV4-signed (sigv4.ts) with credentials from credentials.ts (Vercel OIDC; the
       MinIO default pair in dev on loopback only) and sent through adapters/shared/http.ts, vendor `s3`.
     · STREAMED READS: `stream()` hands the object's body on as it arrives (`vendorStream`); `get()` reads it whole under
       a 64 MiB cap (an Order Form is at most 25 MB), so the 8 MiB buffer of `vendorFetch` never truncates a document.
     · THE AUDIT ARCHIVE (row 4): `putLocked` writes with Object Lock in COMPLIANCE mode until a retain-until date — not
       even the root account can delete it before then. lib/jobs/audit.ts ships there in the hardened tiers.

   Path-style URLs (`<endpoint>/<bucket>/<key>`): MinIO needs them, S3 accepts them on the regional endpoint, and the
   allowlist pins the host. MinIO has no KMS unless it is configured with one, so in the dev tier on loopback the SSE-KMS
   header is sent only when `KMS_KEY_ID_DOCUMENTS` is set; every other tier requires it. */
import { createHash } from 'node:crypto'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { vendorFetch, vendorHttpError, vendorStream } from '@/adapters/shared/http'
import type { BlobStore } from '@/adapters/types'
import { awsCredentials, isMinioDev, signingNow } from './credentials'
import { EMPTY_SHA256, signRequest, uriEncode } from './sigv4'

type Env = Readonly<Record<string, string | undefined>>

/** The largest object `get()` will hold in memory. Larger reads must `stream()`. */
export const BLOB_GET_CAP_BYTES = 64 * 1024 * 1024

/** A read whose bytes do not hash to the sha256 in its key, or an object over the read cap. */
export class BlobIntegrityError extends Error {
  constructor(
    readonly code: 'blob_hash_mismatch' | 'blob_too_large' | 'blob_key_invalid',
    readonly storageKey: string,
  ) {
    super(`${code}: ${storageKey}`)
    this.name = 'BlobIntegrityError'
  }
}

export interface S3Config {
  /** `https://s3.<region>.amazonaws.com` or the MinIO endpoint. */
  endpoint: string
  region: string
  bucket: string
  /** The KMS key for SSE-KMS; null only for MinIO in dev. */
  kmsKeyId: string | null
}

const KEY_SEGMENT = /^[A-Za-z0-9!_.*'():@=+,-]+$/
const SHA256_HEX = /^[0-9a-f]{64}$/

/** The S3 configuration for the documents bucket, or the reason there is none (thrown at CALL time, never at boot). */
export function s3Config(env: Env = process.env, bucketVariable: 'S3_BUCKET_DOCUMENTS' | 'S3_BUCKET_AUDIT' = 'S3_BUCKET_DOCUMENTS'): S3Config {
  const bucket = (env[bucketVariable] ?? '').trim()
  const region = (env.AWS_REGION ?? '').trim() || 'eu-central-1'
  const endpoint = ((env.S3_ENDPOINT ?? '').trim() || `https://s3.${region}.amazonaws.com`).replace(/\/+$/, '')
  if (!bucket) throw new AdapterNotBuiltError(bucketVariable, 'unset (the S3 adapter needs its bucket name)')
  const kms = (env.KMS_KEY_ID_DOCUMENTS ?? '').trim() || null
  if (!kms && !isMinioDev(env)) throw new AdapterNotBuiltError('KMS_KEY_ID_DOCUMENTS', 'unset (every S3 object is SSE-KMS outside the dev MinIO)')
  return { endpoint, region, bucket, kmsKeyId: kms }
}

/** `<endpoint>/<bucket>/<key>`, every key segment checked and encoded. */
export function objectUrl(cfg: S3Config, storageKey: string): string {
  const segments = storageKey.split('/')
  if (segments.length === 0 || segments.some((s) => !KEY_SEGMENT.test(s) || s === '.' || s === '..')) throw new BlobIntegrityError('blob_key_invalid', storageKey)
  return `${cfg.endpoint}/${cfg.bucket}/${segments.map(uriEncode).join('/')}`
}

/** The sha256 a content-addressed key names (its last segment), or null for a key that names none. */
export function shaOfKey(storageKey: string): string | null {
  const last = storageKey.split('/').pop() ?? ''
  return SHA256_HEX.test(last) ? last : null
}

const b64OfHex = (hex: string) => Buffer.from(hex, 'hex').toString('base64')

/** The headers of a PUT (pure): content type, the checksum, SSE-KMS, and Object Lock when asked. */
export function putHeaders(cfg: S3Config, args: { sha256: string; mime: string; lock?: { mode: 'COMPLIANCE'; retainUntil: string } }): Record<string, string> {
  const h: Record<string, string> = {
    'content-type': args.mime,
    'x-amz-checksum-sha256': b64OfHex(args.sha256),
    'x-amz-sdk-checksum-algorithm': 'SHA256',
  }
  if (cfg.kmsKeyId) {
    h['x-amz-server-side-encryption'] = 'aws:kms'
    h['x-amz-server-side-encryption-aws-kms-key-id'] = cfg.kmsKeyId
    h['x-amz-server-side-encryption-bucket-key-enabled'] = 'true'
  }
  if (args.lock) {
    h['x-amz-object-lock-mode'] = args.lock.mode
    h['x-amz-object-lock-retain-until-date'] = args.lock.retainUntil
  }
  return h
}

async function signed(cfg: S3Config, method: 'GET' | 'HEAD' | 'PUT', url: string, headers: Record<string, string>, payloadSha256: string, env: Env): Promise<Record<string, string>> {
  const credentials = await awsCredentials(env)
  return signRequest({ method, url, headers, payloadSha256, region: cfg.region, service: 's3', credentials, now: signingNow(), contentSha256Header: true })
}

async function readCapped(body: ReadableStream<Uint8Array>, cap: number, storageKey: string): Promise<Uint8Array> {
  const reader = body.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > cap) {
      await reader.cancel().catch(() => {})
      throw new BlobIntegrityError('blob_too_large', storageKey)
    }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.byteLength
  }
  return out
}

/** Re-hash a read against the sha256 its key names. A key that names none is returned as read. */
function verified(storageKey: string, bytes: Uint8Array): Uint8Array {
  const want = shaOfKey(storageKey)
  if (want && createHash('sha256').update(bytes).digest('hex') !== want) throw new BlobIntegrityError('blob_hash_mismatch', storageKey)
  return bytes
}

/** One S3 object store over one bucket. */
export function createS3Store(cfgOf: () => S3Config, env: Env = process.env) {
  /** Does the key exist? Without s3:ListBucket on the bucket, real S3 answers a HEAD on a missing key 403, not 404
   *  (MinIO and the replay fakes say 404). `forbiddenIsAbsent` is for the content-addressed put alone, where a PUT of
   *  the same bytes under the same key is idempotent; everywhere else a 403 stays an error (the role is missing
   *  ListBucket — connect-list rows 3–4). */
  async function head(storageKey: string, forbiddenIsAbsent = false): Promise<boolean> {
    const cfg = cfgOf()
    const url = objectUrl(cfg, storageKey)
    const res = await vendorStream({ vendor: 's3', method: 'HEAD', url, headers: await signed(cfg, 'HEAD', url, {}, EMPTY_SHA256, env) })
    await res.cancel()
    if (res.status === 200) return true
    if (res.status === 404) return false
    if (res.status === 403 && forbiddenIsAbsent) return false
    throw vendorHttpError('s3', res)
  }

  async function putObject(storageKey: string, bytes: Uint8Array, mime: string, lock?: { mode: 'COMPLIANCE'; retainUntil: string }): Promise<{ sha256: string }> {
    const cfg = cfgOf()
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const url = objectUrl(cfg, storageKey)
    // No content-length: fetch sets it from the body (undici refuses a hand-set one), and it is not signed.
    const headers = await signed(cfg, 'PUT', url, putHeaders(cfg, { sha256, mime, lock }), sha256, env)
    const res = await vendorFetch({ vendor: 's3', method: 'PUT', url, headers, body: bytes })
    if (res.status !== 200) throw vendorHttpError('s3', res)
    return { sha256 }
  }

  async function stream(storageKey: string): Promise<{ body: ReadableStream<Uint8Array>; byteSize: number | null } | null> {
    const cfg = cfgOf()
    const url = objectUrl(cfg, storageKey)
    const res = await vendorStream({ vendor: 's3', method: 'GET', url, headers: await signed(cfg, 'GET', url, {}, EMPTY_SHA256, env) })
    if (res.status === 404) {
      await res.cancel()
      return null
    }
    if (res.status !== 200 || !res.body) {
      await res.cancel()
      throw vendorHttpError('s3', res)
    }
    const len = Number.parseInt(res.headers.get('content-length') ?? '', 10)
    return { body: res.body, byteSize: Number.isFinite(len) ? len : null }
  }

  const store: BlobStore & {
    putLocked(storageKey: string, bytes: Uint8Array, mime: string, retainUntil: string): Promise<{ storageKey: string; sha256: string; byteSize: number }>
  } = {
    async put(prefix, bytes, mime) {
      const sha256 = createHash('sha256').update(bytes).digest('hex')
      const storageKey = `${prefix}/${sha256}`
      if (!(await head(storageKey, true))) await putObject(storageKey, bytes, mime)
      return { storageKey, sha256, byteSize: bytes.byteLength }
    },

    async get(storageKey) {
      const s = await stream(storageKey)
      if (!s) return null
      if (s.byteSize !== null && s.byteSize > BLOB_GET_CAP_BYTES) {
        await s.body.cancel().catch(() => {})
        throw new BlobIntegrityError('blob_too_large', storageKey)
      }
      return verified(storageKey, await readCapped(s.body, BLOB_GET_CAP_BYTES, storageKey))
    },

    async exists(storageKey) {
      return head(storageKey)
    },

    async stream(storageKey) {
      return stream(storageKey)
    },

    /** The audit archive's write: the exact key (not content-addressed — a ship file is named by its instant),
     *  locked in COMPLIANCE mode until `retainUntil` (ISO 8601 Z). Never overwrites: an existing key is refused. */
    async putLocked(storageKey, bytes, mime, retainUntil) {
      if (await head(storageKey)) throw new BlobIntegrityError('blob_key_invalid', storageKey)
      const { sha256 } = await putObject(storageKey, bytes, mime, { mode: 'COMPLIANCE', retainUntil })
      return { storageKey, sha256, byteSize: bytes.byteLength }
    },
  }
  return store
}

export type S3Store = ReturnType<typeof createS3Store>

/** `ADAPTER_BLOBS=real`: the documents bucket. The configuration is read at call time, so a missing bucket name is a
 *  refusal on first use (`AdapterNotBuiltError`), never a boot failure. */
export function createS3Blobs(env: Env = process.env): S3Store {
  return createS3Store(() => s3Config(env, 'S3_BUCKET_DOCUMENTS'), env)
}

/** The audit archive bucket (Object Lock). */
export function createS3AuditArchive(env: Env = process.env): S3Store {
  return createS3Store(() => s3Config(env, 'S3_BUCKET_AUDIT'), env)
}
