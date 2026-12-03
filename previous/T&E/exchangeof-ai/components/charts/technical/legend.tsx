'use client'
/* The legend (spec §3.3.8): bare DOM text, top-left over the plot. No box, no blur, no
   translucent panel, no shadow — the price scale's top margin reserves its rows, so it never sits
   on the line (critique 2 C3). It is NOT a live region: it follows the crosshair, and a screen
   reader gets the same facts from the plot slider's value text instead.

     row 1   code · interval · the tracked day's kind · Value (or O H L C) · Δ · days · ↗
             — or, on a day only a compared series published, the date and "No publication on
             this day": never the previous day's value (critique 1 C5). Each price carries its
             unit (fmt-v0 has no bare form), so below 1280 px the row keeps C and Δ and leaves O,
             H and L to the Data window; on a phone it is one line: code, value, Δ (and the kind
             word on an assessment day, which is the exception worth reading)
     rows    each compared series: its identity dot beside its code, its value, its kind word;
             each price-pane indicator: its words, its values ("calculated"); eye · gear · ×
             (from md up; on a phone the row is read-only and Indicators / Compare hold them)
     panes   each own pane's row sits at the top of its pane: an indicator, Spread or Ratio,
             All <provider> transfers per week

   Every published value is a <FigureCell> of that day's observation (its tone, its title, the
   amber gate sees it) — a compared series' too, so an index day of it is amber in the text,
   which is true; an indicator value, a spread and a ratio are <Rate>s with the word
   "calculated" — derived, never amber, never called a price. Every change is a solid
   <BadgeDelta> with data-direction.

   CONTROLS. Each block of rows (the price pane's, each own pane's) is ONE Radix Toolbar: one tab
   stop, the arrows move between its eye, gear, × and maximise buttons. A row takes the pointer
   over its own words only (`w-fit`), so hovering the words shows its controls without the
   legend blocking the crosshair across the plot; the controls stay out of sight until then. A
   toggle keeps its name and says its state with `aria-pressed` ("Hide: MA 20", pressed). */
import { Eye, EyeOff, Maximize2, Minimize2, Settings2, X } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { IdentityMark } from '@/components/app/identity'
import { InlineLink } from '@/components/app/inline-link'
import { FigureCell } from '@/components/figure/figure-cell'
import { Rate } from '@/components/figure/rate'
import { BadgeDelta } from '@/components/ui/badge-delta'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { dec } from '@/domain/decimal'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Unit } from '@/lib/fmt/fmt-v0'
import { useWorkspace } from './context'
import { DELTA_TYPE, deltaText } from './header-row'
import { useStore } from './hooks'
import { IndicatorSettings } from './indicator-settings'
import { RATIO_DECIMALS, barChange, compareBarAt, isBucketType, trackedAt, type CompareModel, type IndicatorModel } from './model'
import { dayObservation, kindKey } from './observation'
import { Count, Day } from './text'
import { IndicatorText, Phrase, indicatorName } from './words'

/** The order a legend reads an indicator's lines in (MACD: line, signal, histogram). */
const LINE_ORDER = ['value', 'mid', 'upper', 'lower', 'macd', 'signal', 'hist']

/** An indicator's lines in reading order; the legend and the data window print them alike. */
export function readingOrder(ind: IndicatorModel): IndicatorModel['lines'] {
  return [...ind.lines].sort((a, b) => LINE_ORDER.indexOf(a.key) - LINE_ORDER.indexOf(b.key))
}

const iconBtn =
  'pointer-events-auto inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground max-md:size-11 [&_svg]:size-3.5'

/** Row controls: shown on hover or focus (always on a coarse pointer), not on a phone. */
const controls = 'flex items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-md:hidden [@media(pointer:coarse)]:opacity-100'

/** A legend row: it takes the pointer over its own words and controls only. */
const row = 'group pointer-events-auto flex w-fit max-w-full min-h-6 flex-wrap items-center gap-x-2 text-caption'

/** An indicator's value on one line, in its own terms. */
export function IndicatorValue({ ind, v, unit, decimals }: { ind: IndicatorModel; v: string | null; unit: Unit; decimals: number }) {
  if (v === null) return null
  switch (ind.spec.kind) {
    case 'rsi':
      return <Rate v={dec(v)} unit="count" decimals={0} />
    case 'roc':
      return <Rate v={dec(v)} unit="%" decimals={1} signed />
    case 'macd':
      return <Rate v={dec(v)} unit={unit} decimals={decimals} signed />
    case 'hv':
      return <Rate v={dec(v)} unit="%" decimals={2} />
    case 'drawdown':
      return <Rate v={dec(v)} unit="%" decimals={1} />
    case 'corr':
      // A coefficient has no unit of its own; the multiple sign is the closest fmt-v0 has (a bare
      // coefficient unit is the figure owner's to add). Unsigned: a negative one keeps its −.
      return <Rate v={dec(v)} unit="×" decimals={2} />
    default:
      return <Rate v={dec(v)} unit={unit} decimals={decimals} />
  }
}

/** Spread or Ratio at a bar, as the derived value it is. */
export function DerivedValue({ kind, v, unit, decimals }: { kind: 'spread' | 'ratio'; v: string | null; unit: Unit; decimals: number }) {
  if (v === null) return null
  return kind === 'ratio' ? <Rate v={dec(v)} unit="×" decimals={RATIO_DECIMALS} /> : <Rate v={dec(v)} unit={unit} decimals={decimals} signed />
}

/** Maximise this pane (the others fold to a sliver), or restore them all; drawn only when there
 *  is more than one pane. The maximised pane's button restores. */
function PaneButton({ pane }: { pane: number }) {
  const { state, dispatch, stores, t } = useWorkspace()
  const panes = useStore(stores.panes)
  if (panes.length < 2) return null
  const on = state.maximised === pane
  const label = on ? t('panel.restore') : t('panel.maximise')
  return (
    <Toolbar.Button type="button" data-pane-button={pane} data-focus-key="pane" className={iconBtn} aria-label={label} aria-pressed={on} onClick={() => dispatch({ type: 'maximise', pane: on ? null : pane })}>
      {on ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
    </Toolbar.Button>
  )
}

/** Correlation with no compared series on the chart: its words, and what it needs. */
function NeedsCompare({ ind }: { ind: IndicatorModel }) {
  const { t } = useWorkspace()
  return <Phrase t={t} k="ind.needsCompare" nodes={{ label: <IndicatorText parts={ind.parts} t={t} /> }} />
}

function IndicatorRow({ ind, at }: { ind: IndicatorModel; at: number | null }) {
  const pane = typeof ind.pane === 'number' ? ind.pane : null
  const { t, dispatch, props } = useWorkspace()
  const unit = props.primary.unit
  const decimals = props.primary.decimals
  const name = indicatorName(ind.parts, t)
  const hidden = !ind.spec.visible
  // A defined indicator can still have no value on the tracked bar (before its warm-up ends, or
  // after a reset, or on a day the primary did not publish): then the row prints its words
  // alone, never "calculated" beside nothing.
  const here = at !== null && ind.lines.some((l) => (l.values[at] ?? null) !== null)
  return (
    <div data-legend-indicator={ind.spec.uid} data-focus-row className={row}>
      <span className="text-muted-foreground">
        {ind.with === null ? <NeedsCompare ind={ind} /> : <IndicatorText parts={ind.parts} t={t} needs={!ind.defined} />}
      </span>
      {ind.with ? <code className="font-mono text-caption text-muted-foreground">{ind.with}</code> : null}
      {ind.defined && here && !hidden ? (
        <>
          {readingOrder(ind).map((l) => (
            <span key={l.key} className="text-foreground">
              <IndicatorValue ind={ind} v={l.values[at!] ?? null} unit={unit} decimals={decimals} />
            </span>
          ))}
          <span className="text-muted-foreground">{t('ind.calculatedTag')}</span>
        </>
      ) : null}
      {/* Below md the row is read-only: three 44 px targets per row would push the chart half
          way down a phone. Settings, hide and remove are one tap away in Indicators (ƒx), whose
          "On this chart" list has them at full size. */}
      <span className={controls}>
        <Toolbar.Button type="button" data-focus-key="hide" className={iconBtn} aria-label={`${t('indicators.hide')}: ${name}`} aria-pressed={hidden} onClick={() => dispatch({ type: 'setIndicatorVisible', uid: ind.spec.uid, visible: hidden })}>
          {hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Toolbar.Button>
        <Popover>
          <PopoverTrigger asChild>
            <Toolbar.Button type="button" data-focus-key="settings" className={iconBtn} aria-label={`${t('indicators.settings')}: ${name}`}>
              <Settings2 aria-hidden />
            </Toolbar.Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72">
            <IndicatorSettings spec={ind.spec} />
          </PopoverContent>
        </Popover>
        <Toolbar.Button type="button" data-focus-key="remove" className={iconBtn} aria-label={`${t('indicators.remove')}: ${name}`} onClick={() => dispatch({ type: 'removeIndicator', uid: ind.spec.uid })}>
          <X aria-hidden />
        </Toolbar.Button>
        {pane !== null ? <PaneButton pane={pane} /> : null}
      </span>
    </div>
  )
}

/** A compared series at the tracked slot: its identity dot and code, its published value (a
 *  <FigureCell> in its own unit), its kind — or, where it did not publish, the words. */
function CompareRow({ c, slot, resting }: { c: CompareModel; slot: number; resting: boolean }) {
  const { t, dispatch, commands, props, model } = useWorkspace()
  const i = compareBarAt(c, slot, resting)
  const day = i === null ? null : c.bars[i]!.close
  const hidden = !c.visible
  const rebased = (model.scale === 'pct' || model.scale === 'indexed') && c.baseDiffers && c.base
  return (
    <div data-legend-compare={c.code} data-focus-row className={row}>
      <IdentityMark instrument={c.instrument} />
      <code className={`font-mono text-caption font-medium ${hidden ? 'text-muted-foreground' : 'text-foreground'}`}>{c.code}</code>
      {day ? (
        <>
          <FigureCell o={dayObservation(day, c.unit, c.decimals, props.labels.nTransactions)} column={{ unit: c.unit, decimals: c.decimals }} where="chart:legend:compare" labels={props.labels} />
          <span className="text-muted-foreground">{t(kindKey(day))}</span>
        </>
      ) : (
        <span className="text-muted-foreground">{t('legend.noPublication')}</span>
      )}
      {rebased ? (
        <span className="text-muted-foreground">
          <Phrase t={t} k="legend.since" nodes={{ date: <Day t={c.base!.t} /> }} />
        </span>
      ) : null}
      <span className={controls}>
        <Toolbar.Button type="button" data-focus-key="hide" className={iconBtn} aria-label={`${t('indicators.hide')}: ${c.code}`} aria-pressed={hidden} onClick={() => dispatch({ type: 'hideCompare', code: c.code, hidden: !hidden })}>
          {hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Toolbar.Button>
        <Toolbar.Button type="button" data-focus-key="remove" className={iconBtn} aria-label={`${t('indicators.remove')}: ${c.code}`} onClick={() => commands.removeCompare(c.code)}>
          <X aria-hidden />
        </Toolbar.Button>
      </span>
    </div>
  )
}

/** Row 1: the tracked day, or the latest when nothing is tracked. */
function PrimaryRow({ bar: at, slot }: { bar: number | null; slot: number }) {
  const { props, model, obs, t } = useWorkspace()
  const tm = useTranslations('market-common')
  const p = props.primary
  if (at === null) {
    // A day only a compared series published: the date and the words, nothing carried over.
    const s = model.slots[slot]
    if (!s) return null
    return (
      <div data-legend-primary data-no-publication className="pointer-events-auto flex w-fit max-w-full flex-wrap items-baseline gap-x-2 gap-y-0.5 text-caption">
        <code className="font-mono text-caption font-medium text-foreground">{p.code}</code>
        <span className="text-muted-foreground max-md:hidden">{t(`interval.${model.interval}`)}</span>
        <span className="text-muted-foreground">
          <Day t={s.day} />
        </span>
        <span className="text-muted-foreground">{t('legend.noPublication')}</span>
      </div>
    )
  }
  const bar = model.bars[at]
  if (!bar) return null
  const candles = isBucketType(model.type)
  const column = { unit: p.unit, decimals: p.decimals }
  const change = barChange(model, at)
  const kind = candles ? (bar.candleKind === 'index' ? 'legend.index' : 'legend.assessment') : kindKey(bar.close)
  // `hide` folds a cell away at a width (the Data window prints every one of them).
  const cell = (label: string, day: typeof bar.close, key: string, hide = '') => (
    <span className={`flex items-baseline gap-1 ${hide}`}>
      <span className="text-muted-foreground">{label}</span>
      <FigureCell o={obs(day)} column={column} where={`chart:legend:${key}`} labels={props.labels} />
    </span>
  )
  // The week in progress rides on the same phrase, after a middle dot: two phrases side by side
  // would read as one ("…of the week week in progress").
  const partial = bar.partial && model.interval === 'week' ? ` · ${tm('chart.partialWeek')}` : ''
  return (
    <div data-legend-primary className="group pointer-events-auto flex w-fit max-w-full flex-wrap items-baseline gap-x-2 gap-y-0.5 text-caption">
      <code className="font-mono text-caption font-medium text-foreground">{p.code}</code>
      <span className="text-muted-foreground max-md:hidden">{t(`interval.${model.interval}`)}</span>
      <span className={`text-muted-foreground ${kind === 'legend.index' ? 'max-md:hidden' : ''}`}>{t(kind)}</span>
      {candles && bar.bucket ? (
        <>
          {cell(t('legend.open'), bar.bucket.o, 'o', 'max-xl:hidden')}
          {cell(t('legend.high'), bar.bucket.h, 'h', 'max-xl:hidden')}
          {cell(t('legend.low'), bar.bucket.l, 'l', 'max-xl:hidden')}
          {cell(t('legend.close'), bar.bucket.c, 'c')}
        </>
      ) : (
        cell(t('legend.value'), bar.close, 'value')
      )}
      {change ? <BadgeDelta variant="solid" deltaType={DELTA_TYPE[change.direction]} value={deltaText(change.diff, change.pct, p.unit, p.decimals)} data-direction={change.direction} /> : null}
      {bar.bucket ? (
        <span className="text-muted-foreground max-md:hidden">
          {candles ? (
            <Phrase t={t} k={bar.bucket.days === 1 ? 'legend.oneDay' : 'legend.days'} nodes={{ n: <Count n={bar.bucket.days} /> }} />
          ) : (
            t('legend.endOfPeriod', { period: t(`legend.period.${model.interval}`) })
          )}
          {partial}
        </span>
      ) : (
        <span className="text-muted-foreground max-md:hidden">
          <Day t={bar.close.t} />
        </span>
      )}
      {candles ? (
        <span className="pointer-events-auto max-md:hidden">
          <InlineLink native href={`${props.methodHref}#candles-v0`} arrow="↗">
            {t('legend.range')}
          </InlineLink>
        </span>
      ) : null}
      <span className={`${controls} self-center`}>
        <PaneButton pane={0} />
      </span>
    </div>
  )
}

/** The Spread or Ratio pane's row: both codes, the value at the bar, "calculated". */
function DerivedRow({ at }: { at: number | null }) {
  const { model, props, t } = useWorkspace()
  const d = model.derived
  if (!d) return null
  const v = at === null ? null : (d.values[at] ?? null)
  return (
    <div data-legend-derived={d.kind} className={row}>
      <span className="text-muted-foreground">
        <Phrase t={t} k={d.kind === 'spread' ? 'compare.spreadOf' : 'compare.ratioOf'} nodes={{ a: <code className="font-mono">{d.a}</code>, b: <code className="font-mono">{d.b}</code> }} />
      </span>
      {v !== null ? (
        <>
          <span className="text-foreground">
            <DerivedValue kind={d.kind} v={v} unit={props.primary.unit} decimals={props.primary.decimals} />
          </span>
          <span className="text-muted-foreground">{t('ind.calculatedTag')}</span>
        </>
      ) : null}
      <span className={controls}>
        <PaneButton pane={d.pane} />
      </span>
    </div>
  )
}

/** The activity pane's row: All <provider> transfers per week, and the week's count. */
function ActivityRow({ at }: { at: number | null }) {
  const { model, t } = useWorkspace()
  const tc = useTranslations('common')
  const tm = useTranslations('market-common')
  const a = model.activity
  if (!a) return null
  const c = at === null ? null : (a.values[at] ?? null)
  return (
    <div data-legend-activity className={row}>
      <span className="text-muted-foreground">{t('ind.activity', { provider: tc(`provider.${a.provider}`) })}</span>
      {c ? (
        <>
          <span className="text-foreground">
            <Count n={c.c} />
          </span>
          {c.open ? <span className="text-muted-foreground">{tm('chart.partialWeek')}</span> : null}
        </>
      ) : null}
      <span className={controls}>
        <PaneButton pane={a.pane} />
      </span>
    </div>
  )
}

/** The legend over the price pane, and one row at the top of each own pane. */
export function Legend() {
  const { model, stores, state, t } = useWorkspace()
  const tc = useTranslations('common')
  const liveBar = useStore(stores.track)
  const liveSlot = useStore(stores.slot)
  // HOLD while the pointer is on a row. The engine clears its crosshair as the pointer leaves the
  // canvas for a row, and the legend would jump back to the latest day — changing the row's width
  // and moving its × out from under the pointer. So the last day the crosshair was on is held
  // (stored during render, only when it moves) and read while a row is hovered.
  const [held, setHeld] = useState<{ bar: number | null; slot: number | null }>({ bar: null, slot: null })
  if ((liveBar !== null || liveSlot !== null) && (held.bar !== liveBar || held.slot !== liveSlot)) setHeld({ bar: liveBar, slot: liveSlot })
  const [hover, setHover] = useState(false)
  const tracked = hover ? held.bar : liveBar
  const slotTracked = hover ? held.slot : liveSlot
  const pointer = {
    onPointerOver: () => setHover(true),
    onPointerOut: (e: PointerEvent<HTMLDivElement>) => {
      if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setHover(false)
    },
  }
  // The price-pane legend's height (it wraps on a narrow plot): the price scale's top margin
  // keeps the line below it.
  const block = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = block.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => stores.legend.set(Math.ceil(el.getBoundingClientRect().height)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [stores])
  const panes = useStore(stores.panes)
  // A folded pane (another is maximised) has no room for its words.
  const folded = (pane: number) => state.maximised !== null && state.maximised !== pane && state.maximised < panes.length
  const resting = slotTracked === null && tracked === null
  const here = trackedAt(model, slotTracked ?? (tracked === null ? null : (model.slotOfBar[tracked] ?? null)))
  const at = here.bar
  const price = model.indicators.filter((i) => i.pane === 'price' || i.pane === 'hidden')
  const own = model.indicators.filter((i) => typeof i.pane === 'number')
  const paneTop = (pane: number) => (folded(pane) ? undefined : panes[pane])
  return (
    <>
      <Toolbar.Root ref={block} {...pointer} aria-label={t('indicators.onChart')} data-legend hidden={folded(0)} className="pointer-events-none absolute top-1.5 left-2 z-[1] flex max-w-[calc(100%-6rem)] flex-col gap-0.5">
        <PrimaryRow bar={at} slot={here.slot} />
        {model.compare.map((c) => (
          <CompareRow key={c.code} c={c} slot={here.slot} resting={resting} />
        ))}
        {price.map((ind) => (
          <IndicatorRow key={ind.spec.uid} ind={ind} at={at} />
        ))}
      </Toolbar.Root>
      {own.map((ind) => {
        const box = paneTop(ind.pane as number)
        if (!box) return null
        return (
          <Toolbar.Root key={ind.spec.uid} {...pointer} aria-label={indicatorName(ind.parts, t)} data-legend-pane={ind.pane} className="pointer-events-none absolute left-2 z-[1] max-w-[calc(100%-6rem)]" style={{ top: box.top + 4 }}>
            <IndicatorRow ind={ind} at={at} />
          </Toolbar.Root>
        )
      })}
      {model.derived && paneTop(model.derived.pane) ? (
        <Toolbar.Root {...pointer} aria-label={t(model.derived.kind === 'spread' ? 'compare.spread' : 'compare.ratio')} data-legend-pane={model.derived.pane} className="pointer-events-none absolute left-2 z-[1] max-w-[calc(100%-6rem)]" style={{ top: paneTop(model.derived.pane)!.top + 4 }}>
          <DerivedRow at={at} />
        </Toolbar.Root>
      ) : null}
      {model.activity && paneTop(model.activity.pane) ? (
        <Toolbar.Root {...pointer} aria-label={t('ind.activity', { provider: tc(`provider.${model.activity.provider}`) })} data-legend-pane={model.activity.pane} className="pointer-events-none absolute left-2 z-[1] max-w-[calc(100%-6rem)]" style={{ top: paneTop(model.activity.pane)!.top + 4 }}>
          <ActivityRow at={at} />
        </Toolbar.Root>
      ) : null}
    </>
  )
}
