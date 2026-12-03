/* Locale routing, and the signed-out action body cap. Next 16 names this file `proxy.ts`
   (formerly middleware.ts). next-intl's createMiddleware redirects `/` to `/en` and passes
   `/en/*`, `/tr/*` through.

   The FIRST matcher branch is locale routing, and it EXCLUDES everything that is not a localised
   page: API routes, Next and Vercel internals, the locale-less report link `/r/[id]`, and any
   path with a file extension. Those never receive a locale redirect. The public series page is
   localised (`/[locale]/series/[id]`, lib/routes.ts) and so is NOT excluded (P5-F; debt #17). */
import createMiddleware from 'next-intl/middleware'
import { NextResponse, type NextRequest } from 'next/server'

import { routing } from '@/i18n/routing'
import { isLocalisedPagePath, oversizedSignedOutAction } from '@/lib/http/action-body-cap'

const intl = createMiddleware(routing)

/* SECURITY-R1 SEC-061 (fix round): a Server Action post from a visitor with no server-signed
   session cookie is refused over 2 MB before Next buffers it — the 26 MB limit is for the two
   signed-in uploads (lib/http/action-body-cap.ts).

   SECURITY-R2 SEC2-021: Next parses a Server Action on ANY page path, `/r/<id>` and a dotted
   path included, which the locale branch never reaches. The two other matcher branches bring
   every action-shaped POST (a `next-action` header, or a multipart body) on a page path here,
   so the cap weighs it; a path that is not a localised page then goes on untouched — it was
   never the locale router's, and a redirect would change what it answers. Matchers cannot name
   a method, so the branches key on the headers an action post carries; the cap itself asks for
   POST. */
export default function proxy(req: NextRequest) {
  const refused = oversizedSignedOutAction(req)
  if (refused) return refused
  if (!isLocalisedPagePath(req.nextUrl.pathname)) return NextResponse.next()
  return intl(req)
}

/* THE TWO UPLOAD HANDLERS ARE NOT THE PROXY'S (Round 4 · Part 2, debt #56). Next hands a route the
   proxy saw a COPY of its body cut at `proxyClientMaxBodySize` — 2 MB since every upload left the
   Server Actions — so each branch skips `/<locale>/register/usage-csv` and
   `/<locale>/register/commitments/order-form` (lib/http/action-body-cap.ts UPLOAD_HANDLER_PATHS;
   tests/actions/register/usage-csv-handler.test.ts holds the two lists together). Each handler asks
   who is asking before it reads a byte and caps the body itself. */
export const config = {
  matcher: [
    '/((?!api|_next|_vercel|r/|.*\\..*|(?:en|tr)/register/(?:usage-csv|commitments/order-form)/?$).*)',
    { source: '/((?!api|_next|_vercel|(?:en|tr)/register/(?:usage-csv|commitments/order-form)/?$).*)', has: [{ type: 'header', key: 'next-action' }] },
    // Lower case, as Next's own test is (`contentType.startsWith('multipart/form-data')`).
    {
      source: '/((?!api|_next|_vercel|(?:en|tr)/register/(?:usage-csv|commitments/order-form)/?$).*)',
      has: [{ type: 'header', key: 'content-type', value: 'multipart/form-data.*' }],
    },
  ],
}
