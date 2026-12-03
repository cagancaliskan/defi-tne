'use client'
/* EN · TR — the same page in the other language. Same visual grammar as the theme switch: a
   segmented group, Geist Sans, the current one the house selection fill.
   Uses the locale-aware `Link` and `usePathname` from @/i18n/navigation so the current
   pathname is re-prefixed, never string-replaced. */
import { Link, usePathname } from '@/i18n/navigation'
import { locales, type Locale } from '@/i18n/routing'

export function LocaleToggle({ current, label }: { current: Locale; label: string }) {
  const pathname = usePathname()
  return (
    <div role="group" aria-label={label} className="r flex overflow-hidden border border-border text-footnote leading-none">
      {locales.map((l) => (
        <Link
          key={l}
          href={pathname}
          locale={l}
          aria-current={l === current ? 'true' : undefined}
          className={`plain px-2.5 py-[7px] transition-colors ${l === current ? 'bg-accent-ui text-accent-ui-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
        >
          {/* The ISO language code, written as the code is written (rule 10) — not a CSS
              uppercase with tracking on a lower-case word. */}
          {l.toUpperCase()}
        </Link>
      ))}
    </div>
  )
}
