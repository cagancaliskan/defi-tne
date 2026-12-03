import { Section } from '@/components/section'
import { Panel } from '@/components/panel'
import { StatStrip } from '@/components/stat-strip'
import { MarketTable } from '@/components/market-table'
import { Hero } from '@/components/hero'
import { BlankForm } from '@/components/blank-form'
import { AskForm } from '@/components/ask-form'
import { Figure } from '@/components/figure'
import { Cite } from '@/components/cite'
import { PanelMatrix } from '@/components/panel-matrix'
import { CommitmentSchematic } from '@/components/commitment-schematic'
import { FlowDiagram } from '@/components/flow-diagram'
import measured from '@/data/measured.json'
import type { Observation } from '@/lib/observation'

export const dynamic = 'force-static'

/* The empty amber slot. It ships with n: 0 and value: null and it STAYS that way until a
   real brokered transaction exists.

   This is the most honest element on the site and the clearest demonstration of doc 11
   Part 2.3 anywhere in the corpus: it says visually that no index is published. Do not
   fill it. Do not add a placeholder "for the design". BUILD.md §19 calls this the most
   likely and most costly temptation in the whole build — "the empty slot is the argument." */
const MEASURED: Observation = {
  value: measured.value as null,
  unit: 'USD',
  decimals: 0,
  observedAt: measured.observedAt,
  n: measured.n,
  nLabel: 'measured across {n} companies',
  note: 'not yet published',
  sourceKind: 'transacted',
  method: '/method#measured',
  provenance: 'VERIFIED',
}

export default function Home() {
  return (
    <>
      <Hero />

      {/* ---- §01 · the four blank lines ----
          The headline moved into the hero, so this section is now purely the signature
          moment: four rows the reader tries to answer and cannot. It reads better without
          a heading above it — the failure is the heading. */}
      <Section n="01" label="Committed AI capacity" rule={false} mode="module">
        <Panel title="The four numbers" meta="Unanswered">
          <BlankForm />
        </Panel>
        <p
          className="mod-lede mt-[clamp(24px,3vw,40px)] max-w-[58ch] text-[clamp(15px,1.6vw,19px)] leading-[1.6]"
          data-animate
          data-verdict
        >
          <strong className="font-medium">Almost nobody can fill this in.</strong> It is not a
          competence problem. Classical reservations are well instrumented and the AI
          commitments are not; each provider exposes a different part of the answer in a
          different place, and nothing reconciles them into four numbers a board will
          accept.
        </p>
      </Section>

      {/* ---- §02 · dispersion ---- */}
      <Section n="02" label="Posted rates for identical hardware" mode="module">
        <StatStrip />
        <Panel
          title="Posted rates · H100 80GB SXM"
          meta={<a href="/method#h100-posted">method&nbsp;↗</a>}
          flush
        >
          <MarketTable />
        </Panel>
        <Panel title="What each seller discloses" meta="Same capture">
          <PanelMatrix />
        </Panel>
        <p className="mod-lede">
          Posted rates are published. Several sites publish them, they are administered by
          the sellers, and they disagree with each other. What is not published anywhere is
          what companies actually pay under committed contracts — and that is the price a
          CFO has to defend to a board, the price that turns a committed rate above market
          into a provision question, and the price a futures contract would have to settle
          against.
        </p>
      </Section>

      {/* ---- §03 · why the lines stay blank ---- */}
      <Section n="03" label="Why the four lines stay blank" mode="module">
        <Panel title="A commitment, and what the invoice shows" meta="Schematic">
          <CommitmentSchematic />
        </Panel>
        <dl className="rows mt-[clamp(32px,4.5vw,60px)]">
          {FACTS.map((f) => (
            <div key={f.n} className="row">
              {/* lint-copy-allow: section markers, not figures. BUILD.md §11 names these
                  as the expected false positive and requires allowlisting by node. */}
              <dt className="row-n">{f.n}</dt>
              <dd className="row-b text-[var(--color-fg)]">{f.body}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* ---- §04 · what we do ---- */}
      <Section n="04" label="What we do" mode="module">
        <p className="display mb-[clamp(30px,4.4vw,58px)] max-w-[16ch] !text-[clamp(30px,5.4vw,74px)]">
          We build the price of compute.
        </p>
        <FlowDiagram />
        <dl className="rows">
          {STEPS.map((st) => (
            <div key={st.dt} className="row">
              <dt className="row-k">{st.dt}</dt>
              <dd className="row-b">{st.dd}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-[26px]">
          The order matters and it is not the obvious one. A venue with no price is an empty
          room. A price with no venue is still a price — and other people&rsquo;s contracts
          can settle against it.
        </p>
      </Section>

      {/* ---- §05 · the number, when we have it ---- */}
      <Section n="05" label="The number, when we have it" mode="module">
        {/* The largest figure on the site is one that does not exist. BUILD.md §19 calls
            filling this slot the most likely and most costly temptation in the build —
            "the empty slot is the argument". So it is not filled. It is enlarged. */}
        <Panel title="Measured · committed rate" meta="Not yet published" tone="signal">
          <Figure o={MEASURED} size="display" where="/ §05 measured" />
        </Panel>
        <p className="mt-[22px]">
          We will publish this with the sample count beside it, the date it was measured,
          and the method that produced it. A figure without those three things is an
          opinion.
        </p>
      </Section>

      {/* ---- §06 · the ask ---- */}
      <Section n="06" label="Read my AI bill" mode="module" id="ask">
        <Panel title="Read my AI bill" meta="Read-only · one reply">
          <AskForm />
        </Panel>
      </Section>
    </>
  )
}

/* BUILD.md §9.2's three facts, REWRITTEN — and the second rewrite is the important one.

   §9.2 shipped 01 and 03 as universal negatives ("Commitment terms are not exposed through
   an API by AWS, Azure, Google Cloud or OpenAI" and "there is no row for capacity that
   expired unused"), six lines above its own warning that a universal negative is refuted by
   one counterexample and that the reader most likely to find it is a provider's account
   team. I first narrowed them to first-person observations.

   That was not enough, because they were still FALSE. A hostile read found the
   counterexample in AWS's own documentation, and it is decisive:

     · reservation/EndTime — "The end date of the associated RI lease term."
     · reservation/UpfrontValue — "The upfront price paid for your AWS Reserved Instance."
     · reservation/UnusedQuantity — "The number of RI hours that you didn't use during this
       billing period."
     · DescribeSavingsPlans reports commitment, start, end, termDurationInSeconds,
       paymentOption, upfrontPaymentAmount, recurringPaymentAmount.

   Worse, /security asks for s3:GetObject on the Cost and Usage Report prefix — the site was
   requesting access to the very file the home page said did not contain this data. A
   provider's account team would have found that in a minute.

   The claims below are what is actually true, and they are sharper for it: the classical
   reservation machinery is good, the AI-specific instruments are the ones it does not
   cover, and the reservation columns' own service lists prove it. Reading the schema and
   saying precisely where the gap is beats asserting there is no schema. */
const FACTS = [
  {
    n: '01',
    body: (
      <>
        Amazon instruments its classical reservations properly. The Cost and Usage Report
        carries <code>reservation/EndTime</code> and <code>reservation/UnusedQuantity</code>,
        and <code>DescribeSavingsPlans</code> reports the commitment, its term and its end
        date. Every one of those columns names the services it covers — <Cite>EC2</Cite>,
        RDS, Redshift, ElastiCache, OpenSearch, DynamoDB. The AI services are not on that
        list.{' '}
        <a
          href="https://docs.aws.amazon.com/cur/latest/userguide/reservation-columns.html"
          rel="noreferrer"
          className="text-[var(--color-mut)]"
        >
          AWS documents the columns↗
        </a>
      </>
    ),
  },
  {
    n: '02',
    body: (
      <>
        Reserved capacity bills whether it is called or not. Amazon Bedrock Provisioned
        Throughput charges by the hour for the term you bought, used or idle, so consumption
        against a commitment is not something the invoice tells you.{' '}
        <a
          href="https://docs.aws.amazon.com/bedrock/latest/userguide/prov-throughput.html"
          rel="noreferrer"
          className="text-[var(--color-mut)]"
        >
          AWS documents this↗
        </a>
      </>
    ),
  },
  {
    n: '03',
    body: (
      <>
        So where a reservation column exists, unused hours have a line item of their own.
        Provisioned Throughput has none. The hourly charge for the term arrives in the
        export as spend, and nothing in it separates the hours you called from the hours you
        did not.
      </>
    ),
  },
]

const STEPS = [
  {
    dt: 'Register',
    dd: (
      <>
        Read-only across a company&rsquo;s AI spend. Produces the four numbers above, in
        writing, with the method attached.
      </>
    ),
  },
  {
    dt: 'Desk',
    dd: (
      <>
        Where a commitment is going to expire unused, we restructure it with the provider or
        place it with a counterparty who needs the capacity. Fee on value recovered. Some of
        these rights are dated: Microsoft states that from{' '}
        <a
          href="https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/exchange-and-refund-azure-reservations"
          rel="noreferrer"
        >
          <time dateTime="2027-02-01">1 February 2027</time>↗
        </a>{' '}
        {/* lint-copy-allow: Microsoft's own dated policy, quoted and linked to the vendor's
            page. §11's allowlist entry — but note the vendor's phrase is "one final
            exchange", not "one final Azure exchange"; the word Azure had been inserted into
            a vendor sentence to satisfy the linter, which doc 12 Standing rule 3 forbids. */}
        reservations for savings-plan-supported services are not exchangeable, and that
        reservations purchased before that date &ldquo;retain the right to one final
        exchange&rdquo;.
      </>
    ),
  },
  {
    dt: 'Index',
    dd: (
      <>
        Every closed transaction is one observation. Enough of them, from enough unrelated
        parties, and a reference price exists.
      </>
    ),
  },
]
