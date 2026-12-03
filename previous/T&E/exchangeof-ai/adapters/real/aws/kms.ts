/* AWS KMS — THE KEY-ENCRYPTION HALF OF THE ENVELOPE (Round 4 · Part 3 · Stage A, lane L7; plan "Storage/secrets/audit
   (AWS)": "secrets = KMS envelope … GenerateDataKey + AES-256-GCM"; ADR-0017 §3 decision 9).

   Two calls, both KMS's JSON protocol (`POST /` on `kms.<region>.amazonaws.com`, `X-Amz-Target: TrentService.<Op>`,
   `Content-Type: application/x-amz-json-1.1`, SigV4 service `kms`):
     · GenerateDataKey { KeyId, KeySpec: AES_256, EncryptionContext } → { Plaintext, CiphertextBlob, KeyId }
     · Decrypt { CiphertextBlob, KeyId, EncryptionContext } → { Plaintext, KeyId }
   The EncryptionContext is the envelope's context (lib/crypto/envelope.ts), so CloudTrail names what was unwrapped and a
   blob moved to another context does not decrypt.

   STAGE A: THE SHAPES ARE BUILT, THE NETWORK IS NOT. `kmsRequest` and `parseKmsResponse` are complete and unit-tested
   (tests/unit/uploads/kms.test.ts) and the allowlist already admits the host (adapters/shared/http.ts, vendor `s3`). The
   two calls throw `AdapterNotBuiltError` until stage C, when the founder's CloudFormation stack (F17) gives a key to prove
   them against — the CONNECT LIST row 5 proof (`tests/contract/kms/`). The stage-C change is the body of `send` below:
   sign with `awsCredentials()` (credentials.ts) and `vendorFetch` it. */
import { AdapterNotBuiltError } from '@/adapters/errors'
import type { EnvelopeContext } from '@/lib/crypto/envelope'

type Env = Readonly<Record<string, string | undefined>>

export type KmsOperation = 'GenerateDataKey' | 'Decrypt'

/** The request KMS expects for `op` (pure): URL, headers to sign, body. */
export function kmsRequest(op: KmsOperation, args: { region: string; keyId: string; context: EnvelopeContext; ciphertextBlob?: Uint8Array }): { url: string; headers: Record<string, string>; body: string } {
  const body: Record<string, unknown> = { KeyId: args.keyId, EncryptionContext: { ...args.context } }
  if (op === 'GenerateDataKey') body.KeySpec = 'AES_256'
  else body.CiphertextBlob = Buffer.from(args.ciphertextBlob ?? new Uint8Array(0)).toString('base64')
  return {
    url: `https://kms.${args.region}.amazonaws.com/`,
    headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `TrentService.${op}` },
    body: JSON.stringify(body),
  }
}

/** KMS's answer as bytes (pure). Throws without echoing the body. */
export function parseKmsResponse(op: KmsOperation, json: unknown): { plaintext: Buffer; ciphertextBlob: Uint8Array | null; keyId: string } {
  const o = (json ?? {}) as { Plaintext?: unknown; CiphertextBlob?: unknown; KeyId?: unknown }
  if (typeof o.Plaintext !== 'string' || typeof o.KeyId !== 'string') throw new Error(`aws kms: the ${op} answer has no Plaintext or KeyId`)
  if (op === 'GenerateDataKey' && typeof o.CiphertextBlob !== 'string') throw new Error('aws kms: the GenerateDataKey answer has no CiphertextBlob')
  return {
    plaintext: Buffer.from(o.Plaintext, 'base64'),
    ciphertextBlob: typeof o.CiphertextBlob === 'string' ? new Uint8Array(Buffer.from(o.CiphertextBlob, 'base64')) : null,
    keyId: o.KeyId,
  }
}

function region(env: Env): string {
  return (env.AWS_REGION ?? '').trim() || 'eu-central-1'
}

/** The network half. Stage C replaces the throw with: sign (sigv4.ts, service `kms`) with `awsCredentials(env)`, then
 *  `vendorFetch({ vendor: 's3', method: 'POST', url, headers, body })`, map a non-200 with `vendorHttpError`, and
 *  `parseKmsResponse(op, res.json())`. */
async function send(op: KmsOperation, req: { url: string; headers: Record<string, string>; body: string }, env: Env): Promise<unknown> {
  void op
  void req
  void env
  throw new AdapterNotBuiltError('ADAPTER_SECRETS', 'real (KMS GenerateDataKey/Decrypt are proven in stage C with T&E\'s own key, F17)')
}

export async function kmsGenerateDataKey(args: { keyId: string; context: EnvelopeContext }, env: Env = process.env): Promise<{ plaintext: Buffer; ciphertextBlob: Uint8Array; keyId: string }> {
  const req = kmsRequest('GenerateDataKey', { region: region(env), keyId: args.keyId, context: args.context })
  const out = parseKmsResponse('GenerateDataKey', await send('GenerateDataKey', req, env))
  return { plaintext: out.plaintext, ciphertextBlob: out.ciphertextBlob!, keyId: out.keyId }
}

export async function kmsDecrypt(args: { ciphertextBlob: Uint8Array; keyId: string; context: EnvelopeContext }, env: Env = process.env): Promise<Buffer> {
  const req = kmsRequest('Decrypt', { region: region(env), keyId: args.keyId, context: args.context, ciphertextBlob: args.ciphertextBlob })
  return parseKmsResponse('Decrypt', await send('Decrypt', req, env)).plaintext
}
