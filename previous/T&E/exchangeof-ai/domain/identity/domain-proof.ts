/* The corporate-domain proof: ONE scheme (SECURITY-R1 SEC-040, SEC-048; crypto C15).

   08 §2.1 T0: the reader tier is proved by control of a corporate domain. The applicant
   publishes a DNS TXT record at `_exchangeofai.<domain>`; compliance checks it before a
   waitlist entry becomes an organisation.

   THERE WERE TWO SCHEMES AND NEITHER BOUND ANYTHING. The page showed
   `sha256(domain | BETTER_AUTH_SECRET)` — a public value computed straight from the auth
   signing secret, the same for every applicant on that domain, for ever — while the adapter
   issued an unrelated FNV value nobody called. A record published once for applicant A proved
   the domain for anyone who applied later.

   NOW, one value, computed here and nowhere else:

     key    = HKDF-SHA256(BETTER_AUTH_SECRET, info = "exchangeofai/domain-proof/v1")
     value  = "exchangeofai-domain-proof=" + HMAC-SHA256(key, "v1|<entry id>|<domain>|<issued on>")[:32 hex]

     · bound to the waitlist ENTRY, so another application on the same domain has its own;
     · bound to the DOMAIN, so a record on one domain proves nothing about another;
     · bound to an ISSUE DATE, and good for 14 days from it. The windows run from the day the
       application was filed — issuedOn = requestedOn + 14·⌊elapsed / 14⌋ — so the page and
       the check derive the same value with nothing stored, and a record older than its window
       stops matching;
     · keyed by a sub-key DERIVED for this one purpose (HKDF), so the published values say
       nothing usable about the auth secret, and the auth secret is not a second thing's key.

   The page (`/waitlist`), the action (`verifyDomainAction`) and the mock adapter
   (adapters/mock/identity.ts) all call this file; components/auth/domain-proof.ts supplies
   the key. Pure apart from `node:crypto`. */
import { createHmac, hkdfSync } from 'node:crypto'

import { addCalendarDays, diffCalendarDays } from '@/domain/clock/civil'
import type { IsoDate } from '@/domain/clock/types'

/** How long one issued value proves the domain (and how long a window lasts). */
export const DOMAIN_PROOF_TTL_DAYS = 14

/** What the TXT value starts with. */
export const DOMAIN_PROOF_PREFIX = 'exchangeofai-domain-proof='

/** The label the record is published under: `_exchangeofai.<domain>`. */
export const DOMAIN_PROOF_HOST_LABEL = '_exchangeofai'

/** HKDF `info`: the purpose the sub-key is derived for. A new scheme is a new version here. */
const HKDF_INFO = 'exchangeofai/domain-proof/v1'

/** What one issued value is bound to, besides the domain. */
export type DomainProofBinding = { entryId: string; issuedOn: IsoDate }

export type DomainProofWindow = { issuedOn: IsoDate; expiresOn: IsoDate }

/** The purpose-bound sub-key, from the application's signing secret. */
export function domainProofKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, '', HKDF_INFO, 32))
}

/** A domain as the scheme reads it: trimmed, lower-cased, no trailing dot. */
export function normaliseDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/\.$/, '')
}

/** Where the record is published. */
export function domainProofHost(domain: string): string {
  return `${DOMAIN_PROOF_HOST_LABEL}.${normaliseDomain(domain)}`
}

/** The window `today` falls in, counted in whole 14-day steps from the day the application
 *  was filed. A `today` before `requestedOn` (a clock set back) is the first window. */
export function domainProofWindow(requestedOn: IsoDate, today: IsoDate): DomainProofWindow {
  const elapsed = Math.max(0, diffCalendarDays(requestedOn, today))
  const issuedOn = addCalendarDays(requestedOn, Math.floor(elapsed / DOMAIN_PROOF_TTL_DAYS) * DOMAIN_PROOF_TTL_DAYS)
  return { issuedOn, expiresOn: addCalendarDays(issuedOn, DOMAIN_PROOF_TTL_DAYS) }
}

/** The TXT value for one entry, one domain and one issue date. */
export function domainProofRecord(b: { entryId: string; domain: string; issuedOn: IsoDate }, key: Buffer): string {
  const mac = createHmac('sha256', key)
    .update(`v1|${b.entryId}|${normaliseDomain(b.domain)}|${b.issuedOn}`, 'utf8')
    .digest('hex')
    .slice(0, 32)
  return `${DOMAIN_PROOF_PREFIX}${mac}`
}
