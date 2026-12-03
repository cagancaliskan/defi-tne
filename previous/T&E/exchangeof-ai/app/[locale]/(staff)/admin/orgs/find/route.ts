/* POST /[locale]/admin/orgs/find — the support search, sealed (Wave 6, W6-L3, 26 Sep 2026;
   BUILD-SPEC-W3-7 V15; SECURITY-R2 SEC2-020, lens LP2-05). Reviewed by the SR2 owner (§4.0).

   Admin › Organisations and its People view search by a form that POSTs here, so the query never
   rides in a URL — not in the address bar, the history, a platform request log, a Referer, or the
   URL every Server Action on the page posts to. This handler reads NOTHING about anyone: it seals
   the query for this operator and this view and sends the reader back to the page, which opens
   the seal and runs the audited read. In this order:

     1. the origin (403 `cross_origin`): a browser's cross-site post is refused before the session
        is read — the rule lib/actions/register/order-form-handler.ts keeps for its upload;
     2. a session (401);
     3. the declared length and the body type, before a byte is read (413 over 4 KB, 415 for
        anything but a form), then the body, capped as it streams;
     4. the admin area and the read rule of the VIEW asked for (`/admin/orgs?view=orgs|people`:
        the page's rule and the view's `QUERY_READ`), through `areaRefusedInHandler`, which writes
        the page's own refusal row — the handler's own path is never the question (403);
     5. the query: empty → back to the bare view; too short or too long → back with `?short=1`;
        else `sealSearch(query, { actor, scope })` → 303 to `/admin/orgs?view=…&s=<sealed>`.

   Nothing is written on the way through: the seal is not a read. The search's required
   `admin.orgs.search` / `admin.users.search` row is the page's, written before its rows. */
import { getPathname } from '@/i18n/navigation'
import { defaultLocale, locales, type Locale } from '@/i18n/routing'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { readSearchPost, searchGateHref, searchPageHref, SEARCH_BODY_LIMIT } from '@/components/admin/org-search'
import { sealSearch } from '@/lib/actions/admin/search'
import { getSession } from '@/lib/auth/session'

export const runtime = 'nodejs'

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

/** A browser's post from another site. A request with no `Origin` carries no cross-site cookie
 *  either: the session cookie is SameSite=Lax.
 *
 *  `Origin: null` IS OUR OWN FORM (final gate, 27 Sep 2026). /admin answers with
 *  `Referrer-Policy: no-referrer` (next.config.ts), and under that policy a browser serialises
 *  a form POST's `Origin` as the string "null" (Fetch, "append a request `Origin` header") — so
 *  every search from a page loaded on /admin was refused `cross_origin`. A sandboxed frame on
 *  another site sends "null" too, so "null" alone proves nothing: it passes only with the
 *  browser's own `Sec-Fetch-Site: same-origin`, which no page script can set. Any
 *  `Sec-Fetch-Site` that names another site is refused whatever `Origin` says. */
function crossOrigin(req: Request): boolean {
  const site = req.headers.get('sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return true
  const origin = req.headers.get('origin')
  if (origin === null) return false
  if (origin === 'null') return site !== 'same-origin'
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!host) return true
  try {
    return new URL(origin).host !== host.split(',')[0]!.trim()
  } catch {
    return true
  }
}

class BodyTooLarge extends Error {}

/** The body, read chunk by chunk and abandoned the moment it passes `limit`. */
async function readCapped(body: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  if (body === null) return new Uint8Array(0)
  const reader = body.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {
      await reader.cancel().catch(() => undefined)
      throw new BodyTooLarge()
    }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.byteLength
  }
  return out
}

function refused(code: string, status: number): Response {
  return new Response(code, { status, headers: NO_STORE })
}

function seeOther(locale: Locale, href: string): Response {
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: getPathname({ locale, href }) } })
}

export async function POST(req: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const { locale: asked } = await params
  const locale: Locale = (locales as readonly string[]).includes(asked) ? (asked as Locale) : defaultLocale

  // 1–2. Who is asking.
  if (crossOrigin(req)) return refused('cross_origin', 403)
  const session = await getSession()
  if (!session) return refused('not_signed_in', 401)

  // 3. What it says it is, then the body, capped.
  const declared = req.headers.get('content-length')?.trim() ?? ''
  if (/^\d{1,15}$/.test(declared) && Number.parseInt(declared, 10) > SEARCH_BODY_LIMIT) return refused('too_large', 413)
  const type = (req.headers.get('content-type') ?? '').trim().toLowerCase()
  if (!type.startsWith('application/x-www-form-urlencoded') && !type.startsWith('multipart/form-data')) return refused('not_a_form', 415)
  let form: FormData
  try {
    const body = await readCapped(req.body, SEARCH_BODY_LIMIT)
    form = await new Response(body, { headers: { 'Content-Type': req.headers.get('content-type') ?? '' } }).formData()
  } catch (e) {
    if (e instanceof BodyTooLarge) return refused('too_large', 413)
    return refused('not_a_form', 415)
  }
  const post = readSearchPost(form)

  // 4. The area, the page's rule and the view's: its own refusal row, then the bare code.
  if (await areaRefusedInHandler(session, searchGateHref(post.scope))) return refused('permission_denied', 403)

  // 5. Back to the page — with the sealed search, a "too short", or nothing. Never the query.
  if (post.query === '') return seeOther(locale, searchPageHref(post.scope, { orgId: post.orgId }))
  if (post.query === null) return seeOther(locale, searchPageHref(post.scope, { orgId: post.orgId, short: true }))
  const s = sealSearch(post.query, { actor: session.userId, scope: post.scope })
  return seeOther(locale, searchPageHref(post.scope, { orgId: post.orgId, s }))
}
