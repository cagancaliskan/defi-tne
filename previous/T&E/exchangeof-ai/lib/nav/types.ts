/* The navigation registry types. Each area package owns `lib/nav/<area>.ts` and default-
   exports one `NavArea`; scripts/gen-barrels.ts assembles `lib/nav/index.ts`. The shell
   filters by the session's permitted areas (`AREAS_BY_ROLE`, lib/queries/auth/shell.ts) and
   each item's `permissions`; labels are message keys, never literal strings, so both locales
   render from one registry. */
import type { AreaKey } from '@/lib/routes'
import type { Permission } from '@/lib/auth/roles'

export type NavItem = {
  /** Message key under `nav.items` or the area's own namespace. */
  labelKey: string
  /** Internal (locale-less) pathname from lib/routes.ts. */
  href: string
  /** Shown only when the session holds this permission (any of). */
  permissions?: readonly Permission[]
  /** Dev-only entries are dropped in production builds. */
  devOnly?: boolean
  /* Reachable by ⌘K and by link, but not drawn in the rail (ui-rules §4, 19 Sep 2026).

     The rail is capped at six items per area. The pages that come off it do not stop
     existing — "existing routes keep working" is part of the same rule — and a page in no
     rail and no palette is a page nobody can find, which is the defect this whole pass has
     been closing. So they move here: out of the rail, still in the palette, still linked
     from the page that now owns them. */
  paletteOnly?: boolean
  /* Shown only when this predicate holds for the session (Round 4 · Part 2, debt register #67).
     A permission says who MAY reach a page; some items should wait for a fact as well — the
     provider's Briefing appears once the briefing has been cleared for that provider. Each value
     names one predicate in lib/nav/predicates.ts (L-PROVIDER), which components/app/shell-data.ts
     resolves once per request; an item whose predicate is false (or cannot be read) is not drawn
     in the rail or the palette. The page itself keeps its own gate: hiding a link is not a guard. */
  visibleIf?: NavPredicate
}

/** The predicates a `NavItem.visibleIf` may name (lib/nav/predicates.ts resolves each). */
export type NavPredicate = 'provider.briefingCleared'

export type NavGroup = {
  /** Message key for the group's heading. OPTIONAL (22 Sep 2026, plan v4.1 §1.3 "Rails
   *  ≤6"): a rail of six items or fewer is one group, and a heading over the whole rail
   *  names nothing the breadcrumb does not (docs/ui-rules.md §4 "no group headings needed at
   *  that size"). A group without one renders no heading — components/app/nav-group.tsx —
   *  and `shell-data.ts` never calls `t()` on a key that is not there. */
  labelKey?: string
  items: readonly NavItem[]
}

export type NavArea = {
  key: AreaKey
  /** Message key under `nav.areas`. */
  labelKey: string
  root: string
  /* No `roles` (M4, 23 Sep 2026; debt #35). Every area file carried a role list "that sees
     this area in the area switcher" and nothing read it: the switcher, the rail and the gate
     all ask `AREAS_BY_ROLE` (lib/queries/auth/shell.ts). The market's list still named
     finance, engineer and viewer — three seats the matrix keeps out — which is what an
     unread second copy of a rule turns into. */
  groups: readonly NavGroup[]
}
