/* ENVELOPE ENCRYPTION, ONE HELPER FOR EVERY SEALED VALUE (Round 4 · Part 3 · Stage A, lane L7; plan "PART 3",
   "Storage/secrets/audit (AWS)"; ADR-0017 §3 decision 9).

   Two callers, one shape:
     · the secret store (adapters/real/aws/secret-store.ts, migration 1302 `ops.secret_envelope`): a provider admin key
       (F5), sealed before it reaches the database, opened only inside `withSecret`;
     · the outbox (lane L2, migration 1301): `sealed_vars`, a mail's true values (a reset link, an invitation), sealed
       until the dispatcher sends the mail and nulls them.

   THE ENVELOPE. A fresh 256-bit data key (DEK) per value; the value is encrypted with AES-256-GCM under the DEK; the DEK
   is "wrapped" by a key-encryption key (KEK) and only the wrapped DEK is kept beside the ciphertext. The context (what
   the value is FOR: `{ purpose: 'secret', name: 'te/acme/anthropic' }`) is bound in twice — as the GCM additional data
   of the value and of the wrapped DEK, and as the KMS EncryptionContext — so a ciphertext copied onto another row does
   not open there. Who holds the KEK is the MODE:

     · `kms`   — AWS KMS `GenerateDataKey` / `Decrypt` (key `KMS_KEY_ID_SECRETS`). The KEK never leaves KMS, every unwrap is
                 a CloudTrail line, and disabling the key is the kill switch (docs/runbooks/kms-kill-switch.md). The mode in
                 the hardened tiers ALWAYS, and in dev when `ADAPTER_SECRETS=real` chooses the real secret store. The
                 network half is adapters/real/aws/kms.ts, which throws `AdapterNotBuiltError` until stage C proves it
                 against T&E's own key (F17); the request shapes are built and unit-tested now.
     · `local` — a KEK derived in this process (HKDF-SHA256) from `OUTBOX_SEAL_KEY`, or, when that is unset, from
                 `BETTER_AUTH_SECRET` (the "dev key": a developer's .env already holds one, and nothing sealed in dev is
                 meant to outlive a reset). DEV TIER ONLY: a hardened tier that asks for it is refused
                 (`EnvelopeModeError`), because a KEK in an environment variable is exactly the static key decision 9
                 replaces. The key id records which secret derived the KEK and an 8-hex fingerprint of it, so a value
                 sealed under another key is refused by name (`envelope_kek_mismatch`), never decrypted into garbage.

   ZEROING. Every plaintext DEK and every opened value this module holds as a Buffer is overwritten with zeros when it is
   done with (`zero`); `withOpened` zeroes the value after the callback, whatever the callback did. A JavaScript string
   cannot be zeroed — a caller that needs the value as a string (`withSecret`'s callback) holds it only for the
   callback's duration and never lets it leave (adapters/types.ts `SecretStore`).

   Nothing here logs, and no error carries a value, a key or a ciphertext. Server only (node:crypto). */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto'

import { appEnv, isHardened } from '@/lib/env/app-env'
import { isWeakSecret, requireSecret } from '@/lib/env/secret'

/** Who holds the key-encryption key. */
export type EnvelopeMode = 'local' | 'kms'

/** What a sealed value is for. Bound into the AAD and the KMS EncryptionContext; keys and values are short words. */
export type EnvelopeContext = Readonly<Record<string, string>>

/** A sealed value. Every byte field is opaque; `keyId` names the KEK, never holds it. */
export interface SealedEnvelope {
  readonly v: 1
  readonly mode: EnvelopeMode
  /** `local:<variable>:<fingerprint>` or the KMS key's ARN/alias as KMS answered it. */
  readonly keyId: string
  /** The DEK, wrapped by the KEK (KMS's CiphertextBlob, or iv ‖ tag ‖ ct under the local KEK). */
  readonly wrappedDek: Uint8Array
  readonly iv: Uint8Array
  readonly tag: Uint8Array
  readonly ciphertext: Uint8Array
}

/** The key-encryption half: makes a DEK and gives back its wrapped form, and unwraps one. */
export interface KeyWrapper {
  readonly mode: EnvelopeMode
  /** The KEK this wrapper seals under. */
  readonly keyId: string
  generateDataKey(context: EnvelopeContext): Promise<{ plaintext: Buffer; wrapped: Uint8Array; keyId: string }>
  unwrap(wrapped: Uint8Array, keyId: string, context: EnvelopeContext): Promise<Buffer>
}

/** A refusal about the envelope itself. `code` is stable; the message names variables and modes, never a value. */
export class EnvelopeError extends Error {
  constructor(
    readonly code: 'envelope_malformed' | 'envelope_kek_mismatch' | 'envelope_mode_refused' | 'envelope_open_failed' | 'envelope_context_invalid',
    message: string,
  ) {
    super(message)
    this.name = 'EnvelopeError'
  }
}

type Env = Readonly<Record<string, string | undefined>>

const DEK_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16
const CONTEXT_WORD = /^[a-z][a-z0-9_]{0,31}$/
const CONTEXT_VALUE = /^[A-Za-z0-9_./:@-]{1,200}$/

/** Overwrite a buffer with zeros. Safe on null/undefined and on an already-zeroed buffer. */
export function zero(buf: Uint8Array | null | undefined): void {
  if (buf) buf.fill(0)
}

/** The context as canonical bytes: sorted keys, `k=v` lines. Refuses a context that is not short plain words, so the
 *  AAD can never smuggle a value in (a context is metadata, and it is logged by KMS). */
export function contextBytes(context: EnvelopeContext): Buffer {
  const keys = Object.keys(context).sort()
  if (keys.length === 0 || keys.length > 8) throw new EnvelopeError('envelope_context_invalid', 'an envelope context has one to eight entries')
  for (const k of keys) {
    if (!CONTEXT_WORD.test(k) || !CONTEXT_VALUE.test(context[k] ?? '')) throw new EnvelopeError('envelope_context_invalid', `envelope context entry ${JSON.stringify(k)} is not a short plain word`)
  }
  return Buffer.from(keys.map((k) => `${k}=${context[k]}`).join('\n'), 'utf8')
}

/* ── the mode ──────────────────────────────────────────────────────────────────────────────────────────────────── */

/** The mode this process seals in: `kms` in a hardened tier, or when `ADAPTER_SECRETS=real` chooses the real secret
 *  store; `local` otherwise (dev). Pure. */
export function envelopeModeFor(env: Env = process.env): EnvelopeMode {
  if (isHardened(env)) return 'kms'
  return (env.ADAPTER_SECRETS ?? '').trim().toLowerCase() === 'real' ? 'kms' : 'local'
}

/* ── local mode ────────────────────────────────────────────────────────────────────────────────────────────────── */

const LOCAL_SALT = Buffer.from('exchangeof-ai/envelope/v1', 'utf8')
const LOCAL_INFO = Buffer.from('local-kek', 'utf8')

/** Which variable derives the local KEK: `OUTBOX_SEAL_KEY` when it holds a strong value, else the dev key. */
function localSource(env: Env): 'OUTBOX_SEAL_KEY' | 'BETTER_AUTH_SECRET' {
  return isWeakSecret(env.OUTBOX_SEAL_KEY) ? 'BETTER_AUTH_SECRET' : 'OUTBOX_SEAL_KEY'
}

function readSecret(name: string, env: Env): string {
  // `requireSecret` reads process.env; a test hands its own env, read the same way (trimmed, refused when weak).
  if (env === process.env) return requireSecret(name)
  const v = env[name]
  if (isWeakSecret(v)) throw new EnvelopeError('envelope_mode_refused', `${name} is missing or weak; the local envelope key is derived from it`)
  return (v as string).trim()
}

/** The local KEK wrapper. Refused outside the dev tier. The KEK lives in this closure only. */
export function localKeyWrapper(env: Env = process.env): KeyWrapper {
  if (appEnv(env) !== 'dev') throw new EnvelopeError('envelope_mode_refused', `the local envelope key is dev-only; the ${appEnv(env)} tier seals with KMS`)
  const source = localSource(env)
  const kek = Buffer.from(hkdfSync('sha256', Buffer.from(readSecret(source, env), 'utf8'), LOCAL_SALT, LOCAL_INFO, DEK_BYTES))
  const fingerprint = createHash('sha256').update(kek).digest('hex').slice(0, 8)
  const keyId = `local:${source}:${fingerprint}`
  const aadFor = (context: EnvelopeContext) => Buffer.concat([Buffer.from(`${keyId}\n`, 'utf8'), contextBytes(context)])
  return {
    mode: 'local',
    keyId,
    async generateDataKey(context) {
      const plaintext = randomBytes(DEK_BYTES)
      const iv = randomBytes(IV_BYTES)
      const c = createCipheriv('aes-256-gcm', kek, iv)
      c.setAAD(aadFor(context))
      const ct = Buffer.concat([c.update(plaintext), c.final()])
      return { plaintext, wrapped: new Uint8Array(Buffer.concat([iv, c.getAuthTag(), ct])), keyId }
    },
    async unwrap(wrapped, sealedKeyId, context) {
      if (sealedKeyId !== keyId) throw new EnvelopeError('envelope_kek_mismatch', `sealed under ${sealedKeyId.split(':').slice(0, 2).join(':')} with another key; this process holds ${keyId.split(':').slice(0, 2).join(':')}`)
      if (wrapped.byteLength !== IV_BYTES + TAG_BYTES + DEK_BYTES) throw new EnvelopeError('envelope_malformed', 'the wrapped data key has the wrong length')
      const w = Buffer.from(wrapped)
      const d = createDecipheriv('aes-256-gcm', kek, w.subarray(0, IV_BYTES))
      d.setAAD(aadFor(context))
      d.setAuthTag(w.subarray(IV_BYTES, IV_BYTES + TAG_BYTES))
      try {
        return Buffer.concat([d.update(w.subarray(IV_BYTES + TAG_BYTES)), d.final()])
      } catch {
        throw new EnvelopeError('envelope_open_failed', 'the wrapped data key does not open under this key and context')
      }
    },
  }
}

/* ── kms mode ──────────────────────────────────────────────────────────────────────────────────────────────────── */

/** The KMS wrapper over `KMS_KEY_ID_SECRETS`. The network half is lazy (adapters/real/aws/kms.ts) and throws
 *  `AdapterNotBuiltError` until stage C. */
export function kmsKeyWrapper(env: Env = process.env, keyVariable: 'KMS_KEY_ID_SECRETS' = 'KMS_KEY_ID_SECRETS'): KeyWrapper {
  const keyId = (env[keyVariable] ?? '').trim()
  return {
    mode: 'kms',
    keyId: keyId || `unset:${keyVariable}`,
    async generateDataKey(context) {
      if (!keyId) throw new EnvelopeError('envelope_mode_refused', `${keyVariable} is not set; the kms envelope needs it`)
      const { kmsGenerateDataKey } = await import('@/adapters/real/aws/kms')
      const out = await kmsGenerateDataKey({ keyId, context }, env)
      return { plaintext: out.plaintext, wrapped: out.ciphertextBlob, keyId: out.keyId }
    },
    async unwrap(wrapped, sealedKeyId, context) {
      const { kmsDecrypt } = await import('@/adapters/real/aws/kms')
      return kmsDecrypt({ ciphertextBlob: wrapped, keyId: sealedKeyId, context }, env)
    },
  }
}

/** The wrapper this process seals with (`envelopeModeFor`). */
export function defaultKeyWrapper(env: Env = process.env): KeyWrapper {
  return envelopeModeFor(env) === 'kms' ? kmsKeyWrapper(env) : localKeyWrapper(env)
}

/* ── seal and open ─────────────────────────────────────────────────────────────────────────────────────────────── */

/** Seal `value` for `context`. The DEK is zeroed before this returns. A string is taken as UTF-8; a Buffer the caller
 *  passes is NOT zeroed here (it is the caller's). */
export async function seal(value: Uint8Array | string, context: EnvelopeContext, wrapper: KeyWrapper = defaultKeyWrapper()): Promise<SealedEnvelope> {
  const aad = contextBytes(context)
  const dek = await wrapper.generateDataKey(context)
  const plain = typeof value === 'string' ? Buffer.from(value, 'utf8') : value
  try {
    const iv = randomBytes(IV_BYTES)
    const c = createCipheriv('aes-256-gcm', dek.plaintext, iv)
    c.setAAD(aad)
    const ciphertext = Buffer.concat([c.update(plain), c.final()])
    return { v: 1, mode: wrapper.mode, keyId: dek.keyId, wrappedDek: new Uint8Array(dek.wrapped), iv: new Uint8Array(iv), tag: new Uint8Array(c.getAuthTag()), ciphertext: new Uint8Array(ciphertext) }
  } finally {
    zero(dek.plaintext)
    if (typeof value === 'string') zero(plain)
  }
}

/** Open an envelope. The caller OWNS the returned Buffer and must `zero` it — prefer `withOpened`. */
export async function open(envelope: SealedEnvelope, context: EnvelopeContext, wrapper?: KeyWrapper): Promise<Buffer> {
  if (envelope.v !== 1) throw new EnvelopeError('envelope_malformed', `envelope version ${String(envelope.v)} is not known`)
  if (envelope.iv.byteLength !== IV_BYTES || envelope.tag.byteLength !== TAG_BYTES) throw new EnvelopeError('envelope_malformed', 'the envelope iv or tag has the wrong length')
  const w = wrapper ?? (envelope.mode === 'kms' ? kmsKeyWrapper() : localKeyWrapper())
  if (w.mode !== envelope.mode) throw new EnvelopeError('envelope_mode_refused', `a ${envelope.mode} envelope cannot be opened by the ${w.mode} wrapper`)
  const aad = contextBytes(context)
  const dek = await w.unwrap(envelope.wrappedDek, envelope.keyId, context)
  try {
    const d = createDecipheriv('aes-256-gcm', dek, Buffer.from(envelope.iv))
    d.setAAD(aad)
    d.setAuthTag(Buffer.from(envelope.tag))
    try {
      return Buffer.concat([d.update(Buffer.from(envelope.ciphertext)), d.final()])
    } catch {
      throw new EnvelopeError('envelope_open_failed', 'the envelope does not open under its data key and context')
    }
  } finally {
    zero(dek)
  }
}

/** Open, hand the value to `fn`, zero it afterwards — whatever `fn` returns or throws. */
export async function withOpened<T>(envelope: SealedEnvelope, context: EnvelopeContext, fn: (value: Buffer) => Promise<T>, wrapper?: KeyWrapper): Promise<T> {
  const value = await open(envelope, context, wrapper)
  try {
    return await fn(value)
  } finally {
    zero(value)
  }
}

/* ── one string, for a single column (the outbox's `sealed_vars`) ──────────────────────────────────────────────── */

const PREFIX = 'tev1'
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64url')

/** `tev1.<mode>.<keyId b64url>.<wrappedDek>.<iv>.<tag>.<ciphertext>` — every part base64url, nothing readable. */
export function encodeEnvelope(e: SealedEnvelope): string {
  return [PREFIX, e.mode, b64(Buffer.from(e.keyId, 'utf8')), b64(e.wrappedDek), b64(e.iv), b64(e.tag), b64(e.ciphertext)].join('.')
}

export function decodeEnvelope(s: string): SealedEnvelope {
  const parts = s.split('.')
  if (parts.length !== 7 || parts[0] !== PREFIX || (parts[1] !== 'local' && parts[1] !== 'kms') || parts.slice(2).some((p) => !/^[A-Za-z0-9_-]*$/.test(p))) {
    throw new EnvelopeError('envelope_malformed', 'not a tev1 envelope')
  }
  const bytes = (p: string) => new Uint8Array(Buffer.from(p, 'base64url'))
  return {
    v: 1,
    mode: parts[1],
    keyId: Buffer.from(parts[2]!, 'base64url').toString('utf8'),
    wrappedDek: bytes(parts[3]!),
    iv: bytes(parts[4]!),
    tag: bytes(parts[5]!),
    ciphertext: bytes(parts[6]!),
  }
}

/** Seal a string and encode it in one call (the outbox's convenience). */
export async function sealToString(value: string, context: EnvelopeContext, wrapper?: KeyWrapper): Promise<string> {
  return encodeEnvelope(await seal(value, context, wrapper))
}

/** Decode and open in one call; the value is handed to `fn` as a string and the Buffer zeroed afterwards. */
export async function withOpenedString<T>(encoded: string, context: EnvelopeContext, fn: (value: string) => Promise<T>, wrapper?: KeyWrapper): Promise<T> {
  return withOpened(decodeEnvelope(encoded), context, (buf) => fn(buf.toString('utf8')), wrapper)
}
