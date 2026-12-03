'use client'
/* <Workspace> — the Technical chart (spec §3.3). Loaded ONLY through technical-island.tsx's
   dynamic import (`ssr: false`), so this module, the engine it imports and lightweight-charts
   never reach a reader who stays on Simple, and never run on the server.

     header row 48 · top bar 40 · [ rail | plot | right panel | icon column ] · range bar 36

   THE TWO RAILS START CLOSED (Round 4 · D8, 11 Oct 2026). The drawing rail and the panels' icon
   column are drawn only after the reader opens them from the top bar — Draw and Panels, each a
   pressed toggle — so the first screen is the chart and its one toolbar: 43 controls at 1440
   were a cockpit, and most readers never draw. Arming a tool from the keyboard (⌥T and the rest)
   opens the rail, so the armed tool is always seen pressed; closing Panels closes the panel too.
   Below 768 nothing changes: ⋯ › Draw and the panel items open their bottom sheets.

   STATE is a pure reducer (state.ts: invariants, undo/redo). It starts from the defaults, then
   the layout stored on this device (layout-store.ts, zod-checked), then the link. It is mirrored
   to the URL with `history.replaceState` through `getPathname` (the locale prefix survives, no
   server round trip), and written back to the device 400 ms after it settles. A compared series
   is the one thing the URL holds that the browser cannot compute: adding or removing one goes
   through the router (`cmp`), the server re-checks it against what this reader may read and
   sends its payload, and this component — whose key does not change — keeps its engine.

   THE ENGINE is a plain object in a ref (engine/engine.ts): created in an effect, destroyed in its
   cleanup (Strict Mode's double mount is safe), fed by `render(view)` from an effect. What it
   reports many times a second goes to small stores (hooks.ts), so a mouse move re-renders the
   legend, not this component. THE DRAWING TOOLS' pointer controller (drawings/controller.ts)
   lives beside it: it reads the latest state at event time and repaints previews through the
   engine's scene, so a drag never re-renders React.

   ONE LIVE REGION, polite, for mode, interval, scale and notice changes only. Keys act only
   while focus is inside the workspace, through the guard in keys.ts.

   FOCUS IS NEVER DROPPED TO <body> (WCAG 2.4.3; every chart key would stop working there):
     · a pointer-down on the canvas focuses the plot (`tabIndex=-1`), so Delete, Esc, Alt-letters
       and ⌘Z keep working after a click on the chart or on a drawing;
     · a control that removes its own row (a legend ×, a drawing's Delete, Objects, Compare) hands
       focus to the same control on the next row, else the previous, else back to the chart — the
       plot slider after a keyboard press, the plot after a pointer press (`rescue`);
     · a dialog or sheet with no trigger of its own (Indicators, the confirms, the phone sheets)
       returns focus to what opened it — a menu item's MENU TRIGGER, since the item closes with
       its menu — or to the chart when that is gone (`focus.restore`). */
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { ConfirmReset } from './confirm'
import { Ctx, type Commands, type WorkspaceCtx } from './context'
import { DrawingController } from './drawings/controller'
import { measureFacts, moveDrawing } from './drawings/geometry'
import { CLICKS, defaultStyle, drawingFrom, movesInPrice, movesInTime, nextDrawingId, type ToolKind } from './drawings/tools'
import { ChartEngine, type EngineView, type ChartPoint } from './engine/engine'
import type { DrawScene } from './engine/primitives/drawings'
import { HeaderRow } from './header-row'
import { createStores, useChartTheme, useCoarsePointer, useFullscreen, useNarrow, useReducedMotion, useStore } from './hooks'
import { IndicatorsDialog } from './indicators-dialog'
import { commandFor, targetOf } from './keys'
import { clearLayout, readLayout, readSets, writeLayout, writeSets, type StoreStatus } from './layout-store'
import { anchorOfPoint, buildModel, transformer, untransformer, windowBars, type ChartModel } from './model'
import { dayObservation, kindKey } from './observation'
import { NoticeWords, Plot, PlotSlider } from './plot'
import type { TechnicalProps } from './props'
import { DrawSheet, Rail } from './rail'
import { CompareSheet } from './compare'
import { RangeBar } from './range-bar'
import { PanelSheet, RightPanel } from './right-panel'
import { copyImage as copyImageBlob, copyText, download, stampedBlob } from './snapshot'
import { assignCompareSlots, defaultState, initHistory, initialState, layoutOf, reducer, refOf, viewOf, type Facts, type WorkspaceState } from './state'
import { TopBar } from './top-bar'
import { ScaleText } from './controls'
import { priceStep } from './drawings/controller'
import { indicatorLabel } from '@/lib/charts/labels'
import { LAYOUT_LIMITS, LAYOUT_VERSION, type Anchor, type Drawing, type SavedSets } from '@/lib/charts/layout-schema'
import { allPositive, baseOf, defaultRange, plain, publishedOf, rangeWindow } from '@/lib/charts/shape'
import { seriesChartHref } from '@/lib/charts/url'
import { dec, type Decimal } from '@/domain/decimal'
import { EM_DASH, count, dateOnly, display, pct, stamp as stampOf, withUnit } from '@/lib/fmt/fmt-v0'
import { plotDate, plotLabel, plotNum, plotPct, plotY } from '@/lib/fmt/plot'
import { getPathname, useRouter } from '@/i18n/navigation'
import { useChartsT, type ChartsT } from './words'
import { RANGES, type PanelTab, type Range } from '@/lib/charts/types'

const SAVE_DELAY = 400

/** What the reducer checks, from the loaded data: Log needs every loaded value above zero; %
 *  and Indexed need the base of the base range above zero (the base moves with the range);
 *  compared series count toward the price pane, and their units decide % and Spread. */
function factsOf(props: TechnicalProps): Facts {
  const p = props.primary
  const published = publishedOf(p.points)
  const first = published[0]?.t ?? props.today
  const pctByRange = Object.fromEntries(
    RANGES.map((r) => {
      const base = baseOf(published, rangeWindow(r, props.today, first).from)
      return [r, !!base && dec(base.v).gt(0)]
    }),
  ) as Record<Range, boolean>
  const loaded = [...p.points, ...props.compare.flatMap((c) => c.points)]
  const same = (c: { unit: string; currency: string | null }) => c.unit === p.unit && c.currency === p.currency
  const b0 = props.compare[0]
  return {
    logAllowed: allPositive(loaded),
    pctAllowed: false,
    pctByRange,
    compared: props.compare.length,
    mixedUnits: props.compare.some((c) => !same(c)),
    spreadAllowed: !!b0 && same(b0),
    activity: !!props.activity,
    panesTaken: 0,
  }
}

/** The canvas's words for drawings: digits through lib/fmt (plot.ts, fmt-v0), words from `charts`.
 *  A level prints in the price scale's own terms — a price on Auto and Log, a % on %, a number on
 *  Indexed — so a tag never disagrees with the axis it sits on. */
function canvasWords(t: ChartsT, model: ChartModel, tf: (v: string) => string, publishedDays: readonly string[]) {
  return {
    price: (p: string) => {
      const v = plotY(tf(p))
      return model.scale === 'pct' ? plotPct(v) : model.scale === 'indexed' ? plotNum(v, 2) : plotLabel(v, model.unit, model.decimals)
    },
    level: (l: string) => pct(dec(l).times(100), 1),
    readout: (a: Anchor, b: Anchor) => {
      const f = measureFacts(a, b, publishedDays)
      const days = t(f.days === 1 ? 'measure.daysOne' : 'measure.days', { n: count(f.days) })
      const pub = t(f.published === 1 ? 'measure.publishedOne' : 'measure.published', { n: count(f.published) })
      const change = withUnit(f.change, model.unit, model.decimals, true)
      return `${t('measure.readout', { change, pct: f.pct === null ? EM_DASH : withUnit(f.pct, '%', 1, true), days })} · ${pub}`
    },
  }
}

type Latest = { state: WorkspaceState; model: ChartModel; tf: (v: string) => string; untf: (v: Decimal) => Decimal; scene: Omit<DrawScene, 'draft' | 'measure'> | null; measure: { a: Anchor; b: Anchor } | null }
type Live = { draft: Drawing | null; measure: { a: Anchor; b: Anchor } | null }

/** Repaint the drawings: the committed scene, the draft and the measure being placed. */
function paintScene(engine: ChartEngine | null, L: Latest | null, live: Live): void {
  if (!L || !engine || !L.scene) return
  engine.setScene({ ...L.scene, draft: live.draft, measure: live.measure ?? L.measure })
}

// ── focus (see the header) ────────────────────────────────────────────────────────────────

/** A row a control can remove itself from, and the control's name inside it: the same control
 *  on the next row takes focus when this row goes. */
const ROW = '[data-focus-row]'
/** An open popover or dialog: focus lost inside one stays inside it. */
const BOX = '[role="dialog"],[data-radix-popper-content-wrapper]'
const TABBABLE = 'input:not([disabled]),button:not([disabled]),[href],[tabindex]:not([tabindex="-1"])'

type Seen = { el: HTMLElement; list: Element | null; at: number; key: string | null; box: Element | null; keyboard: boolean }

/** Focus that arrived from the keyboard (a pointer press does not match `:focus-visible`). */
function byKeyboard(el: Element): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}

function seenOf(el: HTMLElement): Seen {
  const row = el.closest(ROW)
  const list = row?.parentElement ?? null
  const rows = list ? Array.from(list.querySelectorAll(`:scope > ${ROW}`)) : []
  return { el, list, at: row ? rows.indexOf(row) : -1, key: el.getAttribute('data-focus-key'), box: el.closest(BOX), keyboard: byKeyboard(el) }
}

/** After a commit: the focused control is gone and focus fell to <body> — put it somewhere true.
 *  A control whose whole popover or dialog closed is left alone: that surface hands focus back
 *  itself (its trigger, or `focus.restore`), a moment later. */
function rescue(s: Seen, back: (keyboard: boolean) => void): void {
  const now = document.activeElement
  if (now && now !== document.body && now.isConnected) return
  if (s.box && !s.box.isConnected) return
  if (s.list?.isConnected && s.key) {
    const rows = Array.from(s.list.querySelectorAll(`:scope > ${ROW}`))
    const next = rows[Math.min(s.at, rows.length - 1)]?.querySelector<HTMLElement>(`[data-focus-key="${s.key}"]`)
    if (next) return next.focus({ preventScroll: true })
  }
  const first = s.box?.isConnected ? s.box.querySelector<HTMLElement>(TABBABLE) : null
  if (first) return first.focus({ preventScroll: true })
  back(s.keyboard)
}

export function Workspace(props: TechnicalProps) {
  const t = useChartsT()
  const p = props.primary
  const theme = useChartTheme()
  const reducedMotion = useReducedMotion()
  const narrow = useNarrow()
  const coarse = useCoarsePointer()
  const fs = useFullscreen()
  const router = useRouter()

  // ── state ───────────────────────────────────────────────────────────────────────────────
  const [boot] = useState(() => {
    const got = readLayout(props.capabilities.viewerKey, p.code)
    const range = props.view.range ?? defaultRange(p.points, props.today)
    const present = initialState({ view: props.view, stored: got.layout, range })
    return { history: initHistory(present, factsOf(props)), storage: got.status }
  })
  const [history, dispatch] = useReducer(reducer, boot.history)
  const state = history.present

  // The data can change under a mounted workspace (a compared series added or removed through the
  // router): the reducer's facts follow it, during render, as React's "previous props" pattern.
  const facts = factsOf(props)
  const factsKey = JSON.stringify(facts)
  const [seenFacts, setSeenFacts] = useState(factsKey)
  if (seenFacts !== factsKey) {
    setSeenFacts(factsKey)
    dispatch({ type: 'setFacts', facts })
  }
  // Compared lines keep their line style while they stay (state.ts `assignCompareSlots`).
  const codes = props.compare.map((c) => c.code)
  const [slots, setSlots] = useState(() => assignCompareSlots({}, codes))
  const nextSlots = assignCompareSlots(slots, codes)
  if (JSON.stringify(nextSlots) !== JSON.stringify(slots)) setSlots(nextSlots)

  const [storage, setStorage] = useState<StoreStatus>(boot.storage)
  const [status, setStatus] = useState<string | null>(null)
  const [stores] = useState(createStores)
  const [indicatorsOpen, setIndicatorsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sheetTab, setSheetTab] = useState<PanelTab | null>(null)
  const [drawOpen, setDrawOpen] = useState(false)
  const [compareOpen, setCompareOpen] = useState(false)
  const [railOpen, setRailOpen] = useState(false)
  const [panelsOpen, setPanelsOpen] = useState(false)
  const [confirm, setConfirm] = useState<'reset' | 'drawings' | null>(null)
  const [kbIndex, setKbIndex] = useState<number | null>(null)
  const [measure, setMeasure] = useState<{ a: Anchor; b: Anchor } | null>(null)
  const [kbMeasureEnd, setKbMeasureEnd] = useState<number | null>(null)
  const [noteAt, setNoteAt] = useState<Anchor | null>(null)
  /** The points placed from the keyboard so far (Enter on the slider with a tool armed). */
  const [kbAnchors, setKbAnchors] = useState<Anchor[]>([])
  const [setsBox, setSetsBox] = useState(() => {
    const got = readSets(props.capabilities.viewerKey)
    return { sets: got.sets?.sets ?? [], status: got.status as StoreStatus | 'limit' }
  })

  const published = useMemo(() => publishedOf(p.points), [p.points])
  const publishedDays = useMemo(() => published.map((x) => x.t), [published])
  const { type, interval, scale, baseRange, indicators, overlays, compareMode, hiddenCompare } = state
  const model = useMemo(
    () =>
      buildModel({
        primary: p,
        listRate: props.listRate ?? null,
        compare: props.compare,
        compareSlots: slots,
        activity: props.activity ?? null,
        today: props.today,
        state: { type, interval, scale, baseRange, indicators, overlays, compareMode, hiddenCompare },
      }),
    [p, props.listRate, props.compare, props.activity, slots, props.today, type, interval, scale, baseRange, indicators, overlays, compareMode, hiddenCompare],
  )
  const obs = (d: (typeof published)[number]) => dayObservation(d, p.unit, p.decimals, props.labels.nTransactions)
  const snapshot = props.capabilities.snapshot && props.capabilities.stamp !== null && !props.staff && !props.sample

  // ── the engine and the drawing controller ───────────────────────────────────────────────
  const hostRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<ChartEngine | null>(null)
  const controllerRef = useRef<DrawingController | null>(null)
  const sliderRef = useRef<HTMLDivElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  /** What event handlers outside React read: the state and model of the last committed render. */
  const latest = useRef<Latest | null>(null)
  /** A drawing being placed or dragged, and a measure being placed: painted, never rendered. */
  const live = useRef<Live>({ draft: null, measure: null })
  // The handlers the controller calls; kept in a ref so the controller, created once, always
  // reaches the current ones.
  const handlers = useRef<{ place: (tool: ToolKind, anchors: Anchor[]) => void; select: (id: string | null) => void; change: (d: Drawing) => void; press: () => void } | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const engine = new ChartEngine(host, {
      onTrack: (slot, bar) => {
        stores.slot.set(slot)
        stores.track.set(bar)
      },
      onVisible: (r, user) => {
        stores.visible.set(r)
        if (user) dispatch({ type: 'freePan' })
      },
      onPanes: (panes) => stores.panes.set(panes),
      onPointer: (price) => stores.pointer.set(price),
    })
    engineRef.current = engine
    const toAnchor = (pk: ChartPoint): Anchor | null => {
      const L = latest.current
      return L ? anchorOfPoint(L.model, L.untf, pk, L.state.settings.snap) : null
    }
    const controller = new DrawingController(host, {
      pick: (x, y) => engine.pick(x, y),
      hit: (x, y) => engine.hitDrawing(x, y),
      read: () => {
        const L = latest.current!
        const s = L.state
        return { tool: s.tool, drawings: s.drawings, selected: s.selected, locked: (id) => s.settings.lockAll || !!s.drawings.find((d) => d.id === id)?.style.locked, axis: L.model.axis, decimals: L.model.decimals }
      },
      toAnchor,
      rawAt: (pk) => (pk.drawn === null || !latest.current ? null : latest.current.untf(dec(pk.drawn))),
      onDraft: (d) => {
        live.current.draft = d
        paintScene(engineRef.current, latest.current, live.current)
      },
      onMeasureDraft: (m) => {
        live.current.measure = m
        paintScene(engineRef.current, latest.current, live.current)
      },
      onPlace: (tool, anchors) => handlers.current?.place(tool, anchors),
      onSelect: (id) => handlers.current?.select(id),
      onChange: (d) => handlers.current?.change(d),
      onPress: () => handlers.current?.press(),
    })
    controllerRef.current = controller
    return () => {
      controller.destroy()
      controllerRef.current = null
      engine.destroy()
      engineRef.current = null
    }
  }, [stores])

  // Everything the engine draws, as plain values; the effect re-renders only when one changes.
  const tf = transformer(model.scale, model.base)
  const endLabelsJson = JSON.stringify({ ...Object.fromEntries(model.indicators.map((i) => [i.spec.uid, indicatorLabel(i.parts, t).end])), ...Object.fromEntries(model.compare.map((c) => [`cmp:${c.code}`, c.code])) })
  const legendRows = 1 + model.indicators.filter((i) => i.pane === 'price' || i.pane === 'hidden').length + model.compare.length
  const legendPx = useStore(stores.legend)
  const { grid, lastValue, invert } = state.settings
  const words = JSON.stringify({ listRate: t('ind.listRate'), revised: t('legend.revised'), suspended: t('legend.suspended', { date: '{date}' }), delisted: t('legend.delisted', { date: '{date}' }) })
  useEffect(() => {
    const engine = engineRef.current
    if (!engine || !theme) return
    const w = JSON.parse(words) as { listRate: string; revised: string; suspended: string; delisted: string }
    engine.render({
      model,
      theme,
      settings: { grid, lastValue, invert },
      reducedMotion,
      endLabels: JSON.parse(endLabelsJson) as Record<string, string>,
      legendRows,
      legendPx,
      maximised: state.maximised,
      labels: { listRate: w.listRate, revised: w.revised, suspended: (d) => w.suspended.replace('{date}', plotDate(d)), delisted: (d) => w.delisted.replace('{date}', plotDate(d)) },
    } satisfies EngineView)
  }, [model, theme, grid, lastValue, invert, reducedMotion, endLabelsJson, legendRows, legendPx, words, state.maximised])

  // The drawings' scene, and what the controller reads, after every commit.
  const untf = untransformer(model.scale, model.base)
  useEffect(() => {
    const s = state
    latest.current = {
      state: s,
      model,
      tf,
      untf,
      measure,
      scene: theme
        ? {
            drawings: s.settings.hideAll ? [] : s.drawings.filter((d) => !d.style.hidden),
            selected: s.selected,
            locked: new Set(s.drawings.filter((d) => s.settings.lockAll || d.style.locked).map((d) => d.id)),
            axis: model.axis,
            toDrawn: (v) => {
              try {
                return plotY(tf(v))
              } catch {
                return null
              }
            },
            inks: { fg: theme.foreground, muted: theme.mutedForeground, background: theme.background },
            font: theme.sans,
            words: canvasWords(t, model, tf, publishedDays),
            day: plotDate,
          }
        : null,
    }
    paintScene(engineRef.current, latest.current, live.current)
  })

  // A tool disarmed (Esc, a finished drawing, another tool) forgets its half-placed points.
  const tool = state.tool
  useEffect(() => {
    controllerRef.current?.reset()
  }, [tool])

  // Frame the base range's window on a range REQUEST (rangeSeq), on new bars (an interval
  // change) and once the engine has drawn; a pan never re-frames (it only lets the range go).
  const firstDay = published[0]?.t ?? props.today
  const frame = windowBars(model.bars, rangeWindow(state.baseRange, props.today, firstDay)) ?? { from: 0, to: model.bars.length - 1 }
  const ready = theme !== null
  const { rangeSeq } = state
  useEffect(() => {
    const engine = engineRef.current
    if (!engine || !ready || frame.to < 0) return
    engine.showBars(frame.from, frame.to)
  }, [rangeSeq, frame.from, frame.to, ready])

  // ── URL mirror and device memory ────────────────────────────────────────────────────────
  const view = viewOf(state, props.view)
  const href = getPathname({ href: seriesChartHref(props.hrefBase, view), locale: props.locale })
  useEffect(() => {
    try {
      if (`${window.location.pathname}${window.location.search}` !== href) window.history.replaceState(window.history.state, '', href)
    } catch {
      // A sandboxed frame may refuse; the link in ⋯ still carries the view.
    }
  }, [href])

  const layoutJson = JSON.stringify(layoutOf(state))
  useEffect(() => {
    const id = setTimeout(() => setStorage(writeLayout(props.capabilities.viewerKey, p.code, JSON.parse(layoutJson))), SAVE_DELAY)
    return () => clearTimeout(id)
  }, [layoutJson, props.capabilities.viewerKey, p.code])

  // ── focus ───────────────────────────────────────────────────────────────────────────────
  /** The control that last had focus inside the workspace (and its row, for `rescue`). */
  const seen = useRef<Seen | null>(null)
  /** What opened the dialog or sheet that is open now. */
  const opener = useRef<{ el: HTMLElement; keyboard: boolean } | null>(null)
  const back = (keyboard: boolean) => (keyboard ? sliderRef.current : plotRef.current)?.focus({ preventScroll: true })
  const focus = {
    track: (e: FocusEvent<HTMLElement>) => {
      if (e.target instanceof HTMLElement) seen.current = seenOf(e.target)
    },
    remember: () => {
      const a = document.activeElement
      if (!(a instanceof HTMLElement) || a === document.body) {
        opener.current = null
        return
      }
      const menu = a.closest('[role="menu"]')
      const trigger = menu ? document.getElementById(menu.getAttribute('aria-labelledby') ?? '') : null
      opener.current = { el: trigger ?? a, keyboard: byKeyboard(a) }
    },
    restore: (e: Event) => {
      e.preventDefault()
      const o = opener.current
      opener.current = null
      if (o?.el.isConnected) o.el.focus({ preventScroll: true })
      else back(o?.keyboard ?? true)
    },
    plot: () => plotRef.current?.focus({ preventScroll: true }),
  }
  useLayoutEffect(() => {
    const s = seen.current
    if (!s || s.el.isConnected) return
    seen.current = null
    rescue(s, back)
  })

  // ── commands ────────────────────────────────────────────────────────────────────────────
  const say = (s: string) => {
    setStatus(s)
    setTimeout(() => setStatus((cur) => (cur === s ? null : cur)), 4000)
  }
  const lastVisible = () => {
    const r = stores.visible.get()
    return model.bars[r ? r.to : model.bars.length - 1] ?? model.bars[model.bars.length - 1]
  }
  const shot = async (): Promise<Blob | null> => {
    const engine = engineRef.current
    const bar = lastVisible()
    if (!engine || !theme || !bar || !props.capabilities.stamp) return null
    const text = t('snapshot.stamp', { code: p.code, method: bar.close.mv, date: stampOf(bar.close.publishedAt), org: props.capabilities.stamp.licensedTo })
    return stampedBlob(engine.screenshot(), hostRef.current?.clientWidth ?? 0, text, theme)
  }
  const anchorOfBar = (i: number): Anchor => ({ t: model.slots[model.slotOfBar[i]!]!.day, p: model.bars[i]!.close.v })
  const writeSetList = (sets: SavedSets['sets']) => {
    const status = writeSets(props.capabilities.viewerKey, { v: LAYOUT_VERSION, sets })
    setSetsBox({ sets, status })
  }
  const compareHref = (codes: string[]) => seriesChartHref(props.hrefBase, { ...view, compare: codes })
  const commands: Commands = {
    resetView: () => dispatch({ type: 'setRange', value: state.baseRange }),
    openIndicators: () => {
      focus.remember()
      setIndicatorsOpen(true)
    },
    trackTo: (i) => {
      setKbIndex(i)
      engineRef.current?.trackTo(i)
    },
    copyLink: () => {
      void copyText(`${window.location.origin}${href}`).then((ok) => ok && say(t('toolbar.copied')))
    },
    saveImage: () => {
      if (!snapshot) return
      void shot().then((blob) => blob && download(blob, `${p.code}_${lastVisible()?.close.t ?? props.today}.png`))
    },
    copyImage: () => {
      if (!snapshot) return
      void shot().then((blob) => (blob ? copyImageBlob(blob) : false)).then((ok) => ok && say(t('toolbar.copied')))
    },
    openSettings: () => setSettingsOpen(true),
    askReset: () => {
      focus.remember()
      setConfirm('reset')
    },
    askRemoveDrawings: () => {
      focus.remember()
      setConfirm('drawings')
    },
    addHline: (drawn) => {
      // The drawn level back to a price in the series' unit (the reader's own level, not a value).
      const price = plain(untf(dec(drawn)).toDecimalPlaces(p.decimals + 2))
      dispatch({ type: 'addDrawing', drawing: { id: nextDrawingId('hline', state.drawings), kind: 'hline', p: price, style: defaultStyle('hline') } })
    },
    copyValue: (i) => {
      const bar = model.bars[i]
      if (!bar) return
      const text = `${p.code} · ${dateOnly(bar.close.t)} · ${display(obs(bar.close))} · ${t(kindKey(bar.close))}`
      void copyText(text).then((ok) => ok && say(t('toolbar.copied')))
    },
    armTool: (next, toggle = true) => {
      setNoteAt(null)
      setKbMeasureEnd(null)
      setKbAnchors([])
      const tool = toggle && next !== null && next === state.tool ? null : next
      // An armed tool is always seen pressed: a shortcut opens the closed rail (D8).
      if (tool !== null) setRailOpen(true)
      dispatch({ type: 'armTool', tool })
    },
    finishNote: (text) => {
      const words = text.trim().slice(0, LAYOUT_LIMITS.noteChars)
      if (noteAt && words) dispatch({ type: 'addDrawing', drawing: drawingFrom('note', [noteAt], nextDrawingId('note', state.drawings), defaultStyle('note'), words) })
      setNoteAt(null)
    },
    cancelNote: () => setNoteAt(null),
    clearMeasure: () => {
      setMeasure(null)
      setKbMeasureEnd(null)
    },
    deleteSelected: () => {
      if (state.selected) dispatch({ type: 'removeDrawing', id: state.selected })
    },
    nudge: (id, ds, steps) => {
      const d = state.drawings.find((x) => x.id === id)
      if (!d || d.style.locked || state.settings.lockAll) return
      const moved = moveDrawing(d, model.axis, movesInTime(d.kind) ? ds : 0, movesInPrice(d.kind) && steps !== 0 ? priceStep(p.decimals, steps) : '0')
      dispatch({ type: 'updateDrawing', drawing: moved })
    },
    addCompare: (code) => {
      if (props.view.compare.includes(code) || props.view.compare.length >= 3) return
      router.replace(compareHref([...props.view.compare, code]), { scroll: false })
    },
    removeCompare: (code) => router.replace(compareHref(props.view.compare.filter((c) => c !== code)), { scroll: false }),
    saveSet: (name) => {
      const n = name.trim().slice(0, LAYOUT_LIMITS.setNameChars)
      if (!n || state.indicators.length === 0) return
      const others = setsBox.sets.filter((s) => s.name !== n)
      if (others.length >= LAYOUT_LIMITS.sets) {
        setSetsBox({ ...setsBox, status: 'limit' })
        return
      }
      writeSetList([...others, { name: n, indicators: state.indicators.slice(0, LAYOUT_LIMITS.setIndicators).map((s) => ({ kind: s.kind, params: s.params, width: s.width }) as SavedSets['sets'][number]['indicators'][number]) }])
    },
    applySet: (name) => {
      const set = setsBox.sets.find((s) => s.name === name)
      if (set) dispatch({ type: 'applySet', indicators: set.indicators.map((x) => ({ ref: { kind: x.kind, params: x.params } as ReturnType<typeof refOf>, width: x.width })) })
    },
    deleteSet: (name) => writeSetList(setsBox.sets.filter((s) => s.name !== name)),
  }

  // What the pointer controller calls back into (the latest closures).
  useEffect(() => {
    handlers.current = {
      place: (tl, anchors) => {
        if (anchors.length < CLICKS[tl]) return
        if (tl === 'measure') {
          setMeasure({ a: anchors[0]!, b: anchors[1]! })
          dispatch({ type: 'armTool', tool: null })
        } else if (tl === 'note') {
          setNoteAt(anchors[0]!)
          dispatch({ type: 'armTool', tool: null })
        } else dispatch({ type: 'addDrawing', drawing: drawingFrom(tl, anchors, nextDrawingId(tl, state.drawings), defaultStyle(tl)) })
      },
      select: (id) => dispatch({ type: 'select', id }),
      change: (d) => dispatch({ type: 'updateDrawing', drawing: d }),
      press: () => {
        if (measure && state.tool === null) {
          setMeasure(null)
          setKbMeasureEnd(null)
        }
      },
    }
  })

  const onConfirm = () => {
    if (confirm === 'reset') {
      clearLayout(props.capabilities.viewerKey, p.code)
      dispatch({ type: 'reset', to: defaultState(defaultRange(p.points, props.today)) })
    } else if (confirm === 'drawings') dispatch({ type: 'removeDrawings' })
    setConfirm(null)
  }

  // ── keyboard (§3.3.10) ──────────────────────────────────────────────────────────────────
  const last = model.bars.length - 1
  const index = kbIndex === null ? last : Math.min(kbIndex, last)
  const step = (i: number) => commands.trackTo(Math.min(last, Math.max(0, i)))
  const measureBy = (d: -1 | 1) => {
    // ⇧←/⇧→ with Measure armed: from the tracked bar, one published day at a time.
    const from = kbMeasureEnd === null ? index : kbMeasureEnd
    const end = Math.min(last, Math.max(0, from + d))
    const a = kbMeasureEnd === null ? anchorOfBar(index) : (measure?.a ?? anchorOfBar(index))
    setMeasure({ a, b: anchorOfBar(end) })
    setKbMeasureEnd(end)
    commands.trackTo(end)
  }
  /** Enter on the slider with a tool armed: the next point on the tracked published day. */
  const placeHere = () => {
    const tl = state.tool
    if (tl === null || !model.bars[index]) return
    const anchors = [...kbAnchors, anchorOfBar(index)]
    if (anchors.length < CLICKS[tl]) return setKbAnchors(anchors)
    setKbAnchors([])
    live.current.draft = null
    live.current.measure = null
    handlers.current?.place(tl, anchors)
  }
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    // Keys pressed inside a portaled menu, popover or dialog bubble here through React, not the
    // DOM: they are that surface's own (Esc closes IT, and must not also deselect a drawing).
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) return
    const cmd = commandFor(e.nativeEvent, targetOf(e.target, sliderRef.current), { measureArmed: state.tool === 'measure', toolArmed: state.tool !== null })
    if (cmd === null) return
    if (typeof cmd === 'object') {
      e.preventDefault()
      commands.armTool(cmd.tool)
      return
    }
    const engine = engineRef.current
    const visible = stores.visible.get()
    const screen = visible ? Math.max(1, visible.to - visible.from) : 20
    const act: Partial<Record<typeof cmd, () => void>> = {
      stepBack: () => step(index - 1),
      stepForward: () => step(index + 1),
      home: () => step(0),
      end: () => step(last),
      pageBack: () => step(index - screen),
      pageForward: () => step(index + screen),
      zoomIn: () => engine?.zoom(1.25),
      zoomOut: () => engine?.zoom(0.8),
      panBack: () => engine?.pan(-0.1),
      panForward: () => engine?.pan(0.1),
      measureBack: () => measureBy(-1),
      measureForward: () => measureBy(1),
      resetView: commands.resetView,
      indicators: commands.openIndicators,
      place: placeHere,
      undo: () => dispatch({ type: 'undo' }),
      redo: () => dispatch({ type: 'redo' }),
      deleteSelected: state.selected ? commands.deleteSelected : undefined,
      escape: () => {
        // Esc: cancel the tool, then clear Measure, then deselect; the browser leaves full screen.
        if (state.tool !== null) commands.armTool(null)
        else if (noteAt) setNoteAt(null)
        else if (measure) commands.clearMeasure()
        else if (state.selected) dispatch({ type: 'select', id: null })
        else if (e.target === sliderRef.current) {
          setKbIndex(null)
          engine?.clearTrack()
        }
      },
    }
    const run = act[cmd]
    if (!run) return
    if (cmd !== 'escape') e.preventDefault()
    run()
  }

  // ── the keyboard's draft: the points placed so far, to the tracked day ──────────────────
  const draftTool = state.tool
  const kbDraft = draftTool !== null && kbAnchors.length > 0 && model.bars[index] ? [...kbAnchors, anchorOfBar(index)] : null
  const kbDraftJson = kbDraft ? JSON.stringify(kbDraft) : null
  useEffect(() => {
    if (kbDraftJson === null || draftTool === null) return
    const L = live.current
    const anchors = JSON.parse(kbDraftJson) as Anchor[]
    if (draftTool === 'measure') L.measure = { a: anchors[0]!, b: anchors[1] ?? anchors[0]! }
    else if (draftTool !== 'note') L.draft = drawingFrom(draftTool, anchors, '~draft', defaultStyle(draftTool))
    paintScene(engineRef.current, latest.current, L)
    return () => {
      L.draft = null
      L.measure = null
      paintScene(engineRef.current, latest.current, L)
    }
  }, [kbDraftJson, draftTool])

  // ── the live region: mode, interval, scale, notices ─────────────────────────────────────
  const n = history.notice

  const ctx: WorkspaceCtx = {
    props,
    state,
    notice: history.notice,
    facts: history.facts,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    dispatch,
    model,
    published,
    stores,
    t,
    obs,
    commands,
    snapshot,
    storage,
    status,
    measure,
    noteAt,
    sets: setsBox.sets,
    setsStatus: setsBox.status,
    coarse,
    ui: {
      settingsOpen,
      setSettingsOpen,
      sheetTab,
      setSheetTab: (tab) => {
        if (tab !== null && sheetTab === null) focus.remember()
        setSheetTab(tab)
      },
      drawOpen,
      setDrawOpen: (open) => {
        if (open && !drawOpen) focus.remember()
        setDrawOpen(open)
      },
      compareOpen,
      setCompareOpen: (open) => {
        if (open && !compareOpen) focus.remember()
        setCompareOpen(open)
      },
      railOpen,
      setRailOpen,
      panelsOpen,
      setPanelsOpen: (open) => {
        // The panel lives in the column: closing the column closes it.
        if (!open && state.panel.open) dispatch({ type: 'closePanel' })
        setPanelsOpen(open)
      },
    },
    focus: { track: focus.track, restore: focus.restore, plot: focus.plot },
    kbAnchors: kbAnchors.length,
  }

  return (
    <Ctx.Provider value={ctx}>
      <section
        data-engine="lwc"
        data-chart-workspace
        data-fullscreen={fs.on ? '' : undefined}
        aria-label={t('mode.toTechnical')}
        onKeyDown={onKey}
        onFocus={focus.track}
        className={`flex min-h-0 flex-col bg-background text-foreground ${fs.on ? 'fixed inset-0 z-50' : 'h-full max-md:h-auto'}`}
      >
        <HeaderRow />
        <TopBar />
        <div className="relative flex min-h-0 flex-1">
          {railOpen ? <Rail /> : null}
          <Plot
            hostRef={hostRef}
            plotRef={plotRef}
            slider={
              <PlotSlider
                sliderRef={sliderRef}
                index={index}
                onKey={() => {}}
                onFocus={() => engineRef.current?.trackTo(index)}
                onBlur={() => {
                  setKbIndex(null)
                  engineRef.current?.clearTrack()
                }}
              />
            }
          />
          {panelsOpen ? <RightPanel /> : null}
        </div>
        <RangeBar />
        {/* The latest step's words: a notice while it stands (keyed by its seq, so the same notice
            twice is a new node and is read again), else the mode, interval and scale. */}
        <p aria-live="polite" data-chart-live className="sr-only">
          {status ??
            (n ? (
              <span key={n.seq}>
                <NoticeWords notice={n} />
              </span>
            ) : (
              <>
                {t('mode.toTechnical')} · {t(`interval.${state.interval}`)} · <ScaleText s={state.scale} />
              </>
            ))}
        </p>
      </section>
      <IndicatorsDialog open={indicatorsOpen} onOpenChange={setIndicatorsOpen} phone={narrow} />
      <PanelSheet />
      <DrawSheet />
      <CompareSheet />
      <ConfirmReset open={confirm !== null} what={confirm} onCancel={() => setConfirm(null)} onConfirm={onConfirm} />
    </Ctx.Provider>
  )
}
