/* POST /api/v1/landing/beacon, answered (Round 3 · Stage 10, lane C; landing plan §6).

   A BEACON ALWAYS GETS 204. `navigator.sendBeacon` never reads the answer, so a refusal is not
   reported to anyone: a body that is not exactly the contract (lib/landing/contract.ts), a type
   other than `text/plain` or `application/json`, a body over BEACON_BODY_LIMIT bytes, a post from
   another site, a spent throttle and a database failure all answer 204 and write nothing. The
   answer sets no cookie and says `private, no-store` + `Vary: Cookie` like every `/api/v1/**`
   answer (app/api/v1/no-store.ts, SEC-058) — it has no body, so it is built here rather than
   through `jsonNoStore`, which cannot send a 204 (a null-body status refuses the JSON body).

   IN THIS ORDER, cheapest first:
     1. another site (`Sec-Fetch-Site: cross-site|same-site`, or an `Origin` that is not our
        host) — our page posts same-origin, so anything else is not our page;
     2. the type, then the declared length, then the body, capped as it streams;
     3. the contract (two keys, a known event, a known locale);
     4. the throttle — `takeToken('landing.beacon:'+network, 120, 60)` on the client's /24 (/48)
        from lib/auth/client-ip.ts, never the raw address (lib/actions/public/leads.ts' pattern):
        a hundred and twenty a network an hour, generous for an office behind one NAT;
     5. the count (lib/landing/record.ts → ops.landing_count).
   No address, user agent, referrer or identifier is kept: the bucket key is the coarse network
   and is pruned by the retention job; the counter is a day, a locale and two counts. */
import { NextResponse } from 'next/server'

import { NO_STORE_HEADERS } from '@/app/api/v1/no-store'
import { clientIp, coarsenIp } from '@/lib/auth/client-ip'
import { log } from '@/lib/log'
import { takeToken } from '@/lib/queries/auth/rate-limit'

import { BEACON_BODY_LIMIT, parseBeacon, type BeaconHit } from './contract'
import { countLandingHit } from './record'

/** [EST] The per-network throttle (stage spec, 10 Oct 2026). Not a figure anyone reads. */
export const BEACON_NETWORK_LIMIT = 120
export const BEACON_NETWORK_WINDOW_MINUTES = 60

const BEACON_TYPES = new Set(['text/plain', 'application/json'])

/** The one answer: 204, no body, no cookie, never cached. */
export function beaconAnswer(): NextResponse {
  return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS })
}

/** A post our own page did not make. A request with no `Origin` and no `Sec-Fetch-Site` (a
 *  script, a test) is not a browser's cross-site post and is left to the throttle. */
export function crossSite(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return true
  const origin = headers.get('origin')
  if (origin === null) return false
  if (origin === 'null') return site !== 'same-origin'
  const host = headers.get('x-forwarded-host') ?? headers.get('host')
  if (!host) return true
  try {
    return new URL(origin).host !== host.split(',')[0]!.trim()
  } catch {
    return true
  }
}

/** `text/plain;charset=UTF-8` (a string beacon) or `application/json` (a typed Blob). */
export function beaconType(contentType: string | null): boolean {
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase()
  return BEACON_TYPES.has(type)
}

/** The body as text, or null once it passes `limit` bytes — read no further than that. */
async function readCapped(req: Request, limit: number): Promise<string | null> {
  const declared = req.headers.get('content-length')
  if (declared !== null && !(Number.parseInt(declared, 10) <= limit)) return null
  if (!req.body) return null
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    bytes.set(c, at)
    at += c.byteLength
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** The hit a request carries, or null when it is not our page's beacon. */
export async function readBeaconHit(req: Request): Promise<BeaconHit | null> {
  if (crossSite(req.headers)) return null
  if (!beaconType(req.headers.get('content-type'))) return null
  const text = await readCapped(req, BEACON_BODY_LIMIT)
  return text === null ? null : parseBeacon(text)
}

/** The whole POST. Never throws; always 204. */
export async function answerBeacon(req: Request): Promise<NextResponse> {
  try {
    const hit = await readBeaconHit(req)
    if (hit) {
      const network = coarsenIp(clientIp(req.headers)) ?? 'unknown'
      const verdict = await takeToken(`landing.beacon:${network}`, BEACON_NETWORK_LIMIT, BEACON_NETWORK_WINDOW_MINUTES)
      if (verdict.allowed) await countLandingHit(hit)
    }
  } catch (e) {
    // One line, no stack: a beacon arrives on every landing view, and a database outage would
    // otherwise print one trace per visitor.
    const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code?: unknown }).code) : undefined
    log.warn('landing.beacon.unrecorded', { code, message: e instanceof Error ? e.message : String(e) })
  }
  return beaconAnswer()
}
