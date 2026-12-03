/* Single source of truth for the security header set. BUILD.md §12.

   These live here, not in next.config.ts, because `output: 'export'` ignores next.config
   headers() entirely — it is a Node-server feature, and a pure-static host would silently
   drop every one of them. emit-headers.mjs writes them into out/_headers (Cloudflare
   Pages) and vercel.json (Vercel) so the set survives whichever host serves the build.

   script-src is 'self' with no 'unsafe-inline' and no nonce — the nonce-free strict CSP
   §12 asks for, and almost nobody manages. It is only possible because this site ships no
   React runtime; see scripts/strip-runtime.mjs. */
export const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ')

export const securityHeaders = {
  'Content-Security-Policy': csp,
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=()',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
}
