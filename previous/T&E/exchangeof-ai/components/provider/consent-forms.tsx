'use client'
/* The consent answer on the provider request sheet (`/provider?sheet=request&id=…`; Wave 5, W5-L4,
   26 Sep 2026; w5-staff-lists.md §5.10). It was the answer on `/provider/consents/[id]`, which
   now answers 308 into that sheet.

     [Refuse in writing…]  █ Consent █      two buttons the same size, 8px apart, right-aligned,
                                            in the sheet's FOOTER strip (S31/S31a, Round 4 · Part 1)

   Both submit P5-E's own `recordProviderResponseAction` (lib/actions/transfers/consent.ts)
   unchanged — this package never re-implements a consent transition. `actor_not_authority` (a
   provider seat that is not the named authority) and every other refusal render through the
   same `<ProviderForm>` banner, with P5-E's own rule text (components/provider/refusals.ts).

   THE ACTS ARE DOCKED (Round 4 · Part 1, S31/S31a, 11 Oct 2026). The fields stay in the sheet's body;
   the buttons are drawn into the footer strip through <SheetFooter> and name their form with
   `form=` (<FooterAct>, ./provider-form.tsx), so Consent is never below the three legal documents
   on a phone. Outside a sheet with a footer they draw in place, inside their form.

   REFUSING ASKS WHY FIRST. "Refuse in writing…" opens the reason in the body — a required text —
   and the footer turns to Cancel and the real submit — Consent steps out of the strip while a
   refusal is being written (<ConsentAnswerGroup>), so a filled Consent never sits beside the
   refusal's submit — so a refusal is never one press, and the sheet shows two buttons, not a
   text box beside them. What refusing does is said first, above the reason
   (`provider.requests.sheet.refuseConsequence`, W5 closing gate). A missing reason is the form's own error, never a
   disabled submit. Hand-composed from the stock Button and Textarea (21st.dev searched 26 Sep
   2026, "consent approval document review sheet approve refuse two buttons": #26522 and #8888
   are icon pairs with micro-interactions, #24840 an avatar dropdown — none takes a reason). */
import { createContext, useContext, useId, useState, type ReactNode } from 'react'

import { SheetFooter } from '@/components/app/route-sheet'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { recordProviderResponseAction } from '@/lib/actions/transfers/consent'
import { FooterAct, ProviderForm, type ProviderFormLabels } from './provider-form'

type L = ProviderFormLabels & { submitting: string }

/** Whether the refusal's reason is open, shared by the two answers drawn side by side. Outside a
 *  group each form keeps its own state, as before. */
const Refusing = createContext<{ refusing: boolean; setRefusing: (open: boolean) => void } | null>(null)

/** The two answers to one request: while the refusal's reason is open, Consent is not drawn, and
 *  the footer holds only Cancel and "Refuse in writing". */
export function ConsentAnswerGroup({ children }: { children: ReactNode }) {
  const [refusing, setRefusing] = useState(false)
  return (
    <Refusing.Provider value={{ refusing, setRefusing }}>
      <div className="flex flex-col" data-consent-actions="">
        {children}
      </div>
    </Refusing.Provider>
  )
}

export function SignConsentForm({ sliceId, labels }: { sliceId: string; labels: L & { sign: string } }) {
  const group = useContext(Refusing)
  if (group?.refusing) return null
  return (
    <ProviderForm action={recordProviderResponseAction} hidden={{ sliceId, outcome: 'consented' }} labels={labels}>
      {(_state, formId) => (
        <SheetFooter>
          <FooterAct formId={formId} label={labels.sign} pendingLabel={labels.submitting} />
        </SheetFooter>
      )}
    </ProviderForm>
  )
}

export function RefuseConsentForm({
  sliceId,
  labels,
}: {
  sliceId: string
  /** `trigger` "Refuse in writing…" opens the reason; `refuse` "Refuse in writing" commits it;
   *  `consequence` is the one sentence of what refusing does, drawn above the reason. */
  labels: L & { refuse: string; trigger: string; reason: string; cancel: string; consequence: string }
}) {
  const group = useContext(Refusing)
  const [own, setOwn] = useState(false)
  const open = group ? group.refusing : own
  const setOpen = group ? group.setRefusing : setOwn
  const reasonId = useId()
  return (
    <ProviderForm action={recordProviderResponseAction} hidden={{ sliceId, outcome: 'refused' }} labels={labels}>
      {(state, formId) =>
        !open && state.status !== 'invalid' ? (
          <SheetFooter>
            <Button type="button" variant="outline" data-consent-refuse="" onClick={() => setOpen(true)}>
              {labels.trigger}
            </Button>
          </SheetFooter>
        ) : (
          <>
            <div role="group" aria-labelledby={`${reasonId}-label`} className="flex w-full max-w-[28rem] flex-col gap-2">
              <p className="m-0 text-footnote text-muted-foreground" data-consent-refuse-consequence="">
                {labels.consequence}
              </p>
              <label id={`${reasonId}-label`} htmlFor={reasonId} className="text-footnote font-medium">
                {labels.reason}
              </label>
              <Textarea id={reasonId} name="reason" required rows={3} autoFocus aria-invalid={state.status === 'invalid' ? true : undefined} />
            </div>
            <SheetFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {labels.cancel}
              </Button>
              <FooterAct formId={formId} label={labels.refuse} pendingLabel={labels.submitting} variant="outline" />
            </SheetFooter>
          </>
        )
      }
    </ProviderForm>
  )
}
