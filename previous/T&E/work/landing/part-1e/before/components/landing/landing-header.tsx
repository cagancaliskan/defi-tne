/* <LandingHeader> — the front door's header (the landing rebuild, Part 1, 14 Oct 2026; an overlay
   on the dark stage since part 1c, 16 Oct 2026). The budget harness (e2e/fixtures/measure.ts: the
   header is outside <main>, and holds no filled button) and the front-door journey
   (`header [data-signed-out-doors]` holds one link, Sign in) read it as they read every signed-out
   header. Not sticky, no blur, no theme toggle, no filled button.

     · AN OVERLAY. The hero's stage (components/landing/hero-scene.tsx) starts at the top of the page
       and its layer is `position: fixed` from the first frame, so a header in the flow would be
       covered or would push the stage down. This one is `absolute` over the stage, 56 px, 16 px
       gutters (24 from `md`), with no fill and no hairline under it, and it scrolls away with the
       page as openhome's does. Its ink is the stage's (`--landing-stage-1`), in both themes, because
       the stage is dark in both: the stock tokens its links and its ghost button read
       (`--foreground`, and `--muted` for their hover fill) are pointed at the stage on this element.
     · THE ENTRANCE. It fades in from 500 ms over 500 ms (opacity only, tw-animate-css's `animate-in
       fade-in`, held at 0 before it starts by `fill-mode-backwards`), after openhome's header
       stagger; every class is `motion-safe:`, so under reduced motion it is simply there.
     · LEFT: the lockup, going home — the brand's REVERSED Solid lockup (`lockup-solid-reversed.svg`,
       public/brand/, the brand package of 27 Aug 2026: the Solid mark and the wordmark
       "exchangeof.ai" for a dark ground), in both themes, since the ground under it is always the
       stage. 24 px tall (the file is 320 × 49, so 157 px wide). `alt=""`: the link's own name
       (`landing.header.home`) says where it goes. The link is 44 px tall, the landing's target size.
     · MIDDLE, from `md`: three plain text links in the house link idiom (<InlineLink>, no arrow:
       weight 500, a neutral hover fill, never a line) — How a transfer works (`#how`, an in-page
       anchor), Prices (routes.prices) and Questions (`#landing-questions`).
     · RIGHT: the ghost "Sign in", exactly as <SignedOutFrame> draws it for `doors="signIn"`. The
       hero owns the page's one filled button. */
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
      className="absolute inset-x-0 top-0 z-30 flex h-14 items-center justify-between gap-2 px-4 motion-safe:animate-in motion-safe:fade-in motion-safe:fill-mode-backwards motion-safe:delay-500 motion-safe:duration-500 md:px-6"
      style={ON_STAGE}
      data-landing-header=""
    >
      <Link href={routes.home} aria-label={l('header.home')} className="plain flex min-h-11 shrink-0 items-center text-foreground" data-wordmark>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small same-origin SVG; next/image would only proxy it */}
        <img src="/brand/lockup-solid-reversed.svg" alt="" width={157} height={24} className="h-6 w-auto" data-brand-mark="dark" />
      </Link>
      <nav className="hidden items-center gap-1 md:flex" data-landing-nav="">
        <InlineLink href="#how" native arrow={false} className={NAV} data-landing-nav-link="how">
          {l('how.title')}
        </InlineLink>
        <InlineLink href={routes.prices} arrow={false} className={NAV} data-landing-nav-link="prices">
          {l('header.nav.prices')}
        </InlineLink>
        <InlineLink href="#landing-questions" native arrow={false} className={NAV} data-landing-nav-link="questions">
          {l('questions.title')}
        </InlineLink>
      </nav>
      <div className="flex shrink-0 items-center gap-2" data-signed-out-doors>
        <Button asChild variant="ghost">
          <Link href={routes.auth.login}>{nav('items.login')}</Link>
        </Button>
      </div>
    </header>
  )
}
