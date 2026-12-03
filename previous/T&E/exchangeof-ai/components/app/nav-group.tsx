'use client'
/* One rail group — a heading and its items, each with its route's icon.

   IT IS A CLIENT COMPONENT FOR ONE REASON, and it is worth stating so nobody "simplifies"
   it back: `components/ui/sidebar.tsx` is `'use client'`, so `sidebarMenuButtonVariants` is
   a client reference and a server component cannot call it ("Attempted to call
   sidebarMenuButtonVariants() from the server").

   THE LINK CARRIES THE BUTTON'S CLASSES RATHER THAN BEING WRAPPED IN IT. The obvious
   spelling — `<SidebarMenuButton asChild><Link/></SidebarMenuButton>` — throws Radix Slot's
   "expected a single React element child or `Slottable`" on every page in this product:
   `Link` is next-intl's client component, and Slot cannot resolve a client reference to an
   element during the server render, so Next quietly drops the whole page to client
   rendering. Measured on /register, /register/sources and /method, and gone once the
   wrapper went.

   `sidebarMenuButtonVariants` is the component's own, exported from
   `components/ui/sidebar.tsx` without changing a class, so the rail still looks like the
   rail that file draws — except in the two places the house rule overrides it, below.

   THE CURRENT ITEM IS A SOLID FILL (founder, 24 Sep 2026; CLAUDE.md rule 6: "the current tab,
   chip, card or nav item is a solid fill"). The catalog paints `data-active` with
   `bg-sidebar-accent`, the same 0.97 grey as its hover, so the page you are on and the item
   under the pointer looked alike. Worse, `data-active={i.current}` renders
   `data-active="false"` on every other item, and Tailwind v4's `data-active:` matches the
   attribute's PRESENCE — so every item wore the "current" grey and weight and none stood out.
   Now the attribute is written on the current item only, its fill is `--accent-ui` (the
   PageTabs / Chip / bottom-bar fill), and hover and press keep it. `cn` drops the catalog's
   `data-active:bg-*` / `text-*` so the two never race on stylesheet order.

   THE FOCUS RING IS `--foreground`. The catalog's `ring-sidebar-ring` is 2.48:1 on the rail,
   under the 3:1 a focus indicator needs (WCAG 1.4.11), and with no underline left the ring is
   a keyboard reader's only cue.

   THE LOCATION FILL (Round 4 · D2, 11 Oct 2026). `--accent-ui` is a light grey under the page's
   own ink now, one step above the hover fill: it says "you are here", where the dark slab said
   "chosen". The current item also carries `font-medium` (the catalog's own
   `data-active:font-medium`, written out here so the state never depends on that file), so
   weight, ink and `aria-current` carry the state as well as the fill (WCAG 1.4.11). */
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  sidebarMenuButtonVariants,
} from '@/components/ui/sidebar'
import { NavIcon } from './nav-icon'

export type NavGroupItem = { label: string; href: string; current: boolean }

/** The class string a sidebar menu button draws itself with, applied to a link instead. */
export function menuButtonClass(): string {
  return sidebarMenuButtonVariants({ variant: 'default', size: 'default' })
}

const FOCUS = 'focus-visible:ring-foreground'
const CURRENT =
  'data-active:font-medium data-active:bg-accent-ui data-active:text-accent-ui-foreground data-active:hover:bg-accent-ui data-active:hover:text-accent-ui-foreground data-active:active:bg-accent-ui data-active:active:text-accent-ui-foreground data-active:focus-visible:ring-inset data-active:focus-visible:ring-accent-ui-foreground'

/* `label` is optional (22 Sep 2026): an un-headed registry group (lib/nav/types.ts
   `labelKey?`) arrives without one, and draws no heading even where `showLabel` would have
   asked for it — an empty `SidebarGroupLabel` is a 32px gap that reads as a missing word. */
export function NavGroup({ label, items, showLabel }: { label?: string; items: NavGroupItem[]; showLabel: boolean }) {
  return (
    <SidebarGroup>
      {showLabel && label ? <SidebarGroupLabel>{label}</SidebarGroupLabel> : null}
      <SidebarMenu>
        {items.map((i) => (
          <SidebarMenuItem key={i.href}>
            <Link
              href={i.href}
              data-slot="sidebar-menu-button"
              data-sidebar="menu-button"
              data-size="default"
              data-active={i.current || undefined}
              aria-current={i.current ? 'page' : undefined}
              title={i.label}
              className={cn('plain', menuButtonClass(), FOCUS, CURRENT)}
            >
              <NavIcon href={i.href} />
              <span>{i.label}</span>
            </Link>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}

/** The wordmark row in the sidebar header, drawn as the same kind of button. */
export function NavBrand({ children }: { children: React.ReactNode }) {
  return (
    <Link
      href="/"
      data-slot="sidebar-menu-button"
      data-sidebar="menu-button"
      data-size="default"
      className={cn('plain', menuButtonClass(), FOCUS)}
    >
      {children}
    </Link>
  )
}
