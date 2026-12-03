/* <GenerateMenu> — Reports' one header button: "Generate ▾", or "Download ▾" for a seat that may
   only export (W3-L5, 26 Sep 2026; w3-register.md §4.7; DESIGN-DIRECTION T2 "Header row": at
   most one filled button).

     Generate ▾                 ← `default` for a `register.report.generate` holder
       Monthly report           ┐
       Commitment scan          │ each opens the generate sheet (`?sheet=generate&kind=`);
       Accounting report        ┘ not drawn while the reconciliation gate blocks
       ───────────────
       Accounting schedule (CSV)  ┐ files: a native `<a download>`, never a client navigation
       All commitments (CSV)      ┘ (the register's exports have always been plain links)

   The page decides WHICH items a seat gets — the verbs, the account kind and the gate are server
   facts — and hands this menu two lists of words and hrefs. With nothing in either list the
   page draws no menu at all; a menu never opens empty.

   21st.dev (searched 26 Sep 2026, "split button dropdown menu generate report export csv", A3
   §6.4): #23636 (rejected 24 Sep), #389, #11568, #3918 Split Button, #24949, #1573, #15397, #7185.
   A split button puts two targets on one filled control, and the menus ship second primitive
   sets. Built from the STOCK `dropdown-menu` and `button`, unmodified — the <MoreMenu>
   composition with a word and a chevron for its trigger instead of the ⋯ glyph, because the one
   filled button on a page is never icon-only (DESIGN-DIRECTION §2.8). */
'use client'

import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Link } from '@/i18n/navigation'

export type GenerateItem = { label: string; href: string; kind: string }
export type DownloadItem = { label: string; href: string; kind: string }

export function GenerateMenu({
  label,
  filled,
  reports,
  downloads,
}: {
  /** "Generate" or "Download". */
  label: string
  /** `default` when the seat generates; `outline` when it only downloads. */
  filled: boolean
  /** The report kinds this seat may generate now — hrefs to the generate sheet. */
  reports: GenerateItem[]
  /** The files this seat may export — locale-prefixed hrefs to the CSV handlers. */
  downloads: DownloadItem[]
}) {
  if (reports.length === 0 && downloads.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={filled ? 'default' : 'outline'} data-generate-menu="">
          {label}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        {reports.map((item) => (
          <DropdownMenuItem key={item.kind} asChild>
            <Link href={item.href} scroll={false} data-generate-kind={item.kind}>
              {item.label}
            </Link>
          </DropdownMenuItem>
        ))}
        {reports.length > 0 && downloads.length > 0 ? <DropdownMenuSeparator /> : null}
        {downloads.map((item) => (
          <DropdownMenuItem key={item.kind} asChild>
            <a href={item.href} download data-download={item.kind}>
              {item.label}
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
