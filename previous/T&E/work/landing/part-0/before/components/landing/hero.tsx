/* The landing's hero (Round 3 · Stage 10, lane A; landing plan §3 row 1, §4 "Hero", §5).

   ITS ONE JOB is to say what this is. The catalog's `felipemenezes098/hero-05` #19075
   (components/ui/hero-05.tsx, written verbatim — docs/ui-rules.md §5) draws it as the author shipped
   it: the tagline bottom-left (cols 1–4), the headline, one line and the one call to action at the
   right (cols 7–12). Nothing is centred.

     · `variant="compact"`, `landscapeImage=""` (so it loads no image at all — zero third-party
       requests, CLAUDE.md rule 8) and `animation="none"` (no entrance: it would hurt LCP and hide
       the page without JavaScript, plan §4 "Motion").
     · The secondary CTA is never enabled: its default variant is `link`, which underlines.
     · The ONE filled button of the page — "Request access" → `routes.auth.signup`. It goes through
       the catalog's own `<Cta>`, whose link is the locale `Link` (the recorded edit, ui-rules §5), and
       carries the contract's `data-landing-cta` plus the Button's `data-slot`/`data-variant` that
       the budget harness counts filled buttons by. It is 44 px tall (plan §4, "targets ≥ 44 px"):
       the catalog's largest size, `lg`, is the stock Button's `h-9`, so the CTA object passes
       `className: 'h-11 rounded-lg'` and nothing else — the recorded C3 edit (ui-rules §5), amended
       in Round 4 (D4): the catalog's pill gives way to the control radius every other CTA carries
       (`rounded-lg` is the stock Button's own; `cn` merges it over the catalog's `rounded-full`).
     · The headline is `landing.lede` (the page passes it); the line under it is `landing.never` (we are never a party).
     · THE FIRST SCREEN is the hero (T6, e2e/budgets.ts P01: ≤ 5 controls). On a wide screen the
       wrapper fills at least the screen under the 56 px header less 40 px (Round 4, D4): the upper
       row is air that takes only what the hero leaves (`minmax(0,1fr)`), and the catalog hero sits
       in the lower, `auto` row (`lg:row-start-2` on our own wrapper div — the catalog file takes no
       className), so the WHOLE hero, its one filled button included, ends inside the first screen.
       Two equal rows (the plan's `grid-rows-2`) were tried first and measured wrong (Round 4 Wave 1
       checker, 1440×810): the hero is 399 px in EN and 439 px in TR, more than half of the 714 px
       minimum, so the air row grew to the hero's own height and the button fell to 808 / 888 px —
       at and below the fold. On a phone the hero
       keeps its own height: the first screen there holds four controls.
     · D2 (founder, 10 Oct 2026): the catalog's `font-serif` resolves to the house sans. The wrapper
       sets `--font-serif: var(--font-body)` — a theme variable on our element; the catalog file is
       untouched. `.catalog` on the wrapper lets the component keep its own type (ADR-0007).

   Server component; the catalog hero is a client component and takes plain strings. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { Hero05 } from '@/components/ui/hero-05'
import { routes } from '@/lib/routes'

const SERIF_IS_SANS = { '--font-serif': 'var(--font-body)' } as CSSProperties

/** `title` is `landing.lede`, resolved by the page: the page's one intro (tests/perimeter/quiet-pass.test.ts
 *  ALLOW `app/[locale]/page.tsx` · `landing.lede`, reason '/'). */
export async function Hero({ title }: { title: string }) {
  const l = await getTranslations('landing')
  return (
    <section data-landing-section="hero" className="catalog lg:grid lg:min-h-[calc(100svh-6rem)] lg:grid-rows-[minmax(0,1fr)_auto]" style={SERIF_IS_SANS}>
      <div className="lg:row-start-2">
        <Hero05
          variant="compact"
          animation="none"
          landscapeImage=""
          tagline={l('tagline')}
          title={title}
          description={l('never')}
          primaryCTA={{
            ctaEnabled: true,
            text: l('requestAccess'),
            link: routes.auth.signup,
            variant: 'default',
            size: 'lg',
            className: 'h-11 rounded-lg',
            data: { 'data-landing-cta': 'request-access', 'data-slot': 'button', 'data-variant': 'default' },
          }}
        />
      </div>
    </section>
  )
}
