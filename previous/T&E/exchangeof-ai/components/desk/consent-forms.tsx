'use client'
/* The two consent steps, as the transfer sheet draws them (Wave 5, W5-L2, 26 Sep 2026;
   w5-staff-lists.md §5.2): send the letter, then record the provider's written answer.

   SEND LETTER. The person who can consent is PRESELECTED — the provider's first confirmed name on
   the register (19 §5) — so the common case is one press; the select stays for a provider with
   more than one. The selects post the enum code and show its translated word (rule 10).

   THE ANSWER. "Provider approved" is the one filled button; "Provider refused…" is the outline
   beside it and asks first, because a refusal ends the transfer. Both need the provider's own
   document and a line saying what it says (SEC-006: a response is recorded only with the
   provider's written answer). Which answer is posted is set on the hidden `outcome` field by the
   button pressed — synchronously in its click, before the browser collects the form. */
import { useRef, useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { recordConsentResponseAction, sendConsentRequestAction } from '@/lib/actions/desk/consents'
import { fieldValue } from './action-state'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'

type L = DeskFormLabels & { submitting: string; cancel: string }

const box = 'r border border-border bg-background px-2 py-1 text-footnote transition-colors hover:border-border'

export const CONSENT_CHANNELS = ['email', 'portal', 'mail'] as const
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number]

export function SendLetterForm({
  sliceId,
  people,
  labels,
  channels,
  doneHref,
}: {
  sliceId: string
  /** The provider's confirmed, active people; the first is preselected. */
  people: { id: string; personName: string }[]
  labels: L & { person: string; channel: string; send: string }
  channels: Readonly<Record<ConsentChannel, string>>
  doneHref: string
}) {
  return (
    <DeskForm action={sendConsentRequestAction} hidden={{ sliceId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="flex flex-col gap-3">
          <span className="flex flex-wrap items-center gap-2">
            <select name="authorityId" required defaultValue={fieldValue(state, 'authorityId') ?? people[0]?.id} aria-label={labels.person} className={box}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.personName}
                </option>
              ))}
            </select>
            <select name="channel" required defaultValue={fieldValue(state, 'channel') ?? 'email'} aria-label={labels.channel} className={box}>
              {CONSENT_CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {channels[ch]}
                </option>
              ))}
            </select>
          </span>
          <SubmitButton label={labels.send} pendingLabel={labels.submitting} />
        </div>
      )}
    </DeskForm>
  )
}

export function ConsentAnswerForm({
  consentRequestId,
  labels,
  doneHref,
}: {
  consentRequestId: string
  labels: L & {
    approved: string
    /** "Provider refused…" — not `refused`, which is the refusal-sentence map of DeskFormLabels. */
    refuse: string
    refusedConsequence: string
    record: string
    responseDocument: string
    providerDocument: string
    providerDocumentHint: string
  }
  doneHref: string
}) {
  const outcome = useRef<HTMLInputElement>(null)
  const [asking, setAsking] = useState(false)
  const set = (v: 'accepted' | 'refused') => {
    if (outcome.current) outcome.current.value = v
  }
  return (
    <DeskForm action={recordConsentResponseAction} hidden={{ consentRequestId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="flex flex-col gap-3">
          <input ref={outcome} type="hidden" name="outcome" defaultValue="accepted" />
          <input name="responseText" required defaultValue={fieldValue(state, 'responseText')} aria-label={labels.responseDocument} placeholder={labels.responseDocument} className={`${box} w-full max-w-[40rem]`} />
          {/* SEC-006: the provider's own written document — required for a refusal as for a consent. */}
          <input name="providerDocument" type="file" required aria-label={labels.providerDocument} className={`${box} file:mr-2 max-w-[40rem]`} />
          <p className="m-0 text-footnote text-muted-foreground">{labels.providerDocumentHint}</p>
          {!asking ? (
            <span className="flex flex-wrap items-center gap-2">
              <span onClickCapture={() => set('accepted')} className="contents">
                <SubmitButton label={labels.approved} pendingLabel={labels.submitting} />
              </span>
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                data-confirm="critical"
                onClick={() => {
                  set('refused')
                  setAsking(true)
                }}
              >
                {labels.refuse}
              </Button>
            </span>
          ) : null}
          <ConfirmSubmit
            open={asking}
            onCancel={() => {
              set('accepted')
              setAsking(false)
            }}
            labels={{ title: labels.refuse, consequence: labels.refusedConsequence, trigger: labels.refuse, cancel: labels.cancel }}
          >
            {/* Set again at the press: React resets a form after every submit, the hidden
                field included, so a refused first attempt would otherwise post `accepted`. */}
            <span onClickCapture={() => set('refused')} className="contents">
              <SubmitButton label={labels.record} pendingLabel={labels.submitting} size="sm" />
            </span>
          </ConfirmSubmit>
        </div>
      )}
    </DeskForm>
  )
}
