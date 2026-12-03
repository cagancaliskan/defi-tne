/* REPLAY (Round 4 · Part 3 · Stage A, lane L1; plan "Tests": "fixtures recorded from the sandbox by
   scripts/record-vendor.ts (scrubbed), replayed through an undici MockAgent in CI").

   The role of an undici MockAgent, played at the one network path: `replayFixture` installs a transport in
   adapters/shared/http.ts (`setTransportForTests`) that answers each request from the fixture, in recorded order, and
   refuses anything else — net connect is impossible while it is installed. It does not depend on `undici`: the package
   is only transitive here and the stage forbids an install it does not need. What a contract test asserts on top:
     · the REQUEST SHAPE — method, host, path, the query keys, the idempotency key, the auth header's presence (its value
       is scrubbed in the fixture, so presence is what can be asserted), the body's fields;
     · the MAPPING — what the adapter returns for the recorded answer;
     · the ERROR MAPPING — a recorded 4xx/5xx becomes the adapter's named error;
     · REPLAY SAMENESS — replaying twice gives the same result.
   With `CONTRACT_LIVE=1` (nightly, staging keys) the transport is NOT installed and the same test talks to the sandbox
   (`contractMode()`); without the vendor's keys a live run SKIPS with the reason. */
import { setTransportForTests, type HttpMethod, type Transport } from '@/adapters/shared/http'
import type { RecordedInteraction, VendorFixture } from './fixture'

export type SentRequest = { method: HttpMethod; url: string; headers: Record<string, string>; body: string | null }

export interface Replay {
  /** Every request the adapter made, in order (for request-shape assertions). */
  sent: SentRequest[]
  /** Throws unless every recorded interaction was used. */
  assertAllConsumed(): void
  /** Uninstalls the transport (the network is back). */
  done(): void
}

/** The key a request matches on: method, origin, path and the sorted query KEYS (values may be scrubbed). */
export function matchKey(method: string, url: string): string {
  const u = new URL(url)
  const keys = [...new Set([...u.searchParams.keys()])].sort().join('&')
  return `${method} ${u.origin}${u.pathname}${keys ? `?${keys}` : ''}`
}

function bodyText(body: string | Uint8Array | URLSearchParams | undefined): string | null {
  if (body === undefined) return null
  if (typeof body === 'string') return body
  if (body instanceof URLSearchParams) return body.toString()
  return new TextDecoder().decode(body)
}

export function replayFixture(fixture: VendorFixture): Replay {
  const queue: RecordedInteraction[] = [...fixture.interactions]
  const sent: SentRequest[] = []
  const transport: Transport = async (url, init) => {
    sent.push({ method: init.method, url, headers: Object.fromEntries(Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v])), body: bodyText(init.body) })
    const next = queue[0]
    const asked = matchKey(init.method, url)
    if (!next) throw new Error(`replay ${fixture.vendor}/${fixture.scenario}: unexpected request ${asked} (every recorded interaction is used)`)
    const recorded = matchKey(next.request.method, next.request.url)
    if (asked !== recorded) throw new Error(`replay ${fixture.vendor}/${fixture.scenario}: expected ${recorded}, got ${asked}`)
    queue.shift()
    return new Response(next.response.status === 204 ? null : next.response.body, { status: next.response.status, headers: next.response.headers })
  }
  setTransportForTests(transport)
  return {
    sent,
    assertAllConsumed() {
      if (queue.length) throw new Error(`replay ${fixture.vendor}/${fixture.scenario}: ${queue.length} recorded interaction(s) never requested: ${queue.map((q) => matchKey(q.request.method, q.request.url)).join(', ')}`)
    },
    done() {
      setTransportForTests(null)
    },
  }
}

/** `replay` (default, CI) or `live` (`CONTRACT_LIVE=1`, nightly on staging keys). */
export function contractMode(env: Readonly<Record<string, string | undefined>> = process.env): 'replay' | 'live' {
  return env.CONTRACT_LIVE === '1' ? 'live' : 'replay'
}

/** Why a live run cannot talk to this vendor here (null when it can): the staging tier and every named key present. */
export function liveSkipReason(keys: readonly string[], env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  if (contractMode(env) !== 'live') return 'not a live run (CONTRACT_LIVE is not 1)'
  if ((env.APP_ENV ?? '').trim() !== 'staging') return 'a live contract run uses the staging tier (APP_ENV=staging) and its test keys'
  const missing = keys.filter((k) => !(env[k] ?? '').trim())
  return missing.length ? `missing ${missing.join(', ')}` : null
}
