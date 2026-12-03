/* The Index route group's root layout — layer three of the information barrier.

   Layers one and two are structural: `index.*` is granted to `app_index` and
   `app_regulator` only (ADR-10), and a person may not hold a seat in both the operating
   organisation and the index administrator (P1's trigger on `auth.member`). This is the
   layer that a human meets, and the only one that can explain itself.

   A session holding `desk`, `compliance`, `ops_admin` or any officer role does not get a
   403 and does not get a blank: it gets a page that names the rule, and a
   `barrier_crossing_attempt` row is written before the page renders. The row is the point.
   An attempt refused silently is, a year later, indistinguishable from one that never
   happened — and "no shared personnel" is a claim the venue has to be able to evidence, not
   merely to make (04 §8 GOV3; integrity §2.4).

   P5-F fills the pages inside this group. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Shell } from '@/components/app/shell'
import { barrierGate } from '@/components/auth/customer-gate'
import { authedShellData } from '@/lib/queries/auth/shell'
import { getSession } from '@/lib/auth/session'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export default async function IndexGroupLayout({ children, params }: LayoutProps<'/[locale]'>): Promise<ReactNode> {
  const { locale } = await params
  setRequestLocale(locale)

  const session = await getSession()
  const t = await getTranslations('auth')

  if (!session) {
    const shell = await authedShellData(null, locale as Locale, routes.index.root)
    return (
      <Shell {...shell}>
        <EmptyState sentence={t('guard.signInRequired')} action={{ label: t('login.submit'), href: routes.auth.login }} />
      </Shell>
    )
  }

  // GOV3 through the shared gate (components/auth/customer-gate.tsx `barrierGate`): the
  // `barrier_crossing_attempt` row is written before anything renders, once per request —
  // the page's own <IndexFrame> reaches the same refusal and the same row.
  const refused = await barrierGate(session, locale as Locale)
  if (refused) return refused

  return children
}
