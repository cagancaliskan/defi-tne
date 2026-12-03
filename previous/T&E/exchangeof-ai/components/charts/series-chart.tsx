/* <SeriesChart> — the one entry point for a price chart (charts spec §3.1). Server component.

   In order of precedence:
     1. `chart.ok === false`            → nothing at all. The page keeps today's headline Panel
                                          and prints its one access line in its own footer
                                          (lib/charts/entitlement.ts `accessLine`); there is no
                                          "refused" chart (critique 1 D3).
     2. fewer than 6 published days     → <ChartThin>: the days as a list and one sentence.
     3. mode 'simple', or Technical is  → <SimpleChart>: the server SVG with its slider.
        not available here
     4. mode 'technical'                → <TechnicalIsland>: lightweight-charts, a client island
                                          reached only through its dynamic import.

   THE MARKUP CONTRACT (e2e reads it): the root is
     <section data-chart="price" data-mode="simple|technical|thin" data-series="<code>"
              data-points="<published days sent>" data-audience="<audience>" [data-band]>
   and the Technical workspace inside adds `data-engine="lwc"`. In Technical the root takes the full
   height of what holds it from md up (the page renders `<Shell fit width="full">`, spec C3), so
   the workspace's own `h-full` has something to fill.

   WHAT IT NEVER WIDENS. It draws only what the payloads hold, and the payloads hold only what
   `chartFor` (lane A) entitled. Two rules are repeated here as defence in depth, because a prop
   mistake on a page must not become a disclosure:
     · the p10–p90 band is drawn only on the Index page (`surface="index"`), only with
       `capabilities.band`, and only from a staff payload built for index staff or the regulator
       (C6: a customer never sees a percentile);
     · Save/Copy image is refused whenever a staff or sample layer is present (C14).
   The island receives exactly what TechnicalProps names, and Simple only the range (§7.2).

   The words are read here, once, with `getTranslations` — the chart's client parts receive plain
   strings and need no message namespace of their own. <ChartModeMemory> rides along in both modes,
   so a click on either mode link is remembered on the device. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/routing'
import { observationsOf, MIN_OBSERVATIONS } from '@/lib/charts/shape'
import type { ChartCapabilities, ChartMode, ChartPayload, ChartResult, ChartView, ComparableSeries, CountPoint, FixingPoint, IsoDate, StaffPoint, StepPoint } from '@/lib/charts/types'
import { ChartModeMemory } from './chart-mode-memory'
import { ChartThin } from './simple/chart-thin'
import { SimpleChart } from './simple/simple-chart'
import { simpleWords, type RawMessages, type SimpleWords } from './simple/words'
import { TechnicalIsland, type TechnicalLabels } from './technical/technical-island'

export type SeriesChartProps = {
  /** chartFor(viewer, { id: 'index.fixing', key }) */
  chart: ChartResult<FixingPoint>
  /** resolveChartMode(...) — §4.2 */
  mode: ChartMode
  /** parseChartView(searchParams), reconciled (reconcileChartView) */
  view: ChartView
  surface: 'series' | 'index'
  overlays?: { staff?: ChartResult<StaffPoint>; sample?: ChartResult<CountPoint>; listRate?: ChartResult<StepPoint>; activity?: ChartResult<CountPoint> }
  /** ≤ 3, Technical only, from view.compare */
  compare?: ChartResult<FixingPoint>[]
  comparable?: ComparableSeries[]
  capabilities: ChartCapabilities
  /** clock().today() on the server */
  today: IsoDate
  locale: Locale
  /** `/${locale}${routes.method}` */
  methodHref: string
  /** routes.series(code) or routes.index.series(id), locale-less */
  hrefBase: string
  /** common.figure.* and index.shared.{basedOn,nTransactions}; read here when omitted. */
  labels?: TechnicalLabels
  /** Server-rendered content for Technical's Details panel (the page's mix). */
  details?: ReactNode
}

const payloadOf = <P,>(r: ChartResult<P> | undefined): ChartPayload<P> | undefined => (r && r.ok ? r.payload : undefined)

/** Every word the chart draws, for `locale`, from the three namespaces it reads. */
export async function chartWords(locale: Locale): Promise<SimpleWords> {
  const [charts, index, common] = await Promise.all([
    getTranslations({ locale, namespace: 'charts' }),
    getTranslations({ locale, namespace: 'index' }),
    getTranslations({ locale, namespace: 'common' }),
  ])
  const by = { charts, index, common } as unknown as Record<'charts' | 'index' | 'common', { raw: (key: string) => unknown }>
  const raw: RawMessages = (ns, key) => by[ns].raw(key)
  return simpleWords(raw)
}

export async function SeriesChart(props: SeriesChartProps) {
  const { chart, capabilities } = props
  if (!chart.ok) return null
  const primary = chart.payload
  const days = observationsOf(primary.points)
  const words = await chartWords(props.locale)
  const labels: TechnicalLabels = props.labels ?? { ...words.figure, basedOn: words.basedOn, nTransactions: words.nTransactions }

  // Index staff layers: only for the index audience, only on the Index page.
  const staffPayload = payloadOf(props.overlays?.staff)
  const staff = props.surface === 'index' && staffPayload && (staffPayload.audience === 'index' || staffPayload.audience === 'regulator') ? staffPayload : undefined
  const samplePayload = payloadOf(props.overlays?.sample)
  const sample = props.surface === 'index' && samplePayload && (samplePayload.audience === 'index' || samplePayload.audience === 'regulator') ? samplePayload : undefined
  const bandOn = capabilities.band && staff !== undefined
  const listRate = payloadOf(props.overlays?.listRate)
  const caps: ChartCapabilities = staff || sample ? { ...capabilities, snapshot: false, stamp: null, band: bandOn } : { ...capabilities, band: bandOn }

  const mode: 'thin' | ChartMode = days < MIN_OBSERVATIONS ? 'thin' : props.mode === 'technical' && caps.technical ? 'technical' : 'simple'

  let body: ReactNode
  if (mode === 'thin') {
    body = <ChartThin payload={primary} words={words} labels={labels} methodHref={props.methodHref} />
  } else if (mode === 'technical') {
    body = (
      <TechnicalIsland
        primary={primary}
        staff={staff}
        sample={sample}
        compare={(props.compare ?? []).map(payloadOf).filter((p): p is ChartPayload<FixingPoint> => p !== undefined)}
        comparable={props.comparable ?? []}
        listRate={listRate}
        activity={payloadOf(props.overlays?.activity)}
        view={props.view}
        today={props.today}
        locale={props.locale}
        capabilities={caps}
        labels={labels}
        methodHref={props.methodHref}
        hrefBase={props.hrefBase}
        details={props.details}
      />
    )
  } else {
    const band = bandOn
      ? staff!.points.filter((p) => p.publishedAt !== null && p.lo !== null && p.hi !== null).map((p) => ({ t: p.t, lo: p.lo!, hi: p.hi! }))
      : undefined
    body = <SimpleChart payload={primary} view={props.view} today={props.today} hrefBase={props.hrefBase} methodHref={props.methodHref} words={words} labels={labels} band={band} listRate={listRate} />
  }

  return (
    <section data-chart="price" data-mode={mode} data-series={primary.code} data-points={days} data-audience={primary.audience} data-band={bandOn && mode !== 'thin' ? '' : undefined} className={mode === 'technical' ? 'min-h-0 min-w-0 md:h-full' : 'min-w-0'}>
      {mode !== 'thin' ? <ChartModeMemory /> : null}
      {body}
    </section>
  )
}
