/* What the five real connectors share (Round 4 · Part 3 · Stage A, lane L10; plan "PART 3", "Connectors, attestation,
   third leg"; deviation 3; CONNECT LIST rows 25–29 and 30–32).

   ONE SEND, REPLACEABLE. Every connector and the real attestation build their requests as plain values (pure, unit-
   tested) and hand them to a `ConnectorSend`. Stage A wires `notBuiltSend` — every call is `AdapterNotBuiltError` before
   the network — and stage H (F24: T&E's own provider accounts, the pilot's grants) swaps ONE line per adapter for
   `vendorSend`, the send through adapters/shared/http.ts (the one network path: allowlist, timeouts, retries, one log
   line, no body). The contract tests (tests/contract/<vendor>/) already replay hand-written fixtures through
   `vendorSend`, so what stage H switches on is what is held there.

   HONEST NUMBERS. A mapper never invents a figure: a quantity the vendor did not report is the cost in `usd` (the
   canonical unit the ingest already admits for an unclassified line), a billing class it cannot name is `null` (05
   §2.2.3: nullable and load-bearing), and an amount is parsed from the vendor's decimal string, never through a float. */
import { AdapterNotBuiltError } from '@/adapters/errors'
import { ALLOWLIST, vendorFetch, vendorHttpError, type HttpMethod, type VendorId, type VendorRule } from '@/adapters/shared/http'
import { civilFromDays, daysFromCivil } from '@/adapters/shared/time'
import type { ProviderConnection } from '@/adapters/types'
import { Decimal, dec } from '@/domain/decimal'

export type ConnectorVendor = Extract<VendorId, 'anthropic' | 'openai' | 'azure' | 'aws' | 'gcp'>

export interface ConnectorRequest {
  vendor: ConnectorVendor
  method: Extract<HttpMethod, 'GET' | 'POST'>
  url: string
  headers: Record<string, string>
  body?: string
}

export interface ConnectorAnswer {
  status: number
  /** The parsed JSON body, or null when the body is empty or not JSON. */
  json: unknown
  /** The raw body as text (STS answers XML). */
  text: string
  requestId: string | null
}

export type ConnectorSend = (req: ConnectorRequest) => Promise<ConnectorAnswer>

/** The real send: adapters/shared/http.ts and nothing else. Never logs a header or a body. */
export const vendorSend: ConnectorSend = async (req) => {
  const res = await vendorFetch({ vendor: req.vendor, method: req.method, url: req.url, headers: req.headers, ...(req.body !== undefined ? { body: req.body } : {}) })
  const text = res.bytes.length > 0 ? res.text() : ''
  let json: unknown = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  return { status: res.status, json, text, requestId: res.requestId }
}

/** Stage A: refuse before the network, naming the switch. Stage H replaces each adapter's `STAGE_H_SEND`. */
export function notBuiltSend(adapter: 'ADAPTER_PROVIDERS' | 'ADAPTER_ATTESTATION'): ConnectorSend {
  return async () => {
    throw new AdapterNotBuiltError(adapter, 'real (the provider calls are connected in stage H, F24)')
  }
}

/** A 2xx answer's JSON object, or the vendor's named error (`VendorHttpError`, retryable on 429/5xx). */
export async function call(send: ConnectorSend, req: ConnectorRequest): Promise<Obj> {
  const res = await send(req)
  if (res.status < 200 || res.status >= 300) throw vendorHttpError(req.vendor, res)
  return obj(res.json)
}

// ── small readers (pure) ───────────────────────────────────────────────────────────────────────────────────────────

export type Obj = Record<string, unknown>
export const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
export const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)

/** A vendor's number — a JSON number or a decimal string — as a Decimal; null when absent or not a number. Never a
 *  float round trip for a string; a JSON number is read through its shortest decimal form. */
export function num(v: unknown): Decimal | null {
  if (typeof v === 'string' && /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(v.trim())) return dec(v.trim())
  if (typeof v === 'number' && Number.isFinite(v)) return dec(String(v))
  return null
}

/** `YYYY-MM-DD` → seconds since the epoch at 00:00 UTC (OpenAI's `start_time`). Pure, no Date. */
export function unixSecondsOf(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map((p) => Number.parseInt(p, 10)) as [number, number, number]
  return daysFromCivil(y, m, d) * 86_400
}

/** Seconds since the epoch → `YYYY-MM-DDT00:00:00Z` of that UTC day (a bucket start). Pure. */
export function isoDayOfUnix(seconds: number): string {
  return `${civilIso(Math.floor(seconds / 86_400))}T00:00:00Z`
}

function civilIso(days: number): string {
  const { y, m, d } = civilFromDays(days)
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** The day after `isoDate` (an exclusive window end). */
export function nextDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((p) => Number.parseInt(p, 10)) as [number, number, number]
  return civilIso(daysFromCivil(y, m, d) + 1)
}

/** True when every route the allowlist holds for `vendor` is a GET — the F5 guard the admin-key probes report as
 *  `egressGuard: 'get_only_allowlist'` (read at run time, so a widened allowlist withdraws the guard by itself). */
export function getOnlyEgress(vendor: ConnectorVendor): boolean {
  const rule = ALLOWLIST[vendor] as VendorRule
  return rule.routes.length > 0 && rule.routes.every((r) => r.method === 'GET')
}

/** The connection a keyless connector needs, or a refusal naming what is missing (never a guess). */
export function connectionOf<M extends ProviderConnection['mode']>(
  connection: ProviderConnection | null | undefined,
  mode: M,
  adapter: string,
): Extract<ProviderConnection, { mode: M }> {
  if (!connection || connection.mode !== mode) {
    throw new ConnectionMissingError(adapter, mode)
  }
  return connection as Extract<ProviderConnection, { mode: M }>
}

/** A keyless account with no 0211 grant of the right mode: there is nothing to sign in with. */
export class ConnectionMissingError extends Error {
  readonly code = 'connection_missing'
  constructor(
    readonly adapter: string,
    readonly mode: string,
  ) {
    super(`${adapter}: the provider account has no ${mode} connection (register.provider_account.connection, 0211)`)
    this.name = 'ConnectionMissingError'
  }
}

/** Cents (a decimal string in the lowest unit) → currency units. */
export function fromMinor(v: unknown): Decimal | null {
  const n = num(v)
  return n === null ? null : n.div(100)
}
