/* A merged desk page's state, read from its URL (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §5.2,
   §7.3; BUILD-SPEC-W3-7 V29, V36).

   Four desk pages absorbed their siblings as VIEWS (`?view=`, the strip in lib/nav/tabs.ts) and their
   records and forms as SHEETS (`?sheet=`). Each view and each sheet can carry its own read rule
   (`QUERY_READ`, lib/auth/page-read.ts), and a rule only refuses when the gate sees the whole href.
   So a page reads its URL in two steps:

     1. `askedOf(tab, sp, sheets)` — BEFORE the gate, and nothing but the URL: the view the URL names
        (an unknown value is no view at all, never a 404), the sheet it names, and `gateHref`, the
        page path with exactly those two. The page hands `gateHref` to `areaGate`, so an officer's
        pasted `/desk/reports?view=renewals` meets `permission_denied` with its one audit row, and
        a desk seat's `?sheet=numbers` the same (A6 §5.2, C0 hand-off "gate on the href").
     2. `viewsOf(asked, holds)` — AFTER the gate: the views this seat may read, in strip order, and
        the one to draw. No `?view=` draws the first view the seat may read (`firstReadable`), so an
        officer's Reports opens on the Weekly review and compliance's Providers on People who can
        consent, with no refusal.

   The frame keeps the bare path as its `current`, so the rail item stays lit whatever the query.
   A strip is drawn only with two readable views or more (A6 §6.5): a seat that reads one view sees
   that view's name as the page's h1 and no switch (V36). Pure: no I/O, no clock. */
import type { Pagination } from '@/components/app/data-table'
import { firstReadable, ruleAdmits } from '@/lib/auth/page-read'
import type { Permission } from '@/lib/auth/roles'
import { TABS, type TabSpec } from '@/lib/nav/tabs'
import { withQuery } from '@/lib/routes'

export type SearchParams = Record<string, string | string[] | undefined>

/** One non-empty query value, or null. */
export function one(v: string | string[] | undefined): string | null {
  return typeof v === 'string' && v !== '' ? v : null
}

/** The rows a T2 page draws at once (plan §10: at most ten rows). */
export const PAGE_SIZE = 10

export type Asked = {
  spec: TabSpec
  path: string
  /** The view the URL names, when it is one of the page's views. */
  view: string | null
  /** The sheet the URL names, when it is one this page hosts. */
  sheet: string | null
  /** `?id=` — a sheet's record. */
  id: string | null
  /** `?page=`, 1-based. */
  page: number
  /** The path with the view and the sheet the URL names: what the gate reads. */
  gateHref: string
}

/** What the URL asks for — read before the gate, and nothing else read. */
export function askedOf(tab: keyof typeof TABS, sp: SearchParams, sheets: readonly string[]): Asked {
  const spec = TABS[tab]
  const v = one(sp.view)
  const view = v !== null && spec.values.includes(v) ? v : null
  const s = one(sp.sheet)
  const sheet = s !== null && sheets.includes(s) ? s : null
  const p = Number.parseInt(one(sp.page) ?? '1', 10) // lint-fmt-allow: a page number, not money
  return {
    spec,
    path: spec.path,
    view,
    sheet,
    id: one(sp.id),
    page: Number.isFinite(p) && p > 1 ? p : 1,
    gateHref: withQuery(spec.path, { view, sheet }),
  }
}

export type Views = {
  /** The view drawn. */
  view: string
  /** Every view this seat may read, in the strip's order. */
  readable: string[]
}

/** After the gate: which views the seat reads, and which one is drawn. */
export function viewsOf(asked: Asked, holds: (p: Permission) => boolean): Views {
  const { spec, path } = asked
  const readable = spec.values.filter((v) => ruleAdmits(withQuery(path, { view: v }), holds))
  const view = asked.view ?? firstReadable(path, 'view', spec.values, holds) ?? spec.default
  return { view, readable }
}

/** A view's own address: the default is written as no view at all. */
export function viewHref(asked: Asked, view: string, extra: Record<string, string | null | undefined> = {}): string {
  return withQuery(asked.path, { view: view === asked.spec.default ? null : view, ...extra })
}

/** One page of a view's rows (ten), and the pager — Previous / Next as links on the view's own
 *  address — when there are more. A page past the end is the last page. */
export function pageOf<T>(rows: readonly T[], page: number, baseHref: string): { shown: T[]; pagination?: Pagination } {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const at = Math.min(Math.max(1, page), pages)
  return {
    shown: rows.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE),
    pagination: rows.length > PAGE_SIZE ? { page: at, pageSize: PAGE_SIZE, total: rows.length, baseHref } : undefined,
  }
}
