/* The DNS TXT challenge an applicant publishes to prove control of the corporate domain
   (08 §2.1 T0).

   SECURITY-R1 SEC-040 / SEC-048 (24 Sep 2026). The value used to be
   `sha256(domain | BETTER_AUTH_SECRET)` — derived straight from the auth signing secret (with a
   published literal as its fallback), the same for every applicant on a domain, for ever, and
   unrelated to the value the DomainProof adapter issued. It is now the ONE scheme in
   domain/identity/domain-proof.ts: an HMAC under a sub-key derived for this purpose (HKDF),
   over the waitlist ENTRY, the DOMAIN and a 14-day window counted from the day the application
   was filed. Still derived, not stored: the page and `verifyDomainAction` compute the same
   value from the same entry, and a value older than its window stops matching.

   This file supplies the key (`BETTER_AUTH_SECRET` through lib/env/secret.ts — refused when
   missing, short or a published placeholder; never a fallback literal) and the shape the page
   renders. It lives here rather than beside the action because a `"use server"` module may
   export only async functions, and both the page and the action need it. Server-only: it
   reads the secret. */
import type { DomainProof, IsoZ } from '@/adapters/types'
import {
  domainProofHost,
  domainProofKey,
  domainProofRecord,
  domainProofWindow,
  normaliseDomain,
  type DomainProofBinding,
} from '@/domain/identity/domain-proof'
import { requireSecret } from '@/lib/env/secret'

export type DomainChallenge = {
  /** Where to publish it: `_exchangeofai.<domain>`. */
  host: string
  /** What to publish: `exchangeofai-domain-proof=<32 hex>`. */
  value: string
  /** The first day of the window this value belongs to. */
  issuedOn: string
  /** The day it stops proving anything (issuedOn + 14). */
  expiresOn: string
}

/** Which application the value is for. `requestedAt` is the entry's `requested_at`; `now` is
 *  the business clock's instant (`clock().iso()`), so the page and the action agree. */
export type WaitlistDomainBinding = { entryId: string; domain: string; requestedAt: string; now: string }

/** The DomainProof adapter with the binding its `challenge` takes (adapters/mock/identity.ts
 *  implements it; the P0 interface in adapters/types.ts does not name it yet). */
export type BoundDomainProof = DomainProof & {
  challenge(domain: string, binding?: DomainProofBinding): Promise<{ record: string; expiresAt: IsoZ }>
}

function key(): Buffer {
  return domainProofKey(requireSecret('BETTER_AUTH_SECRET'))
}

/** The value for one waitlist entry, in the window `now` falls in. (The unbound
 *  `domainChallenge(domain)` form is gone: /waitlist passes its entry since W1-L3, 25 Sep 2026,
 *  and a value bound to no application proved nothing to `verifyDomainAction`.) */
export function domainChallenge(b: WaitlistDomainBinding): DomainChallenge {
  const domain = normaliseDomain(b.domain)
  const window = domainProofWindow(b.requestedAt.slice(0, 10), b.now.slice(0, 10))
  return {
    host: domainProofHost(domain),
    value: domainProofRecord({ entryId: b.entryId, domain, issuedOn: window.issuedOn }, key()),
    issuedOn: window.issuedOn,
    expiresOn: window.expiresOn,
  }
}
