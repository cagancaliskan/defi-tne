/* <AdminFrame> — the shell + guard every /admin page shares: sign-in required, then the
   area gate (components/auth/customer-gate.tsx `areaGate`) over the one matrix
   (`AREAS_BY_ROLE`, lib/queries/auth/shell.ts). Only `ops_admin` carries the admin area —
   product.md §0/§1.8 "PADM", and every `admin.*` verb in lib/auth/roles.ts is ops_admin's
   alone. The three officer roles used to see "admin" in the switcher and meet a private
   REF behind it; the matrix no longer offers them the tab. Individual pages still
   `assert()` their own narrower permission (`admin.orgs`, `admin.mocks`, …) before a
   write. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { PageHeader } from '@/components/app/page-header'
import { Shell } from '@/components/app/shell'
import { areaGate } from '@/components/auth/customer-gate'
import { StaffHeader } from '@/components/staff/staff-header'
import { authedShellData } from '@/lib/queries/auth/shell'
import { getSession } from '@/lib/auth/session'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export async function AdminFrame({
  locale,
  current,
  title,
  lede,
  aside,
  tabs,
  children,
}: {
  locale: string
  current: string
  title?: string
  lede?: string
  aside?: ReactNode
  /** A merged page's view strip (Wave 6, components/admin/views.tsx), under the header's rule. */
  tabs?: ReactNode
  children: ReactNode
}) {
  const session = await getSession()
  const shell = await authedShellData(session, locale as Locale, current)
  const t = await getTranslations('admin')

  if (!session) {
    return (
      <Shell {...shell}>
        <EmptyState sentence={t('guard.signInRequired')} action={{ label: t('guard.signIn'), href: routes.auth.login }} />
      </Shell>
    )
  }

  const refused = await areaGate(session, locale as Locale, current, { message: t('guard.permissionDenied') })
  if (refused) return refused

  /* THE STAFF HEADER (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.1): past the gate, the
     Shell's header carries Halt… (for a seat that may halt) and the staff bell, through its `aside`
     (components/staff/staff-header.tsx). Never on a refusal or a signed-out page. This frame's own
     `aside` prop is still the page's actions beside the title. */
  return (
    <Shell {...shell} aside={<StaffHeader session={session} locale={locale as Locale} />}>
      {title && <PageHeader title={title} lede={lede} actions={aside} tabs={tabs} />}
      {children}
    </Shell>
  )
}
