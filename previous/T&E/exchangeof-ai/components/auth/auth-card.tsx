/* <AuthCard> — the frame every signed-out page shares, and <SignedOutFrame> — the page around it.

   Rewritten 26 Sep 2026 (W4-L3; w4-settings-front.md §6.3, DESIGN-DIRECTION T6, plan §7 T6). The
   split is gone: no aside, no `panel`, no dot bullets, no wordmark inside the card. What a
   stranger needs to know about this place lives on `/` ("never a party", `landing.never`) and in
   the legal line every page's footer carries; the card itself is only the thing the reader came
   to do.

     · THE HEADER is the signed-out header the Shell draws on `/series` and `/method` (AM-W2-1):
       the wordmark at 15/600 on the left, going home, and the other door on the right as a
       `ghost` button — "Request access" on the sign-in card, "Sign in" on the others. `/` passes
       `doors="signIn"` (10 Oct 2026, the landing): its hero owns the page's one filled button.
       Signed in (the waitlist) it has none.
       The markup mirrors components/app/shell.tsx's signed-out header, so the header does not
       move when a reader goes from `/` to `/login` and back.
     · THE CARD is the stock shadcn `Card`, 400 px wide (the sign-up form, `wide`: 720 px from
       `md`), starting at a fixed 12vh (a `flow`: 16 px on a phone, 40 px from `md`), with its
       stock neutral ring and no shadow; 24 px inside (its own `--card-spacing`). A `flow` on a
       phone is unboxed — no ring, no fill, no padding, the lede read out only (Round 4, D3). In it: the h1, at most
       one instruction line, the form (whose submit is the card's one filled button), and an
       optional note under it. Searched 26 Sep 2026: every catalog login (#26893, #26896, #19028,
       #20034, #7002, #21493) is this centred card with a logo tile, a shadow or underlined
       links, and each payload ships its own `button` and `input` — nothing is installed
       (DESIGN-DIRECTION §7).
     · THE FOOTER is <SiteFooter>: the legal line, "Method", English · Türkçe — outside <main>,
       under a neutral hairline, at every width.

   Round 3 · Stage 6 (lane B, 10 Oct 2026; plan Part 5a). The footer gains "Contact" (/contact), and
   the front door one muted line: "Not ready for an account? Join the waitlist"
   (/contact?about=waitlist). The line is <JoinWaitlistLine>, drawn by `/`'s own page in the
   landing's closing section (components/landing/closing.tsx, 10 Oct 2026).

   Round 3 · Stage 10 (lane A, 10 Oct 2026; STAGE10-SPEC's DOM contract). The front door is now the
   landing page, seven sections long, and the contract reads `main[data-landing]`. The frame's own
   <main> is the page's one landmark (a second <main> fails the axe landmark rules), so `/` passes
   `landing` and the frame puts the attribute on its <main>. The header is unchanged: `doors="signIn"`
   is the ghost door, and the hero owns the page's one filled button.

   The FORM IS STILL NOT OURS TO RESTYLE: `children` is the security round's form, rendered as it
   ships. `here` is the page's own internal path, for the footer's other-language link. */
import type { ReactNode } from 'react'
import { getLocale, getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { SiteFooter } from '@/components/app/site-footer'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { SupportViewEnded } from './support-view-ended'

/** The other door a signed-out page offers in its header. */
export type Door = 'signIn' | 'requestAccess'

/** The signed-out page: header, `<main>`, footer. `/` passes `doors="signIn"` and `landing`. */
export async function SignedOutFrame({
  locale,
  here,
  doors,
  template,
  landing = false,
  children,
}: {
  locale: Locale
  here: string
  /** One ghost door, both (Sign in ghost, Request access filled), or none (signed in). */
  doors: Door | 'both' | null
  /** The W7 template the page is measured against: T6 `card`, T4 `flow` for the sign-up form
   *  (BUILD-SPEC-W3-7 §7.1 P02–P07; e2e/budgets.ts P03), or T2 `table` for a stranger on Prices
   *  (`/series`, e2e/budgets.ts P09l, 9 Oct 2026: the public header/footer around the table). */
  template: 'card' | 'flow' | 'table'
  /** The landing page (`/` signed out): its <main> carries `data-landing`, the attribute the
   *  landing journey and the checker scope the page by (e2e/journeys/landing.spec.ts). */
  landing?: boolean
  children: ReactNode
}) {
  const nav = await getTranslations('nav')
  const auth = await getTranslations('auth')
  const common = await getTranslations('common')
  return (
    <div className="flex min-h-dvh flex-col bg-background" data-template={template}>
      <a
        href="#main"
        className="plain visually-hidden focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:px-3 focus:py-2"
      >
        {common('shell.skipToContent')}
      </a>
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-4 md:px-6">
        <Link href={routes.home} className="plain truncate text-callout font-semibold text-foreground" data-wordmark>
          Exchange of AI
        </Link>
        {doors ? (
          <div className="flex shrink-0 items-center gap-2" data-signed-out-doors>
            {doors === 'signIn' || doors === 'both' ? (
              <Button asChild variant="ghost">
                <Link href={routes.auth.login}>{nav('items.login')}</Link>
              </Button>
            ) : null}
            {doors === 'requestAccess' ? (
              <Button asChild variant="ghost">
                <Link href={routes.auth.signup}>{nav('items.requestAccess')}</Link>
              </Button>
            ) : null}
            {doors === 'both' ? (
              <Button asChild>
                <Link href={routes.auth.signup}>{nav('items.requestAccess')}</Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>
      <main id="main" className="flex flex-1 flex-col" data-landing={landing ? '' : undefined}>
        {children}
      </main>
      <SiteFooter
        locale={locale}
        here={here}
        legalLine={auth('shared.legalLine')}
        methodLabel={auth('shared.footerMethod')}
        contactLabel={auth('shared.footerContact')}
      />
    </div>
  )
}

/** The front door's one muted line for a visitor not ready for an account (plan Part 5a). */
export async function JoinWaitlistLine() {
  const l = await getTranslations('landing')
  return (
    <p className="m-0 text-footnote text-muted-foreground" data-join-waitlist="">
      {l('notReady')}{' '}
      <InlineLink href={routes.joinWaitlist()} className="text-footnote">
        {l('joinWaitlist')}
      </InlineLink>
    </p>
  )
}

export async function AuthCard({
  locale,
  here,
  title,
  lede,
  door,
  footerNote,
  template = 'card',
  wide = false,
  children,
}: {
  /** Every W4 caller passes it; read from the request only for the legacy caller below. */
  locale?: Locale
  /** The page's own internal path, query included (`routes.auth.*`). Home for the legacy caller. */
  here?: string
  /** @deprecated The split card's props. Still passed by app/[locale]/onboarding/layout.tsx, which
   *  is SR2-hot (LP2-03) and deleted in B1-R; ignored here — the footer draws the legal line from
   *  the messages itself. Remove both with that file. */
  panel?: unknown
  /** @deprecated See `panel`. */
  legalLine?: string
  title: string
  /** One instruction, at most (tests/perimeter/quiet-pass.test.ts allowlists which). */
  lede?: string
  /** The other door; none for a signed-in page (the waitlist). */
  door?: Door
  /** Under the form, inside the card, 13 px muted: "Signed in as …", "Already have an account?". */
  footerNote?: ReactNode
  /** The page's `data-template` (W7): `card` (T6), except the sign-up form and the contact form,
   *  each a `flow` (T4). A flow's frame has less air (its form is the tall one). */
  template?: 'card' | 'flow'
  /** From `md` the card is 720 px wide, for a form laid out in two columns (the sign-up form,
   *  components/auth/signup-form.tsx). The contact form keeps the 400 px card: one column. */
  wide?: boolean
  children: ReactNode
}) {
  return (
    <SignedOutFrame locale={locale ?? ((await getLocale()) as Locale)} here={here ?? routes.home} doors={door ?? null} template={template}>
      {/* The sign-up `flow` (P03) must fit 1440×810 whole, footer included (e2e/budgets.ts
          `fold: 'fits'`), and the contact `flow` (P09c) must keep its one button on the first
          screen: a flow's air is shorter — 16 px above the form on a phone (no card padding, below),
          40 px and 24 px from `md` — so the contact form's Send button is on a phone's first
          screen too (Round 3 gate, 10 Oct 2026). The sign-up card is also `wide` — 720 px, its
          form two columns (components/auth/signup-form.tsx); the contact card stays 400 px, so
          its one-column fields do not stretch across 670 px. Gate fixes, 10 Oct 2026. */}
      {/* ONE PHONE SCREEN (Round 4 · Part 1, D3; founder, 11 Oct 2026). Below `md` a flow is not a
          box: the card draws no ring and no fill, its own padding is 0, and the form sits on the
          page's 16 px gutter — 16 px under the header, 16 px over the footer — and the lede is
          read out but not drawn. That is what puts the sign-up, Request access included, on one
          390×760 screen (760 − header 56 − footer 87 = 617 px; PART1-PLAN §2). The contact form
          is the same flow. From `md` nothing changes: the ringed card, 40 px above it, 24 px in. */}
      <div className={cn('px-4', template === 'flow' ? 'pt-4 pb-4 md:pt-10 md:pb-10' : 'pt-[12vh] pb-16')}>
        <Card
          className={cn(
            'mx-auto w-full max-w-[400px]',
            template === 'flow'
              ? 'max-md:overflow-visible max-md:bg-transparent max-md:ring-0 [--card-spacing:0px] md:[--card-spacing:--spacing(6)]'
              : '[--card-spacing:--spacing(6)]',
            wide && 'md:max-w-[720px]',
          )}
          data-auth-card=""
        >
          <CardContent>
            <h1 className="m-0">{title}</h1>
            {lede ? <p className={cn('mt-1.5 mb-0 text-muted-foreground', template === 'flow' && 'max-md:sr-only')}>{lede}</p> : null}
            <div className="mt-4">
              {/* The sign-in card says an operator's support view ended (debt #31): the one card
                  they land on when an impersonation's hour has run out. */}
              {here?.startsWith(routes.auth.login) ? <SupportViewEnded /> : null}
              {children}
            </div>
            {footerNote ? <div className="mt-4 text-footnote text-muted-foreground">{footerNote}</div> : null}
          </CardContent>
        </Card>
      </div>
    </SignedOutFrame>
  )
}
