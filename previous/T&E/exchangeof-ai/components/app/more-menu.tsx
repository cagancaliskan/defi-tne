'use client'
/* <MoreMenu> — the "⋯" beside a list's view strip: the rare things a reader does with the list,
   out of the way of the one thing they came to do (W2, BUILD-SPEC §3.3; DESIGN-DIRECTION T2 "Row
   actions": rare actions go in a `⋯`).

   The pattern of 21st.dev #23696 / #23699 (a ghost `icon-sm` trigger holding MoreHorizontal, the
   menu aligned to its end), built from the STOCK `components/ui/dropdown-menu.tsx` and
   `button.tsx` — not installed: their registry payload ships a second, Base UI primitive set that
   would overwrite `components/ui/dropdown-menu.tsx` (rule 16). Nothing here restyles the stock
   pieces.

   An item is a link: a CSV is a plain `<a download>` (a document request, not a client
   navigation — the register's exports do the same); a page goes through `@/i18n/navigation`
   (rule 11). The trigger is one of the four icon-only controls DESIGN-DIRECTION §2.8 allows, so
   its `aria-label` names it; every item is words.

   ROUND 4 · D7 (11 Oct 2026): the Market's capacity line keeps its rare links here too —
   "Activity" and "Price chart" in one ⋯ (the chart stays two clicks away: ⋯, then the item).
   `name` tells two menus on one page apart (`data-more-menu="capacity"`), and an item's
   `marker` keeps the attribute the journeys read on it (`data-chart-link`, `data-activity-link`,
   `data-follow-link`). */
import { MoreHorizontal } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Link } from '@/i18n/navigation'

export type MoreMenuItem = {
  label: string
  href: string
  /** A file (the CSV exports): a native `<a download>`; `href` is already locale-prefixed. */
  download?: boolean
  testId?: string
  /** A `data-<marker>` attribute on the item's link, for the journeys (`chart-link`). */
  marker?: string
}

export function MoreMenu({ label, items, name }: { label: string; items: MoreMenuItem[]; name?: string }) {
  if (items.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} title={label} data-more-menu={name ?? ''}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        {items.map((item) => {
          const marker = item.marker ? { [`data-${item.marker}`]: '' } : {}
          return (
            <DropdownMenuItem key={item.href} asChild>
              {item.download ? (
                <a href={item.href} download data-testid={item.testId} {...marker}>
                  {item.label}
                </a>
              ) : (
                <Link href={item.href} data-testid={item.testId} {...marker}>
                  {item.label}
                </Link>
              )}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
