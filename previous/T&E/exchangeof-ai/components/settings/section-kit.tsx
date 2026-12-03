/* The parts every Settings section and sheet of People, Connections, Payments and Agreements is
   built from (W4-L2, 26 Sep 2026; w4-settings-front.md §4.1, DESIGN-DIRECTION T5).

   THE CONTRACT WITH THE PAGE. `/settings` (W4-L1's page) resolves the section, runs the gate and
   the section refusal, draws the section list and the section's h2, and then hands the section
   ONE object, `SettingsSectionProps` (built from the page's own by `_sections/index.tsx`). Each
   section draws its groups and rows and OPENS ITS OWN SHEET from `query.sheet` (a sheet named
   under another section is not opened: `isSheetOf`), so the page's sheet dispatcher never names
   these eleven — a sheet wired in both places would open twice.

   THE ROW (T5) is W4-L1's <SettingsGroup> / <SettingsRow> / <SettingsNote>
   (components/settings/settings-row.tsx), so the six sections share one row. What is here is
   what only these four sections and their sheets need: the props, the shared labels, the Home
   return, and the button that opens a sheet.

   HOME'S SETUP ROWS (§5). A sheet opened from Home carries `from=home`; its save returns to Home
   with `?done=<setupKey>` (`returnHomeHref`). Home draws "{step}: done." only when the row is
   really gone, so a crafted `done` claims nothing. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import type { TableLabels } from '@/components/app/data-table'
import type { RelativeLabels } from '@/components/app/relative'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { routes, withQuery } from '@/lib/routes'
import { setupKeyOf, type Audience, type SettingsSection } from '@/lib/settings/sections'

/** What `/settings` hands a section: the seat, its grant-aware `can`, which sections the account
 *  has, and the URL's query (first values). The section opens its own sheet from `query`. */
export type SettingsSectionProps = {
  locale: Locale
  /** A customer seat with an organisation: the page has already refused everything else. */
  session: AppSession
  tenant: TenantContext
  /** `can(session, p)`, grant-aware — never `hasPermission(role, …)`. Draw a WRITE control only
   *  when `can(verb)`; it is false for every write under impersonation. */
  can: (p: Permission) => boolean
  /** For READ decisions: `can`, plus what only an impersonation withholds (the page's `reads`) —
   *  an ops_admin acting as an owner reads the owner's Agreements and signs nothing. Absent, a
   *  section reads with `can`. */
  reads?: (p: Permission) => boolean
  audience: Audience
  /** `?sheet`, `?id`, `?from`, and a sheet's own step (`provider`, `run`). */
  query: Readonly<Record<string, string | undefined>>
}

/** The labels every section's tables, refusals and relative dates share (`common.*`). */
export async function commonLabels(locale: Locale): Promise<{ table: TableLabels; refusal: { label: string; rule: string; audited: string }; relative: RelativeLabels; close: string; nothing: string; fold: { details: string; more: string; history: string } }> {
  const [c, x] = await Promise.all([getTranslations({ locale, namespace: 'common' }), getTranslations({ locale, namespace: 'transfers' })])
  return {
    // `qualityLegend` is `common.figure`'s, joined here as components/auth/settings-frame.tsx does.
    table: { ...(c.raw('table') as Omit<TableLabels, 'qualityLegend'>), qualityLegend: c('figure.qualityLegend') },
    refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
    relative: c.raw('relative') as RelativeLabels,
    close: c('sheet.close'),
    // A record sheet whose reader has nothing to do says so (T3), in the house sentence.
    nothing: x('sheet.nothing'),
    // The record sheet's fold words (T3: Details · History · More), the Market sheets' own.
    fold: { details: x('sheet.fold.details'), more: x('sheet.fold.more'), history: x('sheet.fold.history') },
  }
}

/** Where a sheet's save goes when the sheet was opened from a Home setup row: Home, with the row's
 *  key as `done`. Undefined otherwise (the form behaves as it always did). */
export function returnHomeHref(section: SettingsSection, query: SettingsSectionProps['query']): string | undefined {
  if (query.from !== 'home') return undefined
  const key = setupKeyOf({ section, sheet: query.sheet, id: query.id, edit: query.edit })
  return key ? withQuery(routes.register.root, { done: key }) : undefined
}

/** A button that opens a sheet over the section: a link (it works without JavaScript) that does
 *  not scroll the page under the sheet. `outline sm` in a row, `ghost sm` for a secondary one. */
export function SheetButton({ href, children, variant = 'outline', testId }: { href: string; children: ReactNode; variant?: 'outline' | 'ghost'; testId?: string }) {
  return (
    <Button asChild variant={variant} size="sm">
      <Link href={href} scroll={false} data-testid={testId}>
        {children}
      </Link>
    </Button>
  )
}

/** A group whose body is a table or a list of its own (Members, Billing data, Provider accounts):
 *  <SettingsGroup>'s heading line — the h3, its action, one hairline — without the `role="list"`
 *  body, which may hold only rows (axe `aria-required-children`). */
export function TableGroup({ name, title, action, children }: { name: string; title: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section data-settings-group={name} className="mt-8 first:mt-0">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border pb-2">
        <h3>{title}</h3>
        {/* The actions may shrink, so on a phone they wrap under the title instead of pushing the
            page sideways (People's Roles · Departments · Invite someone at 390 was 11 px wide of
            the screen; Round 3 gate, 10 Oct 2026). */}
        {action ? <div className="flex min-w-0 flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      {children}
    </section>
  )
}
