/* /[locale]/method — how every figure is computed (14 §2 W7: "the honest version of an index
   prospectus"; critic B18). One section per methodology anchor that `Figure.method` points
   at, each with its formula, its parameters (from content/facts.ts through <Figure>, with
   their provenance tags), what it simplifies and the direction of each bias, its
   thresholds, and the words "assessment" and "unbacktested" where the corpus requires them.
   Public: no session needed, no database read.

   Wave C — document treatment: a sticky in-page contents rail beside the prose column, one
   <Panel> per methodology (the header bar is what gives it rank — CLAUDE.md's "three tiers,
   not one"), and the page title through <PageHeader> like every other area. The anchor ids,
   the alias spans, data-method-page and the [data-unbacktested]/[data-assessment] hooks are
   unchanged: e2e/journeys/report.spec.ts resolves every `Figure.method` anchor against this
   page by id alone.

   Its metadata (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts): the page's own title, a one-line
   description (`method.meta.description`), the canonical and hreflang set, robots from the one switch. */
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Panel } from '@/components/app/panel'
import { PageHeader } from '@/components/app/page-header'
import { Shell } from '@/components/app/shell'
import { FigureCell } from '@/components/figure/figure-cell'
import type { FigureLabels } from '@/components/figure/labels'
import { fact, factFigure, type FactKey } from '@/content/facts'
import { SOFTWARE_NOTICES } from '@/content/third-party'
import { dec } from '@/domain/decimal'
import { BASE_WEIGHT, R_OUT, SIMPLIFICATIONS } from '@/domain/dtok'
import { DEFAULT_STRAND_PARAMS, WEAKNESSES, Z90 } from '@/domain/strand'
import type { Locale } from '@/i18n/routing'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { money, num, pct } from '@/lib/fmt/fmt-v0'
import { authedShellData } from '@/lib/queries/auth/shell'
import { METHOD_ALIASES, METHOD_NOTES, METHOD_SECTIONS } from '@/lib/report/method-anchors'
import { figureLabels } from '@/lib/report/i18n'
import { simplificationVars, weaknessVars } from '@/lib/report/present'
import { routes } from '@/lib/routes'
import { publicPageMetadata } from '@/lib/site/page-metadata'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'method' })
  return publicPageMetadata({ locale: locale as Locale, path: routes.method, title: t('title'), description: t('meta.description') })
}

type Tr = Awaited<ReturnType<typeof getTranslations<'method'>>>

/* One methodology as an object with a name: a <Panel> whose header bar carries the version
   code (unstyled, exactly as content/facts.ts spells it — never uppercased) and the title.
   The id, data-method and alias spans stay on a zero-footprint wrapper so the anchor test
   (`[id="${a}"]`) keeps finding them regardless of how the box around them is drawn. */
function Section({ id, title, version, children }: { id: string; title: string; version?: string; children: ReactNode }) {
  const aliases = Object.entries(METHOD_ALIASES).filter(([, target]) => target === id).map(([alias]) => alias)
  return (
    <div id={id} data-method={id} className="scroll-mt-[calc(48px+16px)]">
      {aliases.map((a) => (
        <span key={a} id={a} data-method-alias={a} aria-hidden="true" />
      ))}
      <Panel
        className="mb-6"
        title={
          <span className="flex flex-wrap items-baseline gap-2">
            {version && <code className="normal-case tracking-normal text-primary">{version}</code>}
            <span>{title}</span>
          </span>
        }
      >
        <div className="max-w-[72ch] space-y-3 text-callout/[1.6]">{children}</div>
      </Panel>
    </div>
  )
}

function Params({ t, rows, at, labels }: { t: Tr; rows: { label: string; key: FactKey }[]; at: string; labels: FigureLabels }) {
  return (
    <div>
      <h3 className="m-0 mt-4 text-footnote font-medium text-muted-foreground">{t('parameters')}</h3>
      <dl className="m-0 mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 md:grid-cols-[1fr_auto]">
        {rows.map((r) => {
          const o = factFigure(r.key, at)
          return (
            <div key={r.key} className="contents">
              <dt className="text-body">{r.label}</dt>
              <dd data-fact={r.key} className="m-0 flex items-baseline gap-2 text-right">
                <FigureCell o={o} column={{ unit: o.unit, decimals: o.decimals }} where={`method:${r.key}`} labels={labels} />
                {o.provenanceTag && <code className="font-mono text-caption text-muted-foreground">{o.provenanceTag}</code>}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

/** Scrollable, so keyboard-reachable (WCAG 2.1.1; axe `scrollable-region-focusable`). Sits
 *  inside a <Panel> now, so it reads as a sunken block rather than a second, competing box. */
function Code({ lines }: { lines: string[] }) {
  return (
    <pre tabIndex={0} className="m-0 overflow-x-auto border border-border bg-muted px-3 py-2 font-mono text-caption/[1.6]">
      <code>{lines.join('\n')}</code>
    </pre>
  )
}

export default async function MethodPage({ params }: PageProps<'/[locale]/method'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('method')
  // The figure-chip words ([FOUNDER INPUT], method, n = …) in the page locale; without them
  // <FigureCell> falls back to DEFAULT_FIGURE_LABELS, which is English on /tr/method.
  const c = await getTranslations('common')
  const labels = figureLabels((key) => c.raw(key) as string)
  const session = await getSession()
  const shell = await authedShellData(session, locale as Locale, routes.method)
  const at = clock().iso()
  const tl = t as unknown as (key: string, vars?: Record<string, string>) => string
  const wv = weaknessVars()
  const sv = simplificationVars()

  const contents = [...METHOD_SECTIONS]
  const titleOf: Record<(typeof METHOD_SECTIONS)[number], string> = {
    'dtok-v0': t('dtok.title'),
    'strand-v0.1': t('strand.title'),
    'spread-v0.1': t('spread.title'),
    corridor: t('corridor.title'),
    screen: t('screen.title'),
    'ref-v0': t('ref.title'),
    'candles-v0': t('candles.heading'),
    fees: t('fees.title'),
    'lease-v0': t('lease.title'),
    'ingest-v0': t('ingest.title'),
    reconciliation: t('reconciliation.title'),
    software: t('software.heading'),
  }

  return (
    <Shell {...shell}>
      <PageHeader
        title={t('title')}
        lede={t('lede')}
        meta={<span className="label">{t('stamp', { at: at.slice(0, 16).replace('T', ' ') + ' UTC' })}</span>}
      />

      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start" data-template="document">
        <nav aria-label={t('contents')} className="lg:sticky lg:top-[calc(48px+20px)]">
          <Panel title={t('contents')}>
            <ol className="m-0 list-none space-y-0.5 p-0">
              {contents.map((id) => (
                <li key={id}>
                  <a href={`#${id}`} className="plain block rounded-md py-1.5 pr-2 pl-2.5 transition-colors hover:bg-accent">
                    <code className="font-mono text-caption normal-case tracking-normal text-primary">{id}</code>
                    <span className="mt-0.5 block text-caption/[1.35] text-foreground">{titleOf[id]}</span>
                  </a>
                </li>
              ))}
            </ol>
          </Panel>
        </nav>

        <article data-method-page className="min-w-0">
          <Section id="dtok-v0" version="dtok-v0" title={titleOf['dtok-v0']}>
            <p>{t('dtok.lede')}</p>
            <p className="text-footnote text-muted-foreground">{t('dtok.weights')}</p>
            <Code
              lines={[
                ...Object.entries(BASE_WEIGHT).map(([k, v]) => `${k.padEnd(22)} ${num(v!.toString(), 2)}`),
                ...Object.entries(R_OUT).map(([g, v]) => `output_visible / output_reasoning  ${g}  ${num(v.toString(), 2)}`),
                'long_context (input classes)  ×2.00;  batch  ×0.50',
              ]}
            />
            <p>{t('dtok.invariance', { ratio: '5:1' })}</p>
            <h3 className="m-0 text-footnote font-medium text-muted-foreground">{t('bias')}</h3>
            <ol data-simplifications className="m-0 list-none space-y-2 p-0">
              {SIMPLIFICATIONS.map((_, i) => (
                <li key={i} className="text-body">
                  <span className="block">{tl(`dtok.simplification.s${i + 1}.what`, sv)}</span>
                  <span className="block text-muted-foreground">{tl(`dtok.simplification.s${i + 1}.consequence`, sv)}</span>
                  <span className="block text-primary">{tl(`dtok.simplification.s${i + 1}.bias`, sv)}</span>
                </li>
              ))}
            </ol>
          </Section>

          <Section id="strand-v0.1" version="strand-v0.1" title={titleOf['strand-v0.1']}>
            <p>{t('strand.lede')}</p>
            <Code
              lines={[
                `L = ${num(DEFAULT_STRAND_PARAMS.L.toString(), 1)}   Z90 = ${Z90.toString()}`,
                'mu = mean(daily, last 28d);  sigma = sd(daily, last 56d)',
                'g28 = clamp(mean(last 28d) / mean(prior 28d), 0.5, 2.0);  gd = g28^(1/28)',
                'cum = sum(mu * gd^t, t < H) + step_changes;  sd = sigma * sqrt(H * L)',
                'p10, p50, p90 = cum - Z90*sd, cum, cum + Z90*sd',
                'expected_stranded = max(0, R - p50);  p_strand = Phi((R - cum) / sd)',
                'strand_lock_date = first d with p_strand > 0.95  (binary search)',
              ]}
            />
            <p>{t('strand.refusal')}</p>
            <p data-unbacktested className="font-medium">{t('strand.unbacktested')}</p>
            <ol data-weaknesses className="m-0 list-none space-y-2 p-0">
              {WEAKNESSES.map((w) => (
                <li key={w.n} className="text-body">
                  <span className="block font-medium">{tl(`strand.weakness.w${w.n}.title`, wv)}</span>
                  <span className="block text-muted-foreground">{tl(`strand.weakness.w${w.n}.text`, wv)}</span>
                </li>
              ))}
            </ol>
          </Section>

          <Section id="spread-v0.1" version="spread-v0.1" title={titleOf['spread-v0.1']}>
            <p>{t('spread.lede')}</p>
            <p className="font-medium">{t('spread.basis', { share: pct(dec(fact('report.posted_modelled_share_suppress').value).times(100).toString(), 0) })}</p>
            <Params t={t} at={at} labels={labels} rows={[{ label: t('parameters'), key: 'report.posted_modelled_share_suppress' }]} />
            <p>{t('spread.ladder')}</p>
            <p className="text-muted-foreground">{t('spread.words')}</p>
          </Section>

          <Section id="corridor" version="corridor-v0.1" title={titleOf.corridor}>
            <p>{t('corridor.lede')}</p>
            <Code lines={['ceiling = list − provider_billing − buyer_fee', 'floor   = seller_fee + best_alternative', 'status  = empty  when floor > ceiling  (refused; no waiver override)']} />
            <p>{t('corridor.empty')}</p>
          </Section>

          <Section id="screen" version="screen-v0" title={titleOf.screen}>
            <p>{t('screen.lede')}</p>
            <Params
              t={t}
              at={at}
              labels={labels}
              rows={[
                { label: t('screen.floor'), key: 'screen.floor_ratio' },
                { label: t('screen.ownLimb'), key: 'screen.own_attested_limb' },
                { label: t('screen.green'), key: 'screen.index_green_min' },
                { label: t('screen.amber'), key: 'screen.index_amber_min' },
              ]}
            />
            <p>{t('screen.review', { hours: num(fact('screen.amber_review_business_hours').value, 0) })}</p>
            <p>{t('screen.counter')}</p>
          </Section>

          <Section id="ref-v0" version="ref-v0" title={titleOf['ref-v0']}>
            <p>{t('ref.lede')}</p>
            <Params
              t={t}
              at={at}
              labels={labels}
              rows={[
                { label: t('ref.nTx'), key: 'index.threshold.n_tx' },
                { label: t('ref.nPairs'), key: 'index.threshold.n_pairs' },
                { label: t('ref.pairShare'), key: 'index.threshold.max_pair_share' },
                { label: t('ref.contributorShare'), key: 'index.threshold.max_contributor_share' },
              ]}
            />
            <p>{t('ref.outlier')}</p>
            <p>{t('ref.revision', { hours: num(fact('index.revision_window_hours').value, 0) })}</p>
            <p data-assessment className="font-medium">{t('ref.assessment')}</p>
          </Section>

          {/* The Technical chart's "Range of published days ↗" (charts spec §3.3.8, C4): how a
              week's or a month's candle is computed from the published days — on the reader's
              screen, from the days they were sent. Nothing is published per week or month. */}
          <Section id="candles-v0" version="candles-v0" title={titleOf['candles-v0']}>
            <p>{t('candles.lede')}</p>
            <p>{t('candles.rules')}</p>
          </Section>

          <Section id="fees" version="fee-v0" title={titleOf.fees}>
            <p>{t('fees.lede')}</p>
            <Params
              t={t}
              at={at}
              labels={labels}
              rows={[
                { label: t('fees.desk'), key: 'fee.face_value.seller_rate' },
                { label: t('fees.rfq'), key: 'fee.rfq.seller_rate' },
                { label: t('fees.guaranteeSeller'), key: 'fee.guarantee.seller_rate' },
                { label: t('fees.guaranteeBuyer'), key: 'fee.guarantee.buyer_rate' },
                { label: t('fees.providerShare'), key: 'fee.provider_share_cap_native' },
                { label: t('fees.deskMin'), key: 'fee.desk_success.rate_min' },
                { label: t('fees.deskMax'), key: 'fee.desk_success.rate_max' },
                { label: t('fees.waiver'), key: 'fee.waiver.launch_first_three' },
                { label: t('fees.recompute'), key: 'fee.invoice.blocked_recompute_delta_pct' },
              ]}
            />
          </Section>

          <Section id="lease-v0" version="lease-v0" title={titleOf['lease-v0']}>
            <p>{t('lease.lede', { standard: 'IFRS 16 B20' })}</p>
            <p className="font-medium">{t('lease.draft')}</p>
          </Section>

          <Section id="ingest-v0" version="ingest-v0" title={titleOf['ingest-v0']}>
            <p>{t('ingest.lede')}</p>
            <Params
              t={t}
              at={at}
              labels={labels}
              rows={[
                { label: t('ingest.pass'), key: 'recon.month_pass_pct' },
                { label: t('ingest.warn'), key: 'recon.month_warn_pct' },
              ]}
            />
          </Section>

          <Section id="reconciliation" version="recon-v0" title={titleOf.reconciliation}>
            <p>{t('reconciliation.lede', { value: money(fact('settlement.recon_break_usd').value, 'USD', 2) })}</p>
          </Section>

          {/* SOFTWARE NOTICES (charts spec §1.6; Apache-2.0 §4). The chart engine's in-chart
              attribution logo is off — its link sends this site's host and path to a third
              party (§7.1) — so the attribution its licence asks for lives here, on a page every
              reader can open: the product, its creator with a plain link to the creator's site
              (a link the reader follows; nothing is requested on the page's behalf, and
              `noreferrer` sends no path), the licence, and the notice. The notice is legal text
              in its authors' English in both locales, copied verbatim from the installed package
              (content/third-party.ts, pinned by tests/unit/charts/third-party.test.ts). */}
          <Section id="software" title={titleOf.software}>
            <p>{t('software.lede')}</p>
            <ul data-software-notices className="m-0 list-none space-y-5 p-0">
              {SOFTWARE_NOTICES.map((n) => (
                <li key={n.package} data-software={n.package} className="space-y-2">
                  <h3 className="m-0 text-body font-medium">{n.product}</h3>
                  <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-footnote">
                    <dt className="text-muted-foreground">{t('software.creator')}</dt>
                    <dd className="m-0">
                      <a href={n.creator.href} rel="noopener noreferrer" className="rounded-sm font-medium text-foreground box-decoration-clone transition-colors hover:bg-muted">
                        {n.creator.name}&nbsp;<span aria-hidden="true">↗</span>
                      </a>
                    </dd>
                    <dt className="text-muted-foreground">{t('software.licence')}</dt>
                    <dd className="m-0">
                      <code className="font-mono text-caption">{n.licence}</code>
                      {' · '}
                      <code className="font-mono text-caption">
                        {n.package} {n.version}
                      </code>
                    </dd>
                  </dl>
                  <h4 className="m-0 text-footnote font-medium text-muted-foreground">{t('software.notice')}</h4>
                  <div lang="en" className="rounded-md bg-muted px-3 py-2 font-mono text-caption/[1.6] [overflow-wrap:anywhere]">
                    {n.notice.map((line) => (
                      <p key={line} className="m-0">
                        {line}
                      </p>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <Panel title={t('anchors')} className="mb-6">
            <p className="m-0 mb-3 text-footnote text-muted-foreground">{t('anchorsLede')}</p>
            <dl className="m-0 space-y-2">
              {METHOD_NOTES.map((id) => (
                <div key={id} id={id} data-method={id} className="scroll-mt-[calc(48px+16px)]">
                  <dt>
                    <code className="font-mono text-caption text-primary">#{id}</code>
                  </dt>
                  <dd className="m-0 text-body">{tl(`anchor.${id}`)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </article>
      </div>
    </Shell>
  )
}
