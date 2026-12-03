/* <InlineLink> — a link inside a sentence, or a standalone text link (founder, 24 Sep 2026:
   "You are banned to use them in any place of design from now on" — no underline anywhere).

   Weight 500 and a trailing arrow are the non-colour cue (WCAG 1.4.1, not failure F73), both
   visible at rest; hover is a neutral fill (`hover:bg-muted`, "selection is a fill"); focus is
   the house outline in `--foreground` (app/globals.css). The arrow is `aria-hidden`: the name
   is the words. `box-decoration-clone` keeps the hover fill's radius on every line of a link
   that wraps.

   House code on purpose: every link on 21st.dev searched on 24 Sep 2026 (#19261, #26016,
   #15606, #1881) draws an underline (docs/ui-rules.md §5).

   `arrow={false}` (24 Sep 2026) is for a link that IS the cell — a commitment's name in a
   register table's first column, the name in a page's meta line. There the row or the line is
   the affordance and weight 500 is the cue; an arrow on every row is ink the founder asked us
   to take away ("we should not show every single info on a single screen"). A link inside a
   sentence keeps its arrow: there, the arrow is what tells it from the words around it.

   `native` renders a plain `<a>` — for an in-page `#anchor`, a signed URL or a download.
   Everything else goes through `@/i18n/navigation` (CLAUDE.md rule 11). `data-*` attributes
   are passed to the anchor itself (the signed report link's `data-report-url`, whose `href`
   e2e/journeys/register.spec.ts reads). tests/perimeter/no-underlines.test.ts keeps the line
   out. */
import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'

type DataAttributes = { [name: `data-${string}`]: string | boolean | undefined }

export function InlineLink({
  href,
  children,
  native = false,
  arrow = '→',
  className = '',
  ...data
}: {
  href: string
  children: ReactNode
  native?: boolean
  arrow?: '→' | '↗' | '↓' | false
  className?: string
} & DataAttributes) {
  const cls = `rounded-sm font-medium text-foreground box-decoration-clone transition-colors hover:bg-muted ${className}`.trim()
  const body =
    arrow === false ? (
      children
    ) : (
      <>
        {children}&nbsp;<span aria-hidden="true">{arrow}</span>
      </>
    )
  return native ? (
    <a href={href} className={cls} {...data}>
      {body}
    </a>
  ) : (
    <Link href={href} className={cls} {...data}>
      {body}
    </Link>
  )
}
