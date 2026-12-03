/* Two small identity adapters: the corporate-domain DNS proof (critic C23) and the T2
   signing-officer liveness check (C24).

   Domain proof is T0's gate. SECURITY-R1 SEC-040 / SEC-048 (24 Sep 2026): there is ONE
   scheme, domain/identity/domain-proof.ts, and this mock issues exactly its value — an HMAC,
   under a sub-key derived from the auth secret, over the waitlist entry, the domain and a
   14-day window. It used to issue an unrelated `te-verify=` value nobody called, while the
   page showed a second scheme derived straight from the auth secret; neither was bound to an
   applicant, and a record published once proved the domain for everyone after.

   What the mock stands for. `mock.domain_proof` is the DNS zone: one TXT value per domain, at
   `_exchangeofai.<domain>`. `challenge(domain, binding)` issues this window's value for that
   entry and — because a mock has no applicant to go and edit DNS — also publishes it, as the
   cooperative applicant would. `verify(domain, record)` answers what a DNS lookup answers: is
   exactly this value published at this domain, and still inside its window? Never for a
   free-mail domain (the same rule the signup guard applies to an address, applied to DNS), and
   never for a domain whose first label contains `unproven` — the input-keyed "the applicant did
   not publish it" case, so the refusal can be shown on purpose.

   `binding` is optional so the P0 interface (`challenge(domain)`, adapters/types.ts) still
   holds: without one the value is bound to no entry — it proves the domain to nobody who asks
   with an entry (lib/actions/auth/waitlist.ts always does).

   Liveness fails when the subject's name contains FAIL-LIVENESS and passes otherwise. Started
   without `hosted` there is no "pending" that resolves later: a mock that made the caller wait
   would make the onboarding journey non-deterministic for no benefit. Started WITH `hosted`
   (identity v2, Round 4 · Part 3, migration 1205) the verdict is decided at start and kept
   aside, and the session is `pending` until the person finishes the mock hosted page — the
   deterministic stand-in for Sumsub's video check, reached by `/go/liveness`. */
import { UnknownCaseError } from '@/adapters/errors'
import type { DomainProof, IsoZ, Liveness } from '@/adapters/types'
import { backHref } from '@/lib/routes'
import { mockHostedUrl } from './hosted-url'
import {
  DOMAIN_PROOF_TTL_DAYS,
  domainProofKey,
  domainProofRecord,
  normaliseDomain,
  type DomainProofBinding,
} from '@/domain/identity/domain-proof'
import { requireSecret } from '@/lib/env/secret'
import { isoOfRequired, mockId, mockSql, nowIso } from './db'
import { addDaysToIsoZ, isFreeMailDomain, livenessPasses } from './rules'

/** How long a TXT challenge stays valid. Long enough for a DNS change to propagate and
 *  short enough that a stale token cannot be replayed a quarter later. */
export const DOMAIN_CHALLENGE_TTL_DAYS = DOMAIN_PROOF_TTL_DAYS

/** A domain whose first label contains this never publishes its record (the mock's refusal case). */
export const DOMAIN_PROOF_FAIL_TRIGGER = 'unproven'

/** The mock, with the binding the P0 interface does not name yet (components/auth/domain-proof.ts
 *  `BoundDomainProof` is the same shape). */
export type MockDomainProof = DomainProof & {
  challenge(domain: string, binding?: DomainProofBinding): Promise<{ record: string; expiresAt: IsoZ }>
}

function neverPublishes(domain: string): boolean {
  return isFreeMailDomain(domain) || (domain.split('.')[0] ?? '').includes(DOMAIN_PROOF_FAIL_TRIGGER)
}

export function createMockDomainProof(): MockDomainProof {
  return {
    async challenge(domain: string, binding?: DomainProofBinding) {
      const at = nowIso()
      const key = normaliseDomain(domain)
      const issuedOn = binding?.issuedOn ?? at.slice(0, 10)
      const record = domainProofRecord({ entryId: binding?.entryId ?? '', domain: key, issuedOn }, domainProofKey(requireSecret('BETTER_AUTH_SECRET')))
      const expiresAt = addDaysToIsoZ(`${issuedOn}T00:00:00.000Z`, DOMAIN_CHALLENGE_TTL_DAYS)
      await mockSql()`
        INSERT INTO mock.domain_proof (domain, record, issued_at, expires_at)
        VALUES (${key}, ${record}, ${at}::timestamptz, ${expiresAt}::timestamptz)
        ON CONFLICT (domain) DO UPDATE
          SET record = EXCLUDED.record, issued_at = EXCLUDED.issued_at, expires_at = EXCLUDED.expires_at,
              verified_at = CASE WHEN mock.domain_proof.record = EXCLUDED.record THEN mock.domain_proof.verified_at END
      `
      return { record, expiresAt }
    },

    async verify(domain, record) {
      const at = nowIso()
      const key = normaliseDomain(domain)
      if (neverPublishes(key)) return { verified: false, checkedAt: at }
      /* "Still inside its window" is asked of Postgres, instant against instant. It was
         `normaliseZ(at) < normaliseZ(isoOfRequired(row.expires_at))`, which assumed the driver
         hands back a Date; the runtime pool (lib/db/client.ts) hands back the column's text,
         "2026-09-25 00:00:00+00", which normaliseZ refuses — so every officer's "Check domain
         proof" threw, and an applicant's domain could never be proved (closing gate, the
         walkthrough's step 14). Same rule, no string parsing: a stale record still fails. */
      const rows = await mockSql()<{ record: string; fresh: boolean }[]>`
        SELECT record, (${at}::timestamptz < expires_at) AS fresh FROM mock.domain_proof WHERE domain = ${key}
      `
      const row = rows[0]
      if (!row) return { verified: false, checkedAt: at }
      const verified = row.fresh === true && row.record === record.trim()
      if (verified) {
        await mockSql()`UPDATE mock.domain_proof SET verified_at = ${at}::timestamptz WHERE domain = ${key}`
      }
      return { verified, checkedAt: at }
    },
  }
}

/** The mock vendor's own hosted page, acting. */
export interface MockLiveness extends Liveness {
  completeHosted(sessionId: string, outcome: 'complete' | 'cancel'): Promise<void>
}

export function createMockLiveness(): MockLiveness {
  return {
    async start(subject, opts) {
      // SEC2-001 / SEC2-033: the session is bound to the case it is evidence for, so a video
      // taken for one case is never another's (a start without a case keeps the old key).
      const sessionId = mockId('liveness', subject.referenceCaseId ? `${subject.userId}:${subject.name}:${subject.referenceCaseId}` : `${subject.userId}:${subject.name}`)
      const verdict = livenessPasses(subject.name) ? 'passed' : 'failed'
      const locale = opts?.locale ?? 'en'
      const hostedUrl = mockHostedUrl('liveness', sessionId, opts?.returnUrl ?? `/${locale}${backHref('liveness', { ref: sessionId })}`, locale)
      if (opts?.hosted) {
        // A hosted session waits for the person; one already started (or finished) stays as it is.
        await mockSql()`
          INSERT INTO mock.liveness (session_id, user_id, subject, status, at, hosted, decided_status)
          VALUES (${sessionId}, ${subject.userId}, ${subject.name}, 'pending', ${nowIso()}::timestamptz, true, ${verdict})
          ON CONFLICT (session_id) DO NOTHING
        `
        return { sessionId, hostedUrl }
      }
      await mockSql()`
        INSERT INTO mock.liveness (session_id, user_id, subject, status, at)
        VALUES (${sessionId}, ${subject.userId}, ${subject.name}, ${verdict}, ${nowIso()}::timestamptz)
        ON CONFLICT (session_id) DO UPDATE SET status = EXCLUDED.status, at = EXCLUDED.at
      `
      return { sessionId, hostedUrl }
    },

    async result(sessionId) {
      const rows = await mockSql()<{ status: 'pending' | 'passed' | 'failed'; at: Date }[]>`
        SELECT status, at FROM mock.liveness WHERE session_id = ${sessionId}
      `
      const row = rows[0]
      if (!row) return { status: 'pending', at: nowIso() }
      return { status: row.status, at: isoOfRequired(row.at) }
    },

    async completeHosted(sessionId, outcome) {
      if (outcome !== 'complete') return
      const done = await mockSql()`
        UPDATE mock.liveness SET status = decided_status, at = ${nowIso()}::timestamptz, hosted_completed_at = ${nowIso()}::timestamptz
         WHERE session_id = ${sessionId} AND hosted AND hosted_completed_at IS NULL
      `
      if (done.count === 0) {
        const rows = await mockSql()<{ one: number }[]>`SELECT 1 AS one FROM mock.liveness WHERE session_id = ${sessionId}`
        if (rows.length === 0) throw new UnknownCaseError('liveness', sessionId)
      }
    },
  }
}
