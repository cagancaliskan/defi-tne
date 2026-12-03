'use client'
/* <DateField> — one calendar date in a form (B1-C0, 26 Sep 2026; BUILD-SPEC-W3-7 V24; w3-register.md
   §6.1). The commitment form's Starts and Ends, the term flow's date terms and the Settings forms
   all take their date here, so there is one date control in the product.

   THE PROPS ARE THE CONTRACT; THE CONTROL BEHIND THEM IS A FALLBACK FOR NOW. The design is the
   stock shadcn Calendar in the stock Popover, formatted by lib/fmt, ISO in and ISO out through
   `calendarDateOf` / `isoDateOf` (lib/clock.ts — the only place a Date is built). That install
   (`shadcn add calendar`) brings `react-day-picker`, which is not in the lockfile, and a contract
   lane may not add a dependency; the catalog's pickers (21st.dev #2798 "Calendar Date Picker" and
   its siblings, searched 26 Sep 2026) need `react-aria-components` and overwrite
   `components/ui/{button,label,popover}.tsx`. So V24's stop rule applies: the native
   `<input type="date">` stands behind the same props, recorded in docs/ui-rules.md §5 by B1-R.
   When the Calendar lands, only this file changes — every caller keeps its props.

   What the fallback keeps: the value is `YYYY-MM-DD` or '' both ways (the form posts exactly
   what the action's schema reads, rule 4: no Date crosses the boundary); `min`/`max` are
   enforced by the browser; `aria-invalid` and `aria-describedby` tie an error at the field to
   it. What it does not keep: the browser draws the date in ITS locale's order, so the two
   locales need not show identical digits until the Calendar replaces it (a B1-R debt row). */
import { Input } from '@/components/ui/input'

export type DateFieldProps = {
  /** The posted field's name. */
  name: string
  id?: string
  /** Controlled value, `YYYY-MM-DD` or ''. */
  value?: string
  /** Uncontrolled first value, `YYYY-MM-DD` or ''. */
  defaultValue?: string
  /** The new value, `YYYY-MM-DD` or '' when cleared. */
  onChange?: (iso: string) => void
  /** Earliest and latest allowed days, `YYYY-MM-DD`. */
  min?: string
  max?: string
  required?: boolean
  disabled?: boolean
  /** Marks the field as refused (the error sits at the field and is named by `describedBy`). */
  invalid?: boolean
  describedBy?: string
  /** The accessible name when the field has no visible label: `register.form.date.pick`. */
  label?: string
  /** The page's locale — the Calendar's month and weekday words. Unused by the fallback. */
  locale: 'en' | 'tr'
  className?: string
}

/** A value the control can hold: a real `YYYY-MM-DD`, else ''. */
function isoOrEmpty(v: string | undefined): string | undefined {
  if (v === undefined) return undefined
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''
}

export function DateField({ name, id, value, defaultValue, onChange, min, max, required, disabled, invalid, describedBy, label, locale, className }: DateFieldProps) {
  return (
    <Input
      type="date"
      name={name}
      id={id}
      value={isoOrEmpty(value)}
      defaultValue={value === undefined ? isoOrEmpty(defaultValue) : undefined}
      onChange={onChange ? (e) => onChange(e.currentTarget.value) : undefined}
      min={min}
      max={max}
      required={required}
      disabled={disabled}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      aria-label={label}
      lang={locale}
      data-date-field=""
      className={className}
    />
  )
}
