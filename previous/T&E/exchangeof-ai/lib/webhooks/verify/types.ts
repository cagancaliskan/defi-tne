/* What every webhook verifier takes and answers (Round 4 · Part 3 · Stage A, lane L2; ADR-0017 §3 decision 3;
   tests/perimeter/webhook-verifiers.test.ts). A verifier is PURE: the raw bytes exactly as they arrived, the headers,
   the wall-clock instant, the environment and the caller's address — no database, no network, no clock of its own. It
   compares every signature or credential in constant time and answers the provider's own event id, so the inbox's
   unique (provider, event id) is what makes a replay a no-op. */
import { createHash, timingSafeEqual } from 'node:crypto'

export type WebhookProvider = 'stripe' | 'sumsub' | 'iyzico' | 'postmark'
export const WEBHOOK_PROVIDERS: readonly WebhookProvider[] = ['stripe', 'sumsub', 'iyzico', 'postmark']

export type HeaderReader = { get(name: string): string | null }
export type Env = Readonly<Record<string, string | undefined>>

export type VerifyInput = {
  /** The raw request body, byte for byte (a signature is over these bytes, never over re-serialised JSON). */
  raw: Uint8Array
  headers: HeaderReader
  /** The wall clock, in seconds since the epoch (a provider stamps its signatures on the wall clock). */
  nowSec: number
  env: Env
  /** The caller's address (lib/auth/client-ip.ts), for a provider that is checked by source address. */
  ip?: string | null
}

export type Verified = {
  ok: true
  /** The provider's own id for the event; the inbox is unique on (provider, eventId). */
  eventId: string
  eventType: string
  /** Stripe's endpoint (platform | connect); null for every other provider. */
  scope: 'platform' | 'connect' | null
  /** The parsed body, read only after the signature passed. */
  payload: Record<string, unknown>
}

export type RefusalReason =
  | 'webhook_unconfigured'
  | 'webhook_signature_missing'
  | 'webhook_signature_invalid'
  | 'webhook_expired'
  | 'webhook_malformed'
  | 'webhook_ip_refused'
  | 'webhook_credentials_invalid'

export type Refused = { ok: false; reason: RefusalReason }
export type VerifyResult = Verified | Refused

export const refuse = (reason: RefusalReason): Refused => ({ ok: false, reason })

/** A configured secret, or null when the variable is unset or empty (`.env.example` ships empty values). */
export function secretOf(env: Env, name: string): string | null {
  const v = (env[name] ?? '').trim()
  return v === '' ? null : v
}

/** Constant-time equality of two strings (equal lengths compared in constant time; unequal lengths are unequal). */
export function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8')
  const y = Buffer.from(b, 'utf8')
  if (x.length !== y.length) {
    // Spend the same work on a wrong-length guess, then refuse.
    timingSafeEqual(x, x)
    return false
  }
  return timingSafeEqual(x, y)
}

/** The body as a JSON object, or null. Called only after the signature passed. */
export function parseObject(raw: Uint8Array): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(Buffer.from(raw).toString('utf8'))
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** sha256 of the raw bytes, hex. */
export function sha256Hex(raw: Uint8Array): string {
  return createHash('sha256').update(raw).digest('hex')
}

/** A field as a short string, or null. */
export function str(o: Record<string, unknown>, key: string): string | null {
  const v = o[key]
  if (typeof v === 'string' && v.length > 0) return v.slice(0, 200)
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return null
}
