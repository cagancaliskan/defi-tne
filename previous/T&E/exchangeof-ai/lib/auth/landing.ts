/* Where a seat lands: after sign-in and on `/`.

   One resolver, two doors. The first area the matrix gives the seat's role
   (`AREAS_BY_ROLE`, lib/queries/auth/shell.ts — where the order is the landing order) is the
   landing; a seat with several areas lands on the first and the shell's area switcher shows
   the rest. Before this, `/` was P0's placeholder and every sign-in went there, so a desk
   seat signed in to a page that belonged to nobody (e2e desk.spec / compliance.spec: the
   staff seats landed on `/en`, not on their area).

     signed out                      → the sign-in page. `/` itself no longer asks this: it
                                       renders the landing page instead (app/[locale]/(landing)/page.tsx,
                                       19 Sep 2026), so this branch now answers only the
                                       callers that need a destination for nobody.
     signed in, no seat yet          → the waitlist (a legitimate state, not an error)
     owner · admin · finops · finance · signing_officer · buyer_officer · trader → /register (Home)
     engineer · viewer               → Spend, the menu's own entry (LANDING_OVERRIDE reads
                                       CUSTOMER_MENU.spend.href): /register/spend from W3,
                                       where the old /register/consumption answers a 308
     desk · desk_lead · the officers → /desk
     compliance · head_compliance    → /compliance
     ops_admin                       → /admin
     index seats                     → /index
     provider seats                  → /provider
     reader                          → /regulator

   Pure: a role in, a locale-less internal path out (the caller's `redirect`/`router`
   from @/i18n/navigation puts the locale back).

   THE AREA'S ENTRY, NOT ONLY ITS ROOT (25 Sep 2026, ADR-0012). A staff page carries a read rule
   (lib/auth/page-read.ts), so the first area's root is not every seat's page. `entryOf`
   (lib/nav/entry.ts) keeps the root wherever the role's verbs open it — every row of the table
   above still lands where it did — and otherwise opens the area at the first page the role may
   read, so no seat is signed in to a refusal. */
import { hasPermission, type Role } from '@/lib/auth/roles'
import { CUSTOMER_MENU } from '@/lib/nav/customer'
import { entryOf } from '@/lib/nav/entry'
import { areasFor } from '@/lib/auth/areas'
import { routes } from '@/lib/routes'

/* ONE CUSTOMER MENU, TWO LANDINGS (W2 F2, BUILD-SPEC §3.2). Every customer seat lands on Home
   (`/register`), where what waits for it is listed — the buyer officer included, whose Home
   holds its funding retries, prices and buy-side setup. An engineer and a viewer act on
   nothing Home would list, so they land on Spend, the menu entry that is theirs. */
const LANDING_OVERRIDE: Partial<Record<Role, string>> = {
  engineer: CUSTOMER_MENU.spend.href,
  viewer: CUSTOMER_MENU.spend.href,
}

/** The landing path for a role; the waitlist for a person who holds no seat. */
export function landingForRole(role: Role | null): string {
  const first = areasFor(role)[0]
  if (!role || !first) return routes.auth.waitlist
  return LANDING_OVERRIDE[role] ?? entryOf(first, (p) => hasPermission(role, p))
}

/** The landing path for a session (or for nobody: the sign-in page). */
export function landingFor(session: { role: Role | null } | null): string {
  return session ? landingForRole(session.role) : routes.auth.login
}
