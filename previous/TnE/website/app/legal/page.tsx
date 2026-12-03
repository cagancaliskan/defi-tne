import type { Metadata } from 'next'
import { Section, Masthead } from '@/components/section'

export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: 'Legal',
  description:
    'The perimeter, plainly: a pre-incorporation project operated from Istanbul by two people. Broker and never dealer. No venue, no index, no custody.',
  openGraph: { images: [{ url: '/og/legal.png', width: 1200, height: 630 }] },
  alternates: { canonical: '/legal' },
}

/* Not a disclaimer. A positioning asset, in the same voice as the rest of the site.

   The incorporation status is stated outright because saying it plainly costs nothing and
   cannot be caught out, and because a registry lookup takes about nine seconds. Almost
   every pre-incorporation company pretends otherwise, which is exactly why saying it is
   worth something. */
export default function LegalPage() {
  return (
    <>
      <Masthead items={['Legal', 'Pre-incorporation', 'Istanbul', 'Broker, never dealer']} />

      <Section n="01" label="What this is" rule={false}>
        <p className="lede max-w-[38ch] text-[clamp(18px,2.4vw,21px)] leading-[1.55]">
          Exchange of AI is a project operated from Istanbul by two people.
        </p>
        <p>
          No company has been incorporated yet. When one is, this page will name it and its
          registration. Until then there is no entity to look up, and we would rather write
          that here than let you discover it.
        </p>
      </Section>

      <Section n="02" label="The perimeter">
        <ul className="m-0 list-none border-t border-[var(--color-line)] p-0">
          {PERIMETER.map((p) => (
            <li key={p.h} className="border-b border-[var(--color-hair)] py-[18px]">
              <span className="mb-1.5 block font-[family-name:var(--font-data)] text-[12px] font-medium uppercase tracking-[0.1em] text-[var(--color-accent)]">
                {p.h}
              </span>
              <span className="block max-w-[62ch] text-[var(--color-mut)]">{p.d}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section n="03" label="Provider terms">
        <p>
          Provider terms are respected without exception. No provider credits and no API
          keys are bought, sold, brokered, held, moved or transferred by us — not as a
          matter of current practice, but as a property of the business model, and we do not
          expect that to change. Where capacity clears, the provider delivers to the buyer
          under the buyer&rsquo;s own agreement with that provider. We are not in the middle
          of that relationship and we do not want to be.
        </p>
      </Section>

      <Section n="04" label="Nothing here is an offer">
        {/* lint-copy-allow: "investment advice" appears only inside this required denial.
            BUILD.md §11 names this as a deliberate allowlist and warns that removing the
            word to satisfy the linter deletes a required disclaimer — the exact inversion
            the rule exists to prevent. */}
        <p>
          Nothing on this site is an offer, a solicitation, a price quotation, or investment
          advice. The figures published here are dated observations of prices that sellers
          publish themselves, produced by the method set out on the{' '}
          <a href="/method">method page</a>, and they are not a recommendation to do
          anything.
        </p>
        <p>
          We are not licensed or registered with any financial regulator, in any
          jurisdiction, and we do not hold ourselves out as being. If that changes, this
          page will say so and will name the regulator and the registration.
        </p>
      </Section>

      <Section n="05" label="Contact">
        <p className="font-[family-name:var(--font-data)] text-[13px] leading-[1.8]">
          Çağan Çalışkan · Mehmet Buğra Alageyik
          <br />
          Istanbul
          <br />
          <a href="mailto:hello@exchangeof.ai">hello@exchangeof.ai</a>
          <br />
          Security and data protection: <a href="/security">see /security</a>
        </p>
      </Section>
    </>
  )
}

/* Each of these is a denial that is true today and independently checkable today. When one
   of them stops being true it gets changed rather than quietly dropped — and that day is a
   good day. */
const PERIMETER = [
  {
    h: 'Broker, never dealer',
    /* lint-copy-allow: describes what is NOT done. The forbidden strings are the
       affirmative dealer claims ("our price is", "we'll quote you a price"); this is
       their denial, and doc 07 §7.3 r7's own permitted formulation. */
    d: 'The rule is: solicit, route, never make. Quotes are put to a panel and routed back; we do not quote as principal, take the other side, or hold inventory. Stated as the constraint we operate under rather than as a description of activity — no quote has been solicited yet, because there is nothing to solicit one for.',
  },
  {
    h: 'No trading venue',
    d: 'No trading venue is operated by us. There is no order book, no matching engine, and no membership. Where capacity clears it is a bilateral arrangement we introduced, not a trade on a venue we run. If that changes it will be visible long before it is announced here.',
  },
  {
    h: 'No index',
    d: 'No index is published by us today. What is published is a dated observation of posted rates, with its sample count, its capture time and its method attached — not an index, and not called one. It is worth saying plainly that we intend to build one: the third line of the business on the home page is named Index, and the point of a correction log and a five-year audit trail is that an index administrator has to be able to produce them. This denial is about what exists, not about what we are trying to do. The day it stops being true, this line changes.',
  },
  {
    h: 'No custody',
    d: 'No client funds are held. We are never in a payment chain, and there is no account of yours that we can move money out of.',
  },
  {
    h: 'No instrument',
    d: 'Nothing sold, issued or transferred here is a financial instrument. There is no leverage, no financing, and nothing that pays a return.',
  },
  {
    h: 'No write access',
    d: 'Every credential we hold is read-only and scoped to cost and usage. A credential carrying write capability is refused at connect time.',
  },
]
