/* THE SELL PICKER — a GET form with one filled "Continue" (Round 4 · P18, 11 Oct 2026; before it
   the transfer walk Z8, 10 Oct 2026).

     Commitment
     [Azure OpenAI PTU reservation            ▾]
     [Continue]

   The picker was a Radix Select that navigated the moment a commitment was chosen: nothing on the
   screen said what to press (budgets P18: "filled 0, not exactly 1"), and with no script it did
   nothing at all. It is a plain GET form now — `?commitment=<id>` is the Sell screen's own URL —
   so it works before (or without) JavaScript, and its ONE filled button says what happens next.
   `next/form` keeps the client navigation (and its prefetch) when the script is there; the
   action carries the locale, as every href the house builds does.

   A NATIVE <select>: the only select a browser opens without a script (the stock Radix one is a
   button until it hydrates) — and on a phone it is the system's own picker. The pattern is
   21st.dev's originui "Select (Native)" (#262), searched 11 Oct 2026, written here in the house
   field grammar (polish §1.11: label 13/500 above, the control radius, h-8, h-10 on a phone)
   instead of installed into components/ui (rule 16: no second select primitive there).

   `chosen` — the commitment open on the Sell screen when "Change →" brought the seller here
   (`?pick=1&commitment=<id>`) — is the select's value, so the picker shows where the seller
   stands; without it the first line is "Choose a commitment" and the browser asks for a choice
   before it submits (`required`). The options arrive newest first (the page sorts).
   `data-commitment-picker` and the testids are what the journeys read. Server component. */
import { ChevronDownIcon } from 'lucide-react'
import Form from 'next/form'
import { getLocale } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { routes } from '@/lib/routes'

export async function PickCommitment({
  options,
  chosen,
  label,
  placeholder,
  submit,
}: {
  options: { id: string; label: string }[]
  chosen?: string
  label: string
  placeholder: string
  /** The one filled button — "Continue". */
  submit: string
}) {
  const locale = await getLocale()
  const id = 'sell-commitment'
  return (
    <Form action={`/${locale}${routes.market.transferNew}`} className="flex w-full max-w-[28rem] flex-col gap-4" data-commitment-picker="">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-footnote font-medium text-foreground">
          {label}
        </label>
        <div className="relative">
          <select
            id={id}
            name="commitment"
            required
            defaultValue={chosen ?? ''}
            data-testid="commitment-picker"
            className="peer h-8 w-full min-w-0 cursor-pointer appearance-none rounded-lg border border-input bg-transparent ps-2.5 pe-8 text-body text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 has-[option[value='']:checked]:text-muted-foreground max-md:h-10 dark:bg-input/30"
          >
            <option value="" disabled>
              {placeholder}
            </option>
            {options.map((o) => (
              <option key={o.id} value={o.id} data-testid={`commitment-${o.id}`}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon aria-hidden className="pointer-events-none absolute inset-y-0 end-2.5 my-auto size-4 text-muted-foreground" />
        </div>
      </div>
      <div>
        <Button type="submit" data-testid="commitment-continue" className="max-md:h-10">
          {submit}
        </Button>
      </div>
    </Form>
  )
}
