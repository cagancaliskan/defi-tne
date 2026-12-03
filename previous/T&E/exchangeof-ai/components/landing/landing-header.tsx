/* <LandingHeader> — the front door's header (the landing rebuild, Part 1, 14 Oct 2026; an overlay
   on the dark stage since part 1c, 16 Oct 2026; the Open lockup since part 1e, the same day). The budget
   harness (e2e/fixtures/measure.ts: the header is outside <main>, and holds no filled button) and the
   front-door journey (`header [data-signed-out-doors]` holds one link, Sign in) read it as they read
   every signed-out header. Not sticky, no blur, no theme toggle, no filled button.

     · AN OVERLAY. The hero's stage (components/landing/hero-scene.tsx) starts at the top of the page and
       is pinned (`sticky`) through the first scroll, so a header in the flow would push it down. This one
       is `absolute` over the stage, 56 px, 16 px gutters (24 from `md`), with no fill and no hairline under
       it, and it scrolls away with the page as openhome's does. Its ink is the stage's
       (`--landing-stage-1`), in both themes, because the hero is one dark surface in both: the stock tokens
       its links and its ghost button read (`--foreground`, and `--muted` for their hover fill) are pointed
       at the stage on this element.
     · THE ENTRANCE. It fades in from 300 ms over 500 ms (opacity only, tw-animate-css's `animate-in
       fade-in`, held at 0 before it starts by `fill-mode-backwards`), after openhome's header
       stagger; every class is `motion-safe:`, so under reduced motion it is simply there.
     · LEFT: the lockup, going home — the brand's OPEN lockup in WHITE (`lockup-open-white.svg`: the package's
       `lockup-open-reversed.svg` with its fill set to the stage ink, the founder's ask of 16 Oct — "the hero is mostly
       white and black so it will look better in white"; the blue original stays in the package for other surfaces;
       public/brand/, copied verbatim from the brand package of 27 Aug 2026: the Open mark's three bars and
       the wordmark "exchangeof.ai", #6FB3D6 for a dark ground), the founder's pick of 16 Oct 2026 ("way
       better. use that logo on navbar and make our logo a bit bigger"). In both themes, since the ground
       under it is always the stage. 32 px tall (was 24): the file is 320 × 49, so 209 px wide, over the
       README's 120 px minimum, and the header's 12 px above and below it keep the clear space (twice the
       bar's thickness, 5.9 px at this size). It is the page's only brand element; the Solid mark stays the
       favicon, on the browser's own surface, so the README's rule — Solid and Open never on one surface —
       holds. `alt=""`: the link's own name (`landing.header.home`) says where it goes. The link is 44 px
       tall, the landing's target size.
     · MIDDLE, from `md`, centred on the bar (a three-column grid, `1fr auto 1fr`, so the links sit at the
       true middle whatever the lockup and Sign in measure — the founder, 17 Oct): three plain text links in the house link idiom (<InlineLink>, no arrow:
       weight 500, a neutral hover fill, never a line) — How a transfer works (`#how`, an in-page
       anchor), Price index (routes.prices; "Prices" until the audit of 17 Oct 2026, rank 5) and Who it is for (`#who`, the readers' section, an in-page anchor too).
       The third link was Questions (`#landing-questions`) until 17 Oct 2026, part 5: the questions section is
       removed (the founder — below the readers only the closing), so the link goes to the readers it follows;
       no new message key (`landing.who.title`).
     · RIGHT: the ghost "Sign in", as <SignedOutFrame> draws it for `doors="signIn"`. The hero owns the page's
       one filled button. Since the audit of 17 Oct 2026 (rank 12) its box is pinned to the third column
       (`col-start-3`): below `md` the nav is not drawn, so the doors fell into the `auto` middle column and Sign in
       sat beside the lockup on every phone (x ≈ 173–217 at 390), reading as part of it. At 390 the columns resolve
       to 209 px (the lockup's min-content) and 133 px (342 − 209), so Sign in ends at the right gutter (374). And it is
       44 px tall (`h-11 px-3`, the landing's target size; the stock ghost is 32). */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'

const NAV = 'inline-flex min-h-11 items-center px-2 py-1 text-body'

/** The stage's ink on this element, and a hover fill one step above the stage's ground. */
const ON_STAGE = {
  color: 'var(--landing-stage-1)',
  '--foreground': 'var(--landing-stage-1)',
  '--muted': 'color-mix(in oklch, var(--landing-stage-1) 14%, var(--landing-stage-0))',
} as CSSProperties

export async function LandingHeader() {
  const l = await getTranslations('landing')
  const nav = await getTranslations('nav')
  return (
    <header
      className="absolute inset-x-0 top-0 z-30 grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 motion-safe:animate-in motion-safe:fade-in motion-safe:fill-mode-backwards motion-safe:delay-300 motion-safe:duration-500 md:px-6"
      style={ON_STAGE}
      data-landing-header=""
    >
      <Link href={routes.home} aria-label={l('header.home')} className="plain flex min-h-11 shrink-0 items-center justify-self-start text-foreground" data-wordmark>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small same-origin SVG; next/image would only proxy it */}
        <img src="/brand/lockup-open-white.svg" alt="" width={209} height={32} className="h-8 w-auto" data-brand-mark="dark" />
      </Link>
      <nav className="hidden items-center justify-self-center gap-1 md:flex" data-landing-nav="">
        <InlineLink href="#how" native arrow={false} className={NAV} data-landing-nav-link="how">
          {l('how.title')}
        </InlineLink>
        <InlineLink href={routes.prices} arrow={false} className={NAV} data-landing-nav-link="prices">
          {l('header.nav.prices')}
        </InlineLink>
        <InlineLink href="#who" native arrow={false} className={NAV} data-landing-nav-link="who">
          {l('who.title')}
        </InlineLink>
      </nav>
      <div className="col-start-3 flex shrink-0 items-center justify-self-end gap-2" data-signed-out-doors>
        <Button asChild variant="ghost" className="h-11 px-3">
          <Link href={routes.auth.login}>{nav('items.login')}</Link>
        </Button>
      </div>
    </header>
  )
}
