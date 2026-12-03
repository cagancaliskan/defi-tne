/* THE CONTENT SECURITY POLICY IS EXACT (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 10: "chunked
   uploads/CSP unchanged except `form-action`"; the stage-A spec: "change CSP except `form-action`" is forbidden).

   Every directive of next.config.ts's policy is pinned here, word for word, in both builds (dev adds 'unsafe-eval'
   for React Refresh and drops upgrade-insecure-requests). `connect-src 'self'` is the load-bearing line: the browser
   makes zero third-party requests, and the policy is how it enforces that. The one directive Part 3 may widen is
   `form-action` — and only by a vendor hosted-page host (adapters/shared/hosted-pages.ts), should a vendor's flow ever
   need a form post rather than the `/go` anchor (none does today, so it is still `'self'`). */
import { describe, expect, it } from 'vitest'

import { ALL_HOSTED_PAGE_HOSTS } from '@/adapters/shared/hosted-pages'
import { read } from '../helpers/perimeter'

const SRC = read('next.config.ts')

/** The policy array, evaluated for one build the way next.config.ts evaluates it. */
export function policyOf(src: string, isDev: boolean): string[] {
  const m = /const csp = \[([\s\S]*?)\]\.join\('; '\)/.exec(src)
  if (!m) throw new Error('next.config.ts: `const csp = [ … ].join(\'; \')` not found')
  // The array's entries are string literals, template literals over `isDev`, and one spread over `isDev`.
  const body = m[1]!
  const evaluate = new Function('isDev', `return [${body}]`) as (d: boolean) => string[]
  return evaluate(isDev)
}

const EXPECTED_PROD = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
]
const EXPECTED_DEV = EXPECTED_PROD.filter((d) => d !== 'upgrade-insecure-requests').map((d) => (d.startsWith('script-src') ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : d))

/** A directive list with `form-action` normalised to `'self'` when it widens only by vendor hosted-page hosts. */
function withoutAllowedFormAction(policy: string[]): string[] {
  return policy.map((d) => {
    if (!d.startsWith('form-action ')) return d
    const sources = d.split(/\s+/).slice(1)
    const extra = sources.filter((s) => s !== "'self'")
    return sources.includes("'self'") && extra.every((s) => ALL_HOSTED_PAGE_HOSTS.some((h) => s === `https://${h}`)) ? "form-action 'self'" : d
  })
}

describe('the CSP is exact; form-action alone may widen, and only to a vendor hosted page', () => {
  it('production build', () => {
    expect(withoutAllowedFormAction(policyOf(SRC, false))).toEqual(EXPECTED_PROD)
  })

  it('development build', () => {
    expect(withoutAllowedFormAction(policyOf(SRC, true))).toEqual(EXPECTED_DEV)
  })

  it('is sent on every path, under its own header name', () => {
    expect(SRC).toMatch(/\{ key: 'Content-Security-Policy', value: csp \}/)
    expect(SRC).toMatch(/\{ source: '\/\(\.\*\)', headers: securityHeaders \}/)
  })

  it('bites (negative control): a widened connect-src, a vendor script or a form-action to a stranger fails', () => {
    const widen = (from: string, to: string) => withoutAllowedFormAction(policyOf(SRC.replace(from, to), false))
    expect(widen(`"connect-src 'self'"`, `"connect-src 'self' https://api.stripe.com"`)).not.toEqual(EXPECTED_PROD)
    expect(widen(`"form-action 'self'"`, `"form-action 'self' https://evil.example"`)).not.toEqual(EXPECTED_PROD)
    expect(widen(`"form-action 'self'"`, `"form-action 'self' https://checkout.stripe.com"`)).toEqual(EXPECTED_PROD)
  })
})
