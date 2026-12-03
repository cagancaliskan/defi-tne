/* <DigestSwitch> — "Email me weekly" on Reports (W3-L5, 26 Sep 2026; w3-register.md §4.7, W3-D10;
   BUILD-SPEC-W3-7 V28, §3.2 N-7).

   ONE PERSON'S OWN SWITCH. It says whether the weekly summary mail comes to the person reading
   the page, in this organisation, and nothing else: `setDigestPreferenceAction` writes their own
   row in `register.digest_preference` (0207; the database refuses anyone else's), and the page
   reads it back through `digestPreference()` — their row, else the role default the digest job
   uses. No row for anyone else is read or drawn here.

   PRESS, SAVE, SAY SO. A switch acts at once (no Save button): the change posts through the
   Register's own form (the client-minted idempotency key, the locale), the switch is busy and
   still until the answer comes, and then a short status line beside it says "Saved." — never a
   toast (DESIGN-DIRECTION §2.9). A refusal (an operator in an impersonated session,
   `impersonation_refused`) puts the switch back where the server has it and shows the refusal's
   one sentence. The ok sentence is the page's own `register.reports.emailSaved`, not the
   action's result code, so the words cannot drift from the label they confirm.

   21st.dev (searched 26 Sep 2026, "settings row label description switch toggle notification
   email weekly", A3 §6.4): #26523 Notification Settings Field, pulled and read — PATTERN ONLY.
   Its payload ships its own checkbox, label, switch and field primitives and would overwrite
   components/ui/** (rule 16). So: the stock `Switch` and `Label`, unmodified, label first and the
   switch after it, as #26523 lays out a row. */
'use client'

import { useId, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'

import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { setDigestPreferenceAction } from '@/lib/actions/register/digest'
import type { RegisterState } from './action-state'
import { Banner, RegisterForm, type BannerLabels } from './form'

export function DigestSwitch({
  locale,
  subscribed,
  labels,
}: {
  locale: 'en' | 'tr'
  /** The server's answer: this person's own row, else the role default. */
  subscribed: boolean
  labels: { label: string; saved: string; banner: BannerLabels }
}) {
  return (
    <RegisterForm action={setDigestPreferenceAction} locale={locale} className="flex flex-col items-end gap-1 max-md:items-start">
      {(state) => <DigestSwitchBody state={state} subscribed={subscribed} labels={labels} />}
    </RegisterForm>
  )
}

function DigestSwitchBody({ state, subscribed, labels }: { state: RegisterState; subscribed: boolean; labels: { label: string; saved: string; banner: BannerLabels } }) {
  const id = useId()
  const { pending } = useFormStatus()
  const input = useRef<HTMLInputElement>(null)
  /* ONLY A PRESS IS A CHANGE. React resets a form once its action has returned, and the stock
     Switch listens for that `reset` on the form it sits in and puts itself back to the value it
     mounted with — through `onCheckedChange`, the same callback a press uses. Read as a press, the
     reset posted the old value straight after the new one: "Saved.", and the switch undone on the
     next load. `pressed` is set by the click (a mouse, Space or Enter) that precedes the change. */
  const pressed = useRef(false)
  /* What the switch shows: the server's value until the reader presses it, then what they asked
     for. A refused or failed save puts it back to the last value the server holds. */
  const [want, setWant] = useState(subscribed)
  const [held, setHeld] = useState(subscribed)
  const [seen, setSeen] = useState(state)
  if (state !== seen) {
    setSeen(state)
    if (state.status === 'ok') setHeld(want)
    else if (state.status !== 'idle') setWant(held)
  }

  const failed = state.status === 'refused' || state.status === 'error' || state.status === 'invalid'
  return (
    <>
      {/* Uncontrolled: the press writes the new value into it and submits in the same event, so
          the post never carries the value from before the press. */}
      <input ref={input} type="hidden" name="subscribed" defaultValue={subscribed ? 'on' : 'off'} />
      <div className="flex items-center gap-3" data-digest-switch="">
        <Label htmlFor={id}>{labels.label}</Label>
        <Switch
          id={id}
          checked={want}
          disabled={pending}
          aria-busy={pending || undefined}
          data-digest-subscribed={want ? 'on' : 'off'}
          onClick={() => {
            pressed.current = true
          }}
          onCheckedChange={(next) => {
            if (!pressed.current) return
            pressed.current = false
            setWant(next)
            const field = input.current
            if (!field) return
            field.value = next ? 'on' : 'off'
            field.form?.requestSubmit()
          }}
        />
      </div>
      {state.status === 'ok' && !pending ? (
        <p role="status" className="m-0 text-caption text-muted-foreground" data-digest-saved="">
          {labels.saved}
        </p>
      ) : null}
      {failed ? (
        <div className="max-w-[28rem] text-left">
          <Banner state={state} labels={labels.banner} />
        </div>
      ) : null}
    </>
  )
}
