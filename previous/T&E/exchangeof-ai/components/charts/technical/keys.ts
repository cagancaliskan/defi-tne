/* The workspace's keyboard map and its guard (spec §3.3.10, critique 2 E2, WCAG 2.1.4). Pure:
   tests/unit/charts/keys.test.ts pins it.

   SCOPE. Keys act only while focus is inside the workspace (the caller listens on the
   workspace root). Arrow keys, Home/End, PageUp/PageDown and ± act only when the target IS the
   plot slider. Alt-letters, `/`, Delete and ⌘Z are ignored when the target is an input, a
   textarea, a select, `[contenteditable]`, or has role radio, tab, menuitem, option or slider —
   so typing a note, or arrowing through a menu, never fires a chart command. Nothing fires
   while an IME is composing. Alt-letters match `e.code`, not `e.key`: macOS turns Alt+T into
   "†".

   PLACING A DRAWING WITHOUT A POINTER (WCAG 2.1.1). With a tool armed and the plot slider
   focused, Enter drops the tool's next point on the tracked published day (at its published
   value), the arrows move the tracked day, the last Enter finishes, and Esc cancels. */

export type KeyLike = { key: string; code: string; altKey: boolean; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; isComposing: boolean }
export type KeyTarget = { tagName: string; role: string | null; isContentEditable: boolean; isPlotSlider: boolean }

/** The drawing tools' shortcuts: Alt+letter arms the tool (Alt+F Fibonacci; spec §3.3.10). */
export const TOOL_KEYS = { KeyT: 'trend', KeyY: 'ray', KeyH: 'hline', KeyJ: 'hray', KeyV: 'vline', KeyB: 'rect', KeyF: 'fib', KeyN: 'note', KeyM: 'measure' } as const
export type ToolKey = (typeof TOOL_KEYS)[keyof typeof TOOL_KEYS]

export type KeyCommand =
  | 'stepBack'
  | 'stepForward'
  | 'home'
  | 'end'
  | 'pageBack'
  | 'pageForward'
  | 'zoomIn'
  | 'zoomOut'
  | 'panBack'
  | 'panForward'
  | 'measureBack'
  | 'measureForward'
  | 'resetView'
  | 'escape'
  | 'indicators'
  | 'undo'
  | 'redo'
  | 'deleteSelected'
  | 'place'
  | { tool: ToolKey }

const GUARDED_ROLES = new Set(['radio', 'tab', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'slider'])

/** A target that owns its own keys: typing there must never fire a chart command. */
export function isGuarded(t: KeyTarget): boolean {
  const tag = t.tagName.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable || (t.role !== null && GUARDED_ROLES.has(t.role))
}

export function commandFor(e: KeyLike, target: KeyTarget, ctx: { measureArmed: boolean; toolArmed?: boolean }): KeyCommand | null {
  if (e.isComposing) return null
  if (e.key === 'Escape') return 'escape'

  if (target.isPlotSlider && !e.altKey && !e.metaKey && !e.ctrlKey) {
    switch (e.key) {
      case 'Enter':
        return ctx.toolArmed || ctx.measureArmed ? 'place' : null
      case 'ArrowLeft':
        return e.shiftKey ? (ctx.measureArmed ? 'measureBack' : 'panBack') : 'stepBack'
      case 'ArrowRight':
        return e.shiftKey ? (ctx.measureArmed ? 'measureForward' : 'panForward') : 'stepForward'
      case 'Home':
        return 'home'
      case 'End':
        return 'end'
      case 'PageUp':
        return 'pageBack'
      case 'PageDown':
        return 'pageForward'
      case '+':
      case '=':
        return 'zoomIn'
      case '-':
      case '_':
        return 'zoomOut'
    }
  }

  if (isGuarded(target)) return null

  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.code === 'KeyZ') return e.shiftKey ? 'redo' : 'undo'
  if (e.altKey && !e.metaKey && !e.ctrlKey) {
    if (e.code === 'KeyR') return 'resetView'
    const tool = (TOOL_KEYS as Record<string, ToolKey | undefined>)[e.code]
    return tool ? { tool } : null
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return null
  if (e.key === '/') return 'indicators'
  if (e.key === 'Delete' || e.key === 'Backspace') return 'deleteSelected'
  return null
}

/** The KeyTarget of a DOM event target (the workspace passes `e.target`). */
export function targetOf(el: EventTarget | null, plotSlider: Element | null): KeyTarget {
  const node = el as (HTMLElement & { isContentEditable?: boolean }) | null
  return {
    tagName: node?.tagName ?? '',
    role: node?.getAttribute?.('role') ?? null,
    isContentEditable: !!node?.isContentEditable,
    isPlotSlider: !!node && node === plotSlider,
  }
}

/** A shortcut as this platform names it: macOS spells Alt as ⌥ (its keyboards say Option). The
 *  tables (drawings/tools.ts `TOOL_SHORTCUT`, the context menu) keep the one canonical spelling. */
export function shortcutText(shortcut: string, mac: boolean): string {
  return mac ? shortcut.replace(/^Alt\+/, '⌥') : shortcut
}
