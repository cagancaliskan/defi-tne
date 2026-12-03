/* <BottomBar> — the rail, below 768px (docs/ui-rules.md §4 "Below 768px the rail becomes a
   bottom bar with the same items"; plan v4.1 §1.3, built in step 0 so every 390px stop
   measures the chrome that ships). 22 Sep 2026.

   HAND-WRITTEN, AND WHY (rule 16). `arunachalam/bottom-nav-bar` #8343 — the founder's pick in
   ui-rules §5 — was pulled and read, and fails four ways that no permitted edit reaches:
     · the active tab is `useState`, so the bar and the URL can disagree, and a reload
       forgets where you are (URL is the state);
     · its items are `<button>`s, so nothing is a link — no href, no middle-click, no
       prefetch, and a screen reader hears "button" for a place;
     · `focus-visible:ring-0` removes the focus indicator (WCAG 2.4.7);
     · only the ACTIVE item shows its label, so five of six targets are bare icons a
       reader has to guess (recognition over recall).
   Verdict recorded in plan §3.4. It is inspiration only; this is what it would be after
   the fixes, written once.

   What it renders: the area's rail items, each a `Link` through `@/i18n/navigation` with
   the rail's own icon (components/app/nav-icon.tsx) and a VISIBLE label, at least 44×44px
   (WCAG 2.5.5 — `min-h-11`, and the columns share the bar's full width). The current item
   carries `aria-current="page"` and is marked three ways, so colour is never the only
   carrier: a pill behind its icon (`bg-accent-ui`), a heavier weight, and foreground ink
   against the others' muted — never a line (founder, 24 Sep 2026). Focus keeps the house
   outline (app/globals.css `a:focus-visible`), pulled
   INSIDE the item because an outline offset outward would be clipped by the screen edge.

   It is `md:hidden` and fixed, so from 768px up it does not exist and the Sidebar is the
   rail. Below that the Sidebar's own mobile Sheet stays — the org switcher, the area
   switcher and the account menu live there and nowhere else. `data-shell-chrome` drops it
   from print (app/globals.css), like the header and the rail.

   <Shell> decides WHETHER it renders — a customer menu of five places or fewer, and since
   Round 4 (D1, 11 Oct 2026) only on a page one of them owns, so exactly one item is always
   current; elsewhere (settings, the account pages) the header's back link is the way back — and
   pads the content well so the last line is not under it. It also sets `--bottom-bar-h` on its
   column (3.5rem drawn, 0 not), which a docked page action reads to clear this bar. Server component: no state, no
   effect, nothing a person reads that is not a prop. Colour is theme variables only. */
import { Link } from '@/i18n/navigation'
import { NavIcon } from './nav-icon'

export type BottomBarItem = { label: string; href: string; current: boolean }

/* Static class names, so Tailwind sees every one of them. Five is the ceiling <Shell>
   enforces (`BOTTOM_BAR_MAX`, the customer menu's own cap); six stays as a guard. */
const COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6',
}

export function BottomBar({ label, items }: { label: string; items: BottomBarItem[] }) {
  return (
    <nav
      data-testid="bottom-bar"
      aria-label={label}
      data-shell-chrome
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className={`m-0 grid list-none p-0 ${COLS[items.length] ?? 'grid-cols-6'}`}>
        {items.map((i) => (
          <li key={i.href} className="min-w-0">
            <Link
              href={i.href}
              aria-current={i.current ? 'page' : undefined}
              title={i.label}
              className={`plain relative flex min-h-11 w-full min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:-outline-offset-2 [&_svg]:size-5 [&_svg]:shrink-0 ${
                i.current ? 'font-medium text-foreground' : 'text-muted-foreground'
              }`}
            >
              <span className={`flex h-6 w-10 items-center justify-center rounded-full transition-colors ${i.current ? 'bg-accent-ui text-accent-ui-foreground' : ''}`}>
                <NavIcon href={i.href} />
              </span>
              <span className="block max-w-full truncate text-caption">{i.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
