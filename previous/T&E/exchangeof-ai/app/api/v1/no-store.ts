/* The licensed index API is never cached by anyone but the caller (SECURITY-R1 SEC-058).

   A dynamic App Router route handler sends no Cache-Control at all in Next 16, and the history
   endpoints answer by the caller's COOKIE: a licensed organisation's session gets every
   published day, anyone else a 402. Vercel's edge does not cache them, but a corporate proxy or
   another CDN in front of a caller may — and would then hand one licensee's answer to the next
   person behind it. Every `/api/v1/**` answer, errors and 402s included, says `private,
   no-store` and `Vary: Cookie`. A colocated module, not a route (only `route.ts` is one). */
import { NextResponse } from 'next/server'

export const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie',
}

/** `NextResponse.json` with the no-store headers always set. */
export function jsonNoStore(body: unknown, init: { status?: number } = {}): NextResponse {
  return NextResponse.json(body, { status: init.status, headers: NO_STORE_HEADERS })
}
