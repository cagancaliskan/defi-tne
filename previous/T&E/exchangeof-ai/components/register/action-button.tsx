/* <ActionButton> — a one-click Register action (revoke a source, review a lease, acknowledge
   an alert, revoke a link, run the forecast) with the banner that follows it. The action
   is passed by reference from a server page to this client island; its state is local. */
'use client'

import { useEffect } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { useRouter } from '@/i18n/navigation'
import type { RegisterAction, BannerLabels } from './form'
import { Banner, RegisterForm, Submit } from './form'

/* What a confirmation says. `consequence` is the whole point of the step: a revoke that only
   asks "are you sure?" teaches nothing and trains people to click through it, so it names
   what happens, who else it reaches, and what cannot be undone. The trigger is the button's
   own `label` — the reader presses the same word twice, and the second press is the one that
   acts. */
export type ActionConfirm = { title: string; consequence: string; cancel: string; submit: string }

export function ActionButton({
  action,
  locale,
  hidden,
  label,
  pendingLabel,
  banner,
  variant = 'outline',
  tone = 'default',
  confirm,
  refreshOnOk = false,
}: {
  action: RegisterAction
  locale: 'en' | 'tr'
  hidden?: Record<string, string>
  label: string
  pendingLabel: string
  banner: BannerLabels
  /** The one-click button's look. With `confirm` the real submit is always `default`: the
   *  dark button means "this happens now" (debt #41, 24 Sep 2026). */
  variant?: 'default' | 'outline' | 'ghost'
  /** The confirmation's tone: `critical` for a revoke that cannot be undone. The red lives
   *  in the trigger, the mark and the words, never in the confirming submit. */
  tone?: 'critical' | 'default'
  /* Present only for an action that cannot be undone. It used to be a sentence rendered
     BESIDE the button — one click still did the thing, and the sentence was read afterwards
     if at all. It is a step now. */
  confirm?: ActionConfirm
  /** Re-render the page once the action says ok (W2 Home: "Got it" takes its row off the list
   *  and the bell's count down with it). /register/alerts does not pass it: its banner stays. */
  refreshOnOk?: boolean
}) {
  return (
    <RegisterForm action={action} locale={locale} hidden={hidden} className="inline-block">
      {(state) =>
        state.status === 'ok' ? (
          <>
            {refreshOnOk ? <RefreshOnOk /> : null}
            <Banner state={state} labels={banner} />
          </>
        ) : (
          /* A div, not a span: the banner and the confirmation step are both blocks, and this
             sits inside the form, not inside a sentence. */
          <div className="inline-flex flex-wrap items-center gap-2">
            <Banner state={state} labels={banner} />
            {confirm ? (
              <ConfirmSubmit
                labels={{ title: confirm.title, consequence: confirm.consequence, trigger: label, cancel: confirm.cancel }}
                tone={tone}
              >
                <Submit label={confirm.submit} pendingLabel={pendingLabel} variant="default" size="sm" />
              </ConfirmSubmit>
            ) : (
              <Submit label={label} pendingLabel={pendingLabel} variant={variant} size="sm" />
            )}
          </div>
        )
      }
    </RegisterForm>
  )
}

/* The server rendered the list the action just changed; ask it again. `useRouter` is
   @/i18n/navigation's (rule 11). */
function RefreshOnOk() {
  const router = useRouter()
  useEffect(() => {
    router.refresh()
  }, [router])
  return null
}
