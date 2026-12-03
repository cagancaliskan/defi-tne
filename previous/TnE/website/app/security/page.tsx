import type { Metadata } from 'next'
import { Section, Masthead } from '@/components/section'
import { Panel } from '@/components/panel'
import { Cite } from '@/components/cite'

export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: 'Security',
  description:
    'Read-only scopes named per provider, one-click revoke, no write access anywhere, no funds and no keys held, and a named contact.',
  openGraph: { images: [{ url: '/og/security.png', width: 1200, height: 630 }] },
  alternates: { canonical: '/security' },
}

/* Answers doc 07 §7.4 objection 6 — "you are two people in Istanbul, what happens to our
   data?" — as a page rather than a sentence.

   THREE SECTIONS HERE DIVERGE FROM BUILD.md §9.5, AND DELIBERATELY. §9.5 requires a
   sub-processor list, a data region and a retention period. None of the three exists in
   the corpus: no sub-processor register was ever authored, the architecture is explicitly
   single-primary with no region named, and the only stated retention covers audit and
   index events. §0 rule 4 says never invent a number, so none is invented. What is written
   instead is what is true today — which is stronger than a list, because today there is no
   product, no customer data and no sub-processor, and that is checkable in ten seconds. */
export default function SecurityPage() {
  return (
    <>
      <Masthead items={['Security', 'Read-only', 'No write access', 'No funds held']} />

      <Section n="01" label="What we ask for" rule={false} mode="module">
        <p className="lede max-w-[36ch] text-[clamp(18px,2.4vw,21px)] leading-[1.55]">
          Read-only, scoped to cost and usage, revocable in one click.
        </p>
        <p>
          The scope requested is named per provider below, and it is verified at connect
          time: we call a probe endpoint and assert the returned scope set before storing
          anything. A credential carrying write capability is refused rather than accepted
          and ignored. If a key that can make requests on your account is pasted, it is
          detected by prefix, refused, and discarded without being stored.
        </p>
        <Panel title="Scope requested, per provider" meta="Read-only · verified at connect">
        <dl className="kv">
          {SCOPES.map((s) => (
            <div key={s.dt} className="kv-r">
              <dt className="kv-k">{s.dt}</dt>
              <dd className="kv-v">{s.dd}</dd>
            </div>
          ))}
        </dl>
        </Panel>
      </Section>

      <Section n="02" label="What we never hold" mode="module">
        <ul className="m-0 list-none border-t border-[var(--color-line)] p-0">
          {NEVER.map((t) => (
            <li key={t} className="max-w-[62ch] border-b border-[var(--color-hair)] py-[14px]">
              {t}
            </li>
          ))}
        </ul>
      </Section>

      <Section n="03" label="Revoking" mode="module">
        <p>
          One click, from your side, without asking us. Revocation stops collection
          immediately; nothing continues to run against a withdrawn credential because
          there is nothing to run — the access was read-only to begin with. What we already
          read stays subject to the agreement we signed with you, including deletion on
          request.
        </p>
      </Section>

      <Section n="04" label="Sub-processors, region and retention" mode="module">
        <p>
          <strong className="font-medium">Sub-processors: none today.</strong> This site
          makes no third-party requests at all — no fonts from a CDN, no analytics, no
          embedded anything — and you can confirm that in your browser&rsquo;s network panel
          in about ten seconds. It is also asserted in our build, which fails if a request
          to any other origin appears. When the Register connects to a company&rsquo;s
          billing data, the sub-processors it relies on are named in the agreement and
          named before any credential is issued, not discovered afterwards.
        </p>
        <p>
          <strong className="font-medium">Region.</strong> We will not tell you we run
          multi-region infrastructure, because we do not. The design is a single primary
          with point-in-time recovery and a tested restore. Where a contract requires
          storage in a particular jurisdiction, that is a commitment made in the contract
          before connection — not a capability we are claiming to have already shipped.
        </p>
        <p>
          <strong className="font-medium">Retention.</strong> Audit and index events are
          written to object storage under a compliance-mode lock and kept for five years,
          which is what an index administrator has to be able to produce if anyone later
          asks what a published figure said. Credentials behave differently and more
          strictly: the plaintext exists only in the process handling one request, for the
          life of that request, and is never logged, never written into an exception
          payload, and never placed on a queue. Rotation is customer-initiated and takes one
          click. The retention period for your usage and billing data is set in the data
          processing agreement rather than announced here, because it belongs to your
          contract and not to our marketing.
        </p>
        <p>
          <strong className="font-medium">Data processing agreement.</strong> A <Cite>GDPR Article&nbsp;28</Cite> and KVKK data processing agreement is available on request. On a
          personal-data breach our clock is <Cite>72 hours</Cite> to the Turkish authority, with the <Cite>Article&nbsp;33</Cite> assessment running in parallel.
        </p>
      </Section>

      <Section n="05" label="If we disappear" mode="module">
        <p>
          You lose a monthly fee. Nothing else, and this is worth being precise about rather
          than reassuring about: we hold no money of yours, no credential that can spend
          anything, and no key that can be used against your account. Your data is
          exportable on request today. Automating that export is not yet built, and we would
          rather say so than imply a button exists.
        </p>
      </Section>

      <Section n="06" label="No analytics, so no banner" mode="module">
        <p>
          There is no analytics on this site. No cookies are set, no beacon is sent, and no
          request leaves for another origin, which is why there is no cookie banner asking
          you to consent to something. That is a decision, not an omission. A company that
          asks to read your billing data and then ships a page that reports your visit to
          three advertising networks has answered the question about its data handling
          before anyone asks it.
        </p>
      </Section>

      <Section n="07" label="Named contact" mode="module">
        <p>
          Security and data-protection enquiries go to a person, not a form.
        </p>
        <p className="font-[family-name:var(--font-data)] text-[13px] leading-[1.8]">
          Çağan Çalışkan
          <br />
          <a href="mailto:cagan@cagancaliskan.com">cagan@cagancaliskan.com</a>
          <br />
          <a href="/.well-known/security.txt">/.well-known/security.txt</a>
        </p>
      </Section>
    </>
  )
}

/* Corrected against the PRD. BUILD.md §9.5 narrows Azure to "billing-profile" and drops
   the Foundry role entirely — on a page whose stated purpose is naming the exact scope. */
const SCOPES = [
  {
    dt: 'AWS',
    dd: 'A cross-account IAM role with an ExternalId. s3:GetObject and s3:ListBucket on the Cost and Usage Report prefix, plus ce:GetCostAndUsage. Nothing else.',
  },
  {
    dt: 'Azure',
    dd: 'Cost Management Reader at billing-account or MCA billing-profile scope, plus Reader on the Foundry resource.',
  },
  {
    dt: 'Google Cloud',
    dd: 'Workload identity federation in preference to a downloaded key. roles/billing.viewer, plus BigQuery Data Viewer on the detailed billing export dataset only.',
  },
  {
    dt: 'OpenAI',
    dd: 'An Admin API key carrying the usage and cost read scopes. Never a key that can make inference requests.',
  },
  {
    dt: 'Anthropic',
    dd: 'An Admin API key carrying the usage and cost read scopes, on the same basis.',
  },
]

const NEVER = [
  'No write access, at any provider, under any circumstance. A credential that carries write capability is refused at connect time rather than accepted and used carefully.',
  'No funds. We are never in a payment chain and hold no client money.',
  'No inference keys. A key that can spend on your account has no use to us and is refused.',
  'No provider credits or API keys of any kind, bought, sold, brokered, held or moved.',
]
