/* The pointer side of the drawing tools (spec §3.3.7, §3.3.10): placing a tool's points, selecting
   a drawing, dragging it or one of its handles. A plain object attached to the plot's host, like
   the engine, created and destroyed by the workspace's effect.

     · A TOOL is armed: each click on the price pane places the next point (a press-drag-release
       places the first two); the tool's last point finishes it. Between clicks the drawing follows
       the pointer as a preview. On touch the same is tap, tap. While a tool is armed the press
       belongs to the tool, never to the engine's pan.
     · NO TOOL: a press on a drawing selects it; on an unlocked one, a drag moves it (its body)
       or reshapes it (one of the selected drawing's handles). A press anywhere else deselects and
       is the engine's (pan, crosshair) as before.
   The engine listens to mouse and touch events; this listens to pointer events, which the browser
   dispatches first, and stops the engine's mousedown/touchstart from ever seeing a press it owns.
   A drag repaints through `onDraft` (the engine's scene, no React render) and is committed once,
   on release — one undo step per gesture. */
import { dec, type Decimal } from '@/domain/decimal'
import type { Anchor, Drawing } from '@/lib/charts/layout-schema'
import { plain } from '@/lib/charts/shape'
import type { ChartPoint } from '../engine/engine'
import { moveDrawing, setHandle, type HandleKey, type SlotAxis } from './geometry'
import { CLICKS, defaultStyle, drawingFrom, type ToolKind } from './tools'

export type ControllerState = {
  tool: ToolKind | null
  drawings: readonly Drawing[]
  selected: string | null
  /** Its own lock, or "Lock drawings". */
  locked: (id: string) => boolean
  axis: SlotAxis
  /** The column's precision: a dragged price keeps two places more, never a float's tail. */
  decimals: number
}

export type ControllerDeps = {
  pick(clientX: number, clientY: number): ChartPoint | null
  hit(x: number, y: number): { id: string; handle: HandleKey | null } | null
  /** Read at event time: the state as it is now. */
  read(): ControllerState
  /** A point → an anchor (snapped to the day's published value when Snap is on). */
  toAnchor(p: ChartPoint): Anchor | null
  /** A point → the price there (no snap), in the series' unit. */
  rawAt(p: ChartPoint): Decimal | null
  onDraft(d: Drawing | null): void
  onMeasureDraft(m: { a: Anchor; b: Anchor } | null): void
  onPlace(tool: ToolKind, anchors: Anchor[]): void
  onSelect(id: string | null): void
  onChange(d: Drawing): void
  /** A press on the price pane with no tool armed (it clears a finished Measure). */
  onPress(): void
}

/** How far a press may travel and still be a click (CSS px). */
const CLICK_SLOP = 5

type Drag = { d: Drawing; handle: HandleKey | null; startLogical: number; startRaw: Decimal | null; moved: boolean; next: Drawing }

export class DrawingController {
  private pending: Anchor[] = []
  private pendingTool: ToolKind | null = null
  private down: { x: number; y: number; placedFirst: boolean } | null = null
  private drag: Drag | null = null
  /** This press is the drawing tools', not the engine's. */
  private owning = false

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: ControllerDeps,
  ) {
    host.addEventListener('pointerdown', this.onDown, true)
    host.addEventListener('pointermove', this.onHover)
    host.addEventListener('mousedown', this.swallow, true)
    host.addEventListener('touchstart', this.swallow, true)
    // While a press is the tools' (placing, dragging), a finger's move is not the page's scroll.
    host.addEventListener('touchmove', this.hold, { passive: false })
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onCancel)
  }

  /** Forget a half-placed tool (Esc, another tool armed, the tool disarmed). */
  reset(): void {
    this.pending = []
    this.pendingTool = null
    this.down = null
    this.drag = null
    this.owning = false
    this.deps.onDraft(null)
    this.deps.onMeasureDraft(null)
  }

  /** How many points the armed tool has so far. */
  placed(): number {
    return this.pending.length
  }

  destroy(): void {
    this.host.removeEventListener('pointerdown', this.onDown, true)
    this.host.removeEventListener('pointermove', this.onHover)
    this.host.removeEventListener('mousedown', this.swallow, true)
    this.host.removeEventListener('touchstart', this.swallow, true)
    this.host.removeEventListener('touchmove', this.hold)
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onCancel)
  }

  /** This press is ours: the engine never sees it (no pan), and the browser's default for it —
   *  moving focus to the page because a canvas was pressed — does not happen, so a field the
   *  press opens (a note's) keeps its focus. */
  private own(e: PointerEvent): void {
    this.owning = true
    e.stopPropagation()
    e.preventDefault()
  }

  private readonly swallow = (e: Event) => {
    if (this.owning) e.stopPropagation()
  }

  private readonly hold = (e: TouchEvent) => {
    if (this.owning && e.cancelable) e.preventDefault()
  }

  private readonly onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const s = this.deps.read()
    const p = this.deps.pick(e.clientX, e.clientY)
    if (!p || p.pane !== 0) return
    if (s.tool) {
      if (this.pendingTool !== s.tool) {
        this.pending = []
        this.pendingTool = s.tool
      }
      this.own(e)
      this.down = { x: e.clientX, y: e.clientY, placedFirst: false }
      if (this.pending.length === 0) {
        const a = this.deps.toAnchor(p)
        if (!a) return
        this.pending = [a]
        this.down.placedFirst = true
        if (this.finish(s.tool)) return
      }
      this.preview(s.tool, p)
      return
    }
    this.deps.onPress()
    const hit = this.deps.hit(p.x, p.y)
    if (!hit) {
      if (s.selected !== null) this.deps.onSelect(null)
      return
    }
    this.deps.onSelect(hit.id)
    // A press on a drawing is never a pan, even on a locked one (which selects and stays put).
    this.own(e)
    const d = s.drawings.find((x) => x.id === hit.id)
    if (!d || s.locked(d.id)) return
    this.drag = { d, handle: hit.handle, startLogical: Math.round(p.logical), startRaw: this.deps.rawAt(p), moved: false, next: d }
    this.down = { x: e.clientX, y: e.clientY, placedFirst: false }
  }

  /** Between clicks the half-placed drawing follows the pointer. */
  private readonly onHover = (e: PointerEvent) => {
    if (this.drag || this.pending.length === 0) return
    const s = this.deps.read()
    if (!s.tool || s.tool !== this.pendingTool) return
    const p = this.deps.pick(e.clientX, e.clientY)
    if (p && p.pane === 0) this.preview(s.tool, p)
  }

  private readonly onMove = (e: PointerEvent) => {
    const drag = this.drag
    if (!drag || !this.down) {
      if (this.owning && this.pending.length > 0) {
        const s = this.deps.read()
        const p = this.deps.pick(e.clientX, e.clientY)
        if (s.tool && p) this.preview(s.tool, p)
      }
      return
    }
    if (!drag.moved && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < CLICK_SLOP) return
    drag.moved = true
    const s = this.deps.read()
    const p = this.deps.pick(e.clientX, e.clientY)
    if (!p) return
    if (drag.handle) {
      const a = this.deps.toAnchor(p)
      if (a) drag.next = setHandle(drag.d, drag.handle, a)
    } else {
      const raw = this.deps.rawAt(p)
      const dp = raw && drag.startRaw ? plain(raw.minus(drag.startRaw).toDecimalPlaces(s.decimals + 2)) : '0'
      drag.next = moveDrawing(drag.d, s.axis, Math.round(p.logical) - drag.startLogical, dp === '-0' ? '0' : dp)
    }
    this.deps.onDraft(drag.next)
  }

  private readonly onUp = (e: PointerEvent) => {
    const down = this.down
    const drag = this.drag
    this.drag = null
    this.down = null
    if (!this.owning) return
    this.owning = false
    if (drag) {
      if (drag.moved && JSON.stringify(drag.next) !== JSON.stringify(drag.d)) this.deps.onChange(drag.next)
      this.deps.onDraft(null)
      return
    }
    const s = this.deps.read()
    if (!s.tool || !down || s.tool !== this.pendingTool) return
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) >= CLICK_SLOP
    const p = this.deps.pick(e.clientX, e.clientY)
    const a = p ? this.deps.toAnchor(p) : null
    if (a && ((moved && down.placedFirst && this.pending.length === 1) || (!moved && !down.placedFirst))) this.pending = [...this.pending, a]
    this.finish(s.tool)
  }

  private readonly onCancel = () => {
    if (this.drag) this.deps.onDraft(null)
    this.drag = null
    this.down = null
    this.owning = false
  }

  /** The tool's last point finishes it. */
  private finish(tool: ToolKind): boolean {
    if (this.pending.length < CLICKS[tool]) return false
    const anchors = this.pending.slice(0, CLICKS[tool])
    this.pending = []
    this.pendingTool = null
    this.deps.onDraft(null)
    this.deps.onMeasureDraft(null)
    this.deps.onPlace(tool, anchors)
    return true
  }

  private preview(tool: ToolKind, p: ChartPoint): void {
    const cursor = this.deps.toAnchor(p)
    if (!cursor || this.pending.length === 0) return
    const anchors = [...this.pending]
    while (anchors.length < CLICKS[tool]) anchors.push(cursor)
    if (tool === 'measure') this.deps.onMeasureDraft({ a: anchors[0]!, b: anchors[1]! })
    else if (tool !== 'note') this.deps.onDraft(drawingFrom(tool, anchors, '~draft', defaultStyle(tool)))
  }
}

/** A price nudged by `steps` of the column's precision (the arrow keys on a selected drawing). */
export function priceStep(decimals: number, steps: number): string {
  return plain(dec(steps).times(dec(10).pow(-decimals)))
}
