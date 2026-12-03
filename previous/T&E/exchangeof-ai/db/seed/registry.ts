/* The order seed files run in.

   A package drops `db/seed/<area>.ts` exporting `seed(ctx)`; it does not edit this file
   unless its area has to run at a particular point. `db/seed/index.ts` runs everything in
   SEED_ORDER that exists on disk, then every other seed file alphabetically — so a new
   area needs no edit here at all, and there is nothing for ten packages to conflict over.

   Dependency order, and why:
     reference   instrument rules, FX, list rates, the grade map — everything else FKs to it
     tenants     the orgs and their subscriptions (P2 adds the users and the memberships)
     auth        P2: users, members, acknowledgements, payout accounts
     …then each area, which may assume reference + tenants + auth exist. */

export const SEED_ORDER = [
  'reference',
  'tenants',
  'auth',
  'compliance',
  'register',
  'desk',
  'market-seller',
  'market-buyer',
  'transfers',
  'provider',
  'index-area',
  'report',
  'admin',
  'walkthrough',
] as const

export type SeedArea = (typeof SEED_ORDER)[number]

/** Files that are machinery or data, not scenarios. `demo-set` is the demo's cast (Stage 3),
 *  read by tenants.ts, auth.ts and scripts/credentials-book.ts; `passwords` judges the seed's two
 *  passwords for its database (FREE-STACK P6, P8), read by index.ts, auth.ts and the books. */
export const NOT_A_SEED_FILE = new Set(['index', 'prng', 'ids', 'scenario', 'registry', 'demo-set', 'passwords'])
