import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

import { RETIRED } from './lib/routes'

/* Security headers. Inherited from İşler/TnE/website/scripts/headers.mjs (BUILD.md §12)
   and adapted to a hydrated App Router app the way Desktop/fc/website/next.config.ts does:
   `'unsafe-inline'` for scripts is what Next's documented no-nonce policy requires for its
   inline bootstrap (a request nonce would force dynamic rendering everywhere);
   `'unsafe-eval'` is added in development only (React Refresh). `connect-src 'self'` is
   the load-bearing line — the app makes zero third-party requests, and CSP is how the
   browser enforces it. Fonts are self-hosted by next/font, so `font-src 'self'`. */
const isDev = process.env.NODE_ENV === 'development'

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // `interest-cohort` (FLoC) is withdrawn and browsers warn on it; `browsing-topics` replaced it.
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), browsing-topics=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // SECURITY-R1 SEC-057: no other origin may embed our responses (a report PDF, a JSON export)
  // as a no-cors subresource. Every asset the app loads is its own (rule 8).
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
]

/* NEXT'S TWO BODY LIMITS: 2 MB (Round 4 · Part 2, debt #56; SECURITY-R2 SEC2-021).

   SEC-061 had raised both to 26 MB, because two uploads rode in Server Actions and Next refuses an
   action body over its limit before the action runs — and that limit is global, so every action on
   every page, the signed-out ones included, accepted 26 MB (the stop-gap was the proxy's signed-out
   cap, lib/http/action-body-cap.ts). Both uploads now post to authenticated route handlers that ask
   who is asking before they read a byte and cap the body as it streams: the Order Form
   (lib/actions/register/order-form-handler.ts, 25 MB) and the usage CSV
   (lib/actions/register/csv-handler.ts, 20 MB). A route handler is under neither limit below, so
   both come back to 2 MB. The desk's document uploads still ride in Server Actions, which is why
   lib/actions/desk/guard.ts caps them (MAX_DESK_DOCUMENT_BYTES) under 2 MB:
     · `serverActions.bodySizeLimit` — the largest Server Action body Next will parse;
     · `proxyClientMaxBodySize` — the body the proxy (proxy.ts) buffers. Next hands a route the
       proxy saw a copy cut at this size WITHOUT an error, which is why proxy.ts's matcher skips the
       two upload paths (`UPLOAD_HANDLER_PATHS`).
   Vercel's own 4.5 MB request cap on a function is the next ceiling for both uploads, and it is
   met by chunked own-origin uploads (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 10):
   with JavaScript a file goes in 4 MiB parts to `/api/uploads` (lib/uploads, migration 1303) and the
   handler is posted only its `uploadId` — never a presigned third-party URL. These two limits stay
   2 MB: no upload rides in a Server Action or through the proxy (`/api` is outside its matcher).

   Written here, not imported: this file is loaded before the app's path aliases exist, and
   lib/http/action-body-cap.ts (ACTION_BODY_LIMIT, the same '2mb'; SIGNED_OUT_ACTION_BODY_LIMIT, the
   same in bytes) pulls them in. tests/actions/register/usage-csv-handler.test.ts holds the three
   together. */
const ACTION_BODY_LIMIT = '2mb'

/** What lib/documents/render.ts reads with `fs` while it draws a PDF. */
const PDF_RUNTIME_FILES = ['./public/fonts/pdf/**', './app/globals.css']

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  experimental: {
    serverActions: { bodySizeLimit: ACTION_BODY_LIMIT },
    proxyClientMaxBodySize: ACTION_BODY_LIMIT,
  },
  // Keep `next dev` from writing AGENTS.md / CLAUDE.md into the repo — CLAUDE.md is authored.
  agentRules: false,
  // @react-pdf/renderer bundles badly; it runs in the Node runtime of the report routes.
  serverExternalPackages: ['@react-pdf/renderer'],
  /* THE PDF ROUTES READ TWO FILES AT RUN TIME (Round 4 · Part 2, L-REPORT's hand-off, debt #19).
     lib/documents/render.ts reads the vendored Geist faces (public/fonts/pdf/*.ttf + OFL.txt) and
     app/globals.css (the print palette) with `fs`, and a serverless bundle carries only what the
     code imports, so each PDF route names them. The keys are the routes as Next names them (the
     app path without its route groups): the signed report link's PDF and the provider's
     briefing PDF. Local runs and tests read the working tree and never needed this. */
  outputFileTracingIncludes: {
    '/api/r/[id]/pdf': PDF_RUNTIME_FILES,
    '/[locale]/provider/briefing/pdf': PDF_RUNTIME_FILES,
  },
  /* THE RETIRED PATHS (22 Sep 2026, plan §2.1). Every path the customer workspaces absorb
     answers a 308 to where it now lives, so a bookmark, an emailed link or an audit row never
     meets a 404. Rules, so a later row does not quietly break an earlier one:
       · Redirects run BEFORE the next-intl proxy, so the source carries the locale itself.
         `/:locale(en|tr)` matches only prefixed paths; a locale-less bookmark takes two hops
         (the proxy adds the prefix, then this answers) and still lands.
       · Rules match in array order and the first wins, so RETIRED lists a longer path before
         the shorter one it starts with (`/register/timeline/export` before
         `/register/timeline`). Every `:id` in a `from` is constrained `([0-9a-f-]{36})` — the
         constraint is what decides `/market/listings/new` against `/market/listings/:id`;
         the order is belt and braces.
       · The request's query merges UNDER the destination's: the destination wins a
         collision (`?tab=alerts` on `/register/timeline` still lands on `?tab=timeline`).
       · `permanent: true` is a 308, which by HTTP keeps the method and body. What that does
         to a POST on a retired form path is recorded by redirects.spec.ts, not assumed.
     M1 landed the first two rows; e2e/journeys/redirects.spec.ts checks every one. */
  async redirects() {
    return RETIRED.map((r) => ({ source: `/:locale(en|tr)${r.from}`, destination: `/:locale${r.to}`, permanent: true }))
  },
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders },
      // The report link is a bearer URL (16 §10.8): never indexed, never followed. The API
      // routes send the header themselves; the HTML page had only the robots meta tag.
      { source: '/r/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }] },
      /* SECURITY-R2 SEC2-020: the admin pages carry a person's search in their URL (`?q=`, until
         W6 seals it) and every Server Action on them posts to that URL. No Referer leaves an
         admin page, so the query never reaches a link's target. Later rules win a shared key,
         so this overrides the global policy above; the locale-less path is the proxy's redirect
         hop to the same page. */
      ...['/admin/:path*', '/:locale(en|tr)/admin/:path*'].map((source) => ({ source, headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] })),
    ]
  },
}

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

export default withNextIntl(nextConfig)
