import Link from 'next/link'
import { Mark } from './mark'
import { ThemeSwitch } from './theme-switch'

/* BUILD.md §9.1. Wordmark left, Method · Notes right, then the theme switch.
   /security and /legal live in the footer, which is where institutions put them.
   No menu, no "Book a demo". */
export function Nav() {
  return (
    <nav className="sticky top-0 z-20 border-b border-[var(--color-hair)] bg-[var(--color-bg)]">
      {/* Wraps to two rows below 400px. At 320px a single row makes the wordmark, both
          links and the switch overlap — the switch became literally unclickable, which a
          desktop-only check would never have surfaced. */}
      <div className="mx-auto flex max-w-[var(--measure)] flex-wrap items-center gap-x-6 gap-y-2 px-[var(--gutter)] py-[18px] max-[400px]:gap-x-3">
        <Link
          href="/"
          className="mr-auto flex items-center gap-[11px] border-b-0 text-[var(--color-accent)] max-[400px]:mr-0 max-[400px]:basis-full"
        >
          <Mark className="h-[21px] w-auto" />
          <span className="font-[family-name:var(--font-body)] text-[18px] font-medium leading-none tracking-[-0.005em]">
            exchangeof<span className="font-normal text-[var(--color-mut)]">.ai</span>
          </span>
        </Link>
        <Link href="/method" className="font-[family-name:var(--font-data)] text-[11.5px] uppercase tracking-[0.14em] border-b-0 text-[var(--color-mut)] hover:text-[var(--color-accent)]">
          Method
        </Link>
        <Link href="/notes" className="font-[family-name:var(--font-data)] text-[11.5px] uppercase tracking-[0.14em] border-b-0 text-[var(--color-mut)] hover:text-[var(--color-accent)]">
          Notes
        </Link>
        <ThemeSwitch />
      </div>
    </nav>
  )
}
