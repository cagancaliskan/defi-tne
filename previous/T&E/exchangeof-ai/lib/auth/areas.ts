/* WHICH AREAS A ROLE MAY ENTER — pure data, moved out of lib/queries/auth/shell.ts at the W2
   closing gate (25 Sep 2026). lib/auth/access.ts and lib/auth/landing.ts need `areasFor`, and
   importing it from the shell module put the shell — and, since W2, its dynamically imported
   ⌘K "Price charts" group (lib/queries/charts/palette.ts, server-only) — on the import chain of
   every server action, which tests/perimeter/charts-server-only.test.ts walks from each client
   module. Here it imports only types and the route map, so nothing server-side rides along.
   lib/queries/auth/shell.ts re-exports both names, so every existing import keeps working;
   e2e/routes.ts parses THIS file (it reads the source rather than importing it).

   Imports by RELATIVE path, like lib/auth/page-read.ts, so a runner without the `@/` alias
   could load it. */
import type { Role } from './roles'
import type { AreaKey } from '../routes'

/** Which areas a role may enter. The Index area is absent from every staff role by
 *  construction, which is the barrier expressed as navigation (integrity §2.4).
 *
 *  ORDER IS MEANING: the first area is where the seat lands after sign-in and on `/`
 *  (lib/auth/landing.ts). The switcher sorts by `AREAS`, so the order here changes nothing
 *  else. Every customer seat lands on Home (`/register`) since W2 F2; the engineer and the
 *  viewer are sent on to Spend by `LANDING_OVERRIDE`. A customer seat sees no area switcher
 *  at all — one menu (lib/nav/customer.ts) — so for it this table decides only what it may
 *  ENTER, never what it is shown.
 *
 *  The admin area is `ops_admin`'s alone (product.md §0 "PADM"; every `admin.*` verb in
 *  lib/auth/roles.ts is ops_admin's). The officers hold none, and the admin frame refused
 *  them behind a tab this table used to show them. */
export const AREAS_BY_ROLE: Record<Role, readonly AreaKey[]> = {
  // customer
  owner: ['register', 'market'],
  admin: ['register', 'market'],
  finops: ['register', 'market'],
  finance: ['register'],
  engineer: ['register'],
  viewer: ['register'],
  signing_officer: ['register', 'market'],
  // W2 F2: a buyer officer lands on Home too — its funding retries, prices and buy-side setup
  // are listed there (lib/nav/customer.ts gives it Home and the Market).
  buyer_officer: ['register', 'market'],
  // Round 3 · Stage 3: the trader sells and buys — Home first, the Market like both of the above.
  trader: ['register', 'market'],
  // provider
  account_owner: ['provider'],
  provider_engineer: ['provider'],
  provider_viewer: ['provider'],
  // te_staff — never `index`. The desk seats hold no Compliance area (F6, approved 24 Sep and
  // applied 25 Sep 2026; ADR-0012): no screening result, case file, halt reason or applicant
  // queue reaches the people who sell. Inside every other staff area a page also carries its
  // read rule (lib/auth/page-read.ts), so entering an area is not reading all of it.
  desk: ['desk'],
  desk_lead: ['desk'],
  compliance: ['compliance', 'desk'],
  head_compliance: ['compliance', 'desk'],
  ops_admin: ['admin', 'desk', 'compliance'],
  officer_ceo: ['desk', 'compliance'],
  officer_cto: ['desk', 'compliance'],
  officer_fin: ['desk', 'compliance'],
  // benchmark_admin — only `index`
  index_admin: ['index'],
  oversight_member: ['index'],
  oversight_independent: ['index'],
  index_analyst: ['index'],
  // regulator
  reader: ['regulator'],
}

export function areasFor(role: Role | null): readonly AreaKey[] {
  return role ? AREAS_BY_ROLE[role] : []
}
