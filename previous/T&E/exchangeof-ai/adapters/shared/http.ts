/* THE ONLY NETWORK PATH (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 2 and the replacement for rule 8:
   "The network is reached only through `adapters/shared/http.ts`, which holds the per-vendor host, method and path
   allowlist, the idempotency key, the timeouts and retries, and logs no body").

   Every real adapter that talks HTTP calls `vendorFetch`. Nothing else in the repository calls `fetch`, imports
   `undici`, `node:http`, `node:https` or `node:net` (tests/perimeter/egress.test.ts), so this file is the whole answer to
   "where can this server send a request?". What it does, in order:

     1. ALLOWLIST. The request names its vendor; the URL must be https (a loopback http endpoint is admitted only for a
        vendor that says so — MinIO standing in for S3 — and only in the dev tier), its host one of that vendor's hosts,
        and its method + path one of that vendor's routes. Anything else is `EgressRefusedError` and never leaves the
        process. A vendor whose base URL is configurable (IYZICO_BASE_URL, SUMSUB_BASE_URL, PARASUT_BASE_URL) still has
        to land on one of its listed hosts: an environment variable can choose between the sandbox and the live host,
        never add a third.
     2. IDEMPOTENCY. A vendor that takes an idempotency header gets one on every write, from the caller's key — the same
        key the intent row carries (deviation 4: "every money call writes an intent row before the network"). A write
        to such a vendor without a key is refused before the network.
     3. TIMEOUT per attempt (AbortController) — covering the headers AND the whole body read — RETRIES only when a retry cannot double an effect: a GET/HEAD, or a write
        that carries its idempotency key. 429 and 5xx retry with exponential backoff (Retry-After honoured, capped);
        every other status returns to the adapter, which maps it (an error mapping is a contract test's assertion).
     4. NO BODY IN ANY LOG. One line per request: vendor, method, path WITHOUT its query, status, attempts, duration and
        the vendor's request id. Never a header value, a query string, a request body or a response body.
     5. A RESPONSE CAP (8 MiB): a vendor answer larger than that is refused, not buffered — counted chunk by chunk, so a
        chunked answer with no content-length is cut off at the cap rather than after it has all arrived.

   THE TRANSPORT IS REPLACEABLE IN TESTS ONLY. The contract harness (tests/contract/_harness) replays recorded fixtures
   by installing a transport that answers from them — the role an undici MockAgent plays, without adding `undici` as a
   dependency (it is only a transitive package here; Node's global fetch is undici). `setTransportForTests` refuses
   outside a test process. */
import { EgressRefusedError, VendorHttpError, VendorUnreachableError } from '@/adapters/errors'
import { appEnv } from '@/lib/env/app-env'
import { acceptedSentryDsn, log } from '@/lib/log'

export type HttpMethod = 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type VendorRoute = { readonly method: HttpMethod; readonly path: RegExp }

/** What a request carries besides its URL: the part of it an action pin reads. */
export type RequestContent = {
  readonly headers?: Readonly<Record<string, string>>
  readonly body?: string | Uint8Array | URLSearchParams
}

/** A pin on WHAT a POST may ask for, where the path says nothing (AWS's RPC endpoints are all `POST /`: the action is in
 *  the body or in `X-Amz-Target`). A request to a matching host and method is admitted only if `allows` says so; a
 *  request whose content is not supplied is refused, so the pin cannot be skipped by asking the URL question alone. */
export interface VendorPin {
  readonly host: RegExp
  readonly method: HttpMethod
  readonly what: string
  readonly allows: (content: RequestContent) => boolean
}

/** One vendor's entry in the allowlist. The shape is a contract: lanes add routes to their own vendor's entry. */
export interface VendorRule {
  /** Exact hosts (no wildcards, no ports unless the vendor needs one). */
  readonly hosts: readonly string[]
  /** Hosts named by a value the deployment is configured with and already checks — Sentry's ingest host is the host of
   *  the accepted DSN (lib/log.ts `acceptedSentryDsn`: https, `*.sentry.io`, a key, a numeric project). Exact hosts,
   *  read per request from the environment; never a pattern. (The SEAMS lane, item 12.) */
  readonly hostsFromEnv?: (env: Readonly<Record<string, string | undefined>>) => readonly string[]
  /** Admit `http://localhost|127.0.0.1|[::1]:<port>` in the dev tier (MinIO for S3). */
  readonly loopbackInDev?: boolean
  /** The method + path pairs the adapter may call. A path is matched WITHOUT its query string. */
  readonly routes: readonly VendorRoute[]
  /** Action pins on top of the routes (see `VendorPin`). */
  readonly pins?: readonly VendorPin[]
  /** The vendor's idempotency header, when it has one; every write then requires a key. */
  readonly idempotencyHeader?: string
  /** The vendor's request-id response header, logged and carried by `VendorHttpError`. */
  readonly requestIdHeader?: string
  /** Per-attempt timeout. */
  readonly timeoutMs: number
  /** Retries after the first attempt, for retry-safe requests only. */
  readonly retries: number
  /** The path itself is a credential (a Slack incoming-webhook URL): the log line keeps only its first segment. */
  readonly secretInPath?: boolean
}

const r = (method: HttpMethod, path: RegExp): VendorRoute => ({ method, path })

const headerOf = (c: RequestContent, name: string): string | null => {
  for (const [k, v] of Object.entries(c.headers ?? {})) if (k.toLowerCase() === name) return v
  return null
}
const formParam = (c: RequestContent, name: string): string | null => {
  const b = c.body
  if (b === undefined) return null
  const params = b instanceof URLSearchParams ? b : new URLSearchParams(typeof b === 'string' ? b : new TextDecoder().decode(b))
  return params.get(name)
}

/* THE ALLOWLIST. One entry per vendor in the CONNECT LIST (docs/connect-list.md). Routes are written as narrowly as
   the plan's design names them; a lane that needs another path adds it here in the same change as the adapter call,
   and its contract test asserts the request shape. Read-only vendors (the connectors, attestation, FX, the fallback
   list) carry GET routes only — Invariant 16 as amended by F5: "GET-only allowlist on usage/cost paths" — except the
   token exchanges and query endpoints that are reads by contract (a BigQuery job, a Cost Management query). */
export const ALLOWLIST = {
  stripe: {
    hosts: ['api.stripe.com'],
    routes: [
      r('POST', /^\/v1\/(accounts|account_links|customers|payment_methods|setup_intents|payment_intents|payouts|refunds|invoices|invoiceitems)(\/[A-Za-z0-9_]+)*$/),
      r('POST', /^\/v1\/checkout\/sessions$/),
      r('POST', /^\/v1\/payment_methods\/[A-Za-z0-9_]+\/attach$/),
      r('GET', /^\/v1\/(accounts|customers|payment_methods|setup_intents|payment_intents|payouts|refunds|balance_transactions|invoices|events|checkout\/sessions)(\/[A-Za-z0-9_]+)?$/),
      r('GET', /^\/v1\/accounts\/[A-Za-z0-9_]+\/external_accounts$/),
    ],
    idempotencyHeader: 'Idempotency-Key',
    requestIdHeader: 'request-id',
    timeoutMs: 20_000,
    retries: 2,
  },
  iyzico: {
    hosts: ['sandbox-api.iyzipay.com', 'api.iyzipay.com'],
    routes: [
      r('POST', /^\/onboarding\/submerchant(\/detail)?$/),
      r('PUT', /^\/onboarding\/submerchant$/),
      r('POST', /^\/payment\/iyzipos\/checkoutform\/(initialize\/auth\/ecom|auth\/ecom\/detail)$/),
      r('POST', /^\/payment\/(auth|detail|refund|cancel)$/),
      r('POST', /^\/payment\/iyzipos\/item\/approve$/),
      r('POST', /^\/payment\/iyzipos\/item\/disapprove$/),
      r('POST', /^\/cardstorage\/(card|cards)$/),
      r('POST', /^\/v2\/reporting\/payment\/transactions$/),
      r('GET', /^\/v2\/reporting\/payment\/details$/),
    ],
    requestIdHeader: 'x-iyzi-rnd',
    timeoutMs: 20_000,
    retries: 1,
  },
  sumsub: {
    hosts: ['api.sumsub.com'],
    routes: [
      r('POST', /^\/resources\/applicants$/),
      r('GET', /^\/resources\/applicants\/[A-Za-z0-9]+\/(one|requiredIdDocsStatus|status)$/),
      // Lane L4: Sumsub's own syntax is `-;externalUserId=<id>` (the applicant a second create collided with).
      r('GET', /^\/resources\/applicants\/-;externalUserId=[A-Za-z0-9_.-]+\/one$/),
      r('POST', /^\/resources\/sdkIntegrations\/levels\/-\/websdkLink$/),
      r('POST', /^\/resources\/applicants\/[A-Za-z0-9]+\/status\/pending$/),
      r('GET', /^\/resources\/checks\/latest$/),
    ],
    requestIdHeader: 'x-request-id',
    timeoutMs: 15_000,
    retries: 2,
  },
  postmark: {
    hosts: ['api.postmarkapp.com'],
    routes: [
      r('POST', /^\/email(\/batch)?$/),
      r('GET', /^\/message-streams\/[A-Za-z0-9_-]+\/suppressions\/dump$/),
      r('POST', /^\/message-streams\/[A-Za-z0-9_-]+\/suppressions\/delete$/),
      r('GET', /^\/messages\/outbound\/[A-Za-z0-9-]+\/details$/),
    ],
    timeoutMs: 10_000,
    retries: 2,
  },
  pagerduty: {
    hosts: ['events.pagerduty.com', 'events.eu.pagerduty.com'],
    routes: [r('POST', /^\/v2\/enqueue$/)],
    timeoutMs: 10_000,
    retries: 2,
  },
  slack: {
    hosts: ['hooks.slack.com'],
    routes: [r('POST', /^\/services\/[A-Z0-9]+\/[A-Z0-9]+\/[A-Za-z0-9]+$/)],
    secretInPath: true,
    timeoutMs: 10_000,
    retries: 1,
  },
  parasut: {
    hosts: ['api.parasut.com', 'api.heroku-staging.parasut.com'],
    routes: [
      r('POST', /^\/oauth\/token$/),
      r('POST', /^\/v4\/\d+\/(contacts|sales_invoices|e_invoices|e_archives)$/),
      r('POST', /^\/v4\/\d+\/sales_invoices\/\d+\/payments$/),
      r('GET', /^\/v4\/\d+\/(contacts|sales_invoices|e_invoices|e_archives|trackable_jobs|e_invoice_inboxes)(\/[A-Za-z0-9_-]+)*$/),
    ],
    timeoutMs: 20_000,
    retries: 1,
  },
  tcmb: {
    hosts: ['www.tcmb.gov.tr'],
    routes: [r('GET', /^\/kurlar\/(today|\d{6}\/\d{8})\.xml$/)],
    timeoutMs: 15_000,
    retries: 3,
  },
  ecb: {
    hosts: ['www.ecb.europa.eu'],
    routes: [r('GET', /^\/stats\/eurofxref\/eurofxref-(daily|hist-90d|hist)\.xml$/)],
    timeoutMs: 15_000,
    retries: 3,
  },
  anthropic: {
    hosts: ['api.anthropic.com'],
    routes: [r('GET', /^\/v1\/organizations\/(usage_report\/messages|cost_report)$/)],
    requestIdHeader: 'request-id',
    timeoutMs: 20_000,
    retries: 2,
  },
  openai: {
    hosts: ['api.openai.com'],
    routes: [r('GET', /^\/v1\/organization\/(usage\/[a-z_]+|costs)$/)],
    requestIdHeader: 'x-request-id',
    timeoutMs: 20_000,
    retries: 2,
  },
  azure: {
    hosts: ['login.microsoftonline.com', 'management.azure.com'],
    routes: [
      r('POST', /^\/[A-Za-z0-9-]+\/oauth2\/v2\.0\/token$/),
      r('POST', /^\/subscriptions\/[A-Za-z0-9-]+\/providers\/Microsoft\.CostManagement\/query$/),
      r('GET', /^\/providers\/Microsoft\.Capacity\/reservationOrders(\/[A-Za-z0-9-]+(\/reservations(\/[A-Za-z0-9-]+)?)?)?$/),
      r('GET', /^\/subscriptions\/[A-Za-z0-9-]+\/resourceGroups\/[A-Za-z0-9_.()-]+\/providers\/Microsoft\.CognitiveServices\/accounts\/[A-Za-z0-9_-]+\/deployments(\/[A-Za-z0-9_.-]+)?$/),
    ],
    requestIdHeader: 'x-ms-request-id',
    timeoutMs: 20_000,
    retries: 2,
  },
  aws: {
    hosts: [
      'sts.amazonaws.com', 'sts.eu-central-1.amazonaws.com', 'ce.us-east-1.amazonaws.com',
      'bedrock.eu-central-1.amazonaws.com', 'bedrock.us-east-1.amazonaws.com', 'bedrock.us-west-2.amazonaws.com',
    ],
    routes: [
      // STS AssumeRole / AssumeRoleWithWebIdentity and Cost Explorer are POST-by-protocol reads (form or JSON RPC).
      r('POST', /^\/$/),
      // Bedrock (lane L10): ListProvisionedModelThroughputs, and GetProvisionedModelThroughput with the ARN as ONE
      // percent-encoded path label (`arn%3Aaws%3Abedrock%3A…%2F<id>`), as the SDK sends it.
      r('GET', /^\/provisioned-model-throughputs$/),
      r('GET', /^\/provisioned-model-throughput\/[A-Za-z0-9%._-]+$/),
    ],
    // The routes alone admit ANY STS action and ANY Cost Explorer target on `POST /`, write actions included, which would
    // leave the customer's IAM policy (invisible to the probe) as the only read-only line. Pin the action: STS may only
    // assume a role; Cost Explorer may only read cost and usage; no POST reaches Bedrock at all (its calls are GETs).
    pins: [
      { host: /^sts\.([a-z0-9-]+\.)?amazonaws\.com$/, method: 'POST', what: 'Action=AssumeRole|AssumeRoleWithWebIdentity', allows: (c) => ['AssumeRole', 'AssumeRoleWithWebIdentity'].includes(formParam(c, 'Action') ?? '') },
      { host: /^ce\.[a-z0-9-]+\.amazonaws\.com$/, method: 'POST', what: 'X-Amz-Target: AWSInsightsIndexService.GetCostAndUsage', allows: (c) => headerOf(c, 'x-amz-target') === 'AWSInsightsIndexService.GetCostAndUsage' },
      { host: /^bedrock\.[a-z0-9-]+\.amazonaws\.com$/, method: 'POST', what: 'no POST', allows: () => false },
    ],
    requestIdHeader: 'x-amzn-requestid',
    timeoutMs: 20_000,
    retries: 2,
  },
  s3: {
    hosts: ['s3.eu-central-1.amazonaws.com', 'kms.eu-central-1.amazonaws.com'],
    loopbackInDev: true,
    routes: [
      r('PUT', /^\/[a-z0-9.-]+\/.+$/),
      r('GET', /^\/[a-z0-9.-]+\/.+$/),
      r('HEAD', /^\/[a-z0-9.-]+\/.+$/),
      r('POST', /^\/[a-z0-9.-]+\/.+$/), // multipart initiate/complete (?uploads, ?uploadId)
      r('POST', /^\/$/), // KMS GenerateDataKey / Decrypt (JSON RPC)
    ],
    requestIdHeader: 'x-amz-request-id',
    timeoutMs: 30_000,
    retries: 2,
  },
  gcp: {
    hosts: ['sts.googleapis.com', 'iamcredentials.googleapis.com', 'bigquery.googleapis.com'],
    routes: [
      r('POST', /^\/v1\/token$/),
      r('POST', /^\/v1\/projects\/-\/serviceAccounts\/[A-Za-z0-9@._-]+:generateAccessToken$/),
      r('POST', /^\/bigquery\/v2\/projects\/[a-z0-9-]+\/queries$/),
      r('GET', /^\/bigquery\/v2\/projects\/[a-z0-9-]+\/queries\/[A-Za-z0-9_-]+$/),
    ],
    timeoutMs: 30_000,
    retries: 2,
  },
  /* Round 4 · Part 3 · Stage A (the SEAMS lane, item 12; ADR-0017 §3 decision 14; CONNECT LIST row 35): the server's
     error reports. The Sentry SDK's own transport is replaced by lib/sentry-transport.ts, which posts each envelope
     through `vendorFetch`, so no server-side vendor call bypasses this file. The host is the accepted DSN's ingest host
     (F15 supplies the DSN); the one route is the envelope endpoint. No retry here: the SDK keeps its own rate limits
     and drops what it cannot send. */
  sentry: {
    hosts: [],
    hostsFromEnv: (env) => sentryIngestHosts(env.SENTRY_DSN),
    routes: [r('POST', /^\/api\/\d+\/envelope\/$/)],
    timeoutMs: 10_000,
    retries: 0,
  },
  csl: {
    hosts: ['data.trade.gov'],
    routes: [r('GET', /^\/consolidated_screening_list\/v1\/search$/)],
    timeoutMs: 20_000,
    retries: 2,
  },
} as const satisfies Record<string, VendorRule>

/** The ingest host of an accepted Sentry DSN (`o1.ingest.de.sentry.io`), or none. */
export function sentryIngestHosts(rawDsn: string | undefined): readonly string[] {
  const dsn = acceptedSentryDsn(rawDsn)
  return dsn ? [new URL(dsn).host] : []
}

export type VendorId = keyof typeof ALLOWLIST

export const VENDORS = Object.keys(ALLOWLIST) as VendorId[]

/** Every vendor hostname the server may reach — tests/perimeter/no-third-party-browser.test.ts looks for each in the
 *  browser bundle, where none may appear. */
export const VENDOR_HOSTS: readonly string[] = [...new Set(VENDORS.flatMap((v) => (ALLOWLIST[v] as VendorRule).hosts))]

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
const RETRY_SAFE: ReadonlySet<HttpMethod> = new Set(['GET', 'HEAD'])
const RESPONSE_CAP_BYTES = 8 * 1024 * 1024

/** Why a URL is not admitted for `vendor`, or null when it is. Pure (reads the tier for the loopback rule). */
export function egressRefusal(
  vendor: string,
  method: HttpMethod,
  url: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
  content: RequestContent = {},
): EgressRefusedError | null {
  const rule = (ALLOWLIST as Record<string, VendorRule>)[vendor]
  if (!rule) return new EgressRefusedError(vendor, 'unknown_vendor', 'no allowlist entry')
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return new EgressRefusedError(vendor, 'scheme', 'not an absolute URL')
  }
  if (u.username || u.password) return new EgressRefusedError(vendor, 'scheme', 'credentials in the URL')
  const loopback = LOOPBACK.has(u.hostname)
  if (u.protocol === 'http:' && !(loopback && rule.loopbackInDev && appEnv(env) === 'dev')) return new EgressRefusedError(vendor, 'scheme', u.protocol)
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return new EgressRefusedError(vendor, 'scheme', u.protocol)
  const hostOk = loopback
    ? !!rule.loopbackInDev && appEnv(env) === 'dev'
    : (rule.hosts.includes(u.host) || (rule.hostsFromEnv?.(env) ?? []).includes(u.host)) && u.port === ''
  if (!hostOk) return new EgressRefusedError(vendor, 'host', u.host)
  const methodRoutes = rule.routes.filter((x) => x.method === method)
  if (methodRoutes.length === 0) return new EgressRefusedError(vendor, 'method', method)
  if (!methodRoutes.some((x) => x.path.test(u.pathname))) return new EgressRefusedError(vendor, 'path', `${method} ${u.pathname}`)
  for (const pin of rule.pins ?? []) {
    if (pin.method === method && pin.host.test(u.hostname) && !pin.allows(content)) return new EgressRefusedError(vendor, 'path', `${method} ${u.host}${u.pathname} only admits ${pin.what}`)
  }
  return null
}

export interface VendorRequest {
  vendor: VendorId
  method: HttpMethod
  /** Absolute URL. */
  url: string
  headers?: Record<string, string>
  body?: string | Uint8Array | URLSearchParams
  /** Required for a write to a vendor with an idempotency header; makes the write retry-safe. */
  idempotencyKey?: string
  /** Overrides the vendor's per-attempt timeout (never upward of 60 s). */
  timeoutMs?: number
}

export interface VendorResponse {
  status: number
  headers: Headers
  bytes: Uint8Array
  requestId: string | null
  attempts: number
  text(): string
  json<T = unknown>(): T
}

export type Transport = (url: string, init: { method: HttpMethod; headers: Record<string, string>; body?: string | Uint8Array | URLSearchParams; signal: AbortSignal }) => Promise<Response>

const realTransport: Transport = (url, init) => fetch(url, { ...init, body: init.body as BodyInit | undefined, redirect: 'manual' })
let transport: Transport = realTransport

function inTestProcess(): boolean {
  return process.env.VITEST !== undefined || process.env.NODE_ENV === 'test'
}

/** The contract harness's replay (tests/contract/_harness). Refused outside a test process; `null` restores the
 *  network. */
export function setTransportForTests(next: Transport | null): void {
  if (!inTestProcess()) throw new Error('adapters/shared/http: the transport is replaceable in a test process only')
  transport = next ?? realTransport
}

/* RECORDING (scripts/record-vendor.ts). A sandbox recording observes the real exchange AFTER it happened — the
   transport is not replaced, the request still goes through the allowlist — and hands the bytes to the recorder, which
   SCRUBS them (tests/contract/_harness/scrub.ts) before anything is written. Permitted only when the operator says so
   (`RECORD_VENDOR=1`) and never in production; the observer is process-local and never logs. */
export type CallObserver = (call: {
  vendor: VendorId
  method: HttpMethod
  url: string
  requestHeaders: Record<string, string>
  requestBody: string | Uint8Array | URLSearchParams | undefined
  status: number
  responseHeaders: Headers
  responseBody: Uint8Array
}) => void

let observer: CallObserver | null = null

export function observeForRecording(next: CallObserver | null, env: Readonly<Record<string, string | undefined>> = process.env): void {
  if (next !== null && (env.RECORD_VENDOR !== '1' || appEnv(env) === 'production')) {
    throw new Error('adapters/shared/http: recording needs RECORD_VENDOR=1 and is never allowed in production')
  }
  observer = next
}

const sleep = (ms: number) => new Promise<void>((res) => setTimeout(res, ms))

class BodyTooLarge extends Error {}

/** Read a response body under the attempt's abort signal, refusing past the cap as the bytes arrive. A transport that
 *  does not tie its body stream to the signal (a replay, a stalled vendor) still ends at the deadline: each read is
 *  raced against the abort. Throws `BodyTooLarge` past the cap; an abort (or a stream error) rejects. */
async function readBody(res: Response, signal: AbortSignal): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array(0)
  const reader = res.body.getReader()
  let onAbort: () => void = () => {}
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(new DOMException('body read aborted', 'AbortError'))
    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })
  })
  aborted.catch(() => {}) // never an unhandled rejection when the read wins the race
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), aborted])
      if (done) break
      total += value.byteLength
      if (total > RESPONSE_CAP_BYTES) throw new BodyTooLarge()
      chunks.push(value)
    }
  } catch (e) {
    void reader.cancel().catch(() => {})
    throw e
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
  if (chunks.length === 1) return chunks[0]!
  const out = new Uint8Array(total)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.byteLength
  }
  return out
}

function backoffMs(attempt: number, retryAfter: string | null): number {
  const seconds = retryAfter !== null && /^\d+$/.test(retryAfter) ? Number.parseInt(retryAfter, 10) : null
  if (seconds !== null) return Math.min(seconds, 10) * 1000
  return Math.min(250 * 2 ** attempt, 4000)
}

/** The one call every real adapter makes. Throws `EgressRefusedError` before the network, `VendorUnreachableError`
 *  after the last failed attempt; returns every HTTP status (non-2xx included) for the adapter to map. */
export async function vendorFetch(req: VendorRequest): Promise<VendorResponse> {
  const refused = egressRefusal(req.vendor, req.method, req.url, process.env, { headers: req.headers, body: req.body })
  if (refused) throw refused
  const rule = ALLOWLIST[req.vendor] as VendorRule
  const write = !RETRY_SAFE.has(req.method)
  if (write && rule.idempotencyHeader && !req.idempotencyKey) {
    throw new EgressRefusedError(req.vendor, 'method', `${req.method} needs an idempotency key (${rule.idempotencyHeader})`)
  }
  const headers: Record<string, string> = { ...(req.headers ?? {}) }
  if (rule.idempotencyHeader && req.idempotencyKey) headers[rule.idempotencyHeader] = req.idempotencyKey
  const retrySafe = !write || !!(rule.idempotencyHeader && req.idempotencyKey)
  const maxAttempts = 1 + (retrySafe ? rule.retries : 0)
  const timeoutMs = Math.min(req.timeoutMs ?? rule.timeoutMs, 60_000)
  const pathname = new URL(req.url).pathname
  const path = rule.secretInPath ? `/${pathname.split('/')[1] ?? ''}/[REDACTED]` : pathname
  const started = performance.now()

  let lastWhy: 'timeout' | 'network' = 'network'
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response
    try {
      res = await transport(req.url, { method: req.method, headers, body: req.body, signal: controller.signal })
    } catch (e) {
      clearTimeout(timer)
      lastWhy = controller.signal.aborted ? 'timeout' : 'network'
      // Only a network failure (fetch's TypeError) or our own timeout is retried and reported as unreachable; any other
      // error is a defect (or a contract replay's mismatch) and surfaces as itself.
      const networkish = controller.signal.aborted || e instanceof TypeError || (e instanceof Error && e.name === 'AbortError')
      if (!networkish) throw e
      if (attempt + 1 < maxAttempts) {
        await sleep(backoffMs(attempt, null))
        continue
      }
      log.warn('vendor.http', { vendor: req.vendor, method: req.method, path, status: null, attempts: attempt + 1, ms: Math.round(performance.now() - started), why: lastWhy })
      throw new VendorUnreachableError(req.vendor, attempt + 1, lastWhy)
    }
    const requestId = rule.requestIdHeader ? res.headers.get(rule.requestIdHeader) : null
    const retryable = res.status === 429 || res.status >= 500
    if (retryable && attempt + 1 < maxAttempts) {
      clearTimeout(timer)
      await res.body?.cancel().catch(() => {})
      await sleep(backoffMs(attempt, res.headers.get('retry-after')))
      continue
    }
    const declared = Number.parseInt(res.headers.get('content-length') ?? '', 10)
    if (Number.isFinite(declared) && declared > RESPONSE_CAP_BYTES) {
      clearTimeout(timer)
      await res.body?.cancel().catch(() => {})
      throw new VendorHttpError(req.vendor, 413, requestId, false)
    }
    // The timer stays armed until the last byte is in: a vendor that sends headers and then stalls ends at the deadline.
    let bytes: Uint8Array
    try {
      bytes = await readBody(res, controller.signal)
    } catch (e) {
      if (e instanceof BodyTooLarge) {
        controller.abort()
        throw new VendorHttpError(req.vendor, 413, requestId, false)
      }
      lastWhy = controller.signal.aborted ? 'timeout' : 'network'
      const networkish = controller.signal.aborted || e instanceof TypeError || (e instanceof Error && e.name === 'AbortError')
      if (!networkish) throw e
      if (attempt + 1 < maxAttempts) {
        await sleep(backoffMs(attempt, null))
        continue
      }
      log.warn('vendor.http', { vendor: req.vendor, method: req.method, path, status: res.status, attempts: attempt + 1, ms: Math.round(performance.now() - started), why: lastWhy })
      throw new VendorUnreachableError(req.vendor, attempt + 1, lastWhy)
    } finally {
      clearTimeout(timer)
    }
    log.info('vendor.http', { vendor: req.vendor, method: req.method, path, status: res.status, attempts: attempt + 1, ms: Math.round(performance.now() - started), requestId })
    observer?.({ vendor: req.vendor, method: req.method, url: req.url, requestHeaders: headers, requestBody: req.body, status: res.status, responseHeaders: res.headers, responseBody: bytes })
    const decoder = new TextDecoder()
    return {
      status: res.status,
      headers: res.headers,
      bytes,
      requestId,
      attempts: attempt + 1,
      text: () => decoder.decode(bytes),
      json: <T>() => JSON.parse(decoder.decode(bytes)) as T,
    }
  }
  throw new VendorUnreachableError(req.vendor, maxAttempts, lastWhy)
}

/* STREAMED READS (Round 4 · Part 3 · Stage A, lane L7: "downloads streamed"). A stored document can be larger than the
   8 MiB cap `vendorFetch` buffers under (an Order Form is up to 25 MB), and a download should reach the person as it
   arrives rather than after it has all been held in a function's memory. `vendorStream` is `vendorFetch` for a GET:
   the same allowlist, the same retries (before the body is touched), the same one log line — but it hands back the
   body as a stream. The per-attempt timeout covers the headers; after that an IDLE timeout (no chunk for the vendor's
   timeout) aborts the read, so a stalled vendor cannot hold a function open until its maxDuration. While a recording
   observer is installed the body is read whole (under the cap) so the recorder sees it, and re-streamed. */
export interface VendorStreamResponse {
  status: number
  headers: Headers
  requestId: string | null
  attempts: number
  /** Null for a HEAD, a 204/304, or a body the transport did not give. Read it or `cancel()` it. */
  body: ReadableStream<Uint8Array> | null
  cancel(): Promise<void>
}

/** A GET (or HEAD) whose body is streamed. Throws `EgressRefusedError` before the network, `VendorUnreachableError`
 *  after the last failed attempt; returns every status for the adapter to map. */
export async function vendorStream(req: Omit<VendorRequest, 'method' | 'body' | 'idempotencyKey'> & { method: 'GET' | 'HEAD' }): Promise<VendorStreamResponse> {
  const refused = egressRefusal(req.vendor, req.method, req.url)
  if (refused) throw refused
  const rule = ALLOWLIST[req.vendor] as VendorRule
  const headers: Record<string, string> = { ...(req.headers ?? {}) }
  const maxAttempts = 1 + rule.retries
  const timeoutMs = Math.min(req.timeoutMs ?? rule.timeoutMs, 60_000)
  const pathname = new URL(req.url).pathname
  const path = rule.secretInPath ? `/${pathname.split('/')[1] ?? ''}/[REDACTED]` : pathname
  const started = performance.now()
  let lastWhy: 'timeout' | 'network' = 'network'
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController()
    let timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response
    try {
      res = await transport(req.url, { method: req.method, headers, signal: controller.signal })
    } catch (e) {
      clearTimeout(timer)
      lastWhy = controller.signal.aborted ? 'timeout' : 'network'
      const networkish = controller.signal.aborted || e instanceof TypeError || (e instanceof Error && e.name === 'AbortError')
      if (!networkish) throw e
      if (attempt + 1 < maxAttempts) {
        await sleep(backoffMs(attempt, null))
        continue
      }
      log.warn('vendor.http', { vendor: req.vendor, method: req.method, path, status: null, attempts: attempt + 1, ms: Math.round(performance.now() - started), why: lastWhy, stream: true })
      throw new VendorUnreachableError(req.vendor, attempt + 1, lastWhy)
    }
    const requestId = rule.requestIdHeader ? res.headers.get(rule.requestIdHeader) : null
    if ((res.status === 429 || res.status >= 500) && attempt + 1 < maxAttempts) {
      clearTimeout(timer)
      await res.body?.cancel().catch(() => {})
      await sleep(backoffMs(attempt, res.headers.get('retry-after')))
      continue
    }
    log.info('vendor.http', { vendor: req.vendor, method: req.method, path, status: res.status, attempts: attempt + 1, ms: Math.round(performance.now() - started), requestId, stream: true })
    if (observer) {
      // A recording: the observer sees the whole exchange (under the cap), and the caller still gets a stream.
      let bytes: Uint8Array
      try {
        bytes = await readBody(res, controller.signal)
      } catch (e) {
        if (e instanceof BodyTooLarge) throw new VendorHttpError(req.vendor, 413, requestId, false)
        throw e
      } finally {
        clearTimeout(timer)
      }
      observer({ vendor: req.vendor, method: req.method, url: req.url, requestHeaders: headers, requestBody: undefined, status: res.status, responseHeaders: res.headers, responseBody: bytes })
      const copy = bytes
      return {
        status: res.status,
        headers: res.headers,
        requestId,
        attempts: attempt + 1,
        body: req.method === 'HEAD' ? null : new ReadableStream<Uint8Array>({ start(c) { if (copy.byteLength) c.enqueue(copy); c.close() } }),
        cancel: async () => {},
      }
    }
    if (!res.body || req.method === 'HEAD') {
      clearTimeout(timer)
      await res.body?.cancel().catch(() => {})
      return { status: res.status, headers: res.headers, requestId, attempts: attempt + 1, body: null, cancel: async () => {} }
    }
    // From here the timer is an IDLE timer: re-armed on every chunk, cleared at the end.
    const rearm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => controller.abort(), timeoutMs)
    }
    rearm()
    const reader = res.body.getReader()
    const body = new ReadableStream<Uint8Array>({
      async pull(c) {
        try {
          const { done, value } = await reader.read()
          if (done) {
            clearTimeout(timer)
            c.close()
            return
          }
          rearm()
          c.enqueue(value)
        } catch (e) {
          clearTimeout(timer)
          c.error(e)
        }
      },
      async cancel(reason) {
        clearTimeout(timer)
        await reader.cancel(reason).catch(() => {})
      },
    })
    return {
      status: res.status,
      headers: res.headers,
      requestId,
      attempts: attempt + 1,
      body,
      cancel: async () => {
        await body.cancel().catch(() => {})
      },
    }
  }
  throw new VendorUnreachableError(req.vendor, maxAttempts, lastWhy)
}

/** Map a non-2xx response to the shared error — for an adapter that has no vendor-specific mapping for a status. */
export function vendorHttpError(vendor: VendorId, res: Pick<VendorResponse, 'status' | 'requestId'>): VendorHttpError {
  return new VendorHttpError(vendor, res.status, res.requestId, res.status === 429 || res.status >= 500)
}
