/* WHERE AN AREA OPENS, FOR THIS SEAT (25 Sep 2026, founder answer 5; ADR-0012).

   An area tab used to go to the area's root, and the landing to the first area's root. Once a
   staff page carries a read rule (lib/auth/page-read.ts), the root is not every seat's page any
   more: IT may enter the desk for instrument rules and register-ops health, and `/desk` — the
   Friday sheet — refuses it. A tab that opens on a refusal is a locked door drawn as a way in.

   So an area opens at its ROOT when the seat's verbs open the root (every landing that worked
   before still lands there), else at the first page of the area's rail the seat may open, then
   at the first ⌘K-only page, and only then at the root — which the gate will refuse honestly.

   NOT A NAV AREA. scripts/gen-barrels.ts leaves this file out of the NAV barrel, as it does
   lib/nav/tabs.ts: it has no default export and must never become an entry in NAV. */
import { ruleAdmits } from '@/lib/auth/page-read'
import type { Permission } from '@/lib/auth/roles'
import { NAV } from '@/lib/nav'
import { AREAS, type AreaKey } from '@/lib/routes'
import type { NavItem } from './types'

/** The page an area opens at for a seat whose verbs `can` answers. `can` is the seat's
 *  (`shellCan` in the shell, `hasPermission(role, …)` for a bare role at the landing); the
 *  caller has already decided the seat may enter the area. */
export function entryOf(areaKey: AreaKey, can: (p: Permission) => boolean): string {
  const root = AREAS.find((a) => a.key === areaKey)?.root
  if (root === undefined) throw new Error(`lib/nav/entry: unknown area ${areaKey}`)
  if (ruleAdmits(root, can)) return root

  const items = NAV.find((n) => n.key === areaKey)?.groups.flatMap((g) => g.items) ?? []
  // Offered to this seat at all (the rail's own filter) and opened by its verbs (the gate's).
  const opens = (i: NavItem) => !i.devOnly && (!i.permissions?.length || i.permissions.some(can)) && ruleAdmits(i.href, can)
  const rail = items.find((i) => !i.paletteOnly && opens(i))
  if (rail) return rail.href
  const palette = items.find((i) => i.paletteOnly && opens(i))
  return palette ? palette.href : root
}
