/* The landing beacon's wire contract (Round 3 · Stage 10, lane C; landing plan §6). Pure and
   client-safe: components/landing/beacon.tsx imports the path and the event names from here, and
   the handler (lib/landing/beacon.ts) parses with the same rules, so the two cannot drift.

   THE BODY is exactly `{"event":"view"|"band","locale":"en"|"tr"}` — two keys, nothing else, at
   most BEACON_BODY_LIMIT bytes, sent by `navigator.sendBeacon` as `text/plain` (a string) or
   `application/json` (a Blob of that type). Anything else is ignored: the handler answers 204 and
   writes nothing. No identifier, no cookie, no query string — the counter (ops.landing_daily,
   migration 1006) holds a day, a locale and two counts. */
import { locales, type Locale } from '@/i18n/routing'

/** Same origin, outside the locale (an API route, not a page; CSP `connect-src 'self'`). */
export const LANDING_BEACON_PATH = '/api/v1/landing/beacon'

/** `view`: the signed-out landing rendered. `band`: the hero's bento (the index tile and its neighbours; since
 *  part 4, 17 Oct 2026 — the published-prices band is retired) was ≥ 50 % on screen and shown, the first time
 *  in that page view (components/landing/beacon.tsx). */
export const BEACON_EVENTS = ['view', 'band'] as const
export type BeaconEvent = (typeof BEACON_EVENTS)[number]

/** A beacon body is two short keys; anything longer is not ours. */
export const BEACON_BODY_LIMIT = 200

export type BeaconHit = { event: BeaconEvent; locale: Locale }

const isEvent = (v: unknown): v is BeaconEvent => typeof v === 'string' && (BEACON_EVENTS as readonly string[]).includes(v)
const isLocale = (v: unknown): v is Locale => typeof v === 'string' && (locales as readonly string[]).includes(v)

/** The body a beacon sends for `hit`. */
export function beaconBody(hit: BeaconHit): string {
  return JSON.stringify({ event: hit.event, locale: hit.locale })
}

/** The hit a body names, or null for anything that is not exactly the contract. */
export function parseBeacon(text: string): BeaconHit | null {
  if (text.length === 0 || text.length > BEACON_BODY_LIMIT) return null
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const keys = Object.keys(value)
  if (keys.length !== 2) return null
  const { event, locale } = value as Record<string, unknown>
  return isEvent(event) && isLocale(locale) ? { event, locale } : null
}
