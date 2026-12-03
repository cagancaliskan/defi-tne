'use client'
/* Where the Order Form says it (W3-L3, 26 Sep 2026; w3-register.md §4.4–§4.5; 16 §4.4: "every term
   carries the clause it came from — unknown, not a guess").

   Two shapes, one set of posted fields — `clause.<field>.page`, `clause.<field>.quote` and
   `clause.<field>.unknown` — which lib/actions/register/commitment-core.ts `clauseRefsFromForm`
   reads for the seven-field save and the one-term save alike:

     · <TermCite> — beside a field of the basics (Amount, Ends): a ghost "Cite" that opens the
       stock Popover. After it is filled the trigger reads "Page 2" or "Doesn't say". The
       popover is portalled out of the <form>, so its inputs post nothing: the values live in
       hidden inputs rendered HERE, inside the form, and the popover edits them.
     · <WhereItSays> — under a term on its own screen: the same three fields inline, because
       there the citation is the screen's subject (A3 §4.5), not a detail beside a field.

   A missing citation on Amount or Ends is refused by the save (`clause_ref_required`, the
   refused field in the refusal's detail) and said here, at the field (DESIGN-DIRECTION X3).

   21st.dev (w3-register.md §6.4, searched 26 Sep 2026): every citation result is an AI-answer
   source card — favicons, numbered chips, hover reveal (#19314, #23585, #23791, #29355) — or
   draws a coloured edge (#17211's accent left border, #15585's blue boxes). Re-searched today
   ("yes no segmented toggle form field with source citation page and quote": #23585, #17211,
   #15585, #5249 and four switches), same verdict. Hand-written over the stock Popover, Input,
   Textarea, Checkbox and Label. */
import { useId, useState } from 'react'

import { fill } from '@/components/figure/labels'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'

export type Clause = { page: string; quote: string; unknown: boolean }

export type CiteLabels = {
  trigger: string
  page: string
  /** RAW `register.form.cite.pageShort` ("Page {page}"), filled here. */
  pageShort: string
  sentence: string
  silent: string
  silentShort: string
  done: string
  required: string
}

/** Only digits reach `clause.<field>.page`; the action reads anything else as no page. */
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 5)

/** The three posted fields of one clause. */
function ClauseInputs({ field, clause }: { field: string; clause: Clause }) {
  return (
    <>
      <input type="hidden" name={`clause.${field}.page`} value={clause.page} />
      <input type="hidden" name={`clause.${field}.quote`} value={clause.quote} />
      {clause.unknown ? <input type="hidden" name={`clause.${field}.unknown`} value="on" /> : null}
    </>
  )
}

export function TermCite({
  field,
  fieldLabel,
  initial,
  invalid = false,
  labels,
}: {
  /** The clause key, snake_case (`amount`, `ends_on`). */
  field: string
  /** The field's own label, for the trigger's accessible name ("Cite · Amount"). */
  fieldLabel: string
  initial: Clause
  /** The save refused this field `clause_ref_required`. */
  invalid?: boolean
  labels: CiteLabels
}) {
  const [clause, setClause] = useState<Clause>(initial)
  const [open, setOpen] = useState(false)
  const id = useId()
  const shown = clause.unknown && !clause.quote ? labels.silentShort : clause.page ? fill(labels.pageShort, { page: clause.page }) : labels.trigger
  return (
    <div className="flex flex-col items-start gap-1" data-cite={field}>
      <ClauseInputs field={field} clause={clause} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`${shown} · ${fieldLabel}`}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? `${id}-error` : undefined}
            data-cite-trigger={field}
          >
            {shown}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80" data-cite-panel={field}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-page`}>{labels.page}</Label>
            <Input
              id={`${id}-page`}
              inputMode="numeric"
              className="w-24"
              value={clause.page}
              onChange={(e) => {
                /* Read the value now: React calls the updater later, when the event's
                   `currentTarget` is already null. */
                const page = digits(e.currentTarget.value)
                setClause((c) => ({ ...c, page }))
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-quote`}>{labels.sentence}</Label>
            <Textarea
              id={`${id}-quote`}
              rows={3}
              maxLength={1000}
              value={clause.quote}
              onChange={(e) => {
                const quote = e.currentTarget.value
                setClause((c) => ({ ...c, quote }))
              }}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id={`${id}-silent`} checked={clause.unknown} onCheckedChange={(v) => setClause((c) => ({ ...c, unknown: v === true }))} />
            <Label htmlFor={`${id}-silent`}>{labels.silent}</Label>
          </div>
          <div>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              {labels.done}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {invalid ? (
        <p id={`${id}-error`} role="alert" className="m-0 text-caption text-destructive">
          {labels.required}
        </p>
      ) : null}
    </div>
  )
}

export function WhereItSays({
  field,
  initial,
  silent,
  onSilentChange,
  invalid = false,
  labels,
}: {
  field: string
  initial: Clause
  /** Controlled by the step: a yes/no term is cleared when the Order Form does not say. */
  silent: boolean
  onSilentChange: (silent: boolean) => void
  invalid?: boolean
  labels: CiteLabels & { heading: string }
}) {
  const [page, setPage] = useState(initial.page)
  const [quote, setQuote] = useState(initial.quote)
  const id = useId()
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" data-where-it-says={field}>
      <legend className="mb-3 p-0 text-body font-semibold">{labels.heading}</legend>
      <ClauseInputs field={field} clause={{ page, quote, unknown: silent }} />
      <div className="grid gap-3 sm:grid-cols-[6rem_1fr]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-page`}>{labels.page}</Label>
          <Input id={`${id}-page`} inputMode="numeric" value={page} onChange={(e) => setPage(digits(e.currentTarget.value))} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${id}-quote`}>{labels.sentence}</Label>
          <Input id={`${id}-quote`} maxLength={1000} value={quote} onChange={(e) => setQuote(e.currentTarget.value)} aria-invalid={invalid || undefined} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id={`${id}-silent`} checked={silent} onCheckedChange={(v) => onSilentChange(v === true)} />
        <Label htmlFor={`${id}-silent`}>{labels.silent}</Label>
      </div>
    </fieldset>
  )
}
