'use client'
/* <AreaSelect> — the staff area switch (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.1, T0).

     [ Compliance        ⌄ ]      full rail width, 32 px, at the top of the rail, under the
       ┌───────────────────┐      organisation name
       │ Desk              │      the OTHER areas this seat may enter, each a link to that
       └───────────────────┘      area's `ShellArea.href` (already `entryOf` for the seat)

   Drawn only with two or more areas (<Shell> decides). No icon, no avatar, no ✓. It replaces the
   "Area" rail group that sat at the foot of the rail; the `<nav aria-label="Area">` landmark it
   lives in is the same one (e2e/journeys/auth.spec.ts asks a customer page for none).

   THE STOCK `DropdownMenu`, NOT THE STOCK `Select` (a named deviation from A5 §3.1, recorded in
   the lane report). Two things the Select would do here that the design forbids:
     · its item draws a ✓ on the selected option (`SelectPrimitive.ItemIndicator` inside the stock
       `SelectItem`), which A5 bans and components/ui/** may not be edited to remove;
     · a closed Radix Select changes its value by TYPEAHEAD — a letter typed on the focused
       trigger selects the matching option — and a select that navigates on change would move
       the reader to another area on one keystroke (WCAG 3.2.2, On Input).
   A menu of links has neither: the trigger shows where you are, the menu lists where else you
   may go, and going is a link followed on purpose. Catalog searched 26 Sep 2026 ("sidebar area
   switcher dropdown menu of links workspace switch no avatar"): #24857, #393 and #4674 are
   profile menus with avatars and status dots, #4511 is A5's rejected Workspaces, #8252 animates.
   Everything here is the stock `DropdownMenu` and `Button`, unmodified; the classes are call-site
   ones (width, alignment, the collapsed-rail rule). */
import { ChevronDownIcon } from 'lucide-react'

import type { ShellArea } from '@/components/app/shell'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Link } from '@/i18n/navigation'

export function AreaSelect({ areas, label }: { areas: readonly ShellArea[]; label: string }) {
  if (areas.length < 2) return null
  const here = areas.find((a) => a.current) ?? null
  const others = areas.filter((a) => a !== here)

  return (
    /* The landmark is the switch's name ("Area"); the trigger's own text is where you are. Hidden
       while the rail is collapsed to icons: ⌘K lists every area, and a 32 px word does not fit. */
    <nav aria-label={label} data-area-select className="px-2 pt-2 group-data-[collapsible=icon]:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className="w-full justify-between font-normal" data-area-current={here?.key ?? ''}>
            <span className="truncate">{here?.label ?? label}</span>
            <ChevronDownIcon aria-hidden className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {others.map((a) => (
            <DropdownMenuItem key={a.key} asChild>
              <Link href={a.href} className="plain" data-area-option={a.key}>
                {a.label}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  )
}
