/* /account/confirm — "Confirm it's you" (SECURITY-R1 SEC-011).

   The one page a `step_up_required` refusal links to, as `/account/confirm?next=<the page>`.
   The password — and the code from the authenticator app, or a recovery code, when two-step
   sign-in is on — stamps this session for ten minutes (`stepUpAction`), and the person goes back
   to `next` and submits again. One page, no per-form dialog.

   `next` is read here only to decide whether to carry it: `safeNextPath` (lib/auth/step-up.ts)
   accepts a same-origin, locale-prefixed path and nothing else — no scheme, no host, no `//`,
   no backslash, no dot segment — and the action checks it again before answering it. A `next`
   it refuses is dropped, and the page simply confirms and stays. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { AccountFrame } from '@/components/account/account-frame'
import { StepUpForm } from '@/components/account/confirm-form'
import { commonLabels } from '@/components/account/labels'
import type { Locale } from '@/i18n/routing'
import { twoStepEnabled } from '@/lib/auth/mfa'
import { getSession } from '@/lib/auth/session'
import { safeNextPath } from '@/lib/auth/step-up'
import { routes } from '@/lib/routes'

export default async function AccountConfirmPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('account')
  const session = await getSession()
  const title = t('confirm.title')

  if (!session) {
    return (
      <AccountFrame locale={locale as Locale} current={routes.account.confirm} session={null} title={title}>
        {null}
      </AccountFrame>
    )
  }

  const sp = await searchParams
  const raw = Array.isArray(sp.next) ? sp.next[0] : sp.next
  const next = safeNextPath(raw)
  const needCode = await twoStepEnabled(session.userId)
  const common = await commonLabels()

  return (
    <AccountFrame locale={locale as Locale} current={routes.account.confirm} session={session} title={title}>
      <div data-template="card">
        {session.impersonatedBy !== null ? (
          <p className="m-0 max-w-[60ch] text-muted-foreground">{t('confirm.impersonating')}</p>
        ) : (
          <StepUpForm
            locale={locale === 'tr' ? 'tr' : 'en'}
            next={next}
            needCode={needCode}
            labels={{
              password: t('confirm.password'),
              code: t('confirm.code'),
              submit: t('confirm.submit'),
              done: t('confirm.done'),
              missingPassword: t('confirm.missingPassword'),
              missingCode: t('confirm.missingCode'),
            }}
            common={common}
          />
        )}
      </div>
    </AccountFrame>
  )
}
