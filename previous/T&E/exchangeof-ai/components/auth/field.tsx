/* <Field> — one labelled control. Composed from components/ui (shadcn, de-branded by P0);
   no new primitive is invented here. The label is static and above the control: floating
   labels animate and hide the question once answered, and this form asks legal questions.

   21st.dev search (CLAUDE.md rule 16): the catalogue's auth entries are sections (login
   cards), not primitives. `tom_ui/label-input` (id 10260) was pulled and rejected — a
   floating label, `rounded-lg`, focus rings in raw palette colours and a 200ms transform.
   Only its password-visibility mechanics survive, de-branded, in password-field.tsx.

   ON A PHONE (Round 4 · Part 1, D3: the sign-up fits one 390×760 screen; PART1-PLAN §2, §1.11).
   `max-md:` only, so the desktop is unchanged: the control is 40 px tall (`max-md:h-10`, a thumb's
   target), the fields sit 12 px apart, the label row is 16 px (`leading-4`). A form that must fit
   one screen passes `phoneHint="sr"`: the hint under the control is still read out (it is the
   control's description) but takes no height below `md`. Every field and its order are unchanged. */
import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** The hint under the control on a phone: drawn (`show`, the default) or read out only (`sr`). */
export type PhoneHint = 'show' | 'sr'

export function FieldFrame({
  id,
  label,
  hint,
  hintBeside = false,
  phoneHint = 'show',
  error,
  required,
  children,
}: {
  id: string
  label: string
  hint?: string
  /** Below `md`, the hint under the control is drawn or read out only (sign-up: email, organisation,
   *  registration). A `hintBeside` hint is always drawn. */
  phoneHint?: PhoneHint
  /** A short hint ("Optional.") sits on the label's line instead of under the control: the same
   *  words, the same `${id}-hint` the control is described by, one line less (the contact form
   *  on a phone, Round 3 gate, 10 Oct 2026). A long hint wraps under the label as it would. */
  hintBeside?: boolean
  error?: string
  required?: boolean
  children: ReactNode
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ')
  return (
    <div className="mb-4 max-md:mb-3" data-field={id} data-described={describedBy || undefined}>
      {/* The required marker is a SIBLING of the <label>, not a child of it. Inside the
          element it was invisible to a screen reader (aria-hidden) and still part of the
          label's text content — which is what a test runner reads when it looks a control up
          by its label. "Password" then never matched, because the label said "Password*",
          and every journey that signs in through the form waited for a control that does not
          exist. The question a person is asked and the mark that it is compulsory are two
          things; they are now two elements. */}
      <div className={hintBeside ? 'mb-1.5 flex flex-wrap items-center gap-x-2' : 'mb-1.5 flex items-center gap-2'}>
        <Label htmlFor={id} className="text-footnote leading-4 text-foreground">
          {label}
        </Label>
        {required ? (
          <span aria-hidden className="text-footnote leading-4 text-muted-foreground">
            *
          </span>
        ) : null}
        {hint && hintBeside ? (
          <span id={`${id}-hint`} className="text-caption text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </div>
      {children}
      {hint && !hintBeside ? (
        <p id={`${id}-hint`} className={cn('m-0 mt-1 text-caption text-muted-foreground', phoneHint === 'sr' && 'max-md:sr-only')}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="m-0 mt-1 text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function Field({
  id,
  name,
  label,
  hint,
  hintBeside,
  phoneHint,
  error,
  required,
  type = 'text',
  defaultValue,
  placeholder,
  autoComplete,
  inputMode,
  readOnly,
}: {
  id: string
  name: string
  label: string
  hint?: string
  hintBeside?: boolean
  phoneHint?: PhoneHint
  error?: string
  required?: boolean
  type?: 'text' | 'email' | 'url' | 'tel'
  defaultValue?: string
  placeholder?: string
  autoComplete?: string
  inputMode?: 'text' | 'email' | 'numeric'
  readOnly?: boolean
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ')
  return (
    <FieldFrame id={id} label={label} hint={hint} hintBeside={hintBeside} phoneHint={phoneHint} error={error} required={required}>
      <Input
        id={id}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="max-md:h-10"
      />
    </FieldFrame>
  )
}

export function SelectField({
  id,
  name,
  label,
  hint,
  error,
  required,
  defaultValue,
  options,
}: {
  id: string
  name: string
  label: string
  hint?: string
  error?: string
  required?: boolean
  defaultValue?: string
  options: readonly { value: string; label: string }[]
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ')
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} required={required}>
      {/* A native select: it is keyboard- and screen-reader-correct everywhere, it works
          without JavaScript, and a country list is exactly what it is for. */}
      <select
        id={id}
        name={name}
        required={required}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="r h-8 w-full border border-border bg-transparent px-2 text-footnote text-foreground outline-none transition-colors hover:border-border focus-visible:border-primary max-md:h-10"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldFrame>
  )
}
