/* POST /api/v1/landing/beacon — the signed-out landing's first-party counter (Round 3 · Stage 10,
   lane C; landing plan §6). Public on purpose: the page that posts it is signed out. Same origin
   (CSP `connect-src 'self'`), outside the locale, not a page.

   POST always answers 204 with no body and no cookie (lib/landing/beacon.ts says why and in which
   order it refuses); the count is a day, a locale and two numbers in ops.landing_daily (1006).
   GET and OPTIONS answer 405 — exported here so Next does not answer OPTIONS by itself. */
import { jsonNoStore } from '@/app/api/v1/no-store'
import { answerBeacon } from '@/lib/landing/beacon'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: Request) {
  return answerBeacon(req)
}

export async function GET() {
  return jsonNoStore({ error: 'method_not_allowed' }, { status: 405 })
}

export async function OPTIONS() {
  return jsonNoStore({ error: 'method_not_allowed' }, { status: 405 })
}
