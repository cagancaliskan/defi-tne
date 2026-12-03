/* The Simple chart's words, resolved ONCE on the server and handed down as plain strings
   (charts spec §3.2, Appendix A).

   Every string is a message template read raw (`t.raw`) from messages/{en,tr}: the `{date}`,
   `{n}`, `{pct}` placeholders are filled by the component that draws them — a date with a
   <Stamp>, a count with fmt-v0 `count()`, a percentage with a <Figure>. So no digit is ever in a
   message (lint:copy), both locales print the same digits, and the client parts of the chart (the
   slider, the headline it moves, the table) need no translation hook and no namespace of their
   own in the browser's message pick (i18n/client-messages.ts).

   Pure and client-safe: types and one builder. `SeriesChart` passes a getter over next-intl's
   `getTranslations`; the unit tests pass one over the JSON files. */
import { DEFAULT_FIGURE_LABELS, type FigureLabels } from '@/components/figure/labels'
import type { TableLabels } from '@/components/app/data-table'

/** `raw(namespace, key)` — the untouched message (a string, or an object for a sub-tree). */
export type RawMessages = (namespace: 'charts' | 'index' | 'common', key: string) => unknown

export type SimpleWords = {
  /** charts.mode.toTechnical — "Technical chart" */
  toTechnical: string
  /** charts.mode.toSimple — "Simple chart" */
  toSimple: string
  /** charts.range.* */
  range: { label: string; months: string; years: string; ytd: string; all: string }
  /** charts.simple.* */
  since: string
  vsBelow: string
  vsAbove: string
  vsAt: string
  sliderLabel: string
  valueText: string
  scrubHint: string
  ariaSummary: string
  weekly: string
  /** charts.table.* */
  tableSummary: string
  colDate: string
  colValue: string
  colKind: string
  /** charts.legend.* */
  kindIndex: string
  kindAssessment: string
  suspended: string
  delisted: string
  /** charts.legend.revised — "revised", beside a restated day */
  revised: string
  /** charts.states.* */
  methodChanged: string
  assessmentsOnly: string
  thin: string
  /** index.shared.basedOn — "Based on {n} transactions from {m} counterparties." */
  basedOn: string
  /** index.shared.nTransactions — an observation's nLabel */
  nTransactions: string
  /** index.public.assessmentNote, index.public.historyLicensed */
  assessmentNote: string
  historyLicensed: string
  /** common.figure.* */
  figure: FigureLabels
  /** common.table.* (+ the quality legend the DataTable type still carries) */
  table: TableLabels
}

function str(raw: RawMessages, ns: 'charts' | 'index' | 'common', key: string): string {
  const v = raw(ns, key)
  if (typeof v !== 'string') throw new Error(`charts/simple: message ${ns}.${key} is not a string`)
  return v
}

/** Every word the Simple chart draws, from one getter. Throws on a missing key, so a renamed
 *  message fails the render rather than printing its path. */
export function simpleWords(raw: RawMessages): SimpleWords {
  const c = (k: string) => str(raw, 'charts', k)
  const figure = raw('common', 'figure') as Record<string, unknown> | undefined
  const table = raw('common', 'table') as Omit<TableLabels, 'qualityLegend'> | undefined
  if (!table || typeof table !== 'object') throw new Error('charts/simple: common.table is missing')
  const qualityLegend = figure?.qualityLegend
  return {
    toTechnical: c('mode.toTechnical'),
    toSimple: c('mode.toSimple'),
    range: { label: c('range.label'), months: c('range.months'), years: c('range.years'), ytd: c('range.ytd'), all: c('range.all') },
    since: c('simple.since'),
    vsBelow: c('simple.vsList.below'),
    vsAbove: c('simple.vsList.above'),
    vsAt: c('simple.vsList.at'),
    sliderLabel: c('simple.sliderLabel'),
    valueText: c('simple.valueText'),
    scrubHint: c('simple.scrubHint'),
    ariaSummary: c('simple.aria.summary'),
    weekly: c('simple.weekly'),
    tableSummary: c('table.summary'),
    colDate: c('table.colDate'),
    colValue: c('table.colValue'),
    colKind: c('table.colKind'),
    kindIndex: c('legend.index'),
    kindAssessment: c('legend.assessment'),
    suspended: c('legend.suspended'),
    delisted: c('legend.delisted'),
    revised: c('legend.revised'),
    methodChanged: c('states.methodChanged'),
    assessmentsOnly: c('states.assessmentsOnly'),
    thin: c('states.thin'),
    basedOn: str(raw, 'index', 'shared.basedOn'),
    nTransactions: str(raw, 'index', 'shared.nTransactions'),
    assessmentNote: str(raw, 'index', 'public.assessmentNote'),
    historyLicensed: str(raw, 'index', 'public.historyLicensed'),
    figure: { ...DEFAULT_FIGURE_LABELS, ...pickFigure(figure) },
    table: { ...table, qualityLegend: typeof qualityLegend === 'string' ? qualityLegend : '' },
  }
}

/** Only the FigureLabels keys — common.figure carries other words the figure family does not take. */
function pickFigure(f: Record<string, unknown> | undefined): Partial<FigureLabels> {
  if (!f) return {}
  const out: Partial<FigureLabels> = {}
  for (const k of Object.keys(DEFAULT_FIGURE_LABELS) as (keyof FigureLabels)[]) {
    const v = f[k]
    if (typeof v === 'string') out[k] = v
  }
  return out
}

/** The kind word of a day: "Index" or "Assessment (trade thresholds not met)". */
export function kindWord(words: Pick<SimpleWords, 'kindIndex' | 'kindAssessment'>, kind: 'index' | 'assessment'): string {
  return kind === 'index' ? words.kindIndex : words.kindAssessment
}
