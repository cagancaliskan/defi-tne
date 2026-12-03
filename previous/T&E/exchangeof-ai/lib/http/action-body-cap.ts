/* A signed-out visitor's Server Action body is small (SECURITY-R1 SEC-061, fix round; verifier 3
   #7).

   SEC-061 raised Next's Server Action body limit to 26 MB so the two uploads that need it — the
   usage CSV (lib/actions/register/csv.ts) and the order form (lib/actions/register/commitments.ts)
   — actually reach their actions. That limit is global: every action on every localised page
   accepted 26 MB, the signed-out ones included (sign-in, sign-up, forgot password, accept an
   invitation), so anyone could make the server buffer and parse 26 MB per request for free.

   The uploads belong to signed-in seats. So the proxy — which runs before every localised page,
   and so before every Server Action post — refuses a Server Action POST whose declared body is
   over SIGNED_OUT_ACTION_BODY_LIMIT, or that declares none, unless it carries a Better Auth session
   cookie whose signature is right. Checking the signature is what makes this worth anything: a
   cookie merely NAMED like the session cookie costs an attacker nothing. The signature proves the
   server issued it (HMAC-SHA-256 under the auth secret, better-call's own scheme), not that the
   session is still alive — the action itself asks the database that, as it always has. No
   database round trip happens here.

   THE DURABLE FIX LANDED (Round 4 · Part 2, debt #56; SECURITY-R2 SEC2-021). Both uploads post to
   authenticated Route Handlers that ask who is asking before they read a byte and cap the body
   as it streams: the Order Form (lib/actions/register/order-form-handler.ts) and the usage CSV
   (lib/actions/register/csv-handler.ts, `POST /[locale]/register/usage-csv`). The only Server
   Actions that still carry a file are the desk's three document uploads (a provider's written
   consent, a consent authority's channel evidence), and lib/actions/desk/guard.ts caps those at
   MAX_DESK_DOCUMENT_BYTES, under 2 MB. So next.config.ts sets BOTH of Next's limits to `ACTION_BODY_LIMIT`
   ('2mb') — the action body (`serverActions.bodySizeLimit`) and the proxy's buffer
   (`proxyClientMaxBodySize`) — and SIGNED_OUT_ACTION_BODY_LIMIT below is the same 2 MB in bytes.
   This cap stays: it refuses an oversized or undeclared signed-out post BEFORE Next buffers it,
   where Next's own limit refuses it only after.

   THE UPLOAD HANDLERS ARE OUTSIDE THE PROXY (UPLOAD_HANDLER_PATHS below). Next copies every body
   the proxy sees into a buffer of `proxyClientMaxBodySize` and hands the route the COPY — cut off
   at 2 MB without an error (next/dist/server/body-streams.js `cloneBodyStream`). A 5 MB Order
   Form would reach its handler as 2 MB of a multipart body and be refused as "not a PDF". So
   proxy.ts's three matcher branches skip the two upload paths: the handler reads the request's
   own stream, under its own cap, after its own gate. Nothing is lost by it: they are route
   handlers, never parsed as a Server Action, and the locale is already in their path.

   THREE DOORS ROUND IT, CLOSED (SECURITY-R2 SEC2-021, the stop-gap until that fix lands):
     · no `Next-Action` header. Next treats ANY multipart POST to a page as a possible Server
       Action (a no-JavaScript form post) and parses the whole body to find out
       (next/dist/server/lib/server-action-request-meta.js `isMultipartAction`). So the cap now
       weighs every POST that carries `next-action` OR is `multipart/form-data`. (A urlencoded
       POST is not parsed: Next bails out before reading it.)
     · `/r/*` and dotted paths. The locale matcher skips them, so the cap never ran there;
       proxy.ts now has two more matcher branches that reach every page path for an
       action-shaped POST, and hands anything that is not a localised page straight on.
     · a length that cannot be trusted. A chunked body (`transfer-encoding` present) has no
       length to weigh, whatever `content-length` also claims, so it counts as undeclared. */
import { createHmac, timingSafeEqual } from 'node:crypto'

import { requireSecret } from '@/lib/env/secret'
import { routes } from '@/lib/routes'

/** Next's two body limits (next.config.ts), in Next's own spelling. */
export const ACTION_BODY_LIMIT = '2mb'

export const SIGNED_OUT_ACTION_BODY_LIMIT = 2 * 1024 * 1024

/** The authenticated upload handlers (locale-less), which proxy.ts's matcher skips so their
 *  bodies are never cut to the proxy's buffer. proxy.ts must spell the same two paths in its
 *  matcher (a matcher is read statically, so it cannot import this list); the unit test
 *  tests/actions/register/usage-csv-handler.test.ts holds the two together. */
export const UPLOAD_HANDLER_PATHS: readonly string[] = [routes.register.usageCsv(), routes.register.orderFormUpload()]

/** Better Auth's session cookie, with and without the `__Secure-` prefix it takes over https. */
export const SESSION_COOKIE_NAMES = ['__Secure-better-auth.session_token', 'better-auth.session_token'] as const

function cookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return null
}

/** True when `raw` (the cookie's value as sent) is `<token>.<signature>` signed with `secret`. */
export function isSignedByServer(raw: string, secret: string): boolean {
  let value: string
  try {
    value = decodeURIComponent(raw)
  } catch {
    return false
  }
  const dot = value.lastIndexOf('.')
  if (dot < 1) return false
  const token = value.slice(0, dot)
  const signature = value.slice(dot + 1)
  if (signature.length !== 44 || !signature.endsWith('=')) return false
  const expected = createHmac('sha256', secret).update(token, 'utf8').digest('base64')
  const a = Buffer.from(signature, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

export function hasSignedSessionCookie(cookieHeader: string | null, secret: string): boolean {
  return SESSION_COOKIE_NAMES.some((name) => {
    const v = cookieValue(cookieHeader, name)
    return v !== null && isSignedByServer(v, secret)
  })
}

type RequestLike = { method: string; headers: { get(name: string): string | null } }

/** The auth secret, read only when a big post needs checking — never on an ordinary request, so
 *  a misconfigured secret cannot take every page down with it here. */
function authSecret(): string | null {
  try {
    return requireSecret('BETTER_AUTH_SECRET')
  } catch {
    return null
  }
}

/** A POST Next may parse as a Server Action: it names one (`next-action`), or it is multipart,
 *  which Next parses to look for one (SEC2-021). */
export function isActionShapedPost(req: RequestLike): boolean {
  if (req.method.toUpperCase() !== 'POST') return false
  if (req.headers.get('next-action') !== null) return true
  return (req.headers.get('content-type') ?? '').trim().toLowerCase().startsWith('multipart/form-data')
}

/** The body's declared length, or null when there is none to trust: absent, not a plain decimal,
 *  or beside a `transfer-encoding` (a chunked body is as long as the sender keeps sending). */
function declaredLength(req: RequestLike): number | null {
  if (req.headers.get('transfer-encoding') !== null) return null
  const declared = req.headers.get('content-length')
  return declared !== null && /^\d{1,15}$/.test(declared.trim()) ? Number.parseInt(declared.trim(), 10) : null
}

/** The paths the locale router serves: proxy.ts's first matcher branch, as a test on a pathname.
 *  Everything else the proxy sees came through an action-post branch, only to meet the cap. */
export const LOCALISED_PAGE_PATH = /^\/(?!api|_next|_vercel|r\/|.*\..*)/

export function isLocalisedPagePath(pathname: string): boolean {
  return LOCALISED_PAGE_PATH.test(pathname)
}

/** The refusal for an oversized signed-out Server Action post, or null to let it through. */
export function oversizedSignedOutAction(req: RequestLike, secret?: string): Response | null {
  if (!isActionShapedPost(req)) return null
  const length = declaredLength(req)
  if (length !== null && length <= SIGNED_OUT_ACTION_BODY_LIMIT) return null
  const key = secret ?? authSecret()
  if (key !== null && hasSignedSessionCookie(req.headers.get('cookie'), key)) return null
  return new Response('Payload Too Large', { status: 413, headers: { 'cache-control': 'no-store', connection: 'close' } })
}

/* ── the route-handler half (debt #56) ─────────────────────────────────────────────────────────
   What an authenticated upload handler does before and while it reads a body, in one place: the
   origin, the declared length, the capped read. The usage CSV reads its body through these; the
   Order Form and the two staff search handlers still carry their own copies of the same three. */

/** Thrown by `readCapped` the moment a body passes its limit. */
export class BodyTooLarge extends Error {
  constructor() {
    super('body_too_large')
    this.name = 'BodyTooLarge'
  }
}

/** The body, read chunk by chunk and abandoned (the stream cancelled) the moment it passes
 *  `limit`, whatever its length header claimed. */
export async function readCapped(body: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  if (body === null) return new Uint8Array(0)
  const reader = body.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {
      // Best effort by design: the refusal stands whether or not the sender hears the cancel.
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

/** A request's declared body length, or null when there is none to trust (the rule above). */
export function declaredBodyLength(req: RequestLike): number | null {
  return declaredLength(req)
}

/** A browser's post from another site. A request with no `Origin` (a non-browser client, an old
 *  browser) carries no cross-site cookie either: SameSite=Lax keeps it signed out. */
export function crossOrigin(req: RequestLike): boolean {
  const origin = req.headers.get('origin')
  if (origin === null) return false
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!host) return true
  try {
    return new URL(origin).host !== host.split(',')[0]!.trim()
  } catch {
    return true
  }
}
