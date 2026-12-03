/* Which organisation a session is acting as. A pure function in its own file so it can be
   TESTED: lib/auth/session.ts imports the database client, which reads DATABASE_URL at
   import time, so a unit test that only wants to ask this question cannot load that module
   at all. The type import below is erased at runtime and pulls nothing. */
import type { MembershipRow } from '@/lib/queries/auth/tenant'

/* A STALE `activeOrganizationId` USED TO READ AS "YOU HAVE NO SEAT".

   The old form fell back to `memberships[0]` only when the id was NULL — never when it
   was merely WRONG. So a session naming an organisation the person is no longer a member
   of (their membership was removed, or the database was reseeded under a live cookie)
   found nothing, `active` came back null, and every page then rendered its no-seat gate:
   "Sign in to see this organisation's listings", to somebody who was signed in. The
   session was alive the whole time; the product just could not name the organisation.

   Prefer what the session declares, and fall back to a seat they actually hold. This
   cannot cross the index barrier: a person may not be a member of both `te_staff` and
   `benchmark_admin` at all (ADR-09/10, enforced by `member_barrier_exclusivity`), so any
   membership we fall back to is on the same side of it. */
export function activeMembership(memberships: MembershipRow[], activeOrganizationId: string | null | undefined): MembershipRow | null {
  return memberships.find((m) => m.organizationId === activeOrganizationId) ?? memberships[0] ?? null
}
