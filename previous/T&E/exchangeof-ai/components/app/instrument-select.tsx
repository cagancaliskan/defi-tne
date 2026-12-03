'use client'
/* <InstrumentSelect> — which capacity the Market's capacity region shows (plan v4.1 §1.1
   "Instrument selector"; W2, BUILD-SPEC §3.3: the picker at EVERY width, replacing the row of
   instrument cards).

   shadcn's Select (components/ui/select.tsx, Radix underneath: typeahead, arrow keys, Home /
   End, Escape, a real listbox to a screen reader). The options are the board's OPEN instruments
   — a rule refused in writing is never offered — and `value` is the option's href: choosing one
   navigates, because the instrument is `?i=` in the URL, not state in this component.
   `router.push` with `scroll: false`: a new instrument is a new entry in history (Back returns
   to the last one), and the document must not jump to its top.

   Each option is two lines — its name ("OpenAI capacity commitment · US East") and, muted, how
   it trades ("Ask sellers for prices") — while the trigger shows the name alone: the item
   markup of 21st.dev #25123 "Select With Description Items", COPIED, not installed (its
   registry payload would overwrite components/ui/select.tsx, rule 16). Its description line is
   12px, the product's floor.

   Pending feedback (Nielsen 1): while the new instrument's page is fetched the trigger says it
   is busy (`aria-busy`) and a `.shimmer` dot sits beside it; `.shimmer`'s motion collapses under
   prefers-reduced-motion (app/globals.css). 44px tall below md (a thumb's target). The
   accessible name is `label` (the trigger's visible text is the current value, not its name). */
import { useTransition } from 'react'

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useRouter } from '@/i18n/navigation'

export type InstrumentOption = { value: string; label: string; description?: string }

export function InstrumentSelect({ options, value, label }: { options: InstrumentOption[]; value: string | undefined; label: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const current = options.find((o) => o.value === value)
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Select
        value={value}
        onValueChange={(href) => {
          if (href === value) return
          start(() => router.push(href, { scroll: false }))
        }}
      >
        <SelectTrigger aria-label={label} aria-busy={pending || undefined} data-instrument-select="" className="w-full min-w-0 md:w-[24rem] max-md:data-[size=default]:h-11">
          <SelectValue placeholder={label}>{current?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-[60dvh]">
          <SelectGroup>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value} className="max-md:min-h-11">
                <span className="flex flex-col gap-0.5">
                  <span className="text-body font-medium">{o.label}</span>
                  {o.description ? <span className="text-muted-foreground text-caption font-normal">{o.description}</span> : null}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {pending ? <span aria-hidden data-link-pending="" className="shimmer inline-block size-1.5 shrink-0 rounded-full" /> : null}
    </div>
  )
}
