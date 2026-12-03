/* The Market workspace's remembered instrument — pure, like lib/theme.ts, and for the same
   reason: the page reads it on the server (to pick `?i=` when the URL names none, plan v4.1
   §1.1 "URL model": searchParams.i → this cookie → most of my open items → first rule) and a
   ~12-line client island writes it, so it belongs to neither side. No next/headers import:
   the caller hands in the raw value.

   A cookie is input from the reader's browser, not from us. It is accepted only when it has
   exactly the shape this module writes (`i:<code>`, lower-case letters and underscores, 2–32
   characters) AND the code is an instrument the board offers right now (`known`, from
   instrumentBoard). Anything else — absent, empty, garbage, oversized, a code that was never
   an instrument or no longer has a rule in force — is ignored, silently: a stale preference
   never 404s and never reaches a query as a string that was not ours. */
import { INSTRUMENT_KIND, type InstrumentKind } from '@/domain/enums'

export const MARKET_COOKIE = 'te-market'

const SHAPE = /^i:[a-z_]{2,32}$/

function isInstrumentKind(v: string): v is InstrumentKind {
  return (INSTRUMENT_KIND as readonly string[]).includes(v)
}

/** The cookie value → an instrument the board offers, or null. */
export function readMarketCookie(raw: string | undefined, known: readonly string[]): InstrumentKind | null {
  if (typeof raw !== 'string' || !SHAPE.test(raw)) return null
  const code = raw.slice(2)
  return isInstrumentKind(code) && known.includes(code) ? code : null
}

/** An instrument → the cookie value `readMarketCookie` accepts. */
export function writeMarketCookie(i: InstrumentKind): string {
  return `i:${i}`
}
