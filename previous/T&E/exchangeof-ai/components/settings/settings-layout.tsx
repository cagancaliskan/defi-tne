/* <SettingsLayout> — the one Settings page's two columns (W4-L1, 26 Sep 2026; w4-settings-front.md
   §1.2, §4.1, §4.3; DESIGN-DIRECTION T5; BUILD-SPEC-W3-7 V20).

     Settings                                                        (h1, the frame's PageHeader)
     ▓Company▓▓▓▓▓▓▓   Company                                       (h2, the section's name)
      People            Company details                     [Edit]
      Connections       ─────────────────────────────────────────────
      Payments          …
      Agreements
      Security

   THE SECTION LIST is a plain `<nav><ul>` of links, 32 px items at 200 px wide, a 32 px gap, then
   the content column — the whole thing inside the frame's one ≤ 960 px column. The current section
   is a SOLID FILL (`bg-accent-ui text-accent-ui-foreground`, `aria-current="page"`); hover is the
   neutral `bg-muted`. No icon, no count, no ✓, no dot, no rail, no border and no line under or
   beside the current item (founder, 23–24 Sep 2026). Only the sections the seat reads are listed
   (`sectionsFor`, lib/settings/sections.ts), so a link here never leads to a refusal.

   BELOW 768 PX the same list becomes a 2 × 3 grid of 44 px links above the section (V20): one
   list, drawn once, re-flowed by CSS — never a second menu, never a page per section and never a
   second back link beside the header's "← Home". It needs no script. The longest label that must
   fit a half-width cell is Turkish "Sözleşmeler" (11 characters).

   Built from 21st #28366 "Settings Sidebar Layout" as a LAYOUT ONLY (13 rem list beside content),
   not as code: its payload nests a second `SidebarProvider`, wraps everything in a `Card`, puts an
   icon beside each entry and overwrites components/ui/{button,card,sheet,sidebar}.tsx
   (w4-settings-front.md §10, re-searched 26 Sep 2026). Hand-written, recorded for
   docs/ui-rules.md §5 by B1-R. Server component. */
import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

export type SettingsNavItem = {
  /** The section key (`company` …), `data-settings-section` on the link. */
  key: string
  /** The section's name, in the reader's language. */
  label: string
  /** `settingsHref(section)` — the canonical URL of the section. */
  href: string
  current: boolean
}

export type SettingsNav = {
  /** The list's accessible name, `settings.sectionsLabel`. */
  label: string
  items: readonly SettingsNavItem[]
}

export function SettingsLayout({
  nav,
  heading,
  children,
}: {
  nav: SettingsNav
  /** The section's name, the h2 over the content column. */
  heading: ReactNode
  children: ReactNode
}) {
  return (
    <div data-settings-layout="" className="md:grid md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
      <nav aria-label={nav.label} className="mb-6 md:mb-0">
        <ul className="m-0 grid list-none grid-cols-2 gap-1 p-0 md:flex md:flex-col md:gap-0.5">
          {nav.items.map((item) => (
            <li key={item.key} className="m-0 min-w-0">
              <Link
                href={item.href}
                aria-current={item.current ? 'page' : undefined}
                data-settings-section={item.key}
                className={cn(
                  'flex h-11 min-w-0 items-center rounded-md px-3 text-body transition-colors md:h-8',
                  item.current ? 'bg-accent-ui font-medium text-accent-ui-foreground' : 'text-foreground hover:bg-muted',
                )}
              >
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section aria-labelledby="settings-section-title" className="min-w-0">
        <h2 id="settings-section-title" className="mb-4">
          {heading}
        </h2>
        {children}
      </section>
    </div>
  )
}
