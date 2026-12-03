/* POST /[locale]/compliance/members/find — Compliance › Members' search, sealed (Round 4 · Part 2,
   debt register #68; the /admin/orgs/find pattern, BUILD-SPEC-W3-7 V15, SECURITY-R2 SEC2-020).

   The Members box POSTs here, so the query never rides in a URL. This handler reads NOTHING about
   anyone: it seals the query for this officer and the `members` scope and sends the reader back
   to Members, which opens the seal, spends the search from the officer's budget, writes the
   search's audit row and runs the read. In this order:

     1. the origin (403 `cross_origin`) — before the session is read;
     2. a session (401);
     3. the declared length and the body type, before a byte is read (413 over 4 KB, 415 for
        anything but a form), then the body, capped as it streams;
     4. the compliance area and Members' read rule (`areaRefusedInHandler` on the page's own
        href, which writes the page's refusal row) (403);
     5. the query: empty → the bare list; too short, too long or an email address → `?retry=1`;
        else `sealSearch(query, { actor, scope: 'members' })` → 303 to Members with `?s=`. */
import { getPathname } from '@/i18n/navigation'
import { defaultLocale, locales, type Locale } from '@/i18n/routing'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { sealSearch } from '@/lib/actions/admin/search'
import { getSession } from '@/lib/auth/session'
import { routes } from '@/lib/routes'
import { MEMBERS_SEARCH_BODY_LIMIT, membersSearchHref, readMembersPost } from '../../_views/members-search'

export const runtime = 'nodejs'

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

/** A browser's post from another site (the /admin/orgs/find rule, word for word): `Origin: null`
 *  passes only with the browser's own `Sec-Fetch-Site: same-origin`. */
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
      // The stream is being abandoned after the cap; a failed cancel leaves nothing to report.
      try {
        await reader.cancel()
      } catch {
        /* abandoned */
      }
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
  if (/^\d{1,15}$/.test(declared) && Number.parseInt(declared, 10) > MEMBERS_SEARCH_BODY_LIMIT) return refused('too_large', 413)
  const type = (req.headers.get('content-type') ?? '').trim().toLowerCase()
  if (!type.startsWith('application/x-www-form-urlencoded') && !type.startsWith('multipart/form-data')) return refused('not_a_form', 415)
  let form: FormData
  try {
    const body = await readCapped(req.body, MEMBERS_SEARCH_BODY_LIMIT)
    form = await new Response(body, { headers: { 'Content-Type': req.headers.get('content-type') ?? '' } }).formData()
  } catch (e) {
    if (e instanceof BodyTooLarge) return refused('too_large', 413)
    return refused('not_a_form', 415)
  }
  const post = readMembersPost(form)

  // 4. The compliance area and Members' own rule: its refusal row, then the bare code.
  if (await areaRefusedInHandler(session, routes.compliance.members)) return refused('permission_denied', 403)

  // 5. Back to Members — with the sealed search, a "search again", or nothing. Never the query.
  if (post.query === '') return seeOther(locale, membersSearchHref())
  if (post.query === null) return seeOther(locale, membersSearchHref({ retry: true }))
  const s = sealSearch(post.query, { actor: session.userId, scope: 'members' })
  return seeOther(locale, membersSearchHref({ s }))
}
