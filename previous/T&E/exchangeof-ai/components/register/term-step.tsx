'use client'
/* <TermStep> — one term per screen (W3-L3, 26 Sep 2026; w3-register.md §4.5, W3-D4; plan F5;
   GOV.UK "one thing per page").

   The record's one button, "Finish the terms", opens the edit page on the first term still "Not
   entered yet"; each screen is one term, its inputs by kind (components/register/term-fields.ts),
   "Where the Order Form says it" under it, and a sticky footer: **Save and next** ("Save" on the
   last) and a ghost **Skip for now**, which moves on and leaves the term pending. Each save is
   `saveCommitmentTermAction` (lib/actions/register/commitments.ts): the one column, its clause,
   and its removal from `terms_pending`, against the version the screen read — a stale tab is
   refused `commitment_changed`, never written over a colleague's save.

   Inputs by kind (what `termValueFrom` reads):
     money   — the amount after the commitment's currency mark (stock InputGroup);
     date    — the house <DateField>;
     rate    — amount, unit (words: per PTU-month …) and currency, together or not at all;
     choice  — the stock Select, "Not entered yet" until a word is chosen (rollover's words
               include "not stated in the document");
     text    — a Textarea, or for a region or a data class a Select of their names;
     tri     — Yes · No (stock ToggleGroup); nothing chosen with "The Order Form doesn't say
               this" ticked is the answer "not stated" — ticking it clears the choice;
     flag    — Yes · No, one of the two;
     models  — Yes · No, and the model names when Yes.
   Nothing is pre-chosen on a term still pending (A3 W3-D1: a default nobody chose is not an
   answer), and Submit is never disabled (T4): an unanswered term is said at the top.

   <TermJump> is the "Go to a term" select: every term with its state in words, a choice opens it. */
import { useEffect, useId, useState, useTransition } from 'react'

import { DateField } from '@/components/app/date-field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Button } from '@/components/ui/button'
import { Link, useRouter } from '@/i18n/navigation'
import { saveCommitmentTermAction } from '@/lib/actions/register/commitments'
import type { Option } from './commitment-labels'
import { Banner, RegisterForm, Submit, type BannerLabels } from './form'
import { WhereItSays, type Clause, type CiteLabels } from './term-cite'
import type { TermPrefill } from './term-fields'

type StepKind = 'money' | 'date' | 'rate' | 'choice' | 'tri' | 'flag' | 'models' | 'text'

export type TermStepLabels = {
  yes: string
  no: string
  /** The rate's currency select, and its unit select. */
  currency: string
  unit: string
  /** The model names' field ("Locked models, comma separated"). */
  models: string
  /** A list term's placeholder: "Not entered yet". */
  notEntered: string
  where: CiteLabels & { heading: string }
  saveNext: string
  saveLast: string
  skip: string
  working: string
  /** On a verified commitment: "Saving a change opens verification again." */
  reopen?: string
  banner: BannerLabels
}

/* The page header's dock (components/app/page-header.tsx `DOCK`). */
const DOCKED = 'max-md:fixed max-md:inset-x-4 max-md:z-30 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.5rem)] max-md:[&>button]:h-11 max-md:[&>button]:w-full'

function GoTo({ href }: { href: string }) {
  const router = useRouter()
  useEffect(() => {
    router.push(href)
  }, [router, href])
  return null
}

function ListSelect({ name, options, defaultValue, placeholder, labelledBy, label, invalid, className }: { name: string; options: readonly Option[]; defaultValue: string; placeholder: string; labelledBy?: string; label?: string; invalid?: boolean; className?: string }) {
  return (
    <Select name={name} defaultValue={defaultValue || undefined}>
      <SelectTrigger className={className ?? 'w-full max-w-sm'} aria-labelledby={labelledBy} aria-label={label} aria-invalid={invalid || undefined}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function YesNo({ value, onChange, labelledBy, labels, invalid }: { value: string; onChange: (v: string) => void; labelledBy: string; labels: { yes: string; no: string }; invalid?: boolean }) {
  return (
    <>
      <input type="hidden" name="value" value={value} />
      <ToggleGroup type="single" variant="outline" value={value} onValueChange={onChange} aria-labelledby={labelledBy} aria-invalid={invalid || undefined} data-yes-no>
        <ToggleGroupItem value="yes" className="px-4">
          {labels.yes}
        </ToggleGroupItem>
        <ToggleGroupItem value="no" className="px-4">
          {labels.no}
        </ToggleGroupItem>
      </ToggleGroup>
    </>
  )
}

export function TermStep({
  commitmentId,
  version,
  field,
  kind,
  label,
  hint,
  currency,
  prefill,
  clause,
  citable,
  options,
  units,
  after,
  skip,
  last,
  locale,
  labels,
}: {
  commitmentId: string
  version: number
  field: string
  kind: StepKind
  label: string
  hint?: string
  /** The commitment's own currency: a money term is entered in it. */
  currency: 'USD' | 'TRY'
  prefill: TermPrefill
  clause: Clause
  citable: boolean
  /** The words of a list term (choice, region, data class). */
  options?: readonly Option[] | null
  /** A rate's units by their words. */
  units: readonly Option[]
  /** Where a saved step goes (an internal href: the next term, or the record). */
  after: string
  /** Where "Skip for now" goes. */
  skip: string
  /** The last step: the button says "Save". */
  last: boolean
  locale: 'en' | 'tr'
  labels: TermStepLabels
}) {
  const titleId = useId()
  const [choice, setChoice] = useState(prefill.value)
  const [silent, setSilent] = useState(clause.unknown)
  const mark = currency === 'USD' ? '$' : 'TRY'

  return (
    <RegisterForm
      action={saveCommitmentTermAction}
      locale={locale}
      hidden={{ commitmentId, field, version: String(version) }}
      className="flex max-w-[35rem] flex-col gap-6 max-md:pb-16"
    >
      {(state) => {
        const invalid = (name: string) => state.status === 'invalid' && Boolean(state.fields[name])
        const bad = invalid('value')
        return (
          <>
            {state.status === 'ok' ? <GoTo href={after} /> : null}
            <Banner state={state} labels={labels.banner} fieldNames={{ value: label, unit: labels.unit, currency: labels.currency, models: labels.models }} />

            <section className="flex flex-col gap-2" data-term-step={field} data-term-kind={kind}>
              <h2 id={titleId} className="m-0">
                {label}
              </h2>

              {kind === 'money' ? (
                <InputGroup className="max-w-xs">
                  <InputGroupAddon align="inline-start">
                    <InputGroupText>{mark}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput name="value" inputMode="decimal" defaultValue={prefill.value} aria-labelledby={titleId} aria-invalid={bad || undefined} />
                </InputGroup>
              ) : kind === 'date' ? (
                <DateField name="value" defaultValue={prefill.value} locale={locale} label={label} invalid={bad} className="max-w-xs" />
              ) : kind === 'rate' ? (
                <div className="flex flex-wrap items-start gap-2">
                  <InputGroup className="w-auto min-w-0 flex-1 basis-40">
                    <InputGroupAddon align="inline-start">
                      <InputGroupText>{prefill.currency === 'TRY' ? 'TRY' : '$'}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput name="value" inputMode="decimal" defaultValue={prefill.value} aria-labelledby={titleId} aria-invalid={bad || undefined} />
                  </InputGroup>
                  <ListSelect name="unit" options={units} defaultValue={prefill.unit} placeholder={labels.unit} label={labels.unit} invalid={invalid('unit')} className="w-48 max-sm:w-full" />
                  <ListSelect
                    name="currency"
                    options={[
                      { value: 'USD', label: 'USD' },
                      { value: 'TRY', label: 'TRY' },
                    ]}
                    defaultValue={prefill.currency}
                    placeholder={labels.currency}
                    label={labels.currency}
                    invalid={invalid('currency')}
                    className="w-24"
                  />
                </div>
              ) : kind === 'choice' || (kind === 'text' && options) ? (
                <ListSelect name="value" options={options ?? []} defaultValue={prefill.value} placeholder={labels.notEntered} labelledBy={titleId} invalid={bad} />
              ) : kind === 'text' ? (
                <Textarea name="value" defaultValue={prefill.value} rows={4} maxLength={2000} aria-labelledby={titleId} aria-invalid={bad || undefined} />
              ) : kind === 'tri' ? (
                <YesNo
                  value={silent ? '' : choice}
                  onChange={(v) => {
                    setChoice(v)
                    if (v) setSilent(false)
                  }}
                  labelledBy={titleId}
                  labels={labels}
                  invalid={bad}
                />
              ) : kind === 'flag' ? (
                <YesNo value={choice} onChange={setChoice} labelledBy={titleId} labels={labels} invalid={bad} />
              ) : (
                <div className="flex flex-col gap-3">
                  <YesNo value={choice} onChange={setChoice} labelledBy={titleId} labels={labels} invalid={bad} />
                  {choice === 'yes' ? (
                    <div className="flex max-w-sm flex-col gap-1.5">
                      <Label htmlFor={`${titleId}-models`}>{labels.models}</Label>
                      <Input id={`${titleId}-models`} name="models" defaultValue={prefill.models} aria-invalid={invalid('models') || undefined} />
                    </div>
                  ) : null}
                </div>
              )}

              {hint ? <p className="m-0 text-caption text-muted-foreground">{hint}</p> : null}
            </section>

            {citable ? (
              <WhereItSays
                field={field}
                initial={clause}
                silent={silent}
                onSilentChange={(v) => {
                  setSilent(v)
                  if (v && kind === 'tri') setChoice('')
                }}
                labels={labels.where}
              />
            ) : null}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-background py-3 md:sticky md:bottom-0">
              <div className={DOCKED}>
                <Submit label={last ? labels.saveLast : labels.saveNext} pendingLabel={labels.working} size="lg" />
              </div>
              <Button asChild variant="ghost" size="lg">
                <Link href={skip} data-term-skip>
                  {labels.skip}
                </Link>
              </Button>
              {labels.reopen ? <p className="m-0 text-footnote text-muted-foreground md:ml-auto">{labels.reopen}</p> : null}
            </div>
          </>
        )
      }}
    </RegisterForm>
  )
}

/** "Go to a term": every step with its state in words; choosing one opens it. The trigger always
 *  reads the question — the page's count line already says where the reader is. */
export function TermJump({ label, options }: { label: string; options: readonly Option[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <Select value="" onValueChange={(href) => start(() => router.push(href))}>
      <SelectTrigger aria-label={label} aria-busy={pending || undefined} data-term-jump className="w-56 max-sm:w-full max-md:data-[size=default]:h-11">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="max-md:min-h-11">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
