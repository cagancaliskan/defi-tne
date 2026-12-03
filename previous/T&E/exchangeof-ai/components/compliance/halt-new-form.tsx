'use client'
/* The Halt… form — the one place a halt is called (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md
   §3.5, §5.6, W5-4, W5-5; BUILD-SPEC-W3-7 V12).

     What stops            ○ One seller's payouts          (the scopes THIS seat holds, in words,
                           ○ Every payout                   none preselected; with exactly one,
                           ○ …                              no radio: one sentence says what stops)
     Which organisation    [ Choose …                 ⌄ ]  (only for a scope that names one)
     Why                   [                            ]  (required; kept in the record)
     ─────────────────────────────────────────────────────  footer, outside the scroll
     Undoing a halt needs a second person to approve.        [██ Halt now ██]

   · "Halt now" is never disabled. Pressed with no scope, no target or no reason, it says so at the
     field, in destructive ink, and asks nothing. Pressed complete, it asks inline — "{scope}: halt
     now?" / "It stops the moment you confirm. Undoing it needs a second person to approve." — and
     the confirm's own "Halt now" is the real submit (`haltAction`, unchanged: it asserts the
     scope's verb itself).
   · The target is the same `scopeRef` the old free-text field took: an organisation's id for the
     two payout scopes, a provider or capacity-type code for the two "recorded only" scopes. "All
     organisations" posts nothing. The organisation pickers reach only case readers (W5-5): an
     officer is offered neither "One seller's payouts" nor "Only for one organisation".
   · On `ok` the sheet closes onto the halts list (`doneHref`), where the new halt is the first row
     and one status line says when it stopped.

   The footer strip is the sheet's (<RouteSheet footerSlot>, filled through <SheetFooter>): the
   button stays in view while the reader reads. Hand-composed from the stock `RadioGroup`, `Select`,
   `Textarea`, `Label` and `Button`, the house <ConfirmSubmit>, <ComplianceForm> and <SubmitButton>
   — the catalog's kill switches were searched and rejected (A5 §12: slide-to-confirm, an
   industrial switch, a type-a-phrase form that disables its submit). */
import { useId, useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SheetFooter } from '@/components/app/route-sheet'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { HaltScope } from '@/domain/enums'
import { useRouter } from '@/i18n/navigation'
import { haltAction } from '@/lib/actions/compliance/halts'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'

/** A choice in a picker: what is posted, and its words. */
export type HaltOption = { value: string; label: string }

/** Which picker a scope draws, and whether it must be answered. */
export type HaltTargetSpec = { label: string; options: HaltOption[]; required: boolean; allLabel?: string }

export type HaltNewLabels = RefusalLabels & {
  what: string
  why: string
  whyHint: string
  footer: string
  submit: string
  cancel: string
  submitting: string
  /** `{scope}: halt now?`, filled per scope. */
  confirmTitle: Readonly<Record<string, string>>
  confirm: string
  chooseScope: string
  chooseTarget: string
  giveReason: string
  choose: string
}

/** The sentinel for "All organisations" in the picker (never posted). */
const ALL = '__all__'

export function HaltNewForm({
  scopes,
  only,
  targets,
  labels,
  doneHref,
}: {
  /** The scopes this seat may call, in words, in the enum's order. */
  scopes: { scope: HaltScope; label: string }[]
  /** With exactly one scope: the sentence that says what stops. */
  only: string | null
  /** The picker each scope draws, when it names a target. */
  targets: Partial<Record<HaltScope, HaltTargetSpec>>
  labels: HaltNewLabels
  /** The halts list, with `done=halted`. */
  doneHref: string
}) {
  const single = scopes.length === 1 ? scopes[0].scope : null
  const [scope, setScope] = useState<HaltScope | null>(single)
  const [target, setTarget] = useState<string>('')
  const [reason, setReason] = useState('')
  const [asking, setAsking] = useState(false)
  const [errors, setErrors] = useState<{ scope?: boolean; target?: boolean; reason?: boolean }>({})
  const router = useRouter()
  const ids = { what: useId(), which: useId(), why: useId(), whyHint: useId() }
  const spec = scope ? targets[scope] : undefined
  const posted = target === ALL ? '' : target

  function press() {
    const next = {
      scope: scope === null,
      target: Boolean(spec?.required) && posted === '',
      reason: reason.trim().length < 3,
    }
    setErrors(next)
    if (next.scope || next.target || next.reason) return
    setAsking(true)
  }

  const err = 'm-0 text-footnote text-destructive'

  return (
    <ComplianceForm action={haltAction} labels={labels} onDone={() => router.replace(doneHref, { scroll: false })}>
      {() => (
        <div className="flex flex-col gap-5" data-halt-new>
          {single ? (
            <>
              <input type="hidden" name="scope" value={single} />
              <p className="m-0 max-w-[60ch] text-body" data-halt-only={single}>
                {only}
              </p>
            </>
          ) : (
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" aria-describedby={errors.scope ? `${ids.what}-e` : undefined}>
              <legend id={ids.what} className="mb-2 p-0 text-footnote font-medium">
                {labels.what}
              </legend>
              <RadioGroup
                name="scope"
                value={scope ?? ''}
                onValueChange={(v) => {
                  setScope(v as HaltScope)
                  setTarget('')
                  setAsking(false)
                  setErrors((e) => ({ ...e, scope: false, target: false }))
                }}
                aria-labelledby={ids.what}
                aria-invalid={errors.scope ? true : undefined}
              >
                {scopes.map((s) => (
                  <div key={s.scope} className="flex items-start gap-2">
                    <RadioGroupItem value={s.scope} id={`${ids.what}-${s.scope}`} className="mt-0.5" data-halt-scope={s.scope} />
                    <Label htmlFor={`${ids.what}-${s.scope}`} className="text-body font-normal">
                      {s.label}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              {errors.scope ? (
                <p id={`${ids.what}-e`} className={err} role="alert">
                  {labels.chooseScope}
                </p>
              ) : null}
            </fieldset>
          )}

          {spec ? (
            <div className="flex flex-col gap-1.5" data-halt-target={scope ?? ''}>
              <Label id={ids.which} className="text-footnote font-medium">
                {spec.label}
              </Label>
              <input type="hidden" name="scopeRef" value={posted} />
              <Select value={target} onValueChange={(v) => { setTarget(v); setErrors((e) => ({ ...e, target: false })) }}>
                <SelectTrigger className="w-full max-w-sm" aria-labelledby={ids.which} aria-invalid={errors.target ? true : undefined}>
                  <SelectValue placeholder={spec.allLabel ?? labels.choose} />
                </SelectTrigger>
                <SelectContent>
                  {spec.allLabel ? <SelectItem value={ALL}>{spec.allLabel}</SelectItem> : null}
                  {spec.options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.target ? (
                <p className={err} role="alert">
                  {labels.chooseTarget}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={ids.why} className="text-footnote font-medium">
              {labels.why}
            </Label>
            <Textarea
              id={ids.why}
              name="trigger"
              rows={3}
              value={reason}
              onChange={(e) => { setReason(e.target.value); if (errors.reason) setErrors((x) => ({ ...x, reason: false })) }}
              aria-describedby={ids.whyHint}
              aria-invalid={errors.reason ? true : undefined}
            />
            <p id={ids.whyHint} className="m-0 text-footnote text-muted-foreground">
              {labels.whyHint}
            </p>
            {errors.reason ? (
              <p className={err} role="alert">
                {labels.giveReason}
              </p>
            ) : null}
          </div>

          <ConfirmSubmit
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: scope ? (labels.confirmTitle[scope] ?? labels.submit) : labels.submit, consequence: labels.confirm, trigger: labels.submit, cancel: labels.cancel }}
          >
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
          </ConfirmSubmit>

          <SheetFooter>
            <p className="m-0 min-w-0 flex-1 text-footnote text-muted-foreground">{labels.footer}</p>
            <Button type="button" size="lg" onClick={press} data-halt-now>
              {labels.submit}
            </Button>
          </SheetFooter>
        </div>
      )}
    </ComplianceForm>
  )
}
