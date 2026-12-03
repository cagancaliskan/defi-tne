'use client'
/* <HistorySwitch> — "Show history" / "Show resolved": one switch that writes `?history=1` onto the
   page's own URL and takes it off again (Wave 6, W6-C0, 26 Sep 2026; w6-staff-merges.md §6.4, §6.5).

   Desk › Rates shows the rates in force and, with the switch on, every row with its "In force
   from"; Reports › Reconciliation shows the open breaks and, with it on, the resolved ones too.
   The state is in the URL, not in this component: it survives reload, bookmark and Back, and the
   server page renders the rows. Every other key of the query stays as it was (the view, an open
   sheet), and the document does not jump to its top (`scroll: false`, the <ViewSelect> rule).

   The stock shadcn `Switch` (components/ui/switch.tsx, Radix underneath: a real `role="switch"`,
   Space to toggle) and the stock `Label`, unmodified. While the next state is fetched the switch
   says it is busy (`aria-busy`), the house's pending cue.

   21st.dev, searched 26 Sep 2026 for A6 §11 ("price rates table effective date show history
   switch": pricing sections only) and again at C0 ("toggle switch with label that updates URL
   query parameter show history": #11654, #21948, #5210, #25176, #7331, #16659, #6888, #18294).
   Every result is a second switch primitive (Base UI, HeroUI, Reshaped) whose install would
   overwrite or shadow components/ui/switch.tsx (rule 16), an animated novelty (#5210 a lever,
   #21948 a gradient track), or a bordered card whose border lights when checked (#25176 — a
   coloured edge). So this composes the stock one: hand-written, about twenty lines. */
import { useId, useTransition } from 'react'

import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useRouter } from '@/i18n/navigation'

/** `href` with `history=1` set (`on`) or removed (`!on`); every other query key, and a fragment,
 *  kept as they were. Internal, locale-less hrefs, as lib/routes.ts builds them. */
export function historyHref(href: string, on: boolean): string {
  const hashAt = href.indexOf('#')
  const hash = hashAt === -1 ? '' : href.slice(hashAt)
  const base = hashAt === -1 ? href : href.slice(0, hashAt)
  const queryAt = base.indexOf('?')
  const path = queryAt === -1 ? base : base.slice(0, queryAt)
  const query = new URLSearchParams(queryAt === -1 ? '' : base.slice(queryAt + 1))
  if (on) query.set('history', '1')
  else query.delete('history')
  const qs = query.toString()
  return `${path}${qs ? `?${qs}` : ''}${hash}`
}

/** What a toggle does: push the page's href with the switch's new state, without scrolling. */
export function toggleHistory(push: (href: string, options: { scroll: false }) => void, href: string): (on: boolean) => void {
  return (on) => push(historyHref(href, on), { scroll: false })
}

export function HistorySwitch({ href, on, label }: { href: string; on: boolean; label: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const id = useId()
  const toggle = toggleHistory((to, options) => start(() => router.push(to, options)), href)
  return (
    <div className="flex items-center gap-2" data-history-switch="">
      <Switch id={id} checked={on} onCheckedChange={toggle} aria-busy={pending || undefined} />
      <Label htmlFor={id}>{label}</Label>
    </div>
  )
}
