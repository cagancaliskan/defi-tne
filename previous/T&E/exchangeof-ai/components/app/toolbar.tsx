/* <Toolbar> — the bar above a table.

   Every list surface in the product rendered its rows with no way to search, filter,
   narrow a range or choose columns; the founder's own listing board is fifteen columns
   wide with nothing above it. The toolbar is the row where those controls live, and it
   sits inside the panel so it shares the panel's edge rather than floating over it. */
import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'

export function Toolbar({
  children,
  /** Pushed to the right: counts, a stamp, a density or column control. */
  aside,
  /** A view switcher inside a short region (the workspace blotter, 23 Sep 2026): `sm` chips
   *  on tighter padding, so a 190px blotter still shows two rows under its Open | History. */
  compact = false,
  className = '',
}: {
  children?: ReactNode
  aside?: ReactNode
  compact?: boolean
  className?: string
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-2 border-b border-border px-3.5 ${compact ? 'min-h-[calc(28px+12px)] py-1.5' : 'min-h-[calc(36px+10px)] py-2.5'} ${className}`.trim()}
    >
      {children}
      {aside ? <div className="ml-auto flex shrink-0 items-center gap-2">{aside}</div> : null}
    </div>
  )
}

/* A filter chip. `pressed` is the selected state; it is a button, not a link, because it
   narrows what is already on screen rather than navigating.

   THE CHOSEN CHIP — pressed here, `current` on ChipLink below — is a solid fill, never a
   border or a wash (founder: selection is a fill, never a line). Since Round 4 · D2 (11 Oct
   2026) it is `bg-primary text-primary-foreground`: a filter chip holds a chosen VALUE (a
   range, a department, a view of the rows), and a value keeps the solid fill, while the light
   `--accent-ui` fill means a LOCATION (the rail, a page tab). `aria-pressed` / `aria-current`
   carry the state to assistive technology, so the colour is never its only carrier; a state is
   still a Badge.

   SENTENCE CASE, GEIST SANS (Wave 1 quiet pass, 24 Sep 2026): a chip is a word, 13px (12px at
   `sm`), never mono, uppercase or tracked. Heights, the neutral border and the selected fill
   are unchanged. */
export function Chip({
  pressed,
  children,
  ...rest
}: { pressed?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      {...rest}
      className="r h-9 cursor-pointer border border-border bg-transparent px-2 text-footnote text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary aria-pressed:hover:text-primary-foreground"
    >
      {children}
    </button>
  )
}

/* The same chip as a link. A filter that changes the URL is navigation, and must be a link:
   it has to survive a reload, a bookmark and a middle click. `scroll={false}` (22 Sep 2026,
   plan v4.1 §0.2 fact 8) keeps a filter switch from jumping the document to top — Next 16
   does that on a search-param navigation when the segment top is off-screen. */
export function ChipLink({
  href,
  current,
  scroll,
  size = 'default',
  label,
  children,
}: {
  href: string
  current?: boolean
  scroll?: boolean
  /** `sm` (28px — still above WCAG 2.2's 24px target) for a narrow workspace panel whose
   *  header must stay one line; the default is today's 36px chip. */
  size?: 'default' | 'sm'
  /** The long form of an abbreviated chip ("12w" → "12 weeks"), APPENDED for assistive tech:
   *  the accessible name must contain the visible text (WCAG 2.5.3), so it is never replaced —
   *  the name reads "12w (12 weeks)". */
  label?: string
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      scroll={scroll}
      aria-current={current ? 'true' : undefined}
      className={`plain r flex ${size === 'sm' ? 'h-7' : 'h-9'} items-center border ${size === 'sm' ? 'px-1.5' : 'px-2'} ${size === 'sm' ? 'text-caption' : 'text-footnote'} transition-colors ${
        current
          ? 'border-transparent bg-primary text-primary-foreground'
          : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
      }`}
    >
      {children}
      {label ? <span className="sr-only"> ({label})</span> : null}
    </Link>
  )
}
