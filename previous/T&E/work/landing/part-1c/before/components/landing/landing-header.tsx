/* <LandingHeader> — the front door's header (the landing rebuild, Part 1, 14 Oct 2026). The markup
   contract is <SignedOutFrame>'s header (components/auth/auth-card.tsx) attribute for attribute — a
   56 px bar, one neutral hairline under it, the page's ground, 16 px gutters (24 from `md`) — so the
   budget harness (e2e/fixtures/measure.ts: the header is outside <main>, and holds no filled button)
   and the front-door journey (`header [data-signed-out-doors]` holds one link, Sign in) read it as
   they read every signed-out header. Not sticky, no blur, no theme toggle, no filled button.

     · LEFT: the lockup, going home. The brand's own `lockup-solid.svg` (public/brand/, copied
       verbatim from the brand package of 27 Aug 2026: the Solid mark + the wordmark "exchangeof.ai"
       in the brand's letterforms, and under `dark:` its reversed twin). The brand README names it
       the primary lockup and the site-header file; its mark height is already the wordmark's
       x-height × 1.4 and its gap half the mark's width, so nothing is sized here beyond the height:
       24 px tall (the file is 320 × 49, so 157 px wide). Only the Solid mark appears on the page —
       the favicon is Solid too — which keeps the README's hard rule (Solid and Open never on one
       surface). The images are `alt=""`: the link's own name (`landing.header.home`) says where it
       goes. The link is 44 px tall, the landing's target size.
     · MIDDLE, from `md`: three plain text links in the house link idiom (<InlineLink>, no arrow:
       weight 500, a neutral hover fill, never a line) — How a transfer works (`#how`, an in-page
       anchor), Prices (routes.prices) and Questions (`#landing-questions`, the section's heading:
       components/landing/questions.tsx carries no `id="questions"` of its own, and this lane does
       not own that file).
     · RIGHT: the ghost "Sign in", exactly as <SignedOutFrame> draws it for `doors="signIn"`. The
       hero owns the page's one filled button. */
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'

const NAV = 'inline-flex min-h-11 items-center px-2 py-1 text-body'

export async function LandingHeader() {
  const l = await getTranslations('landing')
  const nav = await getTranslations('nav')
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-4 md:px-6">
      <Link href={routes.home} aria-label={l('header.home')} className="plain flex min-h-11 shrink-0 items-center text-foreground" data-wordmark>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small same-origin SVG; next/image would only proxy it */}
        <img src="/brand/lockup-solid.svg" alt="" width={157} height={24} className="h-6 w-auto dark:hidden" data-brand-mark="light" />
        {/* eslint-disable-next-line @next/next/no-img-element -- as above, the reversed lockup for a dark ground */}
        <img src="/brand/lockup-solid-reversed.svg" alt="" width={157} height={24} className="hidden h-6 w-auto dark:inline" data-brand-mark="dark" />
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
