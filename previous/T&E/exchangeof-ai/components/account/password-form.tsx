/* Change password (SEC-036) — one button until it is asked for, then the two fields.

   `changePasswordAction` (lib/actions/auth/password.ts) is self-service (`permission: null`):
   knowing the current password is the authorisation. A wrong current password is counted with
   every other confirmation (`step_up_failed`, then `step_up_locked` after five), a success signs
   every other session out and mails the person. The page is refreshed after a success so the
   sessions card below shows what is left. */
'use client'

import { useEffect, useState } from 'react'

import { SubmitButton } from '@/components/app/submit-button'
import { PasswordField } from '@/components/auth/password-field'
import { Button } from '@/components/ui/button'
import { IDLE } from '@/components/auth/action-state'
import { useRouter } from '@/i18n/navigation'
import { changePasswordAction } from '@/lib/actions/auth/password'
import { AccountBanner, fieldMessage } from './account-banner'
import type { CommonLabels, PasswordLabels } from './labels'
import { useKeyedAction } from './use-keyed-action'

export function PasswordForm({ locale, labels, common }: { locale: 'en' | 'tr'; labels: PasswordLabels; common: CommonLabels }) {
  const [open, setOpen] = useState(false)
  const { state, formAction, key } = useKeyedAction(changePasswordAction, IDLE)
  const router = useRouter()
  const changed = state.status === 'ok'
  // A success closes the form (adjusted while rendering, not in an effect) and re-reads the page.
  const [seen, setSeen] = useState(state)
  if (state !== seen) {
    setSeen(state)
    if (state.status === 'ok') setOpen(false)
  }
  useEffect(() => {
    if (changed) router.refresh()
  }, [changed, router])

  if (!open) {
    return (
      <div className="flex flex-col items-start gap-2">
        {changed ? <AccountBanner state={state} common={common} done={{ password_changed: labels.done }} /> : null}
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} data-testid="password-open">
          {labels.open}
        </Button>
      </div>
    )
  }

  return (
    <form action={formAction} noValidate className="max-w-[420px]">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <AccountBanner state={state} common={common} />
      <PasswordField
        name="currentPassword"
        label={labels.current}
        autoComplete="current-password"
        labels={{ show: common.show, hide: common.hide }}
        error={fieldMessage(state, 'currentPassword', labels.missingCurrent)}
      />
      <PasswordField
        name="newPassword"
        label={labels.next}
        hint={labels.nextHint}
        autoComplete="new-password"
        labels={{ show: common.show, hide: common.hide }}
        error={fieldMessage(state, 'newPassword', labels.tooShort)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton label={labels.submit} pendingLabel={common.working} />
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {common.cancel}
        </Button>
      </div>
    </form>
  )
}
