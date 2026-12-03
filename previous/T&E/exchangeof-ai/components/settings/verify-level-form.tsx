/* <VerifyLevelForm> — step 1 of Settings › Company › Verify: "What will {org} do here?"
   (W4-L1, 26 Sep 2026; w4-settings-front.md §4.10; DESIGN-DIRECTION T4; DECISIONS-SPEC J23).

     What will Northwind Systems Inc do here?
     ( ) Buy capacity                    We check the registry record, the directors and who can sign.
     (•) Buy and sell capacity           We also check owners, a bank account and one video check.
     Incorporated         [ date ]
     Bank account in your company's own name   ( ) Yes  ( ) No
     Bank country                              [ — ]
     ────────────────────────────────────────────────── (the sheet's footer, outside the scroll)
                                                               [ Continue ]

   IT POSTS THE SAME ACTION AS BEFORE, `submitKybTierAction`, with the same fields — `tier` is still
   the code T1 / T2 / T3 (rule 10: the code is the record's own word, carried as `data-code`); only
   the reader meets it as words. What changed is the shape: the level is a radio row with its one
   sentence (the house copy of 21st #28339, as the sign-up chooser J23 draws it — the selected row
   is the solid selection fill, never a coloured edge), the incorporation day is the one date field
   (`DateField`, never a typed `YYYY-MM-DD`), and the bank questions appear only for the level that
   collects them (T2: the database will not grant T2 without a bank account in the company's own
   name AND jurisdiction, 0009 `apply_kyb_tier`, so both are asked there and nowhere else).

   NO LEVEL IS PRESELECTED when there is a choice: which checks a company submits to is its answer,
   not ours. An unanswered question posts nothing, which the action stores as "not stated".

   THE BUTTON IS IN THE SHEET'S FOOTER (`<SheetFooter>`, a portal into the strip outside the scroll
   area; it names its form with `form=`), so it stays in view on a phone. It is never disabled
   except while the request is in flight. On `ok`:
     · T2 re-reads the page, and the sheet moves on to its owners step (a multi-step sheet returns
       to Home after its LAST step only, w4-settings-front.md §5.2);
     · T1 and T3 are the whole flow: with `returnTo` (opened from a Home setup row) the reader goes
       back to Home with `?done=verification`, else the page re-reads and shows "Submitted".

   Hand-written from stock parts (`RadioGroup`, `Label`, `Separator`, `Card`, `Button`) and the house
   `DateField`, `SelectField`, `StateBanner`: no catalog form fits (w4-settings-front.md §10, "radio
   group choice rows" — #28339 pattern only; #29190, #28337, #10156, #28351 rejected). Client,
   because the level decides which questions follow it. */
'use client'

import { useActionState, useEffect, useId, useRef, useState } from 'react'

import { DateField } from '@/components/app/date-field'
import { SheetFooter } from '@/components/app/route-sheet'
import { FieldFrame, SelectField } from '@/components/auth/field'
import { StateBanner } from '@/components/auth/form-parts'
import { IDLE, fieldError, type ActionState } from '@/components/auth/action-state'
import type { RefusalLabels } from '@/components/auth/simple-forms'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { useRouter } from '@/i18n/navigation'
import { submitKybTierAction } from '@/lib/actions/onboarding/kyb'
import type { ApplyTier } from './verification'

type Option = { value: string; label: string }

export type VerifyLevelLabels = {
  question: string
  incorporatedAt: string
  bankOwnName: string
  bankJurisdiction: string
  yes: string
  no: string
  /** The blank first option of the bank's country: the em dash, "not answered". */
  unanswered: string
  submit: string
  submitting: string
  required: string
  submitted: string
  profileFirst: string
  fallback: string
  refusal: RefusalLabels
}

/** The sign-up chooser's row (J23): the radio, the answer, its one sentence; the row is the label. */
function LevelRow({ value, title, body, idBase }: { value: ApplyTier; title: string; body: string; idBase: string }) {
  const id = `${idBase}-${value}`
  return (
    <Label
      htmlFor={id}
      data-level-option={value}
      className="flex cursor-pointer items-start gap-3 px-4 py-3 font-normal transition-colors hover:bg-muted has-[[data-state=checked]]:bg-accent-ui has-[[data-state=checked]]:text-accent-ui-foreground"
    >
      <RadioGroupItem value={value} id={id} className="mt-0.5" data-code={value} />
      <span className="flex flex-col gap-1">
        <span className="text-body font-medium">{title}</span>
        <span className="text-footnote opacity-80">{body}</span>
      </span>
    </Label>
  )
}

export function VerifyLevelForm({
  locale,
  options,
  today,
  countries,
  returnTo,
  labels,
}: {
  locale: 'en' | 'tr'
  /** The levels this company may apply for (`levelOptions`), each with its words. */
  options: readonly { value: ApplyTier; title: string; body: string }[]
  /** The latest incorporation day the field accepts, `YYYY-MM-DD` (the server's clock). */
  today: string
  countries: readonly Option[]
  /** Home with `?done=verification`, when the sheet was opened from Home's setup row. */
  returnTo?: string
  labels: VerifyLevelLabels
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(submitKybTierAction, IDLE)
  /* A settled answer ends one intent and mints the next key (components/auth/auth-form.tsx); a
     double press before the answer replays under one key (Invariant 23). */
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [last, setLast] = useState(state)
  const [tier, setTier] = useState<string>(options.length === 1 ? options[0].value : '')
  const [chosen, setChosen] = useState<string>('')
  if (state !== last) {
    setLast(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }

  const router = useRouter()
  const seen = useRef<ActionState | null>(null)
  useEffect(() => {
    if (state.status !== 'ok' || seen.current === state) return
    seen.current = state
    if (returnTo && chosen !== 'T2') router.replace(returnTo)
    router.refresh()
  }, [state, chosen, returnTo, router])

  const idBase = useId()
  const formId = `${idBase}-verify-level`
  const tierError = fieldError(state, 'tier')
  const asksAge = tier === 'T1' || tier === 'T2'
  const asksBank = tier === 'T2'

  return (
    <form
      id={formId}
      action={action}
      onSubmit={() => setChosen(tier)}
      noValidate
      className="flex flex-col gap-5"
      data-verify-form="level"
    >
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <StateBanner
        state={state}
        messages={{ kyb_submitted: labels.submitted, profile_incomplete: labels.profileFirst, fallback: labels.fallback }}
        refusalLabels={labels.refusal}
      />

      <fieldset className="m-0 border-0 p-0" aria-describedby={tierError ? `${idBase}-tier-error` : undefined}>
        <legend className="mb-2 text-body font-medium text-foreground">{labels.question}</legend>
        <Card className="gap-0 py-0" data-level-chooser="">
          <RadioGroup name="tier" value={tier} onValueChange={setTier} className="gap-0" aria-invalid={tierError ? true : undefined}>
            {options.map((o, i) => (
              <div key={o.value}>
                {i > 0 ? <Separator /> : null}
                <LevelRow value={o.value} title={o.title} body={o.body} idBase={idBase} />
              </div>
            ))}
          </RadioGroup>
        </Card>
        {tierError ? (
          <p id={`${idBase}-tier-error`} role="alert" className="m-0 mt-1 text-caption text-destructive">
            {labels.required}
          </p>
        ) : null}
      </fieldset>

      {asksAge ? (
        <FieldFrame id={`${idBase}-incorporated`} label={labels.incorporatedAt} error={fieldError(state, 'incorporationDate') ? labels.required : undefined}>
          <DateField
            id={`${idBase}-incorporated`}
            name="incorporationDate"
            max={today}
            locale={locale}
            invalid={fieldError(state, 'incorporationDate') !== undefined}
            describedBy={fieldError(state, 'incorporationDate') ? `${idBase}-incorporated-error` : undefined}
            className="max-w-[12rem]"
          />
        </FieldFrame>
      ) : null}

      {asksBank ? (
        <>
          <fieldset className="m-0 border-0 p-0" data-field="bank-own-name">
            <legend className="mb-1.5 text-footnote text-foreground">{labels.bankOwnName}</legend>
            <RadioGroup name="bankAccountInOwnName" className="flex flex-wrap gap-4">
              {(['yes', 'no'] as const).map((v) => (
                <Label key={v} htmlFor={`${idBase}-bank-${v}`} className="flex cursor-pointer items-center gap-2 font-normal">
                  <RadioGroupItem value={v} id={`${idBase}-bank-${v}`} />
                  <span className="text-footnote">{v === 'yes' ? labels.yes : labels.no}</span>
                </Label>
              ))}
            </RadioGroup>
          </fieldset>
          <SelectField
            id={`${idBase}-bank-country`}
            name="bankJurisdiction"
            label={labels.bankJurisdiction}
            options={[{ value: '', label: labels.unanswered }, ...countries]}
            defaultValue=""
            error={fieldError(state, 'bankJurisdiction') ? labels.required : undefined}
          />
        </>
      ) : null}

      <SheetFooter>
        <div className="flex w-full justify-end">
          <Button type="submit" form={formId} size="lg" disabled={pending} aria-busy={pending} data-verify-submit="level" className="max-sm:h-11 max-sm:w-full">
            {pending ? labels.submitting : labels.submit}
          </Button>
        </div>
      </SheetFooter>
    </form>
  )
}
