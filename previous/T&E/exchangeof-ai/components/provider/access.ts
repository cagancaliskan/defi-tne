/* The provider portal's access predicate — pure, no React, no request context, so it is
   unit-testable on its own (tests/actions/provider/access.test.ts).

   `<ProviderFrame>` (provider-frame.tsx) is the only caller: it reads the session, asks this
   function, audits a denial once, and renders the outcome. The pages ask the frame's guard
   FIRST and only then run their queries — `lib/queries/provider/sql.ts#asProvider` throws
   `NotAProviderSession` for a session that is not a provider tenant, and a page that queried
   before the guard turned that refusal into an unhandled 500 instead of the REF state the
   perimeter asks for (e2e/journeys/smoke.spec.ts: "not a 5xx" + role=alert + an audit row).

   Two conditions, both required (ADR-09, integrity §2.3, Invariant 14):
     1. the seat holds one of PROVIDER_ROLES (lib/auth/roles.ts — account_owner,
        provider_engineer, provider_viewer);
     2. the active membership is a PROVIDER organisation. The role catalogue already pairs
        the two (`orgTypeOfRole`), so this only ever fires on a membership row that
        contradicts the catalogue — and when it does, it is a refusal, never a crash. */
import { PROVIDER_ROLES } from '@/lib/auth/roles'

/* THE HOLD (SECURITY-R2 SEC2-013, hand-off H-1). `providerAccessStatus` below never read
   `session.hold`, so a provider owner who had not yet turned on two-step sign-in read every
   provider page and downloaded the briefing PDF while every other area refused the same
   session. The frame and the PDF route ask `providerAreaStatus` (lib/auth/access.ts) — the same
   two conditions plus the hold, answered `held` only when the hold is the whole reason. It is
   imported from there, not re-exported here: this module stays pure (no request context, no
   database client), and the predicate below stays as the hold-blind half, pinned by
   tests/actions/provider/access.test.ts. */

/** The roles the provider area renders for (lib/auth/roles.ts `PROVIDER_ROLES`, not a copy). */
export const PROVIDER_VISIBLE_ROLES: ReadonlySet<string> = new Set<string>(PROVIDER_ROLES)

export type ProviderAccessStatus = 'signed_out' | 'denied' | 'ok'

/** What the provider area owes this session. `null` ⇒ signed out. */
export function providerAccessStatus(
  session: { role: string | null; orgType: string | null; organizationId: string | null } | null,
): ProviderAccessStatus {
  if (!session) return 'signed_out'
  if (!session.role || !PROVIDER_VISIBLE_ROLES.has(session.role)) return 'denied'
  if (session.orgType !== 'provider' || !session.organizationId) return 'denied'
  return 'ok'
}
