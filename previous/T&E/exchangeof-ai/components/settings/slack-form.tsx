/* <SlackWebhookForm> and <SlackTestForm> — Settings › Connections › Slack notifications (Round 4 · Part 3 · Stage A, the
   SEAMS lane, item 9; CONNECT LIST row 9).

     Incoming webhook URL   [ https://hooks.slack.com/services/… ]          [ Save ]
     [ Send a test message ]   (only once one is on file)

   The URL is a secret: the field is never pre-filled and the page never shows it back — it shows only that one is on
   file. House parts only (the auth form's Field, StateBanner and SubmitButton), like components/settings/
   tax-identity-form.tsx; outline submits, no coloured edge, no underline. Client: AuthForm owns the action state and
   the idempotency key. */
'use client'

import { fieldError } from '@/components/auth/action-state'
import { AuthForm } from '@/components/auth/auth-form'
import { Field } from '@/components/auth/field'
import { StateBanner, SubmitButton } from '@/components/auth/form-parts'
import type { RefusalLabels } from '@/components/auth/simple-forms'
import { saveSlackWebhookAction, sendSlackTestAction } from '@/lib/actions/settings/slack'

export type SlackLabels = Record<'url' | 'urlHint' | 'urlInvalid' | 'save' | 'saving' | 'saved' | 'test' | 'testing' | 'tested' | 'testUnavailable' | 'fallback', string> & {
  refusal: RefusalLabels
}

export function SlackWebhookForm({ locale, labels, replace }: { locale: 'en' | 'tr'; labels: SlackLabels; replace: boolean }) {
  return (
    <AuthForm action={saveSlackWebhookAction} locale={locale}>
      {(state) => (
        <div className="max-w-[28rem]" data-settings-form="slack-webhook">
          <StateBanner state={state} messages={{ slack_saved: labels.saved, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <Field
            id="slack-url"
            name="url"
            type="url"
            label={labels.url}
            hint={labels.urlHint}
            defaultValue=""
            required
            autoComplete="off"
            error={fieldError(state, 'url') ? labels.urlInvalid : undefined}
          />
          <SubmitButton label={labels.save} pendingLabel={labels.saving} variant={replace ? 'outline' : 'default'} full={false} />
        </div>
      )}
    </AuthForm>
  )
}

export function SlackTestForm({ locale, labels }: { locale: 'en' | 'tr'; labels: SlackLabels }) {
  return (
    <AuthForm action={sendSlackTestAction} locale={locale}>
      {(state) => (
        <div className="flex flex-col gap-2" data-settings-form="slack-test">
          <StateBanner state={state} messages={{ slack_test_queued: labels.tested, not_found: labels.testUnavailable, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.test} pendingLabel={labels.testing} variant="outline" full={false} />
        </div>
      )}
    </AuthForm>
  )
}
