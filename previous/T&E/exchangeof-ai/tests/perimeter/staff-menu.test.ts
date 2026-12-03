/* EVERY STAFF MENU, PER ROLE (W6-R, 26 Sep 2026; w6-staff-merges.md §4, §9.1; BUILD-SPEC-W3-7 V9).

   For every staff, index and provider role, each area it may enter draws at most six entries (the
   cap asked for is seven), under no heading, each entry is a page that exists, and no two entries
   share an address. The icons and the rails' order are tests/unit/components/staff/staff-menu's;
   an entry's word per seat is tests/unit/shell/single-view-label's. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { AREAS_BY_ROLE } from '@/lib/auth/areas'
import { ALL_ROLES, hasPermission, orgTypeOfRole } from '@/lib/auth/roles'
import { NAV } from '@/lib/nav'
import { pathOf } from '@/lib/routes'

const ROOT = process.cwd()
const GROUP: Record<string, string> = { desk: '(staff)', compliance: '(staff)', admin: '(staff)', regulator: '(staff)', index: '(index)', provider: '(provider)' }
const STAFF_ROLES = ALL_ROLES.filter((r) => orgTypeOfRole(r) !== 'customer')

/** The page file an internal path is served by. */
const pageFile = (area: string, href: string) => join(ROOT, 'app', '[locale]', GROUP[area]!, ...pathOf(href).split('/').filter(Boolean), 'page.tsx')

describe('staff menus (A6 §4)', () => {
  it.each(STAFF_ROLES)('%s: every area it enters draws ≤ 6 entries, no heading, each a page, none twice', (role) => {
    for (const area of AREAS_BY_ROLE[role]) {
      const nav = NAV.find((n) => n.key === area)
      if (!nav || !GROUP[area]) continue
      expect(nav.groups.filter((g) => g.labelKey !== undefined), `${role} ${area}: a heading`).toEqual([])
      const drawn = nav.groups
        .flatMap((g) => g.items)
        .filter((i) => !i.paletteOnly && (!i.permissions?.length || i.permissions.some((p) => hasPermission(role, p))))
      expect(drawn.length, `${role} ${area}`).toBeLessThanOrEqual(6)
      expect(new Set(drawn.map((i) => i.href)).size, `${role} ${area}: two entries share an address`).toBe(drawn.length)
      for (const i of drawn) expect(existsSync(pageFile(area, i.href)), `${role} ${area}: ${i.href} has no page`).toBe(true)
    }
  })
})
