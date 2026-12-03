/* <SiteFooter> — the signed-out pages' foot: the legal line, "Method", and the page in the other
   language (W4-L3, 26 Sep 2026; w4-settings-front.md §6.1, §6.3; DESIGN-DIRECTION T6).

   HAND-WRITTEN ON PURPOSE. Searched 26 Sep 2026 (A4 §10, and again for this lane): #26908
   Minimal Two-Column Footer reads `new Date()` for its year (rule 4) and sets 11px uppercase
   tracked mono labels; #28165, #5952, #21474, #26006 and #1571 are multi-column marketing
   footers with social icons, a newsletter form or a locale dropdown with flags. What the page
   needs is two lines at 12px.

   A real <footer> outside <main> (a `contentinfo` landmark), above one neutral hairline. The
   legal line stays quieter than the page by SIZE, in the muted ink every stock surface already
   reads at AA — never by a fainter colour (tests/unit/lib/contrast.test.ts). Links are marked by
   weight, never by a line (<InlineLink>, rule 6); the language names are each language's own
   name, so a reader finds theirs whichever page they are on, and the current one is text, not a
   link to where the reader already is. `here` is the page's own internal path (query included),
   so the other language opens the same page.

   Round 3 · Stage 6 (lane B, 10 Oct 2026; plan Part 5a): "Contact" joins "Method" — the way to
   /contact (the waitlist, a question, a provider's enrolment) from every signed-out page.

   Round 4 · Part 3 · Stage A (lane L11, 12 Oct 2026; CONNECT LIST row 38): the four legal texts join the
   line — Privacy, Terms, Cookies, KVKK (routes.legal.*) — after "Method" and "Contact", before the language
   names. Their words come from the `legal` namespace, read here (the footer is a server component and
   AuthCard, its one caller, is untouched), so no caller passes four more labels. On a phone the line wraps to a
   second row; the sign-up flow's one-screen fit (e2e/budgets.ts P03) is the gate's to confirm.

   The landing's audit (17 Oct 2026, rank 12): the landing's header is an overlay that scrolls away, so past its first
   screen a returning customer had no Sign in, and on a phone the page never linked to the published prices. Two
   OPTIONAL labels lead the link row when a caller passes them — `signInLabel` (→ routes.auth.login) and `pricesLabel`
   (→ routes.prices), each followed by the row's "·". Only <LandingFrame> passes them; omitted, nothing is drawn and
   every other page's footer is the markup it was. */
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

/** Each language by its own name (an endonym is never translated). */
const LANGUAGES: readonly { locale: Locale; name: string }[] = [
  { locale: 'en', name: 'English' },
  { locale: 'tr', name: 'Türkçe' },
]

/** The four legal texts, in the order the footer lists them. */
const LEGAL_LINKS = ['privacy', 'terms', 'cookies', 'kvkk'] as const

export async function SiteFooter({
  locale,
  here,
  legalLine,
  methodLabel,
  contactLabel,
  signInLabel,
  pricesLabel,
}: {
  locale: Locale
  here: string
  legalLine: string
  methodLabel: string
  /** "Contact" → /contact; omitted, the footer draws no Contact link. */
  contactLabel?: string
  /** "Sign in" → the login page, first in the row; omitted (every page but the landing), not drawn. */
  signInLabel?: string
  /** "Price index" → Prices, after Sign in; omitted (every page but the landing), not drawn. */
  pricesLabel?: string
}) {
  const legal = await getTranslations('legal')
  return (
    <footer className="shrink-0 border-t px-4 py-4 text-caption text-muted-foreground md:px-6" data-site-footer="">
      <p className="m-0 max-w-[68ch]">{legalLine}</p>
      <p className="m-0 mt-1.5 flex flex-wrap items-baseline gap-x-2">
        {signInLabel ? (
          <span className="inline-flex items-baseline gap-x-2">
            <InlineLink href={routes.auth.login} arrow={false} data-footer-lead="login">
              {signInLabel}
            </InlineLink>
            <span aria-hidden="true">·</span>
          </span>
        ) : null}
        {pricesLabel ? (
          <span className="inline-flex items-baseline gap-x-2">
            <InlineLink href={routes.prices} arrow={false} data-footer-lead="prices">
              {pricesLabel}
            </InlineLink>
            <span aria-hidden="true">·</span>
          </span>
        ) : null}
        <InlineLink href={routes.method} arrow={false}>
          {methodLabel}
        </InlineLink>
        {contactLabel ? (
          <span className="inline-flex items-baseline gap-x-2">
            <span aria-hidden="true">·</span>
            <InlineLink href={routes.contact} arrow={false} data-footer-contact="">
              {contactLabel}
            </InlineLink>
          </span>
        ) : null}
        {LEGAL_LINKS.map((k) => (
          <span key={k} className="inline-flex items-baseline gap-x-2">
            <span aria-hidden="true">·</span>
            <InlineLink href={routes.legal[k]} arrow={false} data-footer-legal={k}>
              {legal(`footer.${k}`)}
            </InlineLink>
          </span>
        ))}
        {LANGUAGES.map((l) => (
          <span key={l.locale} className="inline-flex items-baseline gap-x-2">
            <span aria-hidden="true">·</span>
            {l.locale === locale ? (
              <span lang={l.locale} aria-current="true">
                {l.name}
              </span>
            ) : (
              <Link href={here} locale={l.locale} lang={l.locale} hrefLang={l.locale} className="rounded-sm font-medium text-foreground transition-colors hover:bg-muted" data-locale-link={l.locale}>
                {l.name}
              </Link>
            )}
          </span>
        ))}
      </p>
    </footer>
  )
}
