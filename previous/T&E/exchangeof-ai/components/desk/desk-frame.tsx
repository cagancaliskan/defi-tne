/* <DeskFrame> — the shell + guard every /desk page shares: sign-in required, then the area
   gate (components/auth/customer-gate.tsx `areaGate`): a seat whose role does not carry
   the desk area in the one matrix (`AREAS_BY_ROLE`, lib/queries/auth/shell.ts — desk,
   desk_lead, compliance, head_compliance, ops_admin, the three officers) gets the named REF
   with its `audit_event` row, not a 403 and not a blank (product.md §0). A page that reads
   before it renders this frame calls the same gate first (/desk/consents/[id],
   /desk/executions/[sliceId]).

   The heading band used to be hand-rolled here — `items-start` against register/frame.tsx's
   `items-end`, so the h1 baseline moved when you changed area, and a desk page's title was
   the first paragraph rather than the page's identity. It is <PageHeader> now. Where a
   record sits is the shell's breadcrumb (the frame's `crumbs` and `deskCrumbs()` went at M4,
   23 Sep 2026: <PageHeader> had not drawn a crumb since B7).

   `width` is the content measure. The desk is a table area — the widest board is eight
   columns with a form in the last one — so it defaults to `wide` (1720px); a record page
   that is read rather than scanned passes `measure`. The sibling loading.tsx mirrors the
   choice, otherwise the page changes width as it resolves. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { PageHeader } from '@/components/app/page-header'
import { Shell, type ShellWidth } from '@/components/app/shell'
import { areaGate } from '@/components/auth/customer-gate'
import { StaffHeader } from '@/components/staff/staff-header'
import { authedShellData } from '@/lib/queries/auth/shell'
import { getSession } from '@/lib/auth/session'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export async function DeskFrame({
  locale,
  current,
  title,
  lede,
  aside,
  meta,
  width = 'wide',
  children,
}: {
  locale: string
  current: string
  title?: string
  lede?: string
  /** Primary actions, right-aligned against the title. */
  aside?: ReactNode
  /** One line of standing context under the title: a state chip, a stamp, a legend. */
  meta?: ReactNode
  width?: ShellWidth
  children: ReactNode
}) {
  const session = await getSession()
  const shell = await authedShellData(session, locale as Locale, current)
  const t = await getTranslations('desk')

  if (!session) {
    return (
      <Shell {...shell} width={width}>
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
    <Shell {...shell} width={width} aside={<StaffHeader session={session} locale={locale as Locale} />}>
      {title ? <PageHeader title={title} lede={lede} actions={aside} meta={meta} /> : null}
      {children}
    </Shell>
  )
}
