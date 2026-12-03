import type { Metadata } from 'next'
import { Section, Masthead } from '@/components/section'
import { MarketTable } from '@/components/market-table'
import capture from '@/data/h100-posted-2026-08.json'
import { Capture, summarise } from '@/data/schema'
import { money, stamp, date } from '@/lib/fmt'
import { Cite } from '@/components/cite'
import { EvidenceSheet } from '@/components/evidence-sheet'

export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: 'Method',
  description:
    'How a figure on this site is produced: the unit, the timestamp, the sample count and the source kind that every published number carries, and the capture protocol behind each dataset.',
  openGraph: { images: [{ url: '/og/method.png', width: 1200, height: 630 }] },
  alternates: { canonical: '/method' },
}

export default function MethodPage() {
  const c = Capture.parse(capture)
  const s = summarise(c)
  const day = c.capturedAt.slice(0, 10)
  const evidenceBase = `/evidence/${day}`

  return (
    <>
      <Masthead items={['Method', c.instrument.split(',')[0], `n = ${s.n} rated`, stamp(c.capturedAt)]} />

      <Section n="01" label="What every figure carries" rule={false} mode="module">
        <p className="lede max-w-[34ch] text-[clamp(18px,2.4vw,21px)] leading-[1.55]">
          A figure without a unit, a timestamp and a sample count is an opinion.
        </p>
        <p>
          Every measured figure on this site passes through one component, and that
          component will not build without four things: the unit it is measured in, the
          moment it was observed with its timezone, how many observations stand behind it,
          and what kind of source it came from. The third is the one almost nobody prints,
          and it costs nothing, which makes it the cheapest honest signal available to a
          company this size.
        </p>
        <p>
          Two consequences worth stating plainly. A figure with no observations behind it
          cannot display a number — it renders an em-dash, which is why the slot on the home
          page is empty rather than filled with something plausible. And there is no way to
          express an unverified figure in the type that produces these numbers, so an
          unverified figure cannot be published by accident.
        </p>
      </Section>

      <Section n="02" label="What each source kind means" mode="module">
        <dl className="border-t border-[var(--color-line)]">
          {SOURCE_KINDS.map((k) => (
            <div
              key={k.dt}
              className="grid grid-cols-[110px_1fr] items-baseline gap-5 border-b border-[var(--color-hair)] py-[18px] max-[600px]:grid-cols-[1fr] max-[600px]:gap-1.5"
            >
              <dt className="font-[family-name:var(--font-data)] text-[12px] font-medium uppercase leading-[1.5] tracking-[0.1em] text-[var(--color-accent)]">
                {k.dt}
              </dt>
              <dd className="m-0 max-w-[62ch] text-[var(--color-mut)]">{k.dd}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6">
          Colour follows source kind and nothing else. Amber marks a transacted figure —
          one where we saw the transaction. Everything else is blue. There are no amber
          figures on this site today, and the empty slot on the home page is what that looks
          like.
        </p>
      </Section>

      <Section n="03" label="A dated observation of posted rates" mode="module">
        <h3 id="h100-posted" className="doc-anchor">
          <Cite>H100 80GB SXM</Cite> — posted on-demand rates
        </h3>

        <p className="mt-4">
          <strong className="font-medium">What is measured.</strong> {c.instrument}. Every
          one of those qualifiers changes the number, and leaving any of them unstated makes
          it meaningless.
        </p>

        <p>
          <strong className="font-medium">Excluded.</strong> {c.excludes.join(' · ')}.
        </p>

        <p>
          <strong className="font-medium">The panel</strong> is declared in three strata and
          every member is named. Hyperscalers are node-priced, so the divisor is recorded as
          its own field and applied at the last moment rather than baked into the rate.
          Marketplace listings are counted, reported, and excluded from the range: a
          marketplace floor is not a rate, and that is precisely where a published price
          series gets attacked.
        </p>

        <p>
          <strong className="font-medium">
            Providers who publish no rate are counted in the panel and reported as such.
          </strong>{' '}
          That is not a gap in the data. It is the finding closest to what this project is
          about, and dropping those rows would flatter the result by hiding them.
        </p>

        <figure className="my-8">
          <MarketTable mode="full" />
          <figcaption className="mt-3 font-[family-name:var(--font-data)] text-[11.5px] leading-[1.5] text-[var(--color-mut)]">
            Range {money(s.low, 2)} – {money(s.high, 2)} per GPU-hour · n&nbsp;=&nbsp;{s.n}{' '}
            rated · {s.panelSize} in panel · {s.quoteOnly} publishing no rate · captured{' '}
            {stamp(c.capturedAt)}. Every row links the seller&rsquo;s page and the artefact
            filed at capture time.
          </figcaption>
        </figure>

        <EvidenceSheet />

        <p className="mt-[clamp(34px,5vw,60px)]">
          <strong className="font-medium">These are posted rates, administered by the
          sellers.</strong>{' '}
          That is the criticism to make of this dataset, and it is worth making before
          anyone else does. The Commodity Futures Trading Commission put it this way:
        </p>

        {/* Doc 12 rated this quote UNVERIFIED and blocked it from any public page, calling
            a misquote here "the single highest-consequence error available in this
            package". It has now been checked twice against the Federal Register full text,
            and BOTH checks changed it:

            1. The corpus's rendering dropped "in whole or in part", dropped "or listed",
               and dropped the article before "compute capacity providers".
            2. My first correction fixed those three and then introduced a fourth error of
               its own — it ended the quotation at "administer." The sentence does not end
               there. It continues past a comma into a clause about venue concentration,
               and cutting it turned a comma into a full stop inside quotation marks. The
               dropped half is also the more awkward half for this project, which makes
               dropping it exactly the kind of edit that has to be caught.

            The pin-cite was also wrong: the sentence is on 54263, not 54264. Verified
            against the page markers in the Federal Register full text. */}
        <blockquote className="my-6 border-l-2 border-[var(--color-accent)] pl-5">
          <p className="m-0 max-w-[62ch] italic">
            &ldquo;Certain published compute price series are constructed in whole or in
            part from posted or listed rates that the compute capacity providers themselves
            administer, with the remainder of transactions executed on venues that a small
            number of participants operate or dominate.&rdquo;
          </p>
          <footer className="mt-2 font-[family-name:var(--font-data)] text-[11.5px] not-italic text-[var(--color-mut)]">
            <a
              href="https://www.federalregister.gov/documents/2026/08/21/2026-17163/request-for-comment-on-the-listing-of-compute-derivatives-contracts"
              rel="noreferrer"
            >
              Request for Comment on the Listing of Compute Derivatives Contracts↗
            </a>
            , <Cite>91 FR 54259, at 54263</Cite> (<time dateTime="2026-08-21">21 Aug 2026</time>); <Cite>RIN 3038-AF77</Cite>. <Cite>Question 2(b)</Cite>, under Market Oversight and Susceptibility to Manipulation.
          </footer>
        </blockquote>

        <p>
          It applies to the table above. What a seller posts is what the seller wants
          quoted, and it is not what a company with a signed commitment actually pays. This
          is a dated observation of posted rates. It is not an index, it is not a
          {/* lint-copy-allow: the word appears only in this denial that the figure is one.
              doc 17 §3.4 r6 requires publishing what would falsify a figure, which means
              naming what it is not. */}{' '}
          benchmark, and it is not an assessment of transacted prices, because no such
          assessment exists yet.
        </p>

        <h4 id="standards" className="doc-anchor mt-9">
          Measured against the benchmark standards
        </h4>
        {/* Principle 7 is Data Sufficiency, and it is NOT the sample-count rule — that is
            Principle 9, Transparency of Benchmark Determinations. BUILD.md §1.4 attributes
            the sample count to Principle 7 and a hostile read caught it. The correction is
            worth more than the error cost: cited accurately, Principle 7 is the standard
            this dataset most clearly fails, and saying so is the same move the page already
            makes about posted rates. */}
        <p className="mt-3">
          IOSCO&rsquo;s Principles for Financial Benchmarks put data sufficiency at
          <Cite>Principle&nbsp;7</Cite>, and what it asks is that a benchmark be anchored by observable
          transactions entered into at arm&rsquo;s length between buyers and sellers.{' '}
          <strong className="font-medium">This dataset is not.</strong> It is built entirely
          from rates that sellers publish about themselves, with no transactions behind it
          at all. That is not a gap we intend to argue around — it is the reason this is
          called a dated observation of posted rates rather than an index, and the reason
          the transacted figure on the home page is empty.
        </p>
        <p>
          Publishing the sample count beside every figure, which this site does, answers a
          different principle — <Cite>Principle&nbsp;9</Cite>, on the transparency of each determination.
          It is worth doing and almost nobody does it, but it does not make a series of
          posted rates sufficient under <Cite>Principle&nbsp;7</Cite>, and we would rather say that here
          than let a benchmarks specialist say it for us.
        </p>

        <h4 id="falsified" className="doc-anchor mt-9">
          What would make this wrong
        </h4>
        <p className="mt-3">{c.falsifiedBy}</p>

        <h4 id="protocol" className="doc-anchor mt-9">
          Capture protocol
        </h4>
        <p className="mt-3">
          One pass, all providers, same day. For each: the seller&rsquo;s own pricing page,
          the rate exactly as printed, the SKU as named, whether the price is per GPU or per
          node, the divisor where one applies, the region if stated, and the moment of
          capture in UTC. Where the seller publishes a machine-readable price list, that
          response is filed as the evidence instead of a screenshot, because it is the
          stronger artefact. Where a seller publishes nothing for this instrument, the row
          is kept and marked.
        </p>
        <p>
          Recapture runs monthly, same protocol, same day of month, as a new immutable file.
          A published figure is never edited; a new observation date is a new file. Three
          captures make a series with a stated method, which is the point.
        </p>
      </Section>

      <Section n="04" label="The measured figure" mode="module">
        <h3 id="measured" className="doc-anchor">
          Value recovered against expiring commitments
        </h3>
        <p className="mt-4">
          This is the amber slot on the home page and it is empty. It will carry a figure
          when brokered transactions exist to measure, and it will carry the sample count,
          the date and this method beside it from the first day it is not empty. Until then
          it renders an em-dash, because a figure with no observations behind it cannot
          display a number.
        </p>
      </Section>

      <Section n="05" label="Corrections" mode="module">
        <h3 id="corrections" className="doc-anchor">
          Correction log
        </h3>
        <p className="mt-4">
          Versioned from the first publication. A correction we publish ourselves is worth
          more than a finding someone else publishes about us, so this log starts on day one
          rather than on the first mistake.
        </p>
        <dl className="mt-6 border-t border-[var(--color-line)]">
          {CORRECTIONS.map((x) => (
            <div
              key={x.v}
              className="grid grid-cols-[110px_1fr] items-baseline gap-5 border-b border-[var(--color-hair)] py-[18px] max-[600px]:grid-cols-[1fr] max-[600px]:gap-1.5"
            >
              <dt className="font-[family-name:var(--font-data)] text-[11.5px] uppercase tracking-[0.09em] text-[var(--color-mut)]">
                {x.v} · <time dateTime={x.iso}>{date(x.iso + 'T00:00Z')}</time>
              </dt>
              <dd className="m-0 max-w-[62ch] text-[var(--color-mut)]">{x.what}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  )
}

const SOURCE_KINDS = [
  {
    dt: 'Posted',
    dd: 'A rate the seller publishes. Administered by the seller, checkable by anyone, and not what a committed buyer pays.',
  },
  {
    dt: 'Transacted',
    dd: 'A price at which something actually changed hands, seen by us. The only kind that renders in amber. There are none yet.',
  },
  {
    dt: 'Derived',
    dd: 'Arithmetic on observations we hold — a range, a ratio, a per-unit rate from a per-node price. The workings are published with it.',
  },
  {
    dt: 'Estimate',
    dd: 'Ours, and labelled as ours. A modelling assumption rather than an observation, shown with the method that produced it.',
  },
]

const CORRECTIONS = [
  {
    v: 'v1',
    iso: '2026-08-28',
    what: 'First publication of the H100 posted-rate capture.',
  },
  {
    v: 'v1.1',
    iso: '2026-08-28',
    what: (
      <>
        <strong className="font-medium">
          Five corrections from an adversarial review, made before this page was ever
          public.
        </strong>{' '}
        They are logged rather than quietly absorbed, because a correction we publish
        ourselves is worth more than a finding someone else publishes about us.
        <br />
        <br />
        <strong className="font-medium">The quotation above was wrong twice.</strong> Our
        source rendered it without &ldquo;in whole or in part&rdquo; and without &ldquo;or
        listed&rdquo;; correcting that introduced a second error, ending the sentence at
        &ldquo;administer&rdquo; when it continues past a comma into a clause about venue
        concentration — the half less comfortable for us. The pin-cite was given as{' '}
        <Cite>54264</Cite>; the sentence is on <Cite>54263</Cite>. Both fixed, clause
        restored.
        <br />
        <br />
        <strong className="font-medium">
          Two claims on the home page were false.
        </strong>{' '}
        We had said no billing export carries a commitment&rsquo;s amount or expiry, and
        that unused capacity has no line item. Amazon&rsquo;s Cost and Usage Report carries
        both and reports unused reserved hours on their own line-item type. The true and
        narrower claim — that those columns cover the classical reservation services and not
        the AI ones — is what the page says now.
        <br />
        <br />
        <strong className="font-medium">
          The sample count was attributed to the wrong IOSCO principle.
        </strong>{' '}
        <Cite>Principle&nbsp;7</Cite> is data sufficiency, not disclosure. Corrected, and the standard is
        now applied to this dataset properly, above.
        <br />
        <br />
        <strong className="font-medium">
          Lambda was captured on the wrong configuration.
        </strong>{' '}
        Lambda publishes a per-GPU gradient by instance size and we took the single-GPU rate
        while capturing the hyperscalers on eight-GPU nodes — not like-for-like. Now the
        eight-GPU row, and the instrument definition says so. The range is unchanged; Lambda
        sits mid-panel either way.
        <br />
        <br />
        <strong className="font-medium">Three record-keeping corrections.</strong> This page
        miscounted its own dataset, referring to &ldquo;the two providers marked
        quote-only&rdquo; where three rows are marked; the label itself was wrong for
        Vast.ai, which is continuously priced rather than declining to publish, so the count
        now reads &ldquo;no posted rate&rdquo;. Two sellers publish a second per-GPU-hour
        rate for the same board under a managed-deployment heading, and both were excluded
        without any stated rule covering them. There is a rule now, and both alternative
        rates are recorded against their rows in the table above. And Crusoe&rsquo;s SKU is recorded as Crusoe prints it,
        &ldquo;HGX&rdquo;, which the first capture had silently normalised to
        &ldquo;SXM&rdquo; while footnoting the identical case at Nebius.
      </>
    ),
  },
]
