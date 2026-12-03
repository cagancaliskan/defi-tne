'use client'
/* The client half of <EarlyEstimate> (components/figure/early-estimate.tsx): the words
   "early estimate" as a real button that opens the stock shadcn Popover with one sentence.

   Weight 500 is the whole affordance: no underline, no dotted underline and no ⓘ icon (the
   founder's line ban, DESIGN-DIRECTION §6), a neutral `bg-muted` fill on hover, and the house
   2px focus outline from app/globals.css. Radix gives the button `aria-expanded` and
   `aria-controls`; Escape and a click outside close it. `data-early-estimate` is how a page
   test finds it. */
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export function EarlyEstimateTrigger({ label, note }: { label: string; note: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-early-estimate
          className="-mx-0.5 inline cursor-pointer rounded-sm border-0 bg-transparent px-0.5 font-[inherit] text-[length:inherit] font-medium text-inherit transition-colors hover:bg-muted"
        >
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <p className="m-0 text-footnote">{note}</p>
      </PopoverContent>
    </Popover>
  )
}
