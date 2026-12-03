/* The two link styles the Register uses for a next action: a primary outlined action and a
   quiet inline link (`<InlineLink>`, components/app/inline-link.tsx). Tokens only; every href
   through `@/i18n/navigation` (CLAUDE.md r11). */
import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'

export function ActionLink({ href, children, tone = 'accent' }: { href: string; children: ReactNode; tone?: 'accent' | 'mut' }) {
  return (
    <Link
      href={href}
      /* A shadcn button's shape and sentence case, 19 Sep 2026. It was mono uppercase at
         0.1em tracking, which the founder's type rule allows only on <kbd> (B6). */
      className={`plain inline-flex h-8 items-center rounded-md border px-3 text-footnote font-medium transition-colors ${
        tone === 'accent'
          ? 'bg-primary text-primary-foreground hover:bg-primary/90'
          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
      }`}
    >
      {children}
    </Link>
  )
}

/* The quiet inline link is the house one (24 Sep 2026: no underline anywhere — weight 500 and
   a trailing arrow). Re-exported so the Register's importers do not change. */
export { InlineLink } from '@/components/app/inline-link'

/** A key → value grid for terms and small facts. */
export function Facts({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[minmax(160px,220px)_1fr]">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="text-footnote text-muted-foreground">{r.label}</dt>
          <dd className="m-0 mb-2 text-footnote">{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}
