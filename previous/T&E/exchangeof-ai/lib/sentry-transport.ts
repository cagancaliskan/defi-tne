/* The Sentry SDK's transport, through the one network path (Round 4 · Part 3 · Stage A, the SEAMS lane, item 12;
   ADR-0017 §3 decision 14 and the replacement for rule 8: "the network is reached only through
   adapters/shared/http.ts"; CONNECT LIST row 35).

   `@sentry/nextjs` ships its own HTTP transport, which would make the error reporter the one server-side vendor request
   that does not pass the allowlist. instrumentation.ts hands the SDK this one instead: the SDK still builds the envelope
   and the envelope URL from the DSN (`https://<ingest host>/api/<project>/envelope/?sentry_key=…`), keeps its own
   buffer, rate limits and dropped-event accounting (`createTransport`, passed in), and this only SENDS — a POST through
   `vendorFetch({ vendor: 'sentry' })`, whose rule admits the accepted DSN's ingest host and the envelope path alone
   (adapters/shared/http.ts `sentryIngestHosts`). One log line per send, no body, the path without its query (the key).
   A refused or unreachable send rejects, and the SDK drops the event as it would on a network error. Server-only. */
import { vendorFetch } from '@/adapters/shared/http'

/** The slice of the SDK's transport types this needs (kept structural: `@sentry/core` is not a direct dependency). */
export type SentryTransportOptions = { url: string; headers?: Record<string, string> }
export type SentryRequest = { body: string | Uint8Array }
export type SentryResponse = { statusCode?: number; headers?: { [key: string]: string | null; 'x-sentry-rate-limits': string | null; 'retry-after': string | null } }
export type MakeRequest = (request: SentryRequest) => PromiseLike<SentryResponse>

/** One envelope POST through the allowlist. Exported for the unit test. */
export async function sendEnvelope(options: SentryTransportOptions, request: SentryRequest): Promise<SentryResponse> {
  const res = await vendorFetch({
    vendor: 'sentry',
    method: 'POST',
    url: options.url,
    headers: { ...(options.headers ?? {}), 'content-type': 'application/x-sentry-envelope' },
    body: request.body,
  })
  return { statusCode: res.status, headers: { 'x-sentry-rate-limits': res.headers.get('x-sentry-rate-limits'), 'retry-after': res.headers.get('retry-after') } }
}

/** `Sentry.init({ transport: vendorTransport(Sentry.createTransport) })`. */
export function vendorTransport<C extends object, T>(createTransport: (options: C, makeRequest: MakeRequest) => T): (options: C & SentryTransportOptions) => T {
  return (options) => createTransport(options, (request) => sendEnvelope(options, request))
}
