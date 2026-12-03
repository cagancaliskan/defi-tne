/* The Regulator area's sidebar registry — one page, and NO MENU (plan §4.6; Round 4 · Part 1,
   11 Oct 2026, P42). The reader has one page; a rail holding one entry named "Overview" over a
   page whose h1 says something else was a menu that named nothing (debt #72). The item stays
   in the registry as `paletteOnly`: off the rail, still in ⌘K, and still the area's entry
   (lib/nav/entry.ts falls back to a palette-only page). Wave 5, W5-S: no staff rail carries a
   group heading (w5-staff-lists.md §2.2). */
import { routes } from '@/lib/routes'
import type { NavArea } from './types'

const regulator: NavArea = {
  key: 'regulator',
  labelKey: 'nav.areas.regulator',
  root: routes.regulator,
  groups: [
    {
      items: [{ labelKey: 'admin.nav.regulatorLanding', href: routes.regulator, paletteOnly: true }],
    },
  ],
}

export default regulator
