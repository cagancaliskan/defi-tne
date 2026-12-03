/* /reset — the safety net for reset links minted before SECURITY-R1 (SEC-003).

   Better Auth used to send people through its own callback to `/<locale>/reset/?token=…`, and
   only `/reset/:token` was a page, so every recovery link landed on a 404. The mail now links
   the app's own `/reset/<token>` (lib/auth/server.ts), and this page keeps the old shape
   answering:

     ?token=<t>   → the reset form at `/reset/<t>` (a token of any other shape is not one we
                    minted, and is treated as expired);
     ?error=…     → the existing "expired" sentence (`auth.reset.expired`), with the way to a
                    new link — Better Auth's INVALID_TOKEN, or anything else it may add;
     neither      → the same sentence: there is nothing here to reset.

   The card's frame only changed in W4-L3 (26 Sep 2026): "Back to sign in" is the header's door. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { AuthCard } from '@/components/auth/auth-card'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

/** A token Better Auth mints: URL-safe characters, bounded. */
const TOKEN = /^[A-Za-z0-9_-]{8,256}$/

export default async function ResetLegacyPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const token = Array.isArray(sp.token) ? sp.token[0] : sp.token
  if (typeof token === 'string' && TOKEN.test(token)) redirect({ href: routes.auth.reset(token), locale: locale as Locale })

  const t = await getTranslations('auth')
  const a = await getTranslations('account')
  return (
    <AuthCard locale={locale as Locale} here={routes.auth.resetLegacy} door="signIn" title={t('reset.expiredTitle')}>
      <EmptyState sentence={t('reset.expired')} action={{ label: a('reset.requestAnother'), href: routes.auth.forgot }} />
    </AuthCard>
  )
}
