/* The WebAuthn ceremony, in the browser (Round 4 · Part 2, debt register #3).

   The ONE thing a passkey needs the browser for: `navigator.credentials.create` (adding) and
   `navigator.credentials.get` (signing in). Everything around it is a Server Action
   (lib/actions/auth/passkey.ts): the options come from one, the device's answer goes to the next,
   and every `/passkey/*` endpoint of Better Auth's plugin answers 404 over HTTP — so no client
   plugin and no `@simplewebauthn/browser` (CLAUDE.md rule 8: nothing leaves for a third party;
   this file is the conversion that library does, written out).

   The options arrive as WebAuthn's JSON form (base64url strings where the API wants bytes), and
   the answer leaves the same way — the shapes `@simplewebauthn/server` verifies
   (RegistrationResponseJSON, AuthenticationResponseJSON). Used by client components only. */

/** base64url → bytes. */
export function fromBase64Url(value: string): ArrayBuffer {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

/** bytes → base64url, no padding. */
export function toBase64Url(buffer: ArrayBuffer | ArrayBufferView): string {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** True when this browser can run a passkey ceremony at all. */
export function passkeysSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && typeof navigator.credentials?.create === 'function'
}

/** Why a ceremony ended without an answer: the person cancelled or the device timed out
 *  (`NotAllowedError`, `AbortError`), or this browser cannot do it. */
export type CeremonyFailure = 'cancelled' | 'unsupported' | 'failed'

export class CeremonyError extends Error {
  readonly reason: CeremonyFailure
  constructor(reason: CeremonyFailure) {
    super(reason)
    this.name = 'CeremonyError'
    this.reason = reason
  }
}

type Descriptor = { id: string; type?: string; transports?: string[] }
type JsonRecord = Record<string, unknown>

function descriptors(list: unknown): PublicKeyCredentialDescriptor[] | undefined {
  if (!Array.isArray(list)) return undefined
  return (list as Descriptor[]).map((d) => ({ id: fromBase64Url(d.id), type: 'public-key', ...(d.transports ? { transports: d.transports as AuthenticatorTransport[] } : {}) }))
}

/** The creation options, from WebAuthn JSON to the shape `navigator.credentials.create` takes. */
export function creationOptions(json: JsonRecord): PublicKeyCredentialCreationOptions {
  const user = json.user as { id: string; name: string; displayName: string }
  return {
    ...(json as unknown as PublicKeyCredentialCreationOptions),
    challenge: fromBase64Url(String(json.challenge)),
    user: { ...user, id: fromBase64Url(user.id) },
    excludeCredentials: descriptors(json.excludeCredentials),
  }
}

/** The request options, from WebAuthn JSON to the shape `navigator.credentials.get` takes. */
export function requestOptions(json: JsonRecord): PublicKeyCredentialRequestOptions {
  return {
    ...(json as unknown as PublicKeyCredentialRequestOptions),
    challenge: fromBase64Url(String(json.challenge)),
    allowCredentials: descriptors(json.allowCredentials),
  }
}

function failure(e: unknown): CeremonyError {
  const name = e instanceof Error ? e.name : ''
  if (name === 'NotAllowedError' || name === 'AbortError') return new CeremonyError('cancelled')
  if (name === 'NotSupportedError' || name === 'SecurityError') return new CeremonyError('unsupported')
  return new CeremonyError('failed')
}

/** Ask the device for a new passkey; answers RegistrationResponseJSON. */
export async function createPasskey(json: JsonRecord): Promise<JsonRecord> {
  if (!passkeysSupported()) throw new CeremonyError('unsupported')
  let credential: Credential | null
  try {
    credential = await navigator.credentials.create({ publicKey: creationOptions(json) })
  } catch (e) {
    throw failure(e)
  }
  if (!(credential instanceof PublicKeyCredential)) throw new CeremonyError('failed')
  const r = credential.response as AuthenticatorAttestationResponse
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: toBase64Url(r.clientDataJSON),
      attestationObject: toBase64Url(r.attestationObject),
      transports: typeof r.getTransports === 'function' ? r.getTransports() : [],
    },
  }
}

/** Ask the device to sign in with a passkey; answers AuthenticationResponseJSON. */
export async function getPasskey(json: JsonRecord): Promise<JsonRecord> {
  if (!passkeysSupported()) throw new CeremonyError('unsupported')
  let credential: Credential | null
  try {
    credential = await navigator.credentials.get({ publicKey: requestOptions(json) })
  } catch (e) {
    throw failure(e)
  }
  if (!(credential instanceof PublicKeyCredential)) throw new CeremonyError('failed')
  const r = credential.response as AuthenticatorAssertionResponse
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: toBase64Url(r.clientDataJSON),
      authenticatorData: toBase64Url(r.authenticatorData),
      signature: toBase64Url(r.signature),
      userHandle: r.userHandle ? toBase64Url(r.userHandle) : undefined,
    },
  }
}
