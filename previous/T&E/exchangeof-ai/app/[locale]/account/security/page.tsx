/* /account/security — Account › Security (SECURITY-R1 SEC-036; with SEC-011, SEC-014, SEC-015,
   SEC-034, SEC-066).

   For every signed-in person, whatever seat they hold or none: the frame asks only that
   someone is signed in (components/account/account-frame.tsx), so a session held at two-step
   enrolment or at the trading prohibition reaches it — this is where the hold is lifted.
   The reads are the person's own and nothing else (lib/queries/account/security.ts); what is
   drawn from them is components/account/security-view.tsx. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { AccountFrame } from '@/components/account/account-frame'
import { SecurityView } from '@/components/account/security-view'
import type { Locale } from '@/i18n/routing'
import { twoStepState } from '@/lib/auth/mfa'
import { passkeysOf } from '@/lib/auth/passkey-policy'
import { getSession } from '@/lib/auth/session'
import { accountSessions, passwordChangedAt, prohibitionSeats, recentSecurityEvents } from '@/lib/queries/account/security'
import { routes } from '@/lib/routes'

export default async function AccountSecurityPage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('account')
  const session = await getSession()
  const title = t('security.title')

  if (!session) {
    return (
      <AccountFrame locale={locale as Locale} current={routes.account.security} session={null} title={title}>
        {null}
      </AccountFrame>
    )
  }

  const [changedAt, twoStep, sessions, events, prohibition, passkeys] = await Promise.all([
    passwordChangedAt(session.userId),
    twoStepState(session),
    accountSessions(session.userId, session.sessionId),
    recentSecurityEvents(session.userId),
    prohibitionSeats(session.userId, session.memberships),
    // Round 4 · Part 2 (debt #3): the person's own passkeys, as app_auth.
    passkeysOf(session.userId),
  ])

  return (
    <AccountFrame locale={locale as Locale} current={routes.account.security} session={session} title={title}>
      <SecurityView
        locale={locale === 'tr' ? 'tr' : 'en'}
        email={session.email}
        impersonating={session.impersonatedBy !== null}
        hold={session.hold ?? null}
        passwordChangedAt={changedAt}
        twoStep={twoStep}
        sessions={sessions}
        events={events}
        prohibition={prohibition}
        organisations={session.memberships.map((m) => ({ id: m.organizationId, name: m.organizationName }))}
        passkeys={passkeys}
      />
    </AccountFrame>
  )
}
