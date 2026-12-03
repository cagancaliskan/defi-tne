/* "Sign in with a passkey" on the sign-in card (Round 4 · Part 2, debt register #3; founder Q4).

   Under the password form, after a muted "or": one outline button. It asks the server for the
   request options (`passkeySignInOptionsAction`), lets the device find a passkey for this site —
   no address asked: registration made it discoverable — and sends the device's answer to
   `passkeySignInAction`, which mints the session with the password path's checks and answers
   the seat's landing. A passkey with user verification is two-step sign-in on its own, so there
   is no code step after it.

   Drawn only where the browser can run the ceremony (after mount: the server cannot know), so a
   browser without passkeys meets the card exactly as before. One sentence under the button says
   what happened — waiting, it did not work, too many tries — never which account it was. The
   person cancelling the device's prompt is not a failure: the button simply comes back. */
'use client'

import { useState, useSyncExternalStore } from 'react'
import { useTranslations } from 'next-intl'

import { IDLE, type ActionState } from '@/components/auth/action-state'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import { passkeySignInAction, passkeySignInOptionsAction, type PasskeyOptionsState } from '@/lib/actions/auth/passkey'
import { CeremonyError, getPasskey, passkeysSupported } from './passkey-ceremony'

type SignInStep = 'idle' | 'waiting' | 'failed' | 'locked' | 'unsupported'

function keyed(locale: 'en' | 'tr', fields: Record<string, string> = {}): FormData {
  const form = new FormData()
  form.set('idempotencyKey', crypto.randomUUID())
  form.set('locale', locale)
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  return form
}

/** Whether this browser can run the ceremony: false on the server, read once on the client. */
const noSubscription = () => () => {}
export function usePasskeysSupported(): boolean {
  return useSyncExternalStore(noSubscription, passkeysSupported, () => false)
}

function optionsOf(state: PasskeyOptionsState): Record<string, unknown> | null {
  return state.status === 'ok' && 'options' in state ? state.options : null
}

export function PasskeySignIn({ locale, next, back, locked }: { locale: 'en' | 'tr'; next: string; back?: string; locked: string }) {
  const t = useTranslations('auth')
  const router = useRouter()
  const shown = usePasskeysSupported()
  const [step, setStep] = useState<SignInStep>('idle')

  if (!shown) return null

  async function signIn(): Promise<void> {
    setStep('waiting')
    const asked = await passkeySignInOptionsAction(IDLE, keyed(locale))
    const options = optionsOf(asked)
    if (options === null) {
      setStep(asked.status === 'error' && asked.code === 'sign_in_locked' ? 'locked' : 'failed')
      return
    }
    let response: Record<string, unknown>
    try {
      response = await getPasskey(options)
    } catch (e) {
      const reason = e instanceof CeremonyError ? e.reason : 'failed'
      setStep(reason === 'cancelled' ? 'idle' : reason === 'unsupported' ? 'unsupported' : 'failed')
      return
    }
    const answered: ActionState = await passkeySignInAction(IDLE, keyed(locale, { response: JSON.stringify(response) }))
    if (answered.status === 'ok') {
      router.replace(back ?? answered.to ?? next)
      router.refresh()
      return
    }
    setStep(answered.status === 'error' && answered.code === 'sign_in_locked' ? 'locked' : 'failed')
  }

  const line = step === 'waiting' ? t('login.passkeyWaiting') : step === 'failed' ? t('login.passkeyFailed') : step === 'unsupported' ? t('login.passkeyUnsupported') : step === 'locked' ? locked : null

  return (
    <div className="mt-4 flex flex-col gap-3" data-passkey-sign-in="">
      <p className="m-0 text-center text-footnote text-muted-foreground">{t('login.passkeyOr')}</p>
      <Button type="button" variant="outline" className="w-full" disabled={step === 'waiting'} onClick={() => void signIn()} data-testid="passkey-sign-in">
        {t('login.passkey')}
      </Button>
      {line ? (
        <p role={step === 'failed' || step === 'locked' ? 'alert' : 'status'} className={step === 'failed' || step === 'locked' ? 'm-0 text-footnote text-destructive' : 'm-0 text-footnote text-muted-foreground'}>
          {line}
        </p>
      ) : null}
    </div>
  )
}
