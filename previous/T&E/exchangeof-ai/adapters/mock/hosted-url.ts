/* Where a mock's `hostedUrl` points (Round 4 · Part 3 · Stage A, lane L1). A real vendor answers with a URL on its own
   host (connect.stripe.com, checkout.stripe.com, in.sumsub.com …); the mock answers with the mock hosted page that
   stands in for it, on the app's own origin, so dev and the e2e run follow the same redirect-and-return round trip a
   real vendor makes (`/go/<purpose>` → the vendor page → `/back/<purpose>`).

   The locale and origin are taken from the caller's return URL (an absolute back URL, or a locale-prefixed path), so
   the person stays in their language; with no return URL the page is English and the path relative. Pure. */
import { mockHostedHref, type VendorPurpose } from '@/lib/routes'

const LOCALES = ['en', 'tr'] as const

export function mockHostedUrl(purpose: VendorPurpose, ref: string, returnUrl?: string | null, locale?: 'en' | 'tr'): string {
  let origin = ''
  let path = returnUrl ?? ''
  if (returnUrl && /^https?:\/\//.test(returnUrl)) {
    try {
      const u = new URL(returnUrl)
      origin = u.origin
      path = u.pathname
    } catch {
      path = ''
    }
  }
  const first = path.split('/')[1] ?? ''
  const loc = (LOCALES as readonly string[]).includes(first) ? first : (locale ?? 'en')
  return `${origin}/${loc}${mockHostedHref(purpose, { ref, return: returnUrl ?? null })}`
}
