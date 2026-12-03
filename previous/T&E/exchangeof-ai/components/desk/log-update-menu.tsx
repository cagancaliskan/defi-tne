'use client'
/* <LogUpdateMenu> — "Log an update ▾" on the provider sheet (Wave 6, W6-L1, 26 Sep 2026;
   w6-staff-merges.md §6.3). One outline button in place of the five forms the provider page kept
   open at once: record a contact, mark as never listed, record a stage exit, change the offer
   ladder, propose a carve-out. Each item is a LINK to the same sheet with `log=<kind>`, and the
   sheet draws that one form under the menu — one at a time, in the URL, so Back closes it.

   The stock `dropdown-menu` and `button` (the pattern MoreMenu uses, components/app/more-menu.tsx),
   with a text trigger instead of ⋯: this menu names what it holds. 21st.dev searched 26 Sep 2026
   ("dropdown button menu that opens one inline form at a time"): #11881, #1573, #395 are the stock
   dropdown menu again (installing would overwrite components/ui/dropdown-menu.tsx), #3918 is a split
   button (two targets for one intent), #22313 animates a drill-down. So this composes the stock
   pieces. */
import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Link } from '@/i18n/navigation'

export function LogUpdateMenu({ label, items }: { label: string; items: { label: string; href: string; kind: string }[] }) {
  if (items.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" data-log-update="">
          {label}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {items.map((item) => (
          <DropdownMenuItem key={item.kind} asChild>
            <Link href={item.href} scroll={false} data-log={item.kind}>
              {item.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
