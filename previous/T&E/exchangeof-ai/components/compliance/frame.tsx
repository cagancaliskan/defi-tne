/* <ComplianceFrame> — the shell + guard every /compliance page shares: sign-in required,
   then the area gate (components/auth/customer-gate.tsx `areaGate`) over the one matrix
   (`AREAS_BY_ROLE`). A session outside it gets a named REF and an `audit_event` row, not a
   403 and not a blank (product.md §0).

   The desk seats are NOT inside it (F6, 25 Sep 2026; ADR-0012): `desk` and `desk_lead` hold
   no Compliance area, so no screening result, case file, halt reason or applicant queue
   reaches the people who sell. Inside the area each page has its read rule
   (lib/auth/page-read.ts) — the officers open the counts and the halts, ops_admin the halts —
   and `areaGate` refuses the rest with `auth.guard.page` and the area's audit row. Individual
   decisions still `assert()` their own verb. */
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

export async function ComplianceFrame({
  locale,
  current,
  title,
  lede,
  aside,
  children,
}: {
  locale: string
  current: string
  title?: string
  lede?: string
  aside?: ReactNode
  children: ReactNode
}) {
  const session = await getSession()
  const shell = await authedShellData(session, locale as Locale, current)
  const t = await getTranslations('compliance')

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
      {title && <PageHeader title={title} lede={lede} actions={aside} />}
      {children}
    </Shell>
  )
}

/* No `crumbs` prop and no `complianceCrumbs()` (M4, 23 Sep 2026; debt #35). The trail
   they built — Compliance / <queue> / <this record> — was handed to a <PageHeader> that had
   not drawn a crumb since B7; the shell's breadcrumb in the top bar says where a record sits.

/* No `KYB_QUEUE` (W6-R, 26 Sep 2026): the KYB queue and its record page retired — the queue's
   items are To do rows and one organisation's checks are its member file (`RETIRED`). */
