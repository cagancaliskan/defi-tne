/* The frame of the person's own pages — /account/security and /account/confirm (SECURITY-R1
   SEC-036).

   NO AREA GATE, ON PURPOSE. The only password and session forms used to sit on
   /settings/security, inside `customerOnlyGate`, so every staff, index, regulator and provider
   seat — the most privileged people on the venue — had nowhere to change a password or end a
   session. This frame asks one question: is someone signed in. Every seat passes, a seatless
   or waitlisted person passes, and a session HELD at two-step enrolment or at the trading
   prohibition passes (lib/auth/session.ts `hold`) — this is the page that lifts the hold. It
   never calls `areaGate`, `customerOnlyGate` or `can()`; the actions it posts carry their own
   checks. A signed-out visitor is told to sign in.

   The shell is the ordinary one (`authedShellData`): the rail shows whatever areas the seat may
   enter, which under a hold is none. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { PageHeader } from '@/components/app/page-header'
import { Shell } from '@/components/app/shell'
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { authedShellData } from '@/lib/queries/auth/shell'
import { routes } from '@/lib/routes'

export async function AccountFrame({
  locale,
  current,
  session,
  title,
  children,
}: {
  locale: Locale
  current: string
  session: AppSession | null
  title: string
  children: ReactNode
}) {
  const shell = await authedShellData(session, locale, current)
  const t = await getTranslations('account')
  return (
    <Shell {...shell}>
      <PageHeader title={title} />
      {session ? children : <EmptyState sentence={t('shared.signedOut')} action={{ label: t('shared.signIn'), href: routes.auth.login }} />}
    </Shell>
  )
}
