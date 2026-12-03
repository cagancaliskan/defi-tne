/* The two controls of the Passkeys card on Account › Security (Round 4 · Part 2, debt register #3;
   founder Q4). Drawn by components/auth/passkeys.tsx, which hands every word in.

   ADD. One optional name ("Work laptop") and "Add a passkey". Submitting asks
   `addPasskeyAction` for the creation options (step-up, two-step on, under the limit — a
   `step_up_required` refusal offers "Confirm it's you" and comes back here), lets the device make
   the passkey with the person's fingerprint, face or screen lock, then sends the device's answer
   to the same action's `verify` step. Cancelling the device's prompt is not an error: one line
   says nothing was added. Success says "Passkey added." and re-reads the page.

   REMOVE. One passkey, behind <ConfirmSubmit> (it destroys), after step-up. */
'use client'

import { useEffect, useState, type FormEvent } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SubmitButton } from '@/components/app/submit-button'
import { IDLE, type ActionState } from '@/components/auth/action-state'
import { AccountBanner } from '@/components/account/account-banner'
import type { CommonLabels } from '@/components/account/labels'
import { useKeyedAction } from '@/components/account/use-keyed-action'
import { Field } from '@/components/auth/field'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import { addPasskeyAction, removePasskeyAction, type PasskeyOptionsState } from '@/lib/actions/auth/passkey'
import { CeremonyError, createPasskey } from './passkey-ceremony'
import { usePasskeysSupported } from './passkey-sign-in'

export type PasskeyLabels = {
  add: string
  nameLabel: string
  nameHint: string
  confirmTitle: string
  waiting: string
  added: string
  cancelled: string
  unsupported: string
  remove: string
  removeTitle: string
  removeBody: string
  removeSubmit: string
  removed: string
}

type Locale = 'en' | 'tr'

function keyed(locale: Locale, fields: Record<string, string>): FormData {
  const form = new FormData()
  form.set('idempotencyKey', crypto.randomUUID())
  form.set('locale', locale)
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  return form
}

function optionsOf(state: PasskeyOptionsState): Record<string, unknown> | null {
  return state.status === 'ok' && 'options' in state ? state.options : null
}

/** "Add a passkey". `confirmHref` is "Confirm it's you" with this page as `next`. */
export function AddPasskeyForm({ locale, labels, common, confirmHref }: { locale: Locale; labels: PasskeyLabels; common: CommonLabels; confirmHref: string }) {
  const router = useRouter()
  const supported = usePasskeysSupported()
  const [state, setState] = useState<ActionState>(IDLE)
  const [note, setNote] = useState<'waiting' | 'cancelled' | 'unsupported' | null>(null)
  const ok = state.status === 'ok'
  useEffect(() => {
    if (ok) router.refresh()
  }, [ok, state, router])

  if (!supported) return <p className="m-0 text-footnote text-muted-foreground">{labels.unsupported}</p>

  async function add(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    setState(IDLE)
    setNote('waiting')
    const asked = await addPasskeyAction(IDLE, keyed(locale, { step: 'options' }))
    const options = optionsOf(asked)
    if (options === null) {
      setNote(null)
      setState(asked as ActionState)
      return
    }
    let response: Record<string, unknown>
    try {
      response = await createPasskey(options)
    } catch (e) {
      setNote(e instanceof CeremonyError && e.reason === 'unsupported' ? 'unsupported' : 'cancelled')
      return
    }
    const verified = await addPasskeyAction(IDLE, keyed(locale, { step: 'verify', response: JSON.stringify(response), ...(name ? { name } : {}) }))
    setNote(null)
    setState(verified as ActionState)
  }

  const line = note === 'waiting' ? labels.waiting : note === 'cancelled' ? labels.cancelled : note === 'unsupported' ? labels.unsupported : null
  return (
    <form onSubmit={(e) => void add(e)} noValidate className="flex max-w-[360px] flex-col items-start" data-testid="passkey-add">
      <AccountBanner
        state={state}
        common={common}
        done={{ passkey_added: labels.added }}
        remedies={{ step_up_required: { label: labels.confirmTitle, href: confirmHref } }}
      />
      {ok ? null : (
        <>
          <Field id="passkey-name" name="name" label={labels.nameLabel} hint={labels.nameHint} autoComplete="off" />
          {line ? (
            <p role="status" className="mt-0 mb-3 text-footnote text-muted-foreground">
              {line}
            </p>
          ) : null}
          <Button type="submit" variant="outline" size="sm" disabled={note === 'waiting'}>
            {labels.add}
          </Button>
        </>
      )}
    </form>
  )
}

/** One passkey's "Remove". */
export function RemovePasskeyButton({ locale, passkeyId, labels, common, confirmHref }: { locale: Locale; passkeyId: string; labels: PasskeyLabels; common: CommonLabels; confirmHref: string }) {
  const router = useRouter()
  const { state, formAction, key } = useKeyedAction(removePasskeyAction, IDLE)
  const ok = state.status === 'ok'
  useEffect(() => {
    if (ok) router.refresh()
  }, [ok, state, router])
  return (
    <form action={formAction} noValidate className="flex flex-col items-end">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="passkeyId" value={passkeyId} />
      <AccountBanner state={state} common={common} done={{ passkey_removed: labels.removed }} remedies={{ step_up_required: { label: labels.confirmTitle, href: confirmHref } }} />
      {ok ? null : (
        <ConfirmSubmit labels={{ title: labels.removeTitle, consequence: labels.removeBody, trigger: labels.remove, cancel: common.cancel }}>
          <SubmitButton label={labels.removeSubmit} pendingLabel={common.working} size="sm" />
        </ConfirmSubmit>
      )}
    </form>
  )
}
