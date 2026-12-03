/* Stable ids. Every seeded row's uuid is a v5 uuid derived from a NAME
   ('tenant:northwind', 'commitment:northwind:azure-ptu'), so:

     · re-running the seed writes the same ids, and a bookmarked URL still resolves;
     · a Playwright journey can name the row it wants instead of querying for it;
     · two seed files can reference each other's rows without a lookup or an ordering
       dependency — `id('tenant:northwind')` is the same uuid in both.

   The namespace is itself a v5 uuid derived from the project name under the DNS namespace,
   so it cannot collide with anyone else's. */
import { v5 as uuidv5 } from 'uuid'

/** uuid v5, DNS namespace, 'exchangeof-ai.seed'. Fixed for the life of the project. */
export const SEED_NAMESPACE = uuidv5('exchangeof-ai.seed', uuidv5.DNS)

/** The uuid for a stable seed name. `id('tenant:northwind')`. */
export function id(name: string): string {
  return uuidv5(name, SEED_NAMESPACE)
}

/** The zero uuid — the platform audit chain key and the coalesce sentinel (0001). */
export const ZERO_UUID = '00000000-0000-0000-0000-000000000000'

/* ── the cross-area catalogue (P6) ────────────────────────────────────────────────────

   The seed names one area's seed file mints and another area's seed file (or the
   walkthrough, or a journey) reads. Each entry is `name → the table the row must exist in`,
   so `tests/perimeter/seed-idempotent.test.ts` can prove, against the walkthrough database,
   that every name resolves to exactly one row — a renamed key in one seed file then fails
   there instead of as a missing exhibit twenty minutes into a demo. When two area seeds
   disagree about a name, this list is the one that wins. */
export const CROSS_AREA_NAMES = {
  // The demo set (round 3, Stage 3; db/seed/demo-set.ts).
  'tenant:northwind': 'core.tenant',
  'tenant:anadolu-enerji': 'core.tenant',
  'tenant:bosphorus': 'core.tenant',
  'tenant:personal-tr': 'core.tenant',
  'tenant:provider-azure': 'core.tenant',
  'user:northwind-trader': 'auth.user',
  'department:anadolu-enerji:uretim': 'core.department',
  'department:anadolu-enerji:ticaret': 'core.department',
  'commitment:northwind:azure-ptu': 'register.commitment',
  'commitment:anadolu-enerji:azure-ptu-try': 'register.commitment',
  'listing:northwind:azure-ptu': 'market.listing',
  'listing:anadolu-enerji:azure-ptu-try': 'market.listing',
  'listing:transfers:try-match': 'market.listing',
  'listing:provider:northwind-pending': 'market.listing',
  'report_run:northwind:latest': 'register.report_run',
  'report_run:northwind:revoked': 'register.report_run',
  'report_run:northwind:expired': 'register.report_run',
  'report_run:anadolu-enerji:latest-tr': 'register.report_run',
  'index:series:A': 'index.series',
  'index:series:B': 'index.series',
  'index:series:C': 'index.series',
  'waitlist:cartwright': 'core.waitlist_entry',
} as const

export type CrossAreaName = keyof typeof CROSS_AREA_NAMES
