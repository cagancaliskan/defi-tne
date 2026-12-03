/* The report link's rate-limit gate (SECURITY-R1 SEC-060), pure over its effects so its ORDER
   is unit-tested without a database; lib/report/link.ts `openReport` wires it to the
   `report_link` buckets.

   The link used to have one bucket, keyed on the report id and taken on EVERY request before
   anything else. Anyone who knew a report id — any member who had seen the list, any reader
   the link had been forwarded to — could spend it and throttle every other holder of a
   perfectly valid link for a day; the reader saw "busy" and concluded the link was dead.

     · per requester  `report_link:<id>:ip:<coarsened ip>` — taken on every request, before
       the row is read. One requester (an IPv4 /24, an IPv6 /48 — lib/auth/client-ip.ts
       `coarsenIp`) cannot flood a link, and cannot spend anyone else's allowance.
     · per link       `report_link:<id>` — taken only when the token FAILS (wrong, malformed,
       or the id does not exist). That is the brute-force guard: sixty failures a day per id,
       across every address. A request that presents the right token never spends it and is
       never refused by it — a 32-byte token cannot be guessed, so there is nothing to slow.

   Both answer the same `rate_limited` a stranger always got, and an unknown id spends its own
   per-link bucket exactly as a known one does, so the throttle is no oracle for existence.

   AN UNKNOWN ADDRESS IS NOBODY'S BUCKET (fix round, verifier 3 #9). Self-hosted without an
   X-Forwarded-For, `clientIp` is null and every requester shared `…:ip:unknown` — taken before
   the token was looked at — which brought back the very defect this file fixed: anyone who knew
   the id could exhaust that one bucket and refuse every valid holder. With no address, the row is
   read first; the right token is let through without spending anything, and only a failed token
   spends the shared requester bucket and the per-link one. A known address keeps the order above,
   the requester bucket before the row is read. */
import { coarsenIp } from '@/lib/auth/client-ip'

import { hashReportToken, hashesMatch, isWellFormedToken, type LinkRow } from './token'

export function requesterBucketKey(reportId: string, ip: string | null): string {
  return `${reportId}:ip:${coarsenIp(ip) ?? 'unknown'}`
}

export type LinkGate = {
  /** The per-requester bucket: every request. */
  takeRequester: (key: string) => Promise<{ allowed: boolean }>
  /** The per-link bucket: failed tokens only. */
  takeFailure: (reportId: string) => Promise<{ allowed: boolean }>
}

/** The order of the gate, pure over its effects so it is testable without a database. */
export async function linkAllowance(
  input: { id: string; ip: string | null },
  gate: LinkGate,
  read: () => Promise<LinkRow | null>,
  presented: string | null | undefined,
): Promise<{ allowed: boolean; row: LinkRow | null; tokenMatched: boolean }> {
  const matches = (row: LinkRow | null) => !!row && isWellFormedToken(presented) && hashesMatch(row.urlTokenSha256, hashReportToken(presented))
  if (coarsenIp(input.ip) === null) {
    const row = await read()
    const tokenMatched = matches(row)
    if (tokenMatched) return { allowed: true, row, tokenMatched }
    const requester = await gate.takeRequester(requesterBucketKey(input.id, input.ip))
    const failure = await gate.takeFailure(input.id)
    return { allowed: requester.allowed && failure.allowed, row, tokenMatched }
  }
  const requester = await gate.takeRequester(requesterBucketKey(input.id, input.ip))
  if (!requester.allowed) return { allowed: false, row: null, tokenMatched: false }
  const row = await read()
  const tokenMatched = matches(row)
  if (tokenMatched) return { allowed: true, row, tokenMatched }
  const failure = await gate.takeFailure(input.id)
  return { allowed: failure.allowed, row, tokenMatched }
}

