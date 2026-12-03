/* THE MEASURE (Wave 7, 26 Sep 2026; w7-hold-line.md §4).

   One function in the browser, `measure(page, …)`, returns what a reader sees inside `<main>` (or
   the open sheet): controls, filled buttons, chips, boxes, charts, figures, prose, columns, rows,
   the fold, sideways scroll, tabs, and the house-style facts (uppercase, mono, the 12 px floor,
   codes, a single series' hue), plus the menu and the words on screen. Three things share it:
   the gate (e2e/journeys/budgets.spec.ts), the sweep tool (scripts/sweep.ts) and any journey
   that calls `expectWithinBudget(page, template, label)`. `findings()` turns one measurement and
   one budget (e2e/budgets.ts) into the list of broken rules — empty when the page holds.

   THE DOM RULES, exactly (§4; where this reads a §10 line, it says so):
     · Visible — ≥ 2 × 2 px, not `visibility: hidden` / `display: none`, and no ancestor that is
       `[hidden]`, `[aria-hidden="true"]`, `.sr-only`, `.visually-hidden`, the provenance panel
       (`.prov-panel`) or the body of a closed `<details>`. Being in the accessibility tree is not
       being on screen.
     · First screen — at scroll 0, the element meets the viewport AND every clipping ancestor (so a
       row below the fold of the Market's own scroll region, or of a sheet's body, is not on it).
     · Control — a visible link, button, field, `summary`, tab, combobox, radio, checkbox, switch
       or menu item, one per element (a control inside a control counts once). Never one inside
       `[data-figure]` / `[data-figure-cell]` (the number is its own provenance trigger, CLAUDE.md
       rule 1; figures are counted as figures), nor inside `[data-legal-act]` on T3 and T4 (X1).
     · Row — T1: `[data-work-row]`; otherwise `tbody tr`, `[role=listitem]`, `[data-settings-row]`.
       A table row's first link is its OPENER, not an action ("the whole row opens its record").
     · Filled — `[data-slot="button"][data-variant="default"]` (the stock Button's own markers).
     · Prose — visible `p` and `[data-page-lede]` on the first screen, outside tables, rows, lists,
       labels, legal acts, folds, figures, the sheet's number and the page actions; a word is a
       whitespace token with a letter or a digit (`wordCount()` in w2-sentence-length.test.ts).
     · Words / controls above the fold, and chips on the page — the 24 Sep sweep's own counts
       (`wordsAboveFold`, `interactiveAboveFold` minus figure triggers), kept identical so the
       totals compare with 17,280 · 994 · 1,273.
     · At 390 every fold limit is the bottom bar's top, minus the phone's 34 px inset for anything
       not docked (viewport.spec.ts's rule). Where no bar is drawn the limit is the viewport's
       bottom, minus the same inset. A bar a sheet covers (the point at its centre is not inside
       it) is no limit: a sheet's body is held to vh − 34, and its docked footer
       (`[data-sheet-footer]`) to vh. "Docked" is a fixed or sticky ancestor BELOW the scope's
       root — a sheet's own `position: fixed` docks nothing — or a `[data-sheet-footer]`.
     · THE CHROME IS NOT THE PAGE (Round 4 · Part 1, 11 Oct 2026). The shell's header, strip, rail
       and bar (`[data-shell-chrome]`) sit outside <main> (components/app/shell.tsx); one inside
       the scope is a finding of its own — "the shell chrome is inside <main>" — because every
       count above would include controls that are not the page's (`chromeInScope`).
     · THE PHONE BAR, D1. A customer's bottom bar is drawn only on a page one of its entries owns,
       so when drawn it holds ≤ 5 entries and exactly one is current. A customer page at 390 with
       no bar must carry the header's back link (`[data-shell-back]`): with neither it is "a dead
       end" — a reader has no way out but the browser's own.
     · A delta is not a series. `hueMarks` skips a mark inside `[data-delta]` (badge-delta.tsx,
       ADR-0008: --up / --down mean direction and are allowed); `FIXTURE_DELTA_HTML` pins it.

   MEASURING AIR IS A FAILURE. A page must resolve its h1 (a sheet: its title) and exactly one
   `[data-template]` equal to the row's template, or `findings()` fails it — a missing marker is
   never a zero. `FIXTURE_HTML` below is the self-test: budgets.spec.ts pins every number it gives,
   so a selector that drifts goes red before a single page can pass by accident. */
import { expect, type Page } from '@playwright/test'

import {
  CHART_ROUTES,
  debtFor,
  isCustomerSeat,
  scopeOf,
  TEMPLATE_BUDGETS,
  type Budget,
  type DebtMeasure,
  type PageBudget,
  type Pattern,
  type SeatCode,
  type Template,
} from '../budgets'

export type Size = '1440' | '390'

/** The two sizes (ui-rules §8): a laptop's window, and a phone's. */
export const SIZES: Readonly<Record<Size, { width: number; height: number }>> = {
  '1440': { width: 1440, height: 810 },
  '390': { width: 390, height: 760 },
}

export type MeasureOptions = {
  scope: 'main' | 'sheet'
  template: Template
  /** Controls inside `[data-legal-act]` are not counted (T3, T4). */
  legalExcluded: boolean
  /** Look for snake_case, UUIDs and long hashes (examiner and document are exempt). */
  codes: boolean
  /** Banned words for this seat and locale (e2e/budgets.ts `screenWords`). */
  words: readonly Pattern[]
}

/** How far past its limit each fold marker ends, in px (≤ 0 holds); null when the marker is absent. */
export type FoldOver = {
  list200: number | null
  table200: number | null
  action: number | null
  sticky: number | null
  fits: number
  kpi: number | null
  title: number | null
}

export type Metrics = {
  /** The HTTP status the page answered (set by the caller; undefined for a journey's own page). */
  status?: number
  /** Every `data-template` on the scope, its ancestors and its descendants. */
  templates: string[]
  /** `[data-shell-chrome]` elements inside the scope: the shell's header, strip, rail or bar in
   *  <main> (0 since Round 4; components/app/shell.tsx). */
  chromeInScope: number
  h1: string | null
  /** Controls on the first screen (the budget's count). */
  controls: number
  /** …outside every row, and in each first-screen row: its actions (the opener excluded) and its
   *  allowance (T1: 1, an `alerts` row 2). */
  outside: number
  rowActions: number[]
  rowAllowance: number[]
  /** …above the first `[data-fold]` (T3). */
  controlsBeforeFold: number
  /** …above the first h2, the body (document). */
  controlsBeforeBody: number
  /** …in the settings content column (T5; the whole scope when there is no column). */
  controlsInColumn: number
  filled: number
  filledHeader: number
  /** A `[data-sheet-next]` / `[data-sheet-nothing]` sentence is drawn. */
  reason: boolean
  chips: number
  chipsPerRow: number[]
  chipsBeforeFold: number
  boxes: number
  zeroBoxes: number
  charts: number
  figuresBeforeFold: number
  prose: number
  proseBeforeAction: number
  /** Visible `thead` cells, per visible table. */
  columns: number[]
  /** Visible `tbody` rows on the first screen, per visible table. */
  rowsVisible: number[]
  emptyTables: number
  /** The Market's own scroll region: how much of it scrolls (reported, not budgeted). */
  innerScrollPx: number | null
  fold: FoldOver
  sideways: number
  tabLevels: number
  tabsAboveList: number
  tabDigits: string[]
  sheets: number
  breadcrumbs: number
  uppercase: string[]
  monoBanned: string[]
  under12: string[]
  codes: string[]
  hueMarks: string[]
  menu: { entries: number; headings: number; activeLabel: string | null; back: boolean; bottomBar: number | null; barCurrent: number | null }
  words: string[]
  /** The 24 Sep sweep's totals measures. */
  controlsAboveFold: number
  wordsAboveFold: number
  chipsTotal: number
}

// ── in the browser ────────────────────────────────────────────────────────────────────

/* Self-contained: Playwright serialises it into the page, so it may reference nothing outside
   its own body. (Under tsx, esbuild's keepNames wraps inner functions in `__name(…)`; the sweep
   tool defines `globalThis.__name` in the page for that.) */
function inPage(o: MeasureOptions & { phoneInset: number }): Metrics {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const phone = vw < 768
  const HIDDEN = '[hidden], [aria-hidden="true"], .sr-only, .visually-hidden, .prov-panel'
  const shown = (el: Element): boolean => {
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return false
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none') return false
    if (el.closest(HIDDEN)) return false
    if (el.closest('details:not([open]) > :not(summary)')) return false
    return true
  }
  /* The part of `el` no clipping ancestor cuts away. */
  const clip = (el: Element) => {
    const r = el.getBoundingClientRect()
    let top = r.top
    let bottom = r.bottom
    let left = r.left
    let right = r.right
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p)
      if (/(auto|scroll|hidden|clip)/.test(`${cs.overflowX} ${cs.overflowY}`)) {
        const pr = p.getBoundingClientRect()
        top = Math.max(top, pr.top)
        bottom = Math.min(bottom, pr.bottom)
        left = Math.max(left, pr.left)
        right = Math.min(right, pr.right)
      }
    }
    return { top, bottom, left, right }
  }
  const first = (el: Element): boolean => {
    const c = clip(el)
    return c.bottom > c.top && c.right > c.left && c.top < vh && c.bottom > 0
  }
  const outermost = (els: Element[]): Element[] => {
    const set = new Set(els)
    return els.filter((el) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false
      return true
    })
  }
  const text = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const words = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
  const ownText = (el: Element): string =>
    Array.from(el.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim()

  const sheets = Array.from(document.querySelectorAll('[data-slot="sheet-content"]')).filter(shown)
  const root: Element | null = o.scope === 'sheet' ? (sheets[sheets.length - 1] ?? null) : document.querySelector('main')
  const bar = Array.from(document.querySelectorAll('nav[data-testid="bottom-bar"]')).find(shown) ?? null
  /* A bar under a sheet's overlay is no limit: the point at its centre belongs to something else. */
  const covered = (el: Element): boolean => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !hit || !el.contains(hit)
  }
  const barTop = bar && !covered(bar) ? bar.getBoundingClientRect().top : null
  /* Docked: a `[data-sheet-footer]`, or a fixed / sticky ancestor below the scope's root — the walk
     stops AT the root, so a sheet's own `position: fixed` does not dock its whole body. */
  const docked = (el: Element): boolean => {
    for (let n: Element | null = el; n && n !== document.body && n !== root; n = n.parentElement) {
      if (n.matches('[data-sheet-footer]')) return true
      const p = getComputedStyle(n).position
      if (p === 'fixed' || p === 'sticky') return true
    }
    return false
  }
  const limit = (el: Element): number => (phone ? (barTop ?? vh) - (docked(el) ? 0 : o.phoneInset) : vh)
  const empty = (): Metrics => ({
    templates: [], chromeInScope: 0, h1: null, controls: 0, outside: 0, rowActions: [], rowAllowance: [], controlsBeforeFold: 0, controlsBeforeBody: 0,
    controlsInColumn: 0, filled: 0, filledHeader: 0, reason: false, chips: 0, chipsPerRow: [], chipsBeforeFold: 0, boxes: 0, zeroBoxes: 0,
    charts: 0, figuresBeforeFold: 0, prose: 0, proseBeforeAction: 0, columns: [], rowsVisible: [], emptyTables: 0, innerScrollPx: null,
    fold: { list200: null, table200: null, action: null, sticky: null, fits: 0, kpi: null, title: null },
    sideways: 0, tabLevels: 0, tabsAboveList: 0, tabDigits: [], sheets: sheets.length, breadcrumbs: 0, uppercase: [], monoBanned: [],
    under12: [], codes: [], hueMarks: [], menu: { entries: 0, headings: 0, activeLabel: null, back: false, bottomBar: null, barCurrent: null },
    words: [], controlsAboveFold: 0, wordsAboveFold: 0, chipsTotal: 0,
  })
  if (!root) return empty()
  const within = (sel: string): Element[] => Array.from(root.querySelectorAll(sel))

  // ── the marker and the name ─────────────────────────────────────────────────────────
  const templates: string[] = []
  for (let n: Element | null = root; n; n = n.parentElement) {
    const t = n.getAttribute('data-template')
    if (t) templates.push(t)
  }
  for (const el of within('[data-template]')) templates.push(el.getAttribute('data-template') ?? '')
  const chromeInScope = within('[data-shell-chrome]').length + (root.closest('[data-shell-chrome]') ? 1 : 0)
  const titleEl = o.scope === 'sheet' ? root.querySelector('[data-slot="sheet-title"]') : root.querySelector('h1')
  const h1 = titleEl && shown(titleEl) ? text(titleEl) || null : null

  // ── controls and rows ───────────────────────────────────────────────────────────────
  const CONTROL =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="tab"], [role="combobox"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"]'
  const controlsAll = outermost(
    within(CONTROL)
      .filter(shown)
      .filter((el) => !el.closest('[data-figure], [data-figure-cell]'))
      .filter((el) => !(o.legalExcluded && el.closest('[data-legal-act]'))),
  )
  const controlsFirst = controlsAll.filter(first)
  const ROW = o.template === 'work-list' ? '[data-work-row]' : 'tbody tr, [role="listitem"], [data-settings-row]'
  const rowsAll = outermost(within(ROW).filter(shown))
  const rowsFirst = rowsAll.filter(first)
  const rowActions: number[] = []
  const rowAllowance: number[] = []
  for (const row of rowsFirst) {
    const inRow = controlsFirst.filter((c) => row.contains(c))
    const opener = o.template !== 'work-list' && inRow[0]?.matches('a[href]') ? 1 : 0
    rowActions.push(inRow.length - opener)
    rowAllowance.push(row.getAttribute('data-work-row') === 'alerts' ? 2 : 1)
  }
  const outside = controlsFirst.filter((c) => !rowsFirst.some((r) => r.contains(c))).length
  const foldEl = within('[data-fold]').find(shown) ?? null
  const foldTop = foldEl ? foldEl.getBoundingClientRect().top : null
  const beforeFold = (el: Element) => foldTop === null || el.getBoundingClientRect().top < foldTop
  const h2 = within('h2').find(shown) ?? null
  const bodyTop = h2 ? h2.getBoundingClientRect().top : null
  const column = root.querySelector('[data-settings-layout] > section') ?? root

  // ── filled, chips, boxes, charts, figures ───────────────────────────────────────────
  const FILLED = '[data-slot="button"][data-variant="default"]'
  const filledEls = within(FILLED).filter(shown)
  const header = Array.from(document.querySelectorAll('header')).find((h) => shown(h) && !root.contains(h) && !h.closest('main')) ?? null
  const filledHeader = header ? Array.from(header.querySelectorAll(FILLED)).filter(shown).length : 0
  const reason = within('[data-sheet-next], [data-sheet-nothing]').some(shown)
  const chipEls = within('[data-state-chip]').filter(shown)
  const tiles = within('[data-stat-tile]').filter(shown)
  const isZero = (s: string): boolean => {
    const t = s.trim()
    if (!t) return false
    const digits = t.replace(/[^0-9]/g, '')
    return digits.length ? /^0+$/.test(digits) : t.includes('—')
  }
  const zeroBoxes = tiles.filter((b) => isZero(b.querySelector('[data-figure-value]')?.textContent ?? '')).length
  const charts = outermost(
    within('[data-chart], [role="img"]').filter(shown).filter((el) => el.matches('[data-chart]') || el.getBoundingClientRect().width >= 120),
  )
  const figures = outermost(within('[data-figure], [data-figure-cell]').filter(shown))
  const primary =
    filledEls[0] ??
    within('[data-page-actions] [data-slot="button"]').find(shown) ??
    within('[data-work-row] [data-slot="button"]').find(shown) ??
    null

  // ── prose ───────────────────────────────────────────────────────────────────────────
  const PROSE_OUT = 'table, [data-work-row], [role="listitem"], li, label, [data-legal-act], [data-fold], [data-figure], [data-sheet-number], [data-page-actions]'
  const proseEls = outermost(within('p, [data-page-lede]').filter(shown).filter((el) => !el.closest(PROSE_OUT)).filter(first))
  const proseOf = (els: Element[]) => els.reduce((n, el) => n + words((el as HTMLElement).innerText ?? el.textContent ?? ''), 0)
  const primaryTop = primary ? primary.getBoundingClientRect().top : null

  // ── tables ──────────────────────────────────────────────────────────────────────────
  const tables = within('table').filter(shown)
  const columns = tables.map((t) => {
    const heads = t.querySelectorAll('thead tr')
    const last = heads[heads.length - 1]
    return last ? Array.from(last.children).filter(shown).length : 0
  })
  const rowsVisible = tables.filter(first).map((t) => Array.from(t.querySelectorAll('tbody tr')).filter(shown).filter(first).length)
  const emptyTables = tables.filter((t) => t.querySelectorAll('tbody tr').length === 0).length
  const scroller = root.querySelector('[data-blotter] [role="region"][tabindex="0"]')
  const innerScrollPx = scroller ? scroller.scrollHeight - scroller.clientHeight : null

  // ── the fold ────────────────────────────────────────────────────────────────────────
  const workList = within('[data-work-list]').find(shown) ?? null
  const list200 = (() => {
    if (!workList) return null
    const top = workList.getBoundingClientRect().top
    const row = within('[data-work-row]').filter(shown).find((r) => r.querySelector('a[href], button'))
    const act = row ? (Array.from(row.querySelectorAll('[data-slot="button"], a[href], button')).find(shown) ?? row) : null
    const actOver = act ? act.getBoundingClientRect().bottom - limit(act) : -Infinity
    return Math.max(phone ? -Infinity : top - 200, actOver, -1)
  })()
  const table200 = (() => {
    const t = tables[0]
    if (!t) return null
    const top = t.getBoundingClientRect().top
    return phone ? top - limit(t) + 1 : top - 200
  })()
  const action = primary ? primary.getBoundingClientRect().bottom - limit(primary) : null
  const sticky = (() => {
    const f = filledEls[0]
    if (!f) return null
    const r = f.getBoundingClientRect()
    return Math.max(-r.top, r.bottom - limit(f))
  })()
  const fits = document.documentElement.scrollHeight - vh - 1
  const kpiEl = within('.kpi').find(shown) ?? null
  const kpi = (() => {
    if (!titleEl) return null
    const lim = (el: Element) => (phone ? limit(el) : Math.min(vh, 400))
    const over = [titleEl.getBoundingClientRect().bottom - lim(titleEl)]
    if (kpiEl) over.push(kpiEl.getBoundingClientRect().bottom - lim(kpiEl))
    return Math.max(...over)
  })()
  const title = titleEl ? titleEl.getBoundingClientRect().bottom - limit(titleEl) : null

  // ── tabs, sheets, breadcrumbs, sideways ─────────────────────────────────────────────
  const strips = outermost(within('[data-page-tabs], [role="tablist"]').filter(shown))
  const tabs = within('[data-page-tabs] a, [role="tab"]').filter(shown)
  const listTop = workList ? workList.getBoundingClientRect().top : null
  const tabsAboveList = listTop === null ? 0 : strips.filter((s) => s.getBoundingClientRect().bottom <= listTop).length
  const breadcrumbs = Array.from(document.querySelectorAll('nav[aria-label="breadcrumb"], [data-slot="breadcrumb"]')).filter(shown).length
  const sideways = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw

  // ── house style: uppercase, mono, the floor, codes, a single series' hue ───────────────
  const regions = [root, ...Array.from(document.querySelectorAll('header, [data-slot="sidebar"]')).filter((r) => shown(r) && !root.contains(r) && !r.contains(root))]
  const sample = (el: Element) => `${el.tagName.toLowerCase()}:${text(el).slice(0, 40)}`
  const uppercase: string[] = []
  const under12: string[] = []
  for (const region of regions) {
    for (const el of [region, ...Array.from(region.querySelectorAll('*'))]) {
      if (!ownText(el) || el.closest('kbd') || !shown(el)) continue
      const cs = getComputedStyle(el)
      if (cs.textTransform === 'uppercase') uppercase.push(sample(el))
      if (parseFloat(cs.fontSize) < 12) under12.push(sample(el))
    }
  }
  const MONO_OUT =
    '[data-figure-value], [data-figure-cell], [data-state-chip], [data-page-tabs] a, [role="tab"], h1, h2, h3, th, label, [data-sidebar="menu-button"]'
  const monoBanned = regions
    .flatMap((r) => [r, ...Array.from(r.querySelectorAll(MONO_OUT))].filter((el) => el.matches(MONO_OUT)))
    .filter(shown)
    .filter((el) => /mono/i.test(getComputedStyle(el).fontFamily.split(',')[0] ?? ''))
    .map(sample)
  const codes: string[] = []
  const textNodes = (region: Element, skip: string): string[] => {
    const out: string[] = []
    const walk = document.createTreeWalker(region, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement
      if (!el || !shown(el) || (skip && el.closest(skip))) continue
      const t = (n.textContent ?? '').trim()
      if (t) out.push(t)
    }
    return out
  }
  if (o.codes) {
    const CODE = [/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/, /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, /\b[0-9a-f]{32,}\b/i]
    for (const t of textNodes(root, 'kbd, code, pre, [translate="no"], [data-fold]')) {
      for (const re of CODE) {
        const m = re.exec(t)
        if (m) codes.push(m[0])
      }
    }
  }
  const hueMarks: string[] = []
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const rgb = (color: string): [number, number, number, number] | null => {
    if (!ctx || !color || color === 'none' || color.startsWith('url(')) return null
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = '#000'
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const d = ctx.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3]]
  }
  const probe = document.createElement('span')
  probe.style.color = 'var(--signal)'
  document.body.appendChild(probe)
  const signal = rgb(getComputedStyle(probe).color)
  probe.remove()
  for (const chart of within('[data-chart]:not([data-compare])').filter(shown)) {
    for (const mark of Array.from(chart.querySelectorAll('path, rect, line, circle'))) {
      // A delta's arrow is direction, not the series (ADR-0008): --up / --down are allowed there.
      if (mark.closest('[data-delta]')) continue
      const r = mark.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) continue
      const cs = getComputedStyle(mark)
      for (const c of [cs.stroke, cs.fill]) {
        const v = rgb(c)
        if (!v || v[3] === 0) continue
        const spread = Math.max(v[0], v[1], v[2]) - Math.min(v[0], v[1], v[2])
        const amber = signal !== null && Math.abs(v[0] - signal[0]) <= 6 && Math.abs(v[1] - signal[1]) <= 6 && Math.abs(v[2] - signal[2]) <= 6
        if (spread > 12 && !amber) hueMarks.push(`${mark.tagName.toLowerCase()} ${c}`)
      }
    }
  }

  // ── the menu, and the words on screen ───────────────────────────────────────────────
  const rail = Array.from(document.querySelectorAll('[data-slot="sidebar-content"] [data-sidebar="menu-button"]')).filter(shown)
  const active = rail.find((b) => b.getAttribute('aria-current') === 'page') ?? null
  const back = Array.from(document.querySelectorAll('[data-shell-back]')).some(shown)
  const menu = {
    entries: rail.length,
    headings: Array.from(document.querySelectorAll('[data-sidebar="group-label"]')).filter(shown).length,
    activeLabel: active ? text(active) || null : null,
    back,
    bottomBar: bar ? bar.querySelectorAll('li').length : null,
    barCurrent: bar ? bar.querySelectorAll('[aria-current="page"]').length : null,
  }
  const screen = regions.flatMap((r) => textNodes(r, '[data-legal-act], [data-legal-line], [translate="no"]')).join(' ')
  const found: string[] = []
  for (const p of o.words) {
    const re = new RegExp(p.source, p.flags.includes('g') ? p.flags : `${p.flags}g`)
    for (const m of screen.matchAll(re)) {
      const at = m.index ?? 0
      found.push(`${m[0]} («${screen.slice(Math.max(0, at - 20), at + m[0].length + 20)}»)`)
      if (found.length >= 5) break
    }
  }

  // ── the 24 Sep sweep's own counts (the totals) ──────────────────────────────────────
  const visible24 = (el: Element) => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const above24 = (el: Element) => {
    const r = el.getBoundingClientRect()
    return r.top < vh && r.bottom > 0 && r.width > 0
  }
  const controlsAboveFold = within('a[href], button, input, select, textarea, [role="tab"], summary')
    .filter(visible24)
    .filter((el) => !el.closest('[data-figure], [data-figure-cell]'))
    .filter(above24).length
  let wordsAboveFold = 0
  const walk24 = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let t = walk24.nextNode(); t; t = walk24.nextNode()) {
    const el = t.parentElement
    if (!el || !visible24(el) || !above24(el)) continue
    wordsAboveFold += (t.textContent ?? '').split(/\s+/).filter(Boolean).length
  }
  const chipsTotal = within('[data-state-chip]').filter(visible24).length

  return {
    templates,
    chromeInScope,
    h1,
    controls: controlsFirst.length,
    outside,
    rowActions,
    rowAllowance,
    controlsBeforeFold: controlsFirst.filter(beforeFold).length,
    controlsBeforeBody: controlsFirst.filter((c) => bodyTop === null || c.getBoundingClientRect().top < bodyTop).length,
    controlsInColumn: controlsFirst.filter((c) => column.contains(c)).length,
    filled: filledEls.length,
    filledHeader,
    reason,
    chips: chipEls.length,
    chipsPerRow: rowsAll.map((r) => chipEls.filter((c) => r.contains(c)).length),
    chipsBeforeFold: chipEls.filter(first).filter(beforeFold).length,
    boxes: tiles.length,
    zeroBoxes,
    charts: charts.length,
    figuresBeforeFold: figures.filter(first).filter(beforeFold).length,
    prose: proseOf(proseEls),
    proseBeforeAction: proseOf(proseEls.filter((el) => primaryTop === null || el.getBoundingClientRect().top < primaryTop)),
    columns,
    rowsVisible,
    emptyTables,
    innerScrollPx,
    fold: { list200, table200, action, sticky, fits, kpi, title },
    sideways,
    tabLevels: strips.length,
    tabsAboveList,
    tabDigits: tabs.map(text).filter((t) => /\p{Nd}/u.test(t)),
    sheets: sheets.length,
    breadcrumbs,
    uppercase,
    monoBanned,
    under12,
    codes,
    hueMarks,
    menu,
    words: found,
    controlsAboveFold,
    wordsAboveFold,
    chipsTotal,
  }
}

// ── in node ──────────────────────────────────────────────────────────────────────────

/** The phone's bottom inset a marker that is not docked must still clear (viewport.spec.ts). */
export const PHONE_INSET = 34

/** Measure the page as it stands (scrolled to the top first). The caller has settled it. */
export async function measure(page: Page, o: MeasureOptions): Promise<Metrics> {
  await page.evaluate(() => window.scrollTo(0, 0))
  return page.evaluate(inPage, { ...o, phoneInset: PHONE_INSET })
}

const norm = (s: string | null): string => (s ?? '').replace(/\s+/g, ' ').trim()

/** Every rule `m` breaks against `b`, as one line each — [] when the page holds. `seat` is null
 *  for a journey's own measurement (no debt, no menu). Prose and words budgets are English
 *  (the plan set them in English); every other rule holds in both locales. */
export function findings(m: Metrics, b: Budget, row: PageBudget, seat: SeatCode | null, size: Size, locale: 'en' | 'tr'): string[] {
  const out: string[] = []
  const say = (s: string) => out.push(s)

  if (m.status !== undefined && m.status !== 200) say(`status ${m.status}, not 200`)
  if (!m.h1) say('measuring air: no visible h1 (a sheet: no sheet title)')
  const marked = m.templates.filter((t) => t === row.template).length
  if (marked !== 1) say(`measuring air: ${marked} [data-template="${row.template}"] (found: ${m.templates.join(', ') || 'none'})`)
  if (out.length) return out

  /* A budget, a measured value, and a debt row that may lift the ceiling for this row and seat. */
  const cap = (measure: DebtMeasure, label: string, value: number, ceiling: number) => {
    const debt = seat ? debtFor(row, seat, measure) : undefined
    if (debt) {
      if (value <= ceiling) say(`${label} ${value} is inside ${ceiling} again: delete the BUDGET_DEBT row ${debt.id} · ${measure} (and its debt-register line)`)
      else if (value > debt.debt) say(`${label} ${value} > the debt ${debt.debt} (BUDGET_DEBT ${debt.id})`)
      return
    }
    if (value > ceiling) say(`${label} ${value} > ${ceiling}`)
  }

  // Controls
  const c = b.controls
  if (c) {
    switch (c.kind) {
      case 'rows': {
        const allowance = m.rowAllowance.reduce((n, x) => n + x, 0)
        cap('controls', `controls (Σ row allowance ${allowance} + ${c.extra})`, m.controls, allowance + c.extra)
        m.rowActions.forEach((n, i) => {
          if (n > m.rowAllowance[i]) say(`row ${i + 1}: ${n} controls > ${m.rowAllowance[i]}`)
        })
        break
      }
      case 'table':
        cap('controls', 'controls outside the rows', m.outside, c.outside)
        m.rowActions.forEach((n, i) => {
          if (n > c.perRow) say(`row ${i + 1}: ${n} actions > ${c.perRow} (its opener is the row)`)
        })
        cap('rows', 'rows on the first screen', m.rowActions.length, c.rows)
        break
      case 'beforeFold':
        cap('controls', 'controls before the first fold', m.controlsBeforeFold, c.max)
        break
      case 'max':
        cap('controls', row.template === 'document' ? 'controls before the body' : 'controls', row.template === 'document' ? m.controlsBeforeBody : m.controls, c.max)
        break
      case 'column':
        cap('controls', 'controls in the content column', m.controlsInColumn, c.max)
        m.rowActions.forEach((n, i) => {
          if (n > c.perRow) say(`row ${i + 1}: ${n} actions > ${c.perRow}`)
        })
        break
    }
  }

  // Filled
  const filled = m.filled + (b.filled.header ? m.filledHeader : 0)
  cap('filled', b.filled.header ? 'filled (header ∪ scope)' : 'filled', filled, b.filled.max)
  if (b.filled.exactly && filled !== b.filled.max && !(b.filled.orReason && filled === 0 && m.reason)) {
    say(`filled ${filled}, not exactly ${b.filled.max}${b.filled.orReason ? ' (and no [data-sheet-next] / [data-sheet-nothing] sentence)' : ''}`)
  }

  // Chips, boxes, charts, figures
  const perRow = b.chips.perRow
  if (perRow !== null) m.chipsPerRow.forEach((n, i) => {
    if (n > perRow) say(`row ${i + 1}: ${n} chips > ${perRow}`)
  })
  if (b.chips.page !== null) cap('chips', 'chips', m.chips, b.chips.page)
  if (b.chips.beforeFold !== null) cap('chips', 'chips before the first fold', m.chipsBeforeFold, b.chips.beforeFold)
  cap('boxes', 'number boxes', m.boxes, b.boxes)
  cap('zeroBoxes', 'zero boxes', m.zeroBoxes, b.zeroBoxes)
  const chartsAllowed = b.charts === 'chart-routes' && CHART_ROUTES.has(row.key) ? 1 : 0
  if (m.charts > chartsAllowed) say(`charts ${m.charts} > ${chartsAllowed}${chartsAllowed ? '' : ' (not a rule-8 place: CHART_ROUTES)'}`)
  if (b.figuresBeforeFold !== null && m.figuresBeforeFold > b.figuresBeforeFold) say(`figures before the first fold ${m.figuresBeforeFold} > ${b.figuresBeforeFold}`)

  // Prose (English only)
  if (locale === 'en' && b.prose !== null) {
    cap('prose', b.proseBeforeAction ? 'prose words before the action' : 'prose words', b.proseBeforeAction ? m.proseBeforeAction : m.prose, b.prose)
  }

  // Tables
  const cols = b.columns
  if (cols !== null) m.columns.forEach((n, i) => {
    if (n > cols) say(`table ${i + 1}: ${n} columns > ${cols}${cols === 5 ? ' (a sixth needs COLUMN_SIX)' : ''}`)
  })
  const rows = b.rows
  if (rows !== null) m.rowsVisible.forEach((n, i) => {
    if (n > rows) say(`table ${i + 1}: ${n} rows on the first screen > ${rows}`)
  })
  if (m.emptyTables) say(`${m.emptyTables} empty table(s): nothing empty is drawn — a sentence instead`)

  // The fold (a row's own `phoneFold` stands in at 390: e2e/budgets.ts)
  const fold = size === '390' && row.phoneFold ? row.phoneFold : b.fold
  const over = m.fold[fold]
  /* D1: a page no entry owns draws no bar at 390, and a sheet covers the bar, so the limit there
     is the viewport's bottom — name the limit that was measured, not a bar that was not there. */
  const where = size === '390' ? (m.menu.bottomBar !== null && scopeOf(row) !== 'sheet' ? 'the bottom bar' : "the viewport's bottom") : 'the first screen'
  switch (fold) {
    case 'list200':
      if (over === null) say('fold list200: no [data-work-list] (a T1 page is one list)')
      else if (over > 0) say(`fold list200: the list starts below 200 px or its first row's action ends past ${where} (+${Math.round(over)} px)`)
      break
    case 'fits':
      if ((over ?? 0) > 0) say(`fold fits: the page is ${Math.round(over ?? 0)} px taller than the viewport`)
      break
    default:
      if (over !== null && over > 0) say(`fold ${fold}: ${Math.round(over)} px past ${fold === 'kpi' && size === '1440' ? '400 px' : fold === 'table200' && size === '1440' ? '200 px' : where}`)
  }

  // Every template
  if (m.chromeInScope > 0) {
    say(`the shell chrome is inside ${scopeIsMain(row) ? '<main>' : 'the sheet'}: ${m.chromeInScope} [data-shell-chrome] (components/app/shell.tsx)`)
  }
  if (m.sideways > 1) say(`scrolls sideways by ${m.sideways} px`)
  /* Rule 9, "tabs carry no counts": always checked, so a BUDGET_DEBT row on it fails once the
     digits are gone (debt only shrinks). */
  cap('tabDigits', m.tabDigits.length ? `a tab carries a count (${m.tabDigits.join(' | ')}):` : 'tabs carrying a count:', m.tabDigits.length, 0)
  if (b.tabs === 'none' && m.tabLevels > 0) say(`${m.tabLevels} tab strip(s) where the template has none`)
  if (b.tabs === 'one-level' && m.tabLevels > 1) say(`${m.tabLevels} tab levels > 1`)
  if (b.tabs === 'none-above-list' && m.tabsAboveList > 0) say(`${m.tabsAboveList} tab strip(s) above the work list`)
  if (m.sheets > 1) say(`${m.sheets} sheets open at once`)
  if (m.breadcrumbs) say('a breadcrumb is drawn')
  if (m.uppercase.length) say(`uppercase: ${m.uppercase.slice(0, 3).join(' | ')}`)
  if (m.monoBanned.length) say(`monospace where banned: ${m.monoBanned.slice(0, 3).join(' | ')}`)
  if (m.under12.length) say(`text under 12 px: ${m.under12.slice(0, 3).join(' | ')}`)
  if (b.codes && m.codes.length) say(`codes on screen: ${m.codes.slice(0, 3).join(' | ')}`)
  if (m.hueMarks.length) say(`a single-series chart paints a hue: ${m.hueMarks.slice(0, 2).join(' | ')}`)

  // The menu (a page's own measurement, as a seat that has one)
  if (seat && seat !== 'OUT' && scopeIsMain(row)) {
    const most = isCustomerSeat(seat) ? 5 : 6
    if (m.menu.entries > most) say(`menu: ${m.menu.entries} entries > ${most}`)
    if (m.menu.headings) say(`menu: ${m.menu.headings} group heading(s)`)
    /* D1: when drawn, ≤ 5 and exactly one lit; when not, a customer page needs its back link. */
    if (m.menu.bottomBar !== null) {
      if (m.menu.bottomBar > 5) say(`bottom bar: ${m.menu.bottomBar} entries > 5`)
      if (m.menu.barCurrent !== 1) say(`bottom bar: ${m.menu.barCurrent} current entries, not 1`)
    } else if (size === '390' && isCustomerSeat(seat) && !m.menu.back) {
      say('a dead end: no bottom bar and no back link at 390 (D1: a page no menu entry owns carries [data-shell-back])')
    }
    if (size === '1440' && !m.menu.back && m.menu.activeLabel && norm(m.menu.activeLabel) !== norm(m.h1)) {
      say(`name ≠ place: the lit menu entry reads "${norm(m.menu.activeLabel)}", the h1 "${norm(m.h1)}"`)
    }
  }
  if (m.words.length) say(`banned words on screen: ${m.words.join(' | ')}`)
  return out
}

function scopeIsMain(row: PageBudget): boolean {
  return (row.scope ?? (row.census === 'sheet' ? 'sheet' : 'main')) === 'main'
}

/** For a journey: hold what is on screen now (the open sheet, else <main>) to `template`'s budget.
 *  A flow step past the first needs a draft the sweep cannot make (w7-hold-line.md §5). */
export async function expectWithinBudget(page: Page, template: Template, label: string): Promise<void> {
  const sheet = await page.locator('[data-slot="sheet-content"]').first().isVisible().catch(() => false)
  const size: Size = (page.viewportSize()?.width ?? 1440) < 768 ? '390' : '1440'
  const locale = /^\/tr(\/|$)/.test(new URL(page.url()).pathname) ? 'tr' : 'en'
  const b = TEMPLATE_BUDGETS[template]
  const m = await measure(page, { scope: sheet ? 'sheet' : 'main', template, legalExcluded: b.legalExcluded, codes: b.codes, words: [] })
  const row: PageBudget = { id: label, key: `journey:${label}`, template, seats: [], census: 'state', scope: sheet ? 'sheet' : 'main' }
  expect(findings(m, b, row, null, size, locale), `${label}: inside the ${template} budget (e2e/budgets.ts)`).toEqual([])
}

// ── the self-test ────────────────────────────────────────────────────────────────────

/* Every selector the measure leans on, once, with a number that is known. budgets.spec.ts sets it
   as the page and pins `FIXTURE_EXPECT` (measured as `flow`: the legal act's two controls are not
   counted) and `FIXTURE_EXPECT_TABLE` (as `table`: they are). What is NOT counted is here on
   purpose: the number's own button, a screen-reader-only link, a button in a closed fold, and a
   UUID inside a fold. */
export const FIXTURE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  body { margin: 0; font: 14px/1.4 sans-serif; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
  table { border-collapse: collapse; }
  td, th { padding: 4px 8px; }
</style></head><body>
<header data-shell-chrome><a href="/home">Home</a></header>
<div data-slot="sidebar">
  <div data-slot="sidebar-content">
    <div data-sidebar="group-label">Area</div>
    <a data-sidebar="menu-button" href="/budget" aria-current="page">Budget</a>
  </div>
</div>
<main data-template="flow">
  <h1>Budget</h1>
  <nav data-page-tabs><a href="/open">Open · 2</a> <a href="/history">History</a></nav>
  <button data-slot="button" data-variant="default">Save</button>
  <button data-slot="button" data-variant="outline">Back</button>
  <button type="button">Plain</button>
  <span data-figure=""><button type="button">1,200</button></span>
  <a class="sr-only" href="/skip">Skip to the list</a>
  <details data-fold="more"><summary>More</summary><button type="button">Inside a closed fold</button></details>
  <div data-fold="ids"><span>123e4567-e89b-42d3-a456-426614174000</span></div>
  <section data-legal-act="terms"><label><input type="checkbox"> I agree</label><button type="button">Sign</button></section>
  <p>One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one twenty-two twenty-three twenty-four twenty-five twenty-six twenty-seven twenty-eight twenty-nine thirty thirty-one</p>
  <table>
    <thead><tr><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th>F</th><th>G</th></tr></thead>
    <tbody>
      <tr><td><span data-state-chip="">Open</span> <span data-state-chip="">Late</span></td><td>b</td><td>c</td><td>d</td><td>e</td><td>f</td><td>g</td></tr>
      <tr><td><span data-state-chip="">Open</span> <span data-state-chip="">Late</span></td><td>b</td><td>c</td><td>d</td><td>e</td><td>f</td><td>g</td></tr>
    </tbody>
  </table>
  <table><thead><tr><th>Nothing</th></tr></thead><tbody></tbody></table>
  <span style="text-transform: uppercase">loud</span>
  <span style="font-size: 10px">tiny</span>
  <span>snake_case_token</span>
</main>
</body></html>`

/** What `measure(FIXTURE_HTML, { template: 'flow' })` must give. */
export const FIXTURE_EXPECT = {
  templates: ['flow'],
  // The header is outside <main>, as the shell draws it since Round 4.
  chromeInScope: 0,
  h1: 'Budget',
  // tabs 2 + Save, Back, Plain + the fold's summary; not the figure's button, the sr-only link,
  // the closed fold's button, or the legal act's tick and Sign (flow).
  controls: 6,
  filled: 1,
  filledHeader: 0,
  chips: 4,
  chipsPerRow: [2, 2],
  prose: 31,
  columns: [7, 1],
  emptyTables: 1,
  figuresBeforeFold: 1,
  boxes: 0,
  charts: 0,
  tabLevels: 1,
  tabDigits: ['Open · 2'],
  uppercase: ['span:loud'],
  under12: ['span:tiny'],
  codes: ['snake_case_token'],
  menu: { entries: 1, headings: 1, activeLabel: 'Budget' },
} as const

/** The same page measured as `table`: the legal act's two controls count now. */
export const FIXTURE_EXPECT_TABLE = { controls: 8 } as const

/* Round 4 · Part 1 (11 Oct 2026): two more self-tests, each a page that is known.

   FIXTURE_DELTA_HTML — a single-series chart with a red mark that is the SERIES (counted: a hue on a
   series is the finding) and a green mark inside `[data-delta]` (not counted: a delta's arrow is
   direction, ADR-0008). `hueMarks` must hold exactly the red one.

   FIXTURE_CHROME_HTML — the shell's header drawn inside <main>, the way every signed-in page drew it
   before Round 4. `chromeInScope` must be 1, and `findings()` must say "the shell chrome is inside
   <main>". */
export const FIXTURE_DELTA_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>body { margin: 0; font: 14px/1.4 sans-serif; }</style></head><body>
<main data-template="record">
  <h1>Series</h1>
  <div data-chart="">
    <svg width="240" height="80" viewBox="0 0 240 80">
      <rect x="0" y="0" width="120" height="80" fill="rgb(220, 38, 38)"></rect>
      <g data-delta=""><rect x="120" y="0" width="120" height="80" fill="rgb(22, 163, 74)"></rect></g>
    </svg>
  </div>
</main>
</body></html>`

/** What `measure(FIXTURE_DELTA_HTML)` must give: the series' red mark, and not the delta's green. */
export const FIXTURE_DELTA_EXPECT = { hueMarks: ['rect rgb(220, 38, 38)'] } as const

export const FIXTURE_CHROME_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>body { margin: 0; font: 14px/1.4 sans-serif; }</style></head><body>
<main data-template="flow">
  <header data-shell-chrome><button type="button">Menu</button></header>
  <h1>Chrome</h1>
  <button data-slot="button" data-variant="default">Save</button>
</main>
</body></html>`
