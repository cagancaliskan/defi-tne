/* components/charts/technical/state.ts — the Technical workspace's state, its reducer, undo and
   redo, and the invariants the spec states (§3.3.4). Pure: no React, no engine, no clock, no
   storage — tests/unit/charts/state.test.ts drives it directly.

   INVARIANTS (each is enforced HERE, so no control can put the chart in a false state):
     · candles or bars at Day → the interval becomes Week, notice `type.candlesNeedWeek`;
     · Day picked while on candles or bars → the type becomes Line, notice `type.dayNeedsLine`;
     · Log is refused unless every loaded value is above zero (`facts.logAllowed`); % and
       Indexed are refused when the fixed base is not above zero (`facts.pctAllowed`). The
       toolbar does not draw a refused option (spec §3.3.4: never disabled with a tooltip);
     · a compared series in another unit or currency forces % (Auto and Log would draw two
       units on one axis), notice `scale.pctNotice`; Indexed is already unit-free and stays;
     · Spread and Ratio need a compared series in the primary's unit and currency
       (`compare.needsSameUnit`), and they take an extra pane;
     · the price pane holds at most 3 additions (compared series + price-pane indicators,
       Bollinger counting as one), at most 3 extra panes (own-pane indicators, the spread or
       ratio pane, the activity pane), at most 6 indicators in all. The addition that does not
       fit is refused with `indicators.limit` (naming the three) or `indicators.panesLimit` — and
       so is an indicator that arrives any other way (a stored layout, the link, a saved set,
       facts that change under it), through `admit`;
     · at most 200 drawings per series (`draw.limit`); the activity layer is counted per week
       and is drawn at Week (turning it on elsewhere switches to Week, `ind.activityWeekly`).

   UNDO covers type, interval, scale, compare mode, indicators, drawings and settings — at most
   100 steps. The range, the panel, the armed tool, the selection, which compared lines are
   hidden, the maximised pane and the notice are view state and are not undone. */
import type { IndicatorRef } from '@/domain/indicators'
import { INDICATORS } from '@/domain/indicators'
import type { Drawing, DrawingStyle, IndicatorSpec, Layout } from '@/lib/charts/layout-schema'
import { LAYOUT_LIMITS, LAYOUT_VERSION } from '@/lib/charts/layout-schema'
import { BUCKET_TYPES, CHART_LIMITS, type ChartType, type ChartView, type CompareMode, type Interval, type PanelTab, type Range, type Scale } from '@/lib/charts/types'
import type { ToolKind } from './drawings/tools'

export type Settings = {
  grid: boolean
  lastValue: boolean
  invert: boolean
  /** Snap a drawing's price to the published value of its day (spec §3.3.7; on by default). */
  snap: boolean
  /** No drawing moves while on (each keeps its own lock too). */
  lockAll: boolean
  /** No drawing is drawn while on. */
  hideAll: boolean
}

export type WorkspaceState = {
  type: ChartType
  interval: Interval
  scale: Scale
  /** The selected range; null after a free pan or zoom. */
  range: Range | null
  /** The last range selected: the fixed base of % and Indexed and of "since {date}" (§2.6).
   *  Panning never moves it. */
  baseRange: Range
  compareMode: CompareMode
  indicators: IndicatorSpec[]
  drawings: Drawing[]
  settings: Settings
  panel: { open: boolean; tab: PanelTab }
  /** "More data" layers that are on (spec §3.3.6). Kept in memory only. */
  overlays: { listRate: boolean; activity: boolean }
  /** The drawing tool the next click places; null = the crosshair. */
  tool: ToolKind | null
  /** The selected drawing's id. */
  selected: string | null
  /** Compared series the reader hid with the legend's eye (codes). The series stays compared. */
  hiddenCompare: string[]
  /** The pane the reader maximised (0 = the price pane), the others folded to a sliver; null =
   *  every pane at its share. View state: not undone, not stored. */
  maximised: number | null
  /** Bumped by every range request (a range button, Reset view), even for the range already
   *  selected: the view re-frames on a REQUEST, never because a pan let the range go. */
  rangeSeq: number
}

/** What the reducer needs to know about the loaded data. */
export type Facts = {
  /** Every loaded value of the primary and the compared series is above zero. */
  logAllowed: boolean
  /** The fixed base of % and Indexed is above zero. */
  pctAllowed: boolean
  /** The same, per base range, when the caller knows it (the base moves with the range). */
  pctByRange?: Partial<Record<Range, boolean>>
  /** Compared series on the price pane (they count toward the 3 additions). */
  compared: number
  /** A compared series is in another unit or currency than the primary. */
  mixedUnits?: boolean
  /** The first compared series shares the primary's unit and currency (Spread, Ratio). */
  spreadAllowed?: boolean
  /** An activity payload was sent (All <provider> transfers per week). */
  activity?: boolean
  /** Extra panes taken by something the state does not know about. */
  panesTaken: number
}

export const DEFAULT_FACTS: Facts = { logAllowed: true, pctAllowed: true, compared: 0, panesTaken: 0 }

export type NoticeKey =
  | 'type.candlesNeedWeek'
  | 'type.areaNeedsWeek'
  | 'type.dayNeedsLine'
  | 'indicators.limit'
  | 'indicators.panesLimit'
  | 'scale.pctNotice'
  | 'compare.needsSameUnit'
  | 'draw.limit'
  | 'ind.activityWeekly'
/** A notice for the live region and the notice line; `uids` names the three price-pane
 *  indicators when the price pane is full. `seq` changes on every notice so a repeat is read. */
export type Notice = { key: NoticeKey; uids?: string[]; seq: number }

/** What undo and redo restore. */
type Undoable = Pick<WorkspaceState, 'type' | 'interval' | 'scale' | 'compareMode' | 'indicators' | 'drawings' | 'settings'>
export const HISTORY_LIMIT = 100

export type History = { past: Undoable[]; present: WorkspaceState; future: Undoable[]; notice: Notice | null; facts: Facts }

export type Action =
  | { type: 'setType'; value: ChartType }
  | { type: 'setInterval'; value: Interval }
  | { type: 'setScale'; value: Scale }
  | { type: 'setRange'; value: Range }
  | { type: 'freePan' }
  | { type: 'addIndicator'; ref: IndicatorRef }
  | { type: 'updateIndicator'; uid: string; ref: IndicatorRef }
  | { type: 'setIndicatorVisible'; uid: string; visible: boolean }
  | { type: 'setIndicatorWidth'; uid: string; width: 1 | 2 | 3 }
  | { type: 'removeIndicator'; uid: string }
  | { type: 'applySet'; indicators: { ref: IndicatorRef; width: 1 | 2 | 3 }[] }
  | { type: 'setSetting'; key: keyof Settings; value: boolean }
  | { type: 'togglePanel'; tab: PanelTab }
  | { type: 'openPanel'; tab: PanelTab }
  | { type: 'closePanel' }
  | { type: 'armTool'; tool: ToolKind | null }
  | { type: 'select'; id: string | null }
  | { type: 'addDrawing'; drawing: Drawing }
  | { type: 'updateDrawing'; drawing: Drawing }
  | { type: 'setDrawingStyle'; id: string; style: Partial<DrawingStyle> }
  | { type: 'removeDrawing'; id: string }
  | { type: 'setDrawingHidden'; id: string; hidden: boolean }
  | { type: 'removeDrawings' }
  | { type: 'setCompareMode'; value: CompareMode }
  | { type: 'hideCompare'; code: string; hidden: boolean }
  | { type: 'maximise'; pane: number | null }
  | { type: 'setOverlay'; key: 'listRate' | 'activity'; on: boolean }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; to: WorkspaceState }
  | { type: 'setFacts'; facts: Facts }
  | { type: 'clearNotice' }

const isBucketType = (t: ChartType) => (BUCKET_TYPES as readonly ChartType[]).includes(t)
/** Which words say a bucket type needs a Week: the range area has its own. */
const needsWeek = (t: ChartType): NoticeKey => (t === 'hlcArea' ? 'type.areaNeedsWeek' : 'type.candlesNeedWeek')

export const DEFAULT_SETTINGS: Settings = { grid: true, lastValue: true, invert: false, snap: true, lockAll: false, hideAll: false }

export function defaultState(range: Range): WorkspaceState {
  return {
    type: 'line',
    interval: 'day',
    scale: 'auto',
    range,
    baseRange: range,
    compareMode: 'overlay',
    indicators: [],
    drawings: [],
    settings: { ...DEFAULT_SETTINGS },
    panel: { open: false, tab: 'details' },
    overlays: { listRate: false, activity: false },
    tool: null,
    selected: null,
    hiddenCompare: [],
    maximised: null,
    rangeSeq: 0,
  }
}

// ── indicators ────────────────────────────────────────────────────────────────────────────

const paneOf = (s: { kind: IndicatorSpec['kind'] }) => INDICATORS[s.kind].pane

/** The next free uid: `<kind><n>`, n one past the highest in use. Deterministic, so a test and
 *  a reload name the same indicator the same way. */
export function nextUid(kind: string, specs: readonly { uid: string }[]): string {
  let max = 0
  for (const s of specs) {
    const m = /(\d+)$/.exec(s.uid)
    if (m) max = Math.max(max, parseInt(m[1]!, 10))
  }
  return `${kind}${max + 1}`
}

export function specOf(ref: IndicatorRef, uid: string, width: 1 | 2 | 3 = 1): IndicatorSpec {
  return { ...ref, uid, visible: true, width } as IndicatorSpec
}

export function refOf(spec: IndicatorSpec): IndicatorRef {
  return { kind: spec.kind, params: spec.params } as IndicatorRef
}

const sameRef = (a: IndicatorRef, b: IndicatorRef) => a.kind === b.kind && JSON.stringify(a.params) === JSON.stringify(b.params)

/** Extra panes the state itself takes: the spread or ratio pane (with a compared series to draw
 *  it from) and the activity pane (when its payload was sent). The activity pane counts while it
 *  is on, at every interval, so switching interval never overfills the chart. */
export function statePanes(s: Pick<WorkspaceState, 'compareMode' | 'overlays'>, facts: Facts): number {
  return (s.compareMode !== 'overlay' && facts.compared > 0 ? 1 : 0) + (s.overlays.activity && facts.activity ? 1 : 0)
}

const withPanes = (facts: Facts, s: WorkspaceState): Facts => ({ ...facts, panesTaken: facts.panesTaken + statePanes(s, facts) })

/** Where an addition would land, or why it cannot. */
export function roomFor(kind: IndicatorSpec['kind'], specs: readonly IndicatorSpec[], facts: Facts): { ok: true } | { ok: false; notice: NoticeKey; uids: string[] } {
  const price = specs.filter((s) => paneOf(s) === 'price')
  const own = specs.filter((s) => paneOf(s) === 'own')
  if (paneOf({ kind }) === 'price' && price.length + facts.compared >= CHART_LIMITS.priceAdditions) return { ok: false, notice: 'indicators.limit', uids: price.map((s) => s.uid) }
  if (paneOf({ kind }) === 'own' && own.length + facts.panesTaken >= CHART_LIMITS.extraPanes) return { ok: false, notice: 'indicators.panesLimit', uids: [] }
  if (specs.length >= CHART_LIMITS.indicators) return { ok: false, notice: paneOf({ kind }) === 'price' ? 'indicators.limit' : 'indicators.panesLimit', uids: price.map((s) => s.uid) }
  return { ok: true }
}

/** Room for one more extra pane (a spread/ratio or activity pane). */
function paneRoom(s: WorkspaceState, facts: Facts): boolean {
  return s.indicators.filter((x) => paneOf(x) === 'own').length + facts.panesTaken + statePanes(s, facts) < CHART_LIMITS.extraPanes
}

/** Indicators that did not come through the add (a stored layout, the link, facts that changed
 *  under them) are ADMITTED the way a saved set is: in order, a twin (same uid, or same kind and
 *  parameters) skipped, each through `roomFor` beside the compared series and the panes the state
 *  takes. What does not fit is left out, and the notice names the limit it hit. */
function admit(s: WorkspaceState, facts: Facts, h: Pick<History, 'notice'> | null): { indicators: IndicatorSpec[]; refused: Notice | null } {
  const room = withPanes(facts, s)
  const kept: IndicatorSpec[] = []
  let refused: Notice | null = null
  for (const x of s.indicators) {
    if (kept.some((k) => k.uid === x.uid || sameRef(refOf(k), refOf(x)))) continue
    const r = roomFor(x.kind, kept, room)
    if (!r.ok) {
      refused = notice(h, r.notice, r.uids)
      continue
    }
    kept.push(x)
  }
  return { indicators: kept.length === s.indicators.length ? s.indicators : kept, refused }
}

// ── the reducer ───────────────────────────────────────────────────────────────────────────

const snapshot = (s: WorkspaceState): Undoable => ({
  type: s.type,
  interval: s.interval,
  scale: s.scale,
  compareMode: s.compareMode,
  indicators: s.indicators,
  drawings: s.drawings,
  settings: s.settings,
})

const same = (a: Undoable, b: Undoable) => JSON.stringify(a) === JSON.stringify(b)

/** A new notice; `seq` follows the previous one, so the reducer stays pure. */
const notice = (h: Pick<History, 'notice'> | null, key: NoticeKey, uids?: string[]): Notice => ({ key, uids, seq: (h?.notice?.seq ?? 0) + 1 })

/** Apply an undoable change: record the old snapshot when something actually changed. A change
 *  that brings no notice of its own CLEARS the last one: a notice speaks for the step that caused
 *  it, and one left standing would be re-read as the answer to the next step (the live region
 *  would stay on it, the Indicators dialog would still say "Remove one first" after a removal). */
function commit(h: History, next: WorkspaceState, n: Notice | null = null): History {
  if (same(snapshot(h.present), snapshot(next))) return { ...h, present: next, notice: n }
  const past = [...h.past, snapshot(h.present)].slice(-HISTORY_LIMIT)
  return { ...h, past, present: next, future: [], notice: n }
}

/** % and Indexed need a base above zero — the first published day of the base range. */
export function pctAllowed(facts: Facts, baseRange: Range): boolean {
  return facts.pctByRange?.[baseRange] ?? facts.pctAllowed
}

/** The invariants, applied to a candidate state. */
function normalise(s: WorkspaceState, facts: Facts): WorkspaceState {
  let next = s
  if (isBucketType(next.type) && next.interval === 'day') next = { ...next, interval: 'week' }
  if (next.scale === 'log' && !facts.logAllowed) next = { ...next, scale: 'auto' }
  if ((next.scale === 'pct' || next.scale === 'indexed') && !pctAllowed(facts, next.baseRange)) next = { ...next, scale: 'auto' }
  if (facts.mixedUnits && (next.scale === 'auto' || next.scale === 'log') && pctAllowed(facts, next.baseRange)) next = { ...next, scale: 'pct' }
  if (next.compareMode !== 'overlay' && !(facts.compared > 0 && facts.spreadAllowed)) next = { ...next, compareMode: 'overlay' }
  if (next.selected !== null && !next.drawings.some((d) => d.id === next.selected)) next = { ...next, selected: null }
  return next
}

export function initHistory(present: WorkspaceState, facts: Facts = DEFAULT_FACTS): History {
  const normal = normalise(present, facts)
  // The stored layout and the link each passed their own checks, but neither knew what the
  // other brings, nor the compared series: together they may hold more than the chart does.
  const { indicators, refused } = admit(normal, facts, null)
  const n = refused ?? (normal.interval !== present.interval ? notice(null, needsWeek(present.type)) : normal.scale === 'pct' && present.scale !== 'pct' && facts.mixedUnits ? notice(null, 'scale.pctNotice') : null)
  return { past: [], present: { ...normal, indicators }, future: [], notice: n, facts }
}

const byId = (drawings: readonly Drawing[], d: Drawing) => drawings.map((x) => (x.id === d.id ? d : x))

export function reducer(h: History, a: Action): History {
  const s = h.present
  switch (a.type) {
    case 'setType': {
      if (a.value === s.type) return h
      if (isBucketType(a.value) && s.interval === 'day') return commit(h, { ...s, type: a.value, interval: 'week' }, notice(h, needsWeek(a.value)))
      return commit(h, { ...s, type: a.value })
    }
    case 'setInterval': {
      if (a.value === s.interval) return h
      if (a.value === 'day' && isBucketType(s.type)) return commit(h, { ...s, interval: 'day', type: 'line' }, notice(h, 'type.dayNeedsLine'))
      return commit(h, { ...s, interval: a.value })
    }
    case 'setScale': {
      if (a.value === s.scale) return h
      if (a.value === 'log' && !h.facts.logAllowed) return h
      if ((a.value === 'pct' || a.value === 'indexed') && !pctAllowed(h.facts, s.baseRange)) return h
      if ((a.value === 'auto' || a.value === 'log') && h.facts.mixedUnits) return { ...h, notice: notice(h, 'scale.pctNotice') }
      return commit(h, { ...s, scale: a.value })
    }
    case 'setRange':
      return { ...h, present: normalise({ ...s, range: a.value, baseRange: a.value, rangeSeq: s.rangeSeq + 1 }, h.facts) }
    case 'freePan':
      return s.range === null ? h : { ...h, present: { ...s, range: null } }
    case 'addIndicator': {
      if (s.indicators.some((x) => sameRef(refOf(x), a.ref))) return h
      const room = roomFor(a.ref.kind, s.indicators, withPanes(h.facts, s))
      if (!room.ok) return { ...h, notice: notice(h, room.notice, room.uids) }
      const spec = specOf(a.ref, nextUid(a.ref.kind, s.indicators))
      return commit(h, { ...s, indicators: [...s.indicators, spec] })
    }
    case 'updateIndicator': {
      const at = s.indicators.findIndex((x) => x.uid === a.uid)
      if (at < 0 || a.ref.kind !== s.indicators[at]!.kind) return h
      const indicators = s.indicators.map((x, i) => (i === at ? ({ ...x, params: a.ref.params } as IndicatorSpec) : x))
      return commit(h, { ...s, indicators })
    }
    case 'setIndicatorVisible':
      return commit(h, { ...s, indicators: s.indicators.map((x) => (x.uid === a.uid ? { ...x, visible: a.visible } : x)) })
    case 'setIndicatorWidth':
      return commit(h, { ...s, indicators: s.indicators.map((x) => (x.uid === a.uid ? { ...x, width: a.width } : x)) })
    case 'removeIndicator':
      return commit(h, { ...s, indicators: s.indicators.filter((x) => x.uid !== a.uid) })
    case 'applySet': {
      // A saved set REPLACES the indicators, in its order; what does not fit beside the compared
      // series and the panes already taken is left out, and the reader is told which limit.
      const facts = withPanes(h.facts, s)
      let kept: IndicatorSpec[] = []
      let refused: Notice | null = null
      for (const x of a.indicators) {
        if (kept.some((k) => sameRef(refOf(k), x.ref))) continue
        const room = roomFor(x.ref.kind, kept, facts)
        if (!room.ok) {
          refused = notice(h, room.notice, room.uids)
          continue
        }
        kept = [...kept, specOf(x.ref, nextUid(x.ref.kind, kept), x.width)]
      }
      return commit(h, { ...s, indicators: kept }, refused)
    }
    case 'setSetting':
      return commit(h, { ...s, settings: { ...s.settings, [a.key]: a.value } })
    case 'togglePanel':
      return { ...h, present: { ...s, panel: s.panel.open && s.panel.tab === a.tab ? { open: false, tab: a.tab } : { open: true, tab: a.tab } } }
    case 'openPanel':
      return { ...h, present: { ...s, panel: { open: true, tab: a.tab } } }
    case 'closePanel':
      return s.panel.open ? { ...h, present: { ...s, panel: { ...s.panel, open: false } } } : h
    case 'armTool':
      return s.tool === a.tool ? h : { ...h, present: { ...s, tool: a.tool, selected: a.tool === null ? s.selected : null } }
    case 'select':
      if (s.selected === a.id) return h
      if (a.id !== null && !s.drawings.some((d) => d.id === a.id)) return h
      return { ...h, present: { ...s, selected: a.id } }
    case 'addDrawing': {
      if (s.drawings.some((d) => d.id === a.drawing.id)) return h
      if (s.drawings.length >= LAYOUT_LIMITS.drawings) return { ...h, present: { ...s, tool: null }, notice: notice(h, 'draw.limit') }
      // The new drawing is selected and the tool goes back to the crosshair, as in TradingView.
      return commit(h, { ...s, drawings: [...s.drawings, a.drawing], selected: a.drawing.id, tool: null })
    }
    case 'updateDrawing': {
      const was = s.drawings.find((d) => d.id === a.drawing.id)
      if (!was || was.kind !== a.drawing.kind) return h
      return commit(h, { ...s, drawings: byId(s.drawings, a.drawing) })
    }
    case 'setDrawingStyle': {
      const was = s.drawings.find((d) => d.id === a.id)
      if (!was) return h
      return commit(h, { ...s, drawings: byId(s.drawings, { ...was, style: { ...was.style, ...a.style } }) })
    }
    case 'removeDrawing':
      return commit(h, { ...s, drawings: s.drawings.filter((d) => d.id !== a.id), selected: s.selected === a.id ? null : s.selected })
    case 'setDrawingHidden':
      return commit(h, { ...s, drawings: s.drawings.map((d) => (d.id === a.id ? { ...d, style: { ...d.style, hidden: a.hidden } } : d)) })
    case 'removeDrawings':
      return s.drawings.length === 0 ? h : commit(h, { ...s, drawings: [], selected: null })
    case 'setCompareMode': {
      if (a.value === s.compareMode) return h
      if (a.value !== 'overlay') {
        if (!(h.facts.compared > 0 && h.facts.spreadAllowed)) return { ...h, notice: notice(h, 'compare.needsSameUnit') }
        if (s.compareMode === 'overlay' && !paneRoom(s, h.facts)) return { ...h, notice: notice(h, 'indicators.panesLimit') }
      }
      return commit(h, { ...s, compareMode: a.value })
    }
    case 'hideCompare': {
      const has = s.hiddenCompare.includes(a.code)
      if (has === a.hidden) return h
      return { ...h, present: { ...s, hiddenCompare: a.hidden ? [...s.hiddenCompare, a.code] : s.hiddenCompare.filter((c) => c !== a.code) } }
    }
    case 'maximise':
      return s.maximised === a.pane ? h : { ...h, present: { ...s, maximised: a.pane } }
    case 'setOverlay': {
      if (s.overlays[a.key] === a.on) return h
      if (a.key === 'activity' && a.on) {
        if (!h.facts.activity) return h
        if (!paneRoom(s, h.facts)) return { ...h, notice: notice(h, 'indicators.panesLimit') }
        const on = { ...s, overlays: { ...s.overlays, activity: true } }
        return s.interval === 'week' ? { ...h, present: on } : commit(h, { ...on, interval: 'week' }, notice(h, 'ind.activityWeekly'))
      }
      return { ...h, present: { ...s, overlays: { ...s.overlays, [a.key]: a.on } } }
    }
    case 'undo': {
      const prev = h.past[h.past.length - 1]
      if (!prev) return h
      return { ...h, past: h.past.slice(0, -1), future: [snapshot(s), ...h.future].slice(0, HISTORY_LIMIT), present: normalise({ ...s, ...prev }, h.facts) }
    }
    case 'redo': {
      const next = h.future[0]
      if (!next) return h
      return { ...h, past: [...h.past, snapshot(s)].slice(-HISTORY_LIMIT), future: h.future.slice(1), present: normalise({ ...s, ...next }, h.facts) }
    }
    case 'reset':
      return { past: [], future: [], present: normalise({ ...a.to, rangeSeq: s.rangeSeq + 1 }, h.facts), notice: null, facts: h.facts }
    case 'setFacts': {
      const normal = normalise(s, a.facts)
      const { indicators, refused } = admit(normal, a.facts, h)
      const forced = normal.scale === 'pct' && s.scale !== 'pct' && a.facts.mixedUnits
      return { ...h, facts: a.facts, present: { ...normal, indicators }, notice: refused ?? (forced ? notice(h, 'scale.pctNotice') : h.notice) }
    }
    case 'clearNotice':
      return h.notice === null ? h : { ...h, notice: null }
  }
}

// ── to and from the layout and the URL ────────────────────────────────────────────────────

/** The layout document stored on the device (spec §3.5). No timestamps: no clock is read. */
export function layoutOf(s: WorkspaceState): Layout {
  return {
    v: LAYOUT_VERSION,
    type: s.type,
    interval: s.interval,
    scale: s.scale,
    compareMode: s.compareMode,
    indicators: s.indicators,
    drawings: s.drawings,
    settings: s.settings,
    panel: s.panel,
  }
}

/**
 * The first state: defaults ← the stored layout ← the link. A link parameter that differs from
 * its default wins over the stored value (spec §3.5 "URL parameters in the link override stored
 * values"); a parameter at its default is indistinguishable from an absent one, because
 * `chartViewQuery` never writes a default, so the stored value keeps it. Drawings always come
 * from storage. The right panel always starts closed (critique 1 D3), on the stored tab.
 */
export function initialState(input: { view: ChartView; stored: Layout | null; range: Range }): WorkspaceState {
  const { view, stored } = input
  const base = defaultState(input.range)
  const s: WorkspaceState = stored
    ? {
        ...base,
        type: stored.type,
        interval: stored.interval,
        scale: stored.scale,
        compareMode: stored.compareMode,
        indicators: stored.indicators,
        drawings: stored.drawings,
        settings: { ...DEFAULT_SETTINGS, ...stored.settings },
        panel: { open: false, tab: stored.panel.tab },
      }
    : base
  const indicators = view.indicators.length ? view.indicators.reduce<IndicatorSpec[]>((acc, ref) => [...acc, specOf(ref, nextUid(ref.kind, acc))], []) : s.indicators
  return {
    ...s,
    type: view.type !== 'line' ? view.type : s.type,
    interval: view.interval !== 'day' ? view.interval : s.interval,
    scale: view.scale !== 'auto' ? view.scale : s.scale,
    compareMode: view.compareMode !== 'overlay' ? view.compareMode : s.compareMode,
    indicators,
  }
}

/** The shareable part of the state as a view (the URL mirror, Copy link). `compare` is the
 *  page's: a compare change goes through the router, never through this mirror. */
export function viewOf(s: WorkspaceState, page: ChartView): ChartView {
  return {
    chart: 'technical',
    range: s.range,
    interval: s.interval,
    type: s.type,
    scale: s.scale,
    indicators: s.indicators.map(refOf),
    compare: page.compare,
    compareMode: s.compareMode,
  }
}

/** Compared lines keep their line-style slot (1 solid, 2 dotted, 3 sparse dotted) while they stay
 *  on the chart: a series added later takes the lowest free slot, and a series removed frees its
 *  own without moving the others. `prev` is the previous assignment. */
export function assignCompareSlots(prev: Readonly<Record<string, 1 | 2 | 3>>, codes: readonly string[]): Record<string, 1 | 2 | 3> {
  const out: Record<string, 1 | 2 | 3> = {}
  const taken = new Set<number>()
  for (const c of codes) {
    const was = prev[c]
    if (was !== undefined && !taken.has(was)) {
      out[c] = was
      taken.add(was)
    }
  }
  for (const c of codes) {
    if (out[c] !== undefined) continue
    const free = ([1, 2, 3] as const).find((n) => !taken.has(n))
    if (free === undefined) break
    out[c] = free
    taken.add(free)
  }
  return out
}
