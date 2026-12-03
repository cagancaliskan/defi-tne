/* Next's instrumentation hooks (SECURITY-R1 SEC-048, SEC-070; Round 4 · Part 3 · Stage A, lane L8). Three jobs, all
   server-only:

   register()        runs once when a server process starts (never during `next build`). It
                     refuses to start a HARDENED process (staging or production) whose secrets are
                     missing, short, a published placeholder or shared; whose BETTER_AUTH_URL is not
                     https; or that has the demo clock on (lib/env/secret.ts `assertBootEnv`). In the
                     dev tier it checks one thing instead: on the real date (MOCK_CLOCK≠1) it refuses
                     to start while the database still holds a demo-clock override row
                     (lib/db/client.ts `assertClockCoherent`, round 3 Part 4a) — TypeScript would run
                     today and SQL on the pinned day. The e2e run is `next start` with APP_ENV=dev and
                     MOCK_CLOCK=1. Then it starts Sentry, below.

   onRequestError()  one platform-chain audit row per unhandled server error, carrying Next's
                     digest (lib/db/request-error.ts). The ERR boundary resolves that digest to
                     the row's id through `GET /api/errors/[digest]` and shows it as the
                     reference a person quotes (components/app/error-reference.tsx). Never the
                     message, never the concrete path — a `/r/<id>` path is a capability link.
                     The same error goes to Sentry when Sentry is on.

   SENTRY — SERVER ONLY (ADR-0017 §3 decision 14; CONNECT LIST row 35). `@sentry/nextjs` is started HERE, for the
   Node.js runtime only, and only when SENTRY_DSN is set: there is no sentry.client.config, no
   instrumentation-client.ts, no `withSentryConfig` in next.config.ts (no source maps leave the build, no tunnel route,
   nothing in a browser bundle — the no-third-party-browser test keeps that true) and no edge init. It patches nothing:
   `defaultIntegrations: false`, so no request, fetch, console or database instrumentation and no breadcrumbs — only
   the request errors Next hands onRequestError, uncaught exceptions and unhandled rejections, with their causes. No
   tracing (`tracesSampleRate: 0`), no collection of the user, cookies, headers, bodies or query strings
   (`dataCollection`), and `beforeSend` is lib/log.ts `redactEvent`:
   credentials, cookies, headers, bodies, query strings, the user and e-mail addresses never leave. The DSN must be an
   https Sentry ingest host (`*.sentry.io`): anything else is refused and Sentry stays off, said once in the log.
   The SDK's own HTTP transport is REPLACED (Round 4 · Part 3, the SEAMS lane, item 12): `transport` is
   lib/sentry-transport.ts, which posts each envelope through adapters/shared/http.ts `vendorFetch` under a 'sentry'
   rule whose only host is the accepted DSN's ingest host (F15 supplies it) and whose only route is the envelope path —
   so no server-side vendor request bypasses the allowlist. The DSN check stays: no accepted DSN, no Sentry.

   Everything imports lazily and only in the Node.js runtime: the database client, node:crypto and the Sentry SDK do
   not belong in an edge bundle. */
import type { Instrumentation } from 'next'

type SentryState = { on?: boolean }
const sentry: SentryState = ((globalThis as { __exchangeofAiSentry?: SentryState }).__exchangeofAiSentry ??= {})

async function startSentry(): Promise<void> {
  // Said again here so an edge compilation drops the SDK import with the rest of this body.
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (sentry.on !== undefined) return
  sentry.on = false
  const raw = process.env.SENTRY_DSN
  const { acceptedSentryDsn, log, redactEvent } = await import('./lib/log')
  const dsn = acceptedSentryDsn(raw)
  if (!dsn) {
    if ((raw ?? '').trim()) log.warn('ops.sentry.dsn_refused', { reason: 'not an https *.sentry.io ingest DSN' })
    return
  }
  const Sentry = await import('@sentry/nextjs')
  const { appEnv } = await import('./lib/env/app-env')
  const { vendorTransport } = await import('./lib/sentry-transport')
  Sentry.init({
    dsn,
    // Every envelope through adapters/shared/http.ts (the 'sentry' rule), never the SDK's own HTTP client.
    transport: vendorTransport(Sentry.createTransport),
    environment: appEnv(),
    defaultIntegrations: false,
    integrations: [Sentry.onUncaughtExceptionIntegration(), Sentry.onUnhandledRejectionIntegration(), Sentry.linkedErrorsIntegration()],
    // Collect nothing about the person or the request (@sentry/core 11 `dataCollection`; it replaced sendDefaultPii).
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, graphQL: { document: false, variables: false }, genAI: { inputs: false, outputs: false } },
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    sendClientReports: false,
    beforeBreadcrumb: () => null,
    beforeSend: (event) => redactEvent(event),
  })
  sentry.on = true
}

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { assertBootEnv, isProductionEnv } = await import('./lib/env/secret')
    assertBootEnv()
    // Checked here before the import: lib/db/client opens its pool on import, and neither a
    // production process nor a demo-clock one has anything for this check to read.
    if (!isProductionEnv() && process.env.MOCK_CLOCK !== '1') {
      const { assertClockCoherent } = await import('./lib/db/client')
      await assertClockCoherent()
    }
    await startSentry()
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { recordRequestError } = await import('./lib/db/request-error')
    await recordRequestError(error, { path: request.path, method: request.method }, context)
    if (sentry.on) {
      const Sentry = await import('@sentry/nextjs')
      Sentry.captureRequestError(error, request, context)
    }
  }
}
