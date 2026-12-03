'use client'
/* The data window (spec §3.3.8, desktop only — on a phone the legend under a long-press is the
   data window): everything we know about the tracked day, or the latest when nothing is tracked.
     · the date (UTC), Value or O/H/L/C as <FigureCell>s, the kind word — or, on a day only a
       compared series published, the date and "No publication on this day";
     · `index.shared.basedOn` with {n}, {m} and "{pairs} pairs", every count through <Count>;
     · a week still in progress, in words (its candle is at half strength);
     · the published stamp and, if revised, the revised stamp and its reason;
     · the methodology version (a code, never translated);
     · each compared series that day, as a <FigureCell> in its own unit with its kind;
     · each indicator, Spread or Ratio with "calculated"; the week's transfers; the list rate. */
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { IdentityMark } from '@/components/app/identity'
import { FigureCell } from '@/components/figure/figure-cell'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { fill } from '@/components/figure/labels'
import { dec } from '@/domain/decimal'
import { stepAt } from '@/lib/charts/shape'
import { useWorkspace } from '../context'
import { useStore } from '../hooks'
import { DerivedValue, IndicatorValue, readingOrder } from '../legend'
import { compareBarAt, isBucketType, trackedAt } from '../model'
import { dayObservation, kindKey } from '../observation'
import { Count, Day, S, Slots } from '../text'
import { IndicatorText, Phrase } from '../words'
import { Facts, PanelHeading } from './facts'

type Row = { key: string; label: ReactNode | null; value: ReactNode }

export function DataWindow() {
  const { props, model, stores, obs, t } = useWorkspace()
  const tm = useTranslations('market-common')
  const tc = useTranslations('common')
  const tracked = useStore(stores.track)
  const slotTracked = useStore(stores.slot)
  const resting = tracked === null && slotTracked === null
  const here = trackedAt(model, slotTracked ?? (tracked === null ? null : (model.slotOfBar[tracked] ?? null)))
  const p = props.primary
  const at = here.bar
  const bar = at === null ? null : model.bars[at]
  const column = { unit: p.unit, decimals: p.decimals }
  const cell = (d: NonNullable<typeof bar>['close'], key: string) => <FigureCell o={obs(d)} column={column} where={`chart:data:${key}`} labels={props.labels} />

  const primaryRows: Row[] = []
  if (!bar) {
    const s = model.slots[here.slot]
    if (!s) return null
    primaryRows.push({ key: 'date', label: t('table.colDate'), value: <Day t={s.day} /> }, { key: 'none', label: null, value: t('legend.noPublication') })
  } else {
    const day = bar.close
    const revision = p.events.find((e) => e.kind === 'revision' && e.t === day.t)
    primaryRows.push(
      { key: 'date', label: t('table.colDate'), value: bar.bucket ? <span><Day t={bar.bucket.o.t} /> – <Day t={bar.close.t} /></span> : <Day t={day.t} /> },
      ...(bar.bucket && isBucketType(model.type)
        ? [
            { key: 'o', label: t('legend.open'), value: cell(bar.bucket.o, 'o') },
            { key: 'h', label: t('legend.high'), value: cell(bar.bucket.h, 'h') },
            { key: 'l', label: t('legend.low'), value: cell(bar.bucket.l, 'l') },
            { key: 'c', label: t('legend.close'), value: cell(bar.bucket.c, 'c') },
          ]
        : [{ key: 'value', label: t('legend.value'), value: cell(day, 'value') }]),
      { key: 'kind', label: t('table.colKind'), value: t(kindKey(day)) },
      // A week that holds today is still open: its candle is drawn at half strength, and this says why.
      ...(bar.partial && model.interval === 'week' ? [{ key: 'partial', label: null, value: tm('chart.partialWeek') }] : []),
      {
        key: 'sample',
        label: null,
        value: (
          <span className="flex flex-col">
            <Slots text={fill(props.labels.basedOn, { n: S[0], m: S[1] })} slots={{ [S[0]]: <Count n={day.n} />, [S[1]]: <Count n={day.cp} /> }} />
            <Phrase t={t} k="panel.pairs" nodes={{ pairs: <Count n={Math.min(day.pairs, day.n)} /> }} />
          </span>
        ),
      },
      { key: 'published', label: t('panel.published'), value: <Stamp iso={day.publishedAt} /> },
      ...(day.revisedAt
        ? [{ key: 'revised', label: t('legend.revised'), value: revision && revision.kind === 'revision' && revision.reason ? <Phrase t={t} k="legend.revisedOn" values={{ reason: revision.reason }} nodes={{ date: <Stamp iso={day.revisedAt} /> }} /> : <Phrase t={t} k="panel.revisedAt" nodes={{ date: <Stamp iso={day.revisedAt} /> }} /> }]
        : []),
      { key: 'method', label: t('panel.method'), value: <code className="font-mono text-caption">{day.mv}</code> },
    )
  }

  const compareRows: Row[] = model.compare.map((c) => {
    const i = compareBarAt(c, here.slot, resting)
    const d = i === null ? null : c.bars[i]!.close
    return {
      key: `cmp-${c.code}`,
      label: (
        <span className="flex items-center gap-1.5">
          <IdentityMark instrument={c.instrument} />
          <code className="font-mono text-caption">{c.code}</code>
        </span>
      ),
      value: d ? (
        <span className="flex flex-wrap items-baseline gap-x-2">
          <FigureCell o={dayObservation(d, c.unit, c.decimals, props.labels.nTransactions)} column={{ unit: c.unit, decimals: c.decimals }} where="chart:data:compare" labels={props.labels} />
          <span className="text-caption text-muted-foreground">{t(kindKey(d))}</span>
          {i !== null && c.bars[i]!.close.t !== model.slots[here.slot]?.day && resting ? <span className="text-caption text-muted-foreground"><Day t={d.t} /></span> : null}
        </span>
      ) : (
        t('legend.noPublication')
      ),
    }
  })

  const calc = (node: ReactNode) => (
    <span className="flex flex-wrap items-baseline gap-x-2">
      {node}
      <span className="text-caption text-muted-foreground">{t('ind.calculatedTag')}</span>
    </span>
  )
  const derivedRows: Row[] = []
  if (at !== null) {
    for (const ind of model.indicators.filter((i) => i.defined && i.spec.visible)) {
      if (!ind.lines.some((l) => (l.values[at] ?? null) !== null)) continue
      derivedRows.push({ key: `ind-${ind.spec.uid}`, label: <IndicatorText parts={ind.parts} t={t} />, value: calc(readingOrder(ind).map((l) => <IndicatorValue key={l.key} ind={ind} v={l.values[at] ?? null} unit={p.unit} decimals={p.decimals} />)) })
    }
    const d = model.derived
    const dv = d ? (d.values[at] ?? null) : null
    if (d && dv !== null) derivedRows.push({ key: 'derived', label: <Phrase t={t} k={d.kind === 'spread' ? 'compare.spreadOf' : 'compare.ratioOf'} nodes={{ a: <code className="font-mono">{d.a}</code>, b: <code className="font-mono">{d.b}</code> }} />, value: calc(<DerivedValue kind={d.kind} v={dv} unit={p.unit} decimals={p.decimals} />) })
    const a = model.activity
    const ac = a ? (a.values[at] ?? null) : null
    /* The week still open carries no count (SECURITY-R2 SEC2-043, 0051), so its point is a gap:
       on that bar the row says why instead of vanishing (B1-R). */
    const openWeek = a && !ac && bar?.partial === true && model.interval === 'week'
    if (a && ac) derivedRows.push({ key: 'activity', label: t('ind.activity', { provider: tc(`provider.${a.provider}`) }), value: <span className="flex flex-wrap items-baseline gap-x-2"><Count n={ac.c} />{ac.open ? <span className="text-caption text-muted-foreground">{tm('chart.partialWeek')}</span> : null}</span> })
    else if (a && openWeek) derivedRows.push({ key: 'activity', label: t('ind.activity', { provider: tc(`provider.${a.provider}`) }), value: <span className="text-caption text-muted-foreground" data-open-week-count="">{tm('activity.openWeekCount')}</span> })
    const step = props.listRate && props.listRate.unit === p.unit && props.listRate.currency === p.currency && bar ? stepAt(props.listRate.points, bar.close.t) : null
    if (step && step.kind !== 'estimate') derivedRows.push({ key: 'listRate', label: t('ind.listRate'), value: <Rate v={dec(step.v)} unit={p.unit} decimals={p.decimals} /> })
  }

  return (
    <div data-panel="data" className="flex flex-col">
      <PanelHeading>{t('panel.data')}</PanelHeading>
      <Facts rows={[...primaryRows, ...compareRows, ...derivedRows]} />
    </div>
  )
}
