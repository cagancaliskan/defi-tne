'use client'
/* <ViewSelect> — a page's "Group by", or any choice between views of one page, as a select whose
   VALUE IS AN HREF (W3, w3-register.md §4.6, §6.1; DESIGN-DIRECTION T2 "Header row": at most two
   `Select`s beside the page's one filled button; Vantage "Group by").

   The <InstrumentSelect> composition (components/app/instrument-select.tsx): the stock shadcn
   `Select` (components/ui/select.tsx — Radix underneath: typeahead, arrow keys, Home / End,
   Escape, a real listbox to a screen reader), unmodified. Choosing an option navigates, because
   the view is in the URL (`?by=team`), not state in this component: it survives reload, bookmark
   and Back, and a server page renders it. `router.push` with `scroll: false` — a new view is a new
   history entry, and the document does not jump to its top.

   The trigger shows the current option's word ("Team"); `label` ("Group by") is its accessible
   name, because the visible text is the value, not the question. No dot, no icon, no pending
   shimmer beside it: while the next view is fetched the trigger says it is busy (`aria-busy`),
   which is the house's pending cue (DESIGN-DIRECTION §2.9). 44px tall below md, a thumb's target.

   21st.dev, searched 26 Sep 2026 ("group by select dropdown table view switcher"): #25122,
   #25121, #26116, #11885, #278, #14303, #25123, #25130. Every result is a second select primitive
   (Base UI, React Aria) or ships a registry payload that overwrites components/ui/select.tsx
   (rule 16), so this composes the stock one — the same verdict as <InstrumentSelect> (#25123,
   24 Sep). `data-view-select` is what the journeys read. */
import { useTransition } from 'react'

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useRouter } from '@/i18n/navigation'

export type ViewOption = {
  /** The internal (locale-less) href this option opens, built with lib/routes.ts. */
  value: string
  /** The option's word. */
  label: string
}

export function ViewSelect({ options, value, label, name }: { options: ViewOption[]; value: string; label: string; name?: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const current = options.find((o) => o.value === value)
  return (
    <Select
      value={value}
      onValueChange={(href) => {
        if (href === value) return
        start(() => router.push(href, { scroll: false }))
      }}
    >
      <SelectTrigger aria-label={label} aria-busy={pending || undefined} data-view-select={name ?? ''} className="w-40 max-md:data-[size=default]:h-11">
        <SelectValue placeholder={label}>{current?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        <SelectGroup>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="max-md:min-h-11">
              {o.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
