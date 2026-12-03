/* The view strip of a merged admin page, and the Regulator's (Wave 6, W6-L3, 26 Sep 2026;
   w6-staff-merges.md §5.2, §7.3).

   The views are data (lib/nav/tabs.ts `TABS`), and each view may carry its own read rule
   (`QUERY_READ`, lib/auth/page-read.ts). So a page asks three things, in this order:

     1. `pickView` — which view this request names: an explicit `?view=` that is one of the strip's
        values, else the first view the seat may read (`firstReadable`). An unknown value is the
        default, never a 404;
     2. `gateHref` — the address the area gate is asked about: the page path WITH the explicit view
        and the open sheet, because a query rule refuses only when the gate sees the whole href
        (W6-C0 hand-off). The frame keeps the bare path as `current`, so the rail stays lit;
     3. `ViewStrip` — the house <PageTabs> (links, a solid fill, no counts), drawing only the
        views the seat may read, and nothing at all for a seat that reads one view.

   The default value is written as no view at all, as every other strip in the product. */
import { getTranslations } from 'next-intl/server'

import { PageTabs } from '@/components/app/page-header'
import { ViewSelect } from '@/components/app/view-select'
import type { Permission } from '@/lib/auth/roles'
import { firstReadable, ruleAdmits } from '@/lib/auth/page-read'
import { TABS } from '@/lib/nav/tabs'
import { withQuery } from '@/lib/routes'

export type ViewStripKey = 'admin.health' | 'admin.orgs' | 'admin.rules' | 'admin.audit' | 'regulator'

/** The view this request renders: the asked one when it is a value of the strip, else the first
 *  the seat may read (null when it may read none — the gate has refused by then). `explicit` is
 *  the asked value, for the gate. */
export function pickView(key: ViewStripKey, asked: string | null, holds: (p: Permission) => boolean): { view: string | null; explicit: string | null } {
  const spec = TABS[key]!
  const explicit = asked !== null && spec.values.includes(asked) ? asked : null
  return { view: explicit ?? firstReadable(spec.path, 'view', spec.values, holds), explicit }
}

/** The href the area gate asks about: the page, its explicit view and its open sheet. */
export function gateHref(path: string, q: { view?: string | null; sheet?: string | null }): string {
  return withQuery(path, { view: q.view ?? null, sheet: q.sheet ?? null })
}

/** The address of one view of the strip (the default is the bare page). */
export function viewHref(key: ViewStripKey, value: string, extra: Record<string, string | null> = {}): string {
  const spec = TABS[key]!
  return withQuery(spec.path, { view: value === spec.default ? null : value, ...extra })
}

/** The strip, drawn with the views this seat may read — none for a seat that reads one.
 *
 *  `as="select"` (Round 4 · Part 1, P32, 11 Oct 2026) draws the same views as ONE select
 *  (components/app/view-select.tsx) for a page whose row has no room for a tab per view — Rules
 *  has three, beside its outline "Add instrument rule" and a carve-out waiting to be put into
 *  effect. It belongs in the header's actions (`AdminFrame` `aside`), not under the rule. */
export async function ViewStrip({
  tabKey,
  current,
  holds,
  label,
  as = 'tabs',
}: {
  tabKey: ViewStripKey
  current: string | null
  holds: (p: Permission) => boolean
  label: string
  as?: 'tabs' | 'select'
}) {
  const spec = TABS[tabKey]!
  const rt = await getTranslations()
  const readable = spec.values.filter((v) => ruleAdmits(withQuery(spec.path, { view: v }), holds))
  if (readable.length < 2) return null
  if (as === 'select') {
    return (
      <ViewSelect
        name={`${tabKey}-view`}
        label={label}
        value={viewHref(tabKey, current ?? spec.default)}
        options={readable.map((v) => ({ value: viewHref(tabKey, v), label: rt(spec.labelKey(v) as never) }))}
      />
    )
  }
  return (
    <PageTabs
      label={label}
      scroll={false}
      items={readable.map((v) => ({ label: rt(spec.labelKey(v) as never), href: viewHref(tabKey, v), current: v === current }))}
    />
  )
}
