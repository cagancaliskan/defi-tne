/* /mfa — the sign-in code step (SECURITY-R1 SEC-011; L1-MFA-READY.md §4).

   Step 2 of sign-in, drawn in the same card as step 1 (W4-L3, 26 Sep 2026; w4-settings-front.md
   §1.3, §6.4). Two-step sign-in is required (D2) and built, so nothing on this card says what is
   not built: the single-sign-on line and the "Back to sign in" footer went — the header's door
   is "Sign in". `signInAction` answers `mfa_required` with `to: /mfa` when the password was
   right and two-step sign-in is on, and no session exists yet — a signed challenge cookie (ten
   minutes, five tries) does. This page reads only whether that challenge is live and whether
   "Trust this browser" may be offered (`signInChallenge`, lib/auth/mfa.ts: every seat in a
   customer or provider organisation; never staff, index or regulator). No challenge: the step
   has expired, and the one thing to do is sign in again.

   It reads no row of its own and never the session (tests/perimeter/loading-states.test.ts
   keeps sign-in pages that way): the challenge is Better Auth's, read through lib/auth/mfa.ts.

   The form is ALWAYS rendered, handed the challenge's state and the expired sentence: a right
   code spends the challenge and this page is rendered again in the same response, and a form
   swapped out for "expired" at that moment could not follow the landing its own success named
   (components/account/sign-in-code.tsx says more).

   TWO MORE STATES (Round 4 · Part 2, debt register #47; founder Q-F7 — recovery from a lost phone):
     · `?recovery=1` — "Lost your phone?": a consent tick to the video check and "Start recovery"
       (components/auth/recovery-forms.tsx). Reached from the code step's link while the challenge
       is live; the challenge says whose account it is, the form names nobody. An open recovery
       shows the date two-step sign-in turns off instead of the form.
     · `?cancel=<token>` — the mail's cancel link: one sentence, one button. The page never reads
       the token (a mail scanner's prefetch cancels nothing); the action spends it on the POST.
   The one read added is whether this challenge's account has a recovery open
   (lib/jobs/two-step-recovery.ts `openRecoveryOf`, as app_staff), on the recovery state only. */
import { headers } from 'next/headers'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { SignInCodeForm } from '@/components/account/sign-in-code'
import { commonLabels } from '@/components/account/labels'
import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { CancelRecoveryForm, StartRecoveryForm } from '@/components/auth/recovery-forms'
import type { Locale } from '@/i18n/routing'
import { challengeUserId, signInChallenge } from '@/lib/auth/mfa'
import { date } from '@/lib/fmt'
import { openRecoveryOf } from '@/lib/jobs/two-step-recovery'
import { routes, withQuery } from '@/lib/routes'

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v
}

export default async function MfaPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const a = await getTranslations('account')
  const c = await getTranslations('common')
  const sp = (await searchParams) ?? {}
  const loc = locale === 'tr' ? 'tr' : 'en'
  const refusal = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }

  // The mail's cancel link (#47): one sentence, one button; the token is spent by the POST only.
  const cancel = one(sp.cancel)
  if (cancel) {
    return (
      <AuthCard locale={locale as Locale} here={routes.auth.mfa} door="signIn" title={a('recovery.cancelTitle')}>
        <p className="mt-0 mb-4 text-muted-foreground">{a('recovery.cancelBody')}</p>
        <CancelRecoveryForm
          locale={loc}
          token={cancel}
          done={
            <p role="status" className="m-0 text-foreground" data-recovery-cancelled="">
              {a('recovery.cancelled')}
            </p>
          }
          labels={{ submit: a('recovery.cancelSubmit'), submitting: t('shared.submitting'), fallback: t('shared.genericError'), refusal }}
        />
      </AuthCard>
    )
  }

  const cookie = (await headers()).get('cookie')
  const challenge = await signInChallenge(cookie)
  const expired = <EmptyState sentence={a('signInCode.expired')} action={{ label: a('signInCode.signInAgain'), href: routes.auth.login }} />

  // "Lost your phone?" (#47): only while the password step's challenge is live.
  if (one(sp.recovery) === '1') {
    const userId = challenge.pending ? await challengeUserId(cookie) : null
    const open = userId ? await openRecoveryOf(userId) : null
    return (
      <AuthCard locale={locale as Locale} here={withQuery(routes.auth.mfa, { recovery: '1' })} door="signIn" title={a('recovery.title')}>
        {userId === null ? (
          expired
        ) : open ? (
          <p role="status" className="mt-0 mb-4" data-recovery-pending="">
            {a('recovery.pending', { date: date(open.completesAt) })}
          </p>
        ) : (
          <>
            <p className="mt-0 mb-2">{a('recovery.lede')}</p>
            <p className="mt-0 mb-4 text-muted-foreground">{a('recovery.whyWait')}</p>
            <StartRecoveryForm
              locale={loc}
              done={
                <p role="status" className="m-0 text-foreground" data-recovery-started="">
                  {a('recovery.started')}
                </p>
              }
              labels={{ consent: a('recovery.consent'), start: a('recovery.start'), starting: a('recovery.starting'), fallback: t('shared.genericError'), refusal }}
            />
          </>
        )}
        {userId === null ? null : (
          <p className="mt-4 mb-0">
            <InlineLink href={routes.auth.mfa}>{a('recovery.back')}</InlineLink>
          </p>
        )}
      </AuthCard>
    )
  }

  return (
    <AuthCard locale={locale as Locale} here={routes.auth.mfa} door="signIn" title={a('signInCode.title')}>
      <SignInCodeForm
        locale={loc}
        pending={challenge.pending}
        expired={expired}
        trustOffered={challenge.trustOffered}
        labels={{
          code: a('signInCode.code'),
          codeHint: t('mfa.totpBody'),
          recovery: a('signInCode.recovery'),
          recoveryHint: a('signInCode.recoveryHint'),
          trust: a('signInCode.trust'),
          submit: a('signInCode.submit'),
          useRecovery: a('signInCode.useRecovery'),
          useApp: a('signInCode.useApp'),
          missingCode: a('signInCode.missingCode'),
          signInAgain: a('signInCode.signInAgain'),
        }}
        common={await commonLabels()}
      />
      {/* #47: the way out for a person whose phone is gone and who has no recovery code — offered
          where recovery is: every seat a customer or provider one (the seats `trustOffered`
          names). Staff, index and regulator seats are reset by Exchange of AI support. */}
      {challenge.pending && challenge.trustOffered ? (
        <p className="mt-4 mb-0">
          <InlineLink href={withQuery(routes.auth.mfa, { recovery: '1' })} data-recovery-link="">
            {a('recovery.link')}
          </InlineLink>
        </p>
      ) : null}
    </AuthCard>
  )
}
