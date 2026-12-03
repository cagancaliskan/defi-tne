/* ONE-CLICK UNSUBSCRIBE — POST /api/mail/unsubscribe/<token> (Round 4 · Part 3 · Stage A, lane L2; RFC 8058;
   connect-list row 34; plan "PART 3", "Mail/chat/pager": "List-Unsubscribe one-click").

   A mail client's "Unsubscribe" button POSTs `List-Unsubscribe=One-Click` to the URL in the List-Unsubscribe header,
   with no person in the loop and no cookie, origin or CSRF token of ours (the post comes from the receiver's servers,
   not from a browser). The page /<locale>/unsubscribe/<token> cannot take it — it reads no row and acts only on its own
   button, so a scanner's prefetch changes nothing — so the dispatcher (lib/mail/dispatch.ts) names this handler in the
   header and this handler acts on that exact body alone. The TOKEN is the proof, as it is for the page's button.

   IN THIS ORDER, cheapest first:
     1. the token's shape (anything else was never minted), else 404;
     2. the body: `application/x-www-form-urlencoded` or `multipart/form-data`, at most ONE_CLICK_BODY_LIMIT bytes
        (capped as it streams), holding exactly the RFC 8058 pair — a bare POST to this URL, an empty body, a form of
        anything else — is not a one-click and changes nothing, else 400;
     3. the throttle — one token from `mail.unsubscribe:<coarse network>` (lib/auth/client-ip.ts: never the raw
        address), ONE_CLICK_NETWORK_LIMIT an hour, else 429 (a receiver retries a 4xx/5xx later);
     4. the row: `deleteByUnsubscribeToken` (lib/jobs/prices-digest.ts, the page button's own query); the audit row
        `public.prices.unsubscribed` keeps the address's hash, with `source: one_click` — the page's action writes the
        same event (lib/actions/public/prices.ts).
   The answer is 200 with no body whether or not the token named a row: a link already spent IS unsubscribed, and a
   receiver treats any 2xx as done (RFC 8058 §3.2). A database failure answers 500 with a code, so the receiver tries
   again. No answer sets a cookie; every answer says `no-store`.

   GET on the same URL is a person who followed the header link by hand (a client with no one-click support): a 303 to
   the page, in the default language, where the button is. OPTIONS answers 405. */
import { clientIp, coarsenIp } from '@/lib/auth/client-ip'
import { BodyTooLarge, declaredBodyLength, readCapped } from '@/lib/http/action-body-cap'
import { log } from '@/lib/log'
import { routes } from '@/lib/routes'

import { isOneClickBody, UNSUBSCRIBE_TOKEN_SHAPE } from './rules'

/** [EST] A one-click body is twenty-seven bytes; a multipart one a few hundred. */
export const ONE_CLICK_BODY_LIMIT = 4096
/** [EST] The per-network throttle: a receiver's servers unsubscribe one address at a time. */
export const ONE_CLICK_NETWORK_LIMIT = 60
export const ONE_CLICK_NETWORK_WINDOW_MINUTES = 60

/** The page the GET fallback sends a person to; English, the default locale (i18n/routing.ts), as the header carries
 *  no language. */
const FALLBACK_LOCALE = 'en'

const NO_STORE = { 'cache-control': 'no-store' } as const

function refused(status: number, code: string): Response {
  return new Response(JSON.stringify({ refused: code }), { status, headers: { ...NO_STORE, 'content-type': 'application/json' } })
}

/** True when the body is exactly the one-click pair; false for anything else (nothing is acted on). */
export async function readOneClick(req: Request): Promise<boolean> {
  const type = (req.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase()
  if (type !== 'application/x-www-form-urlencoded' && type !== 'multipart/form-data') return false
  const declared = declaredBodyLength(req)
  if (declared !== null && declared > ONE_CLICK_BODY_LIMIT) return false
  let raw: Uint8Array<ArrayBuffer>
  try {
    raw = await readCapped(req.body, ONE_CLICK_BODY_LIMIT)
  } catch (e) {
    if (e instanceof BodyTooLarge) return false
    throw e
  }
  if (type === 'application/x-www-form-urlencoded') return isOneClickBody(new TextDecoder().decode(raw))
  try {
    const form = await new Response(raw, { headers: { 'content-type': req.headers.get('content-type')! } }).formData()
    const pairs = [...form.entries()]
    return pairs.length === 1 && pairs[0]![0] === 'List-Unsubscribe' && pairs[0]![1] === 'One-Click'
  } catch {
    return false
  }
}

/** The whole POST (see the header). */
export async function answerOneClickUnsubscribe(req: Request, token: string): Promise<Response> {
  if (!UNSUBSCRIBE_TOKEN_SHAPE.test(token)) return refused(404, 'unsubscribe_token_invalid')
  if (!(await readOneClick(req))) return refused(400, 'unsubscribe_not_one_click')

  try {
    const { takeToken } = await import('@/lib/queries/auth/rate-limit')
    const network = coarsenIp(clientIp(req.headers)) ?? 'unknown'
    const verdict = await takeToken(`mail.unsubscribe:${network}`, ONE_CLICK_NETWORK_LIMIT, ONE_CLICK_NETWORK_WINDOW_MINUTES)
    if (!verdict.allowed) return refused(429, 'unsubscribe_metered')

    const { deleteByUnsubscribeToken } = await import('@/lib/jobs/prices-digest')
    const { writeAudit } = await import('@/lib/queries/auth/audit')
    const row = await deleteByUnsubscribeToken(token)
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: 'public.prices.unsubscribed',
      resource: row ? `prices_subscriber:${row.id}` : undefined,
      meta: row ? { outcome: 'unsubscribed', source: 'one_click', emailSha256: row.emailSha256 } : { outcome: 'link_invalid', source: 'one_click' },
    })
    return new Response(null, { status: 200, headers: NO_STORE })
  } catch (e) {
    const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code?: unknown }).code) : undefined
    log.warn('mail.unsubscribe.unavailable', { code, message: e instanceof Error ? e.message : String(e) })
    return refused(500, 'unsubscribe_unavailable')
  }
}

/** GET: a person, sent on to the page with the button. */
export function sendToUnsubscribePage(token: string): Response {
  if (!UNSUBSCRIBE_TOKEN_SHAPE.test(token)) return refused(404, 'unsubscribe_token_invalid')
  return new Response(null, { status: 303, headers: { ...NO_STORE, location: `/${FALLBACK_LOCALE}${routes.auth.unsubscribe(token)}` } })
}

export function methodNotAllowed(): Response {
  return refused(405, 'method_not_allowed')
}
