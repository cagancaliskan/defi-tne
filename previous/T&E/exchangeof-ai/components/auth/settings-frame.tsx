/* The settings frame: the gate, the shell, the title — and, for the one Settings page, the T5
   layout (W4-L1, 26 Sep 2026; w4-settings-front.md §3.3, §4.1; DESIGN-DIRECTION T5).

   ONE PAGE, SIX SECTIONS. `/settings` is the page; Company · People · Connections · Payments ·
   Agreements · Security are query states of it (`?section=`, lib/settings/sections.ts). Given a
   `nav`, this frame draws the page's one column (≤ 960 px): the h1 "Settings", then the section
   list beside the section (components/settings/settings-layout.tsx). The customer menu lights
   nothing here and the header's back link reads "← Home" (lib/nav/customer.ts `customerBack`).

   THE OLD SETTINGS PAGES STILL RENDER THROUGH IT, UNCHANGED. /settings/{org,members,roles,billing,
   payout,security} answer until B1-R retires them into the sections (BUILD-SPEC-W3-7 §3.6), and two
   of them are open in security round 2 (§2.3), so their call shape — no `nav` — keeps its old
   rendering: title, then the children. B1-R deletes that branch with the pages.

   THE ORDER IS THE GATE'S (tests/perimeter/area-gates.test.ts): the customer gate runs before any
   child renders. A staff, index, regulator or provider seat is refused here with one
   `settings.access_denied` row; a held customer seat is told how to lift the hold; a seatless
   session is not a seat in the wrong kind of organisation and gets the waitlist sentence instead.
   The children are elements, not calls: nothing a section reads runs unless the gate let the seat
   through. A section the seat's verbs do not read is refused INSIDE the layout, by the page
   (components/settings/section-refusal.tsx), so the section list stays beside it. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { InboxBell } from '@/components/app/inbox-bell'
import { PageHeader } from '@/components/app/page-header'
import { EmptyState } from '@/components/app/empty-state'
import { routes } from '@/lib/routes'
import { Shell } from '@/components/app/shell'
import { customerOnlyGate } from '@/components/auth/customer-gate'
import { SettingsLayout, type SettingsNav } from '@/components/settings/settings-layout'
import type { Locale } from '@/i18n/routing'
import { authedShellData } from '@/lib/queries/auth/shell'
import { seatCan } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { activeTenant, activeTenantRow, getSession, type AppSession } from '@/lib/auth/session'
import type { TenantRow } from '@/lib/queries/auth/tenant'
import type { TableLabels } from '@/components/app/data-table'

export type SettingsContext = {
  session: AppSession | null
  tenant: TenantRow | null
  /* WHETHER TO DRAW THE CONTROL AT ALL.

     The gate on these pages is `customerOnlyGate`, which asks about the ORG TYPE and not
     about the role — so all eight customer roles reach every settings page. Six of them
     (finops, finance, engineer, viewer, signing_officer, buyer_officer) hold neither
     `settings.org.write` nor `settings.members.write`, and were shown a working-looking
     organisation form, an Invite form, a per-seat role select and a Remove button that each
     refused on submit. `RegisterFrame` already published this helper; Settings had no way
     to ask. Hiding is not the boundary — the actions still assert — it is the difference
     between a product that says no and one that promises and then says no. */
  can: (p: Permission) => boolean
  refusalLabels: { label: string; rule: string; audited: string }
  tableLabels: TableLabels
}

export async function loadSettings(): Promise<SettingsContext> {
  const session = await getSession()
  const c = await getTranslations('common')
  return {
    session,
    tenant: session ? await activeTenantRow(session) : null,
    can: await seatCan(),
    refusalLabels: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
    // `qualityLegend` lives under `common.figure` (one dot legend shared by every numeric
    // surface), not under `common.table` — joined here rather than in every settings page.
    tableLabels: { ...(c.raw('table') as Omit<TableLabels, 'qualityLegend'>), qualityLegend: c('figure.qualityLegend') },
  }
}

export async function SettingsFrame({
  locale,
  current,
  session,
  title,
  lede,
  nav,
  heading,
  children,
}: {
  locale: Locale
  current: string
  session: AppSession | null
  title: string
  /** The old pages only. The Settings page has no intro (tests/perimeter/quiet-pass.test.ts). */
  lede?: string
  /** The Settings page: its section list. Absent on the old pages, which render as before. */
  nav?: SettingsNav
  /** The Settings page: the section's name, the h2 over the content column. */
  heading?: ReactNode
  children: ReactNode
}) {
  /* A SEAT THAT DOES NOT EXIST IS NOT A SEAT IN THE WRONG KIND OF ORGANISATION (21 Sep
     2026). Somebody signed in and holding NO seat — a fresh signup part-way through — is
     neither refused nor audited as `permission_denied`: there is no seat, and nothing was
     denied. `components/register/frame.tsx` gates on `organizationId` for the same reason; the
     empty state below sends them to /waitlist, where an applicant's status is. */
  if (session && session.organizationId) {
    const refused = await customerOnlyGate(session, locale, current, 'settings.access_denied')
    if (refused) return refused
  }

  const shell = await authedShellData(session, locale, current)
  const t = await getTranslations('register')

  /* The inbox bell (plan v4.1 §1.4) — a customer seat only; InboxBell returns null otherwise. */
  const bell = session && session.orgType === 'customer' ? <InboxBell session={session} tenant={activeTenant(session)} locale={locale} /> : null
  const seatless = session !== null && !session.organizationId

  return (
    <Shell {...shell} aside={bell}>
      <div className={nav ? 'max-w-[60rem]' : undefined} data-settings-frame={nav ? 'page' : 'legacy'}>
        <PageHeader title={title} lede={lede} />
        {seatless ? (
          /* A seatless session is an applicant: its status and next step are on /waitlist
             (w4-settings-front.md §7.1 L4 — /onboarding retires into Home and Settings). */
          <EmptyState sentence={t('guard.noOrganisation')} action={{ label: t('guard.noOrganisationAction'), href: routes.auth.waitlist }} />
        ) : nav ? (
          <SettingsLayout nav={nav} heading={heading}>
            {children}
          </SettingsLayout>
        ) : (
          <>{children}</>
        )}
      </div>
    </Shell>
  )
}
