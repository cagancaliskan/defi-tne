/* <RegulatorFrame> — the shell + guard every /regulator page shares: sign-in required,
   then the area gate (components/auth/customer-gate.tsx `areaGate`): only `reader`, the
   regulator_readonly role, carries the regulator area. Every action in this route group
   must be a read — the e2e journey (`e2e/journeys/admin.spec.ts`) asserts every mutating
   attempt returns 403, so this frame never renders a form that posts. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { PageHeader } from '@/components/app/page-header'
import { Shell } from '@/components/app/shell'
import { areaGate } from '@/components/auth/customer-gate'
import { authedShellData } from '@/lib/queries/auth/shell'
import { getSession } from '@/lib/auth/session'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export async function RegulatorFrame({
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
  /** The page's "⋯" (the view's CSV) beside the title — a link, never a form (Wave 6). */
  aside?: ReactNode
  /** The five views (components/admin/views.tsx), under the header's rule. */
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

  const refused = await areaGate(session, locale as Locale, current, { message: t('guard.regulatorPermissionDenied') })
  if (refused) return refused

  return (
    <Shell {...shell}>
      {title && <PageHeader title={title} lede={lede} actions={aside} tabs={tabs} />}
      {children}
    </Shell>
  )
}
