/* GET /[locale]/go/[purpose] and GET /[locale]/back/[purpose] (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3
   decision 2). The two halves of every trip to a vendor's own page, both answering 303 and nothing else:

   GO, in this order:
     1. the purpose is one of lib/routes.ts `VENDOR_PURPOSES` (404 otherwise);
     2. a session — signed out, the person goes to sign in first (303, `?next=` this door, so signing in lands back on it);
     3. the purpose's resolver (lib/vendor-nav/registry.ts); none yet → 404 `not_available`;
     4. the resolver's answer: a vendor URL, which is sent only if it is a same-origin path or a vendor hosted-page
        host (lib/vendor-nav/target.ts) — anything else, a refusal or a thrown error lands the person on the purpose's
        page with `?refused=<code>` (303), and the error is logged without a body.
   The redirect carries `Referrer-Policy: no-referrer`, so the vendor never learns the URL the person came from, and
   `Cache-Control: no-store`, so a hosted link (single-use at most vendors) is never replayed from a cache.

   BACK: the purpose's landing (a resolver's, or `BACK_LANDING`) with `?returned=<purpose>` and the vendor's
   `outcome` when it is one of `complete | cancel` — never any other parameter the vendor appended. A session is not
   required: the person may finish a liveness check on a phone that is not signed in.

   Neither writes an audit row of its own: a resolver that has an effect writes its intent row (deviation 4). */
import { getPathname } from '@/i18n/navigation'
import { defaultLocale, locales, type Locale } from '@/i18n/routing'
import { getSession } from '@/lib/auth/session'
import { safeNextPath } from '@/lib/auth/step-up'
import { log } from '@/lib/log'
import { backHref, goHref, isVendorPurpose, routes, withQuery, type VendorPurpose } from '@/lib/routes'
import { BACK, BACK_LANDING, GO, goId } from './registry'
import { navigationTarget } from './target'

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

function localeOf(asked: string): Locale {
  return (locales as readonly string[]).includes(asked) ? (asked as Locale) : defaultLocale
}

function seeOther(location: string, extra: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { ...NO_STORE, ...extra, Location: location } })
}

function notFound(code: string): Response {
  return new Response(code, { status: 404, headers: NO_STORE })
}

/** The page a purpose belongs to, with why the trip did not happen. */
function landing(locale: Locale, purpose: VendorPurpose, q: Record<string, string | null>): string {
  return getPathname({ locale, href: withQuery(BACK_LANDING[purpose], { returned: purpose, ...q }) })
}

export async function goHandler(req: Request, params: Promise<{ locale: string; purpose: string }>): Promise<Response> {
  const { locale: asked, purpose } = await params
  const locale = localeOf(asked)
  if (!isVendorPurpose(purpose)) return notFound('unknown_purpose')

  const session = await getSession()
  if (!session) {
    // Back to this very door after signing in (a mailed "Continue verification" link lands here signed out): `?next=` is
    // the locale-prefixed /go path, kept only if the login page's own validator would accept it.
    const next = safeNextPath(getPathname({ locale, href: goHref(purpose, goId(new URL(req.url).searchParams.get('id'))) }))
    return seeOther(getPathname({ locale, href: withQuery(routes.auth.login, { next }) }))
  }

  const resolver = GO[purpose]
  if (!resolver) return notFound('not_available')

  const url = new URL(req.url)
  const origin = url.origin
  const backUrl = `${origin}${getPathname({ locale, href: backHref(purpose) })}`
  let answer: Awaited<ReturnType<NonNullable<(typeof GO)[VendorPurpose]>>>
  try {
    answer = await resolver({ session, locale, id: goId(url.searchParams.get('id')), origin, backUrl })
  } catch (e) {
    log.warn('vendor_nav.go.failed', { purpose, error: e instanceof Error ? e.name : 'unknown' })
    return seeOther(landing(locale, purpose, { refused: 'vendor_unavailable' }))
  }
  if ('refused' in answer) return seeOther(landing(locale, purpose, { refused: /^[a-z_]{1,64}$/.test(answer.refused) ? answer.refused : 'refused' }))
  const target = navigationTarget(answer.url, origin)
  if (!target) {
    log.error('vendor_nav.go.target_refused', { purpose })
    return seeOther(landing(locale, purpose, { refused: 'vendor_unavailable' }))
  }
  return seeOther(target, { 'Referrer-Policy': 'no-referrer' })
}

export async function backHandler(req: Request, params: Promise<{ locale: string; purpose: string }>): Promise<Response> {
  const { locale: asked, purpose } = await params
  const locale = localeOf(asked)
  if (!isVendorPurpose(purpose)) return notFound('unknown_purpose')
  const url = new URL(req.url)
  const said = url.searchParams.get('outcome')
  const outcome = said === 'complete' || said === 'cancel' ? said : null
  const ref = goId(url.searchParams.get('ref'))

  let href: string | null = null
  const resolver = BACK[purpose]
  if (resolver) {
    try {
      href = await resolver({ session: await getSession(), locale, outcome, ref })
    } catch (e) {
      log.warn('vendor_nav.back.failed', { purpose, error: e instanceof Error ? e.name : 'unknown' })
    }
  }
  return seeOther(getPathname({ locale, href: withQuery(href ?? BACK_LANDING[purpose], { returned: purpose, outcome }) }))
}
