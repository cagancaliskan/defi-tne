/* The component gallery. Development only — `notFound()` in production. Every figure here
   is a fixture with a fixed observedAt; nothing reads a clock. Labels come from messages
   so the gallery renders in both locales and is the first place the TR strings are seen.

   Wave C: this is the widest-importing page in the app (23 shared components before this
   pass), which makes it the design system's own reference surface — the one screen a new
   engineer opens to see the whole kit. Rebuilt to add the primitives the other frames now
   use (<Panel>, <PageHeader>, <StatTile>/<StatStrip>, <Toolbar>/<Chip>/<ChipLink>) beside
   the ones already here, and to push <DataTable> and <LineChart> to show the features nowhere
   else in the product exercises yet: a frozen first column, a footer aggregate row, all
   three densities, and the <Crosshair> hover readout with its <ChartLegend>. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { Shell } from '@/components/app/shell'
import { shellData } from '@/components/app/shell-data'
import { Cite, CiteList, type CiteRef } from '@/components/app/cite'
import { CodeBlock } from '@/components/app/code-block'
import { Corridor } from '@/components/app/corridor'
import { EmptyState } from '@/components/app/empty-state'
import { Panel, Section } from '@/components/app/panel'
import { PageHeader, PageTabs } from '@/components/app/page-header'
import { Refusal } from '@/components/app/refusal'
import { StatStrip, StatTile } from '@/components/app/stat-tile'
import { Stepper } from '@/components/app/stepper'
import { Suppressed } from '@/components/app/suppressed'
import { ThresholdCard } from '@/components/app/threshold-card'
import { Chip, ChipLink, Toolbar } from '@/components/app/toolbar'
import { StateRail, Timeline } from '@/components/app/timeline'
import { Band, ChartLegend, LineChart, StackedBars, dayIndex, fromDayIndex } from '@/components/charts'
import { Figure } from '@/components/figure/figure'
import type { FigureLabels } from '@/components/figure/labels'
import { Money } from '@/components/figure/money'
import { QualityChip } from '@/components/figure/quality-chip'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip, type ChipTone } from '@/components/figure/state-chip'
import { listingTone, sliceTone } from '@/components/figure/state-groups'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LISTING_STATE, SLICE_STATE } from '@/domain/enums'
import type { Locale } from '@/i18n/routing'
import { getPathname, Link } from '@/i18n/navigation'
import { dateOnly, money, num } from '@/lib/fmt/fmt-v0'
import type { AppObservation } from '@/lib/fmt/figure'
import { routes } from '@/lib/routes'
import { TableDemo, type DemoRow } from './table-demo'

const AT = '2026-09-14T09:00:00Z'
const TODAY = '2026-09-14'

const posted: AppObservation = { value: '2.19', valueHigh: '11.06', unit: '$/GPU-hr', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'posted', method: '#ref-v0', n: 11, nLabel: '{n} providers', completeness: 1 }
const print: AppObservation = { value: '298.75', unit: '$/PTU-mo', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'transacted', method: '#ref-v0', n: 5, pairs: 4, published: true, methodologyVersion: 'ref-v0', nLabel: '{n} transactions' }
const tryMoney: AppObservation = { value: '1250000', unit: 'TRY', decimals: 2, observedAt: AT, quality: 'derived', sourceKind: 'derived', method: '#spread-v0.1', usdRef: '30487.80' }
const empty: AppObservation = { value: null, unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'transacted', n: 0, method: '#ref-v0' }
const est: AppObservation = { value: '0.30', unit: '×', decimals: 2, observedAt: AT, quality: 'estimated', sourceKind: 'estimate', method: '#corridor', provenanceTag: 'EST' }
const draft: AppObservation = { value: '1', unit: 'count', decimals: 0, observedAt: AT, quality: 'derived', sourceKind: 'assessment', method: '#lease', reviewed: false }
/* An open founder input, exactly as `content/facts.factFigure('fee.face_value.seller_rate')`
   returns it: the plan ("Before P0 starts" #3) and the ADR-0003 footer require the
   [FOUNDER INPUT] badge in-app, and this is where both locales' badge strings are seen. */
const founder: AppObservation = { value: '10', unit: '%', decimals: 1, observedAt: AT, quality: 'estimated', sourceKind: 'estimate', method: '#facts', provenanceTag: 'EST', founderInput: true }
/* The stat-tile section's own fixture — a measured rate, so <Figure> inside <StatTile>
   reads exactly as it does in production (register/consumption etc). */
const observedRate: AppObservation = { value: '312.5', unit: '$/PTU-mo', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'transacted', method: '#strand-v0.1', n: 6 }

const rows: DemoRow[] = ['anthropic', 'openai', 'azure_foundry', 'google_vertex', 'aws_bedrock'].map((name, i) => ({
  id: name,
  name,
  rate: { value: String(2.19 + i * 1.7), unit: '$/M dTok', decimals: 2, observedAt: AT, quality: i === 3 ? 'derived' : 'measured', sourceKind: 'posted', method: '#dtok-v0' },
  amount: { value: i === 4 ? null : String(125000 * (i + 1)), unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: i === 1 ? 'transacted' : 'derived', n: i === 1 ? 3 : undefined, method: '#spread-v0.1' },
}))

/* The founder's state groups (23 Sep 2026, option a; ADR-0010 §7). Each legend chip's gloss is
   the group's own word, so the gallery shows the paint without colour carrying the meaning.
   'action' is a fixture HERE only: a product page passes it from a predicate it already holds
   (yourMove, awaiting + maySign, a page's may*() flag) — the state-groups helpers never do. */
const STATE_GROUPS: readonly ChipTone[] = ['progress', 'action', 'done', 'refused', 'neutral']

const refs: CiteRef[] = [
  { n: 1, label: 'PRD §2.11 — the number contract' },
  { n: 2, label: '20 §5 — corridor inputs', host: 'token-trade' },
]

export default async function ComponentsGallery({ params }: PageProps<'/[locale]/dev/components'>) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations()
  const shell = await shellData(locale as Locale, routes.dev.components)
  const methodHref = getPathname({ locale: locale as Locale, href: routes.method })
  const here = routes.dev.components

  const figureLabels: FigureLabels = {
    n: t.raw('common.figure.n'),
    pairs: t.raw('common.figure.pairs'),
    complete: t.raw('common.figure.complete'),
    method: t('common.figure.method'),
    draft: t('common.figure.draft'),
    suppressed: t('common.figure.suppressed'),
    founderInput: t('common.figure.founderInput'),
    usdRef: t.raw('common.figure.usdRef'),
    provenance: t('common.figure.provenance'),
  }
  const tableLabels = {
    empty: t('common.table.empty'),
    previous: t('common.table.previous'),
    next: t('common.table.next'),
    sortAscending: t('common.table.sortAscending'),
    sortDescending: t('common.table.sortDescending'),
    scrollRegion: t('common.table.scrollRegion'),
    sortNone: t('common.table.sortNone'),
    qualityLegend: t('common.figure.qualityLegend'),
    page: t.raw('common.table.page') as string,
    rowsShown: t.raw('common.table.rowsShown') as string,
  }
  const gloss = (code: string) => (SLICE_STATE.includes(code as never) ? t(`states.slice.${code}`) : t(`states.listing.${code}`))

  return (
    <Shell {...shell}>
      <h1>{t('dev.title')}</h1>
      <p className="mt-2 mb-8 text-muted-foreground">{t('dev.intro')}</p>

      <Section id="panel" title={t('dev.sections.panel')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={t('dev.panel.title')} actions={<StateChip code="listed" gloss={t('states.listing.listed')} tone={listingTone('listed')} />}>
            <p className="m-0 text-[13px] text-muted-foreground">{t('dev.panel.sample')}</p>
          </Panel>
          <Link href={here + '#panel'} className="plain block">
            <Panel interactive title={t('dev.panel.interactiveTitle')}>
              <p className="m-0 text-[13px] text-muted-foreground">{t('dev.panel.interactiveBody')}</p>
            </Panel>
          </Link>
        </div>

        <div className="mt-4 border border-border p-4">
          <p className="label m-0 mb-3">{t('dev.pageHeader.frameLabel')}</p>
          <PageHeader
            title={t('dev.pageHeader.title')}
            lede={t('dev.pageHeader.lede')}
            meta={<StateChip code="listed" gloss={t('states.listing.listed')} tone={listingTone('listed')} />}
            actions={<Button>{t('dev.pageHeader.action')}</Button>}
            tabs={
              <PageTabs
                label={t('dev.pageHeader.tabsLabel')}
                items={[
                  { label: t('dev.pageHeader.tabOverview'), href: here + '#panel', current: true },
                  { label: t('dev.pageHeader.tabHistory'), href: here + '#panel', current: false },
                ]}
              />
            }
          />
        </div>
      </Section>

      <Section id="statTile" title={t('dev.sections.statTile')}>
        <StatStrip cols={3}>
          <StatTile label={t('dev.statTile.observed')} note={t('dev.statTile.note')}>
            <Figure o={observedRate} where="dev:statTile:observed" labels={figureLabels} methodHref={methodHref} />
          </StatTile>
          <StatTile label={t('dev.statTile.required')}>
            <Money v="1250000" currency="USD" />
          </StatTile>
          <StatTile label={t('dev.statTile.coverage')}>
            <Rate v="91.5" unit="%" decimals={1} />
          </StatTile>
        </StatStrip>
      </Section>

      <Section id="toolbar" title={t('dev.sections.toolbar')}>
        <Panel title={t('dev.toolbarDemo.title')} flush>
          <Toolbar aside={<span className="label">{t('dev.toolbarDemo.aside')}</span>}>
            <span className="label mr-1">{t('dev.toolbarDemo.label')}</span>
            <Chip pressed>{t('dev.toolbarDemo.pressed')}</Chip>
            <Chip>{t('dev.toolbarDemo.unpressed')}</Chip>
            <ChipLink href={here + '#toolbar'} current>
              {t('dev.toolbarDemo.current')}
            </ChipLink>
            <ChipLink href={here + '#toolbar'}>{t('dev.toolbarDemo.notCurrent')}</ChipLink>
          </Toolbar>
        </Panel>
      </Section>

      <Section id="figure" title={t('dev.sections.figure')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Figure o={posted} size="display" where="dev:figure:posted" labels={figureLabels} methodHref={methodHref} />
          <Figure o={print} size="display" where="dev:figure:print" labels={figureLabels} methodHref={methodHref} />
          <Figure o={tryMoney} where="dev:figure:try" labels={figureLabels} methodHref={methodHref} />
          <Figure o={empty} where="dev:figure:empty" labels={figureLabels} methodHref={methodHref} />
          <Figure o={est} where="dev:figure:est" labels={figureLabels} methodHref={methodHref} />
          <Figure o={draft} where="dev:figure:draft" labels={figureLabels} methodHref={methodHref} />
          <Figure o={founder} where="dev:figure:founderInput" labels={figureLabels} methodHref={methodHref} />
        </div>
        <div className="mt-4 flex flex-wrap items-baseline gap-6 text-[13px]">
          <Money v="1250000" currency="USD" />
          <Money v="1250000" currency="TRY" usdRef="30487.80" />
          <Money v="-4.5" currency="USD" signed />
          <Money v={null} currency="TRY" />
          <Rate v="0.10" unit="%" decimals={1} />
          <Rate v="1.2" unit="×" decimals={2} />
          <Rate v="28" unit="days" decimals={0} />
          <Stamp iso={AT} />
          <Stamp iso={TODAY} mode="dateOnly" />
          <QualityChip quality="derived" completeness={0.875} gloss={t('states.quality.derived')} />
        </div>
      </Section>

      <Section id="stateChip" title={t('dev.sections.stateGroups')}>
        <div className="grid gap-5">
          <div>
            <p className="label m-0 mb-3">{t('dev.stateGroups.legend')}</p>
            <div className="flex flex-wrap gap-4">
              {STATE_GROUPS.map((g) => (
                <StateChip key={g} code={g} gloss={t(`dev.stateGroups.${g}`)} tone={g} />
              ))}
            </div>
          </div>
          <div>
            <p className="label m-0 mb-3">{t('dev.stateGroups.listing')}</p>
            <div className="flex flex-wrap gap-4">
              {LISTING_STATE.map((s) => (
                <StateChip key={s} code={s} gloss={t(`states.listing.${s}`)} tone={listingTone(s)} />
              ))}
            </div>
          </div>
          <div>
            <p className="label m-0 mb-3">{t('dev.stateGroups.slice')}</p>
            <div className="flex flex-wrap gap-4">
              {SLICE_STATE.map((s) => (
                <StateChip key={s} code={s} gloss={t(`states.slice.${s}`)} tone={sliceTone(s)} />
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section id="table" title={t('dev.sections.table')}>
        {/* Constrained on purpose: three widened columns inside a narrow box, so the frozen
            first column and the sticky head (an 86px scroll box) have real overflow to do
            their job against, whatever the viewport. */}
        <div className="max-w-[420px]">
          <TableDemo rows={rows} headers={{ name: t('dev.table.provider'), rate: t('dev.table.rate'), amount: t('dev.table.amount') }} labels={tableLabels} figureLabels={figureLabels} observedAt={AT} />
        </div>
      </Section>

      <Section id="stepper" title={t('dev.sections.stepper')}>
        <Stepper
          steps={[
            { key: 'commitment', label: t('dev.stepper.commitment'), href: routes.dev.components + '#stepper' },
            { key: 'slice', label: t('dev.stepper.slice'), href: routes.dev.components + '#stepper' },
            { key: 'declaration', label: t('dev.stepper.declaration'), href: routes.dev.components + '#stepper' },
            { key: 'corridor', label: t('dev.stepper.corridor'), href: routes.dev.components + '#stepper' },
          ]}
          current="declaration"
          completed={new Set(['commitment', 'slice'])}
          labels={{ step: t.raw('common.stepper.step'), completed: t('common.stepper.completed'), current: t('common.stepper.current'), upcoming: t('common.stepper.upcoming') }}
        >
          <Panel>
            <Input placeholder={t('dev.stepper.placeholder')} className="max-w-sm" />
            <div className="mt-3 flex gap-2">
              <Button variant="outline">{t('common.stepper.back')}</Button>
              <Button>{t('common.stepper.continue')}</Button>
            </div>
          </Panel>
        </Stepper>
      </Section>

      <Section id="timeline" title={t('dev.sections.timeline')}>
        <Timeline
          start="2026-06-01"
          end="2027-09-30"
          today={TODAY}
          rows={[
            { label: 'anthropic · minimum', from: '2026-06-15', to: '2027-06-14' },
            { label: 'azure · PTU', from: '2026-08-01', to: '2027-02-01', tone: 'signal' },
            { label: 'openai · prepaid', from: '2026-09-01', to: '2027-08-31', tone: 'mut' },
          ]}
          markers={[
            { date: '2027-02-01', label: t('dev.timeline.cliff') },
            { date: '2026-12-15', label: t('dev.timeline.lock'), tone: 'accent' },
          ]}
          labels={{ today: t('common.timeline.today'), band: t.raw('common.timeline.band') }}
          dateLabel={dateOnly}
        />
        <div className="mt-4">
          <StateRail states={SLICE_STATE.slice(0, 6)} current="consented" exits={['withdrawn', 'expired', 'refused']} gloss={gloss} labels={{ legend: t('common.timeline.legend') }} />
        </div>
      </Section>

      <Section id="corridor" title={t('dev.sections.corridor')}>
        <div className="grid grid-cols-1 gap-4">
          <Corridor floor="-12.5" ceiling="41" feeLow="-8" feeHigh="36" unit="$/PTU-mo" decimals={2} status="open" labels={{ floor: t('common.corridor.floor'), ceiling: t('common.corridor.ceiling'), fee: t('common.corridor.fee'), empty: t('common.corridor.empty'), settlement: t('common.corridor.settlement'), usdRef: t('common.corridor.usdRef') }} />
          <Corridor floor="18" ceiling="9.5" unit="TRY/M dTok" decimals={2} status="empty" usdRef={{ floor: '0.44', ceiling: '0.23' }} labels={{ floor: t('common.corridor.floor'), ceiling: t('common.corridor.ceiling'), fee: t('common.corridor.fee'), empty: t('common.corridor.empty'), settlement: t('common.corridor.settlement'), usdRef: t('common.corridor.usdRef') }} />
        </div>
      </Section>

      <Section id="threshold" title={t('dev.sections.threshold')}>
        <div className="grid gap-4 md:grid-cols-2">
          <ThresholdCard input={{ nTx: 5, nPairs: 4, maxPairShare: '0.25', maxContributorShare: '0.20', flagged: false }} labels={{ title: t('common.threshold.title'), nTx: t('common.threshold.nTx'), nPairs: t('common.threshold.nPairs'), maxPairShare: t('common.threshold.maxPairShare'), maxContributorShare: t('common.threshold.maxContributorShare'), flagged: t('common.threshold.flagged'), pass: t('common.threshold.pass'), fail: t('common.threshold.fail'), assessment: t('common.threshold.assessment') }} />
          <ThresholdCard input={{ nTx: 4, nPairs: 4, maxPairShare: '0.41', maxContributorShare: '0.20', flagged: true }} labels={{ title: t('common.threshold.title'), nTx: t('common.threshold.nTx'), nPairs: t('common.threshold.nPairs'), maxPairShare: t('common.threshold.maxPairShare'), maxContributorShare: t('common.threshold.maxContributorShare'), flagged: t('common.threshold.flagged'), pass: t('common.threshold.pass'), fail: t('common.threshold.fail'), assessment: t('common.threshold.assessment') }} />
        </div>
      </Section>

      <Section id="charts" title={t('dev.sections.charts')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel
            title={t('dev.charts.consumption')}
            actions={
              <ChartLegend
                items={[
                  { name: t('dev.charts.seriesMeasured'), tone: 'var(--primary)' },
                  { name: t('dev.charts.seriesPrint'), tone: 'var(--signal)' },
                ]}
              />
            }
          >
            <LineChart
              title={t('dev.charts.consumption')}
              hoverLabel={t('dev.charts.hover')}
              series={[
                { name: t('dev.charts.seriesMeasured'), points: Array.from({ length: 12 }, (_, i) => ({ x: dayIndex('2026-01-01') + i * 30, y: 40 + Math.sin(i / 2) * 12 + i })), tone: 'accent' },
                { name: t('dev.charts.seriesPrint'), points: Array.from({ length: 4 }, (_, i) => ({ x: dayIndex('2026-06-01') + i * 30, y: 55 + i * 2 })), tone: 'signal' },
              ]}
              band={{ lo: Array.from({ length: 12 }, (_, i) => ({ x: dayIndex('2026-01-01') + i * 30, y: 30 + i })), hi: Array.from({ length: 12 }, (_, i) => ({ x: dayIndex('2026-01-01') + i * 30, y: 60 + i })) }}
              xLabel={(x) => dateOnly(fromDayIndex(x))}
              yLabel={(y) => money(String(y), 'USD', 0)}
            />
          </Panel>
          <Panel title={t('dev.charts.expiry')}>
            <StackedBars title={t('dev.charts.expiry')} rows={Array.from({ length: 6 }, (_, i) => ({ x: i, values: [10 + i * 3, 5 + i, 2, 4, 3 + (i % 2)] }))} seriesNames={['anthropic', 'azure', 'openai', 'google', 'aws']} xLabel={(x) => `Q${x + 1}`} yLabel={(y) => num(String(y), 0)} />
          </Panel>
          <Panel title={t('dev.charts.band')} className="md:col-span-2">
            <Band title={t('dev.charts.band')} rows={[{ name: 'strand p10–p90', lo: 12, hi: 48 }, { name: 'corridor', lo: -12.5, hi: 41, tone: 'mut' }, { name: 'prints', lo: 28, hi: 34, tone: 'signal' }]} label={(v) => num(String(v), 0)} />
          </Panel>
        </div>
      </Section>

      <Section id="states" title={t('dev.sections.states')}>
        <div className="grid gap-4 md:grid-cols-3">
          <EmptyState sentence={t('dev.states.emptySentence')} action={{ label: t('common.empty.defaultAction'), href: routes.register.commitmentNew }} />
          <Refusal code="FUTURE_DELIVERY_REFUSED" rule="20 §10" message={t('dev.states.refusalMessage')} auditId="ae-0192-…" labels={{ label: t('common.refusal.label'), rule: t('common.refusal.rule'), audited: t('common.refusal.audited') }} />
          <Suppressed reason="recon_delta_pct" show="0.7%" label={t('states.page.suppressed')} />
        </div>
      </Section>

      <Section id="primitives" title={t('dev.sections.primitives')}>
        <div className="flex flex-wrap items-center gap-3">
          <Button>{t('dev.primitives.primary')}</Button>
          <Button variant="outline">{t('dev.primitives.outline')}</Button>
          <Button variant="ghost">{t('dev.primitives.ghost')}</Button>
          <Badge variant="outline">
            <code>T2</code>
          </Badge>
          <Switch aria-label={t('dev.primitives.switch')} />
          <Input placeholder={t('dev.primitives.input')} className="max-w-xs" />
        </div>
        <Tabs defaultValue="a" className="mt-4">
          <TabsList>
            <TabsTrigger value="a">{t('dev.primitives.tabA')}</TabsTrigger>
            <TabsTrigger value="b">{t('dev.primitives.tabB')}</TabsTrigger>
          </TabsList>
          <TabsContent value="a" className="mt-2">
            <Panel>
              <p className="m-0">{t('dev.primitives.tabAContent')}</p>
            </Panel>
          </TabsContent>
          <TabsContent value="b" className="mt-2">
            <Panel>
              <p className="m-0">{t('dev.primitives.tabBContent')}</p>
            </Panel>
          </TabsContent>
        </Tabs>
      </Section>

      <Section id="code" title={t('dev.sections.code')}>
        <CodeBlock name="commitment.yaml" code={'kind: reserved_throughput\nprovider: azure_foundry\ncommitted_rate: "312.500000"\ncommitted_rate_currency: USD\nclause_refs:\n  - "MSA §4.2"'} labels={{ copy: t('dev.code.copy'), copied: t('dev.code.copied') }} />
        <p className="mt-4">
          {t('dev.cite.sentence')}
          <Cite n={1} refs={refs} />
          <Cite n={2} refs={refs} />
        </p>
        <CiteList refs={refs} />
      </Section>
    </Shell>
  )
}
