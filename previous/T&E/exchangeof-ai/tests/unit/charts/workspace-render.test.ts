/* The Technical workspace rendered to static markup from the fixture story (tests/unit/charts/
   story.ts) — the markup contract a static render CAN prove; the engine itself (a canvas) is
   e2e/journeys/charts.spec.ts's (lane D1). `createElement`, not JSX: vitest collects *.test.ts.

     · the host: `data-engine="lwc"`, a named region, the canvas host `aria-hidden`;
     · the plot slider: `role="slider"`, a name, min/max/now, and a value text "{date}, {value},
       {kind}" formatted by fmt-v0 — identical digits in EN and TR;
     · one Radix Toolbar for the top bar and one for the ranges (one tab stop each); the drawing
       rail and the icon column are CLOSED at first (Round 4 · D8) — Draw and Panels, two pressed
       toggles in the top bar, open them — and, open, the rail is one vertical toolbar and the
       icon column a vertical tablist, the panel itself still closed;
     · every published value a <Figure>/<FigureCell> (amber exactly when transacted), every other
       number inside the figure family — no bare digit anywhere in the text (rule 1);
     · no hand-written amber, no blur, no underline class, no `<abbr>`;
     · only ranges that hold ≥ 6 published days are drawn; the mode link carries chart=simple;
     · the panels (Details, Data window, Table, Series, Objects) through the same context. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { storyActivity, storyCompare, storyProps, TODAY } from './story'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
  useLinkStatus: () => ({ pending: false }),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}))

const { Workspace } = await import('@/components/charts/technical/workspace')
const { Rail } = await import('@/components/charts/technical/rail')
const { RightPanel } = await import('@/components/charts/technical/right-panel')
const { TopBar } = await import('@/components/charts/technical/top-bar')
const { TooltipProvider } = await import('@/components/ui/tooltip')
const { Ctx } = await import('@/components/charts/technical/context')
const { Details } = await import('@/components/charts/technical/panel/details')
const { DataWindow } = await import('@/components/charts/technical/panel/data-window')
const { DayTable, SeriesTable } = await import('@/components/charts/technical/panel/tables')
const { Objects } = await import('@/components/charts/technical/panel/objects')
const { SelectionOverlay, DrawingHints } = await import('@/components/charts/technical/drawing-bar')
const { SavedSets } = await import('@/components/charts/technical/sets')
const { buildModel } = await import('@/components/charts/technical/model')
const { createStores } = await import('@/components/charts/technical/hooks')
const { DEFAULT_FACTS, defaultState, specOf } = await import('@/components/charts/technical/state')
const { dayObservation } = await import('@/components/charts/technical/observation')
const { publishedOf } = await import('@/lib/charts/shape')
type WorkspaceCtx = import('@/components/charts/technical/context').WorkspaceCtx
type TechnicalProps = import('@/components/charts/technical/props').TechnicalProps

const ROOT = join(__dirname, '..', '..', '..')
const messages = (l: 'en' | 'tr') => JSON.parse(readFileSync(join(ROOT, '.generated', 'messages', `${l}.json`), 'utf8')) as Record<string, unknown>

function wrap(locale: 'en' | 'tr', child: ReactNode): string {
  return renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale) as never, timeZone: 'UTC', children: h(TooltipProvider, null, child) }))
}

// ── a minimal walker over React's static markup (well-formed, void elements self-closed) ──

type Node = { tag: string; attrs: string }
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const ALLOWED = (n: Node) =>
  /\bdata-(figure|figure-cell|stamp|money|rate|allow-digits)\b/.test(n.attrs) || ['code', 'kbd', 'pre', 'time', 'samp', 'script', 'style', 'svg'].includes(n.tag) || /class="[^"]*\b(tabular-nums|font-mono)\b/.test(n.attrs)

/** Every text run with a digit that no figure-family ancestor holds (e2e/fixtures/figures.ts
 *  `bareDigits`, statically). */
export function bareDigits(html: string): string[] {
  const out: string[] = []
  const stack: Node[] = []
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g
  for (const m of html.matchAll(re)) {
    if (m[5] !== undefined) {
      if (/\d/.test(m[5]) && !stack.some(ALLOWED)) out.push(m[5].trim())
      continue
    }
    const [, close, tag, attrs, self] = m
    if (close) {
      const at = stack.map((n) => n.tag).lastIndexOf(tag!.toLowerCase())
      if (at >= 0) stack.length = at
    } else if (!self && !VOID.has(tag!.toLowerCase())) stack.push({ tag: tag!.toLowerCase(), attrs: attrs ?? '' })
  }
  return out
}

/** The formatted value of every figure and figure cell, in document order. */
const figureStrings = (html: string) => [...html.matchAll(/data-figure-value[^>]*>([^<]*)</g), ...html.matchAll(/data-figure-cell="[^"]*"[^>]*><span>([^<]*)</g)].map((m) => m[1]!)

function ctxFor(props: TechnicalProps, over: Partial<ReturnType<typeof defaultState>> = {}): WorkspaceCtx {
  const state = { ...defaultState('3m'), ...over }
  const model = buildModel({ primary: props.primary, listRate: props.listRate ?? null, compare: props.compare, activity: props.activity ?? null, today: props.today, state })
  const t = (k: string, v?: Record<string, string>) => {
    // The real translator, bound to the charts namespace, as the workspace's useChartsT gives it.
    const msg = k.split('.').reduce<unknown>((o, key) => (o as Record<string, unknown>)?.[key], (messages('en') as Record<string, unknown>).charts)
    return typeof msg === 'string' ? msg.replace(/\{(\w+)\}/g, (all, name: string) => v?.[name] ?? all) : `charts.${k}`
  }
  return {
    props,
    state,
    notice: null,
    canUndo: false,
    canRedo: false,
    dispatch: () => {},
    model,
    published: publishedOf(props.primary.points),
    stores: createStores(),
    t,
    obs: (d) => dayObservation(d, props.primary.unit, props.primary.decimals, props.labels.nTransactions),
    commands: {
      resetView() {},
      openIndicators() {},
      trackTo() {},
      copyLink() {},
      saveImage() {},
      copyImage() {},
      openSettings() {},
      askReset() {},
      askRemoveDrawings() {},
      addHline() {},
      copyValue() {},
      armTool() {},
      finishNote() {},
      cancelNote() {},
      clearMeasure() {},
      deleteSelected() {},
      nudge() {},
      addCompare() {},
      removeCompare() {},
      saveSet() {},
      applySet() {},
      deleteSet() {},
    },
    facts: { ...DEFAULT_FACTS, compared: props.compare.length },
    snapshot: true,
    storage: 'ok',
    status: null,
    measure: null,
    noteAt: null,
    sets: [],
    setsStatus: 'ok',
    coarse: false,
    ui: {
      settingsOpen: false,
      setSettingsOpen() {},
      sheetTab: null,
      setSheetTab() {},
      drawOpen: false,
      setDrawOpen() {},
      compareOpen: false,
      setCompareOpen() {},
      railOpen: true,
      setRailOpen() {},
      panelsOpen: true,
      setPanelsOpen() {},
    },
    focus: { track() {}, restore() {}, plot() {} },
    kbAnchors: 0,
  }
}

const panel = (locale: 'en' | 'tr', ctx: WorkspaceCtx, el: ReactNode) => wrap(locale, h(Ctx.Provider, { value: ctx }, el))

describe('the workspace markup (spec §3.3, C12)', () => {
  const html = wrap('en', h(Workspace, storyProps()))

  it('is a named region with the engine host, and the canvas host is hidden from assistive technology', () => {
    expect(html).toMatch(/<section[^>]*data-engine="lwc"/)
    expect(html).toMatch(/<section[^>]*aria-label="Technical chart"/)
    // `isolate`: the engine's canvases stack inside their host, so the legend's buttons stay on top.
    expect(html).toMatch(/<div aria-hidden="true" data-chart-host="true" class="absolute inset-0 isolate"><\/div>/)
  })

  it('the plot takes focus from a press (tabindex −1, no tab stop), so the chart keys outlive a click', () => {
    expect(html).toMatch(/<div tabindex="-1" data-chart-plot="true" class="[^"]*outline-none/)
  })

  it('the plot slider has a name, a range and a value text formatted by fmt-v0', () => {
    const slider = /<div role="slider"[^>]*>/.exec(html)?.[0] ?? ''
    expect(slider).toContain('aria-label="Published days"')
    expect(slider).toMatch(/aria-valuemin="0"/)
    expect(slider).toMatch(/aria-valuetext="23 Sep 2026, \$\d+\.\d{2}\/PTU-mo, Index"/)
    expect(slider).toContain('tabindex="0"')
  })

  it('the top bar and the ranges are Radix toolbars; the rail and the icon column start closed (D8)', () => {
    // The top bar, the price legend's controls and the ranges — no drawing rail at rest.
    expect(html.match(/role="toolbar"/g)).toHaveLength(3)
    expect(html).not.toContain('data-chart-rail')
    expect(html).not.toContain('aria-label="Drawing tools"')
    // No icon column, so no tab strip on the first screen, and no panel.
    expect(html).not.toContain('role="tablist"')
    expect(html).not.toContain('role="tab"')
    expect(html).not.toContain('data-chart-panel=')
    // Draw and Panels open them: two toggles in the top bar, not pressed.
    expect(html).toMatch(/data-draw-toggle=""[^>]*aria-pressed="false"/)
    expect(html).toMatch(/data-panels-toggle=""[^>]*aria-pressed="false"/)
    expect(html).toMatch(/data-draw-toggle[^>]*>(?:(?!<\/button>)[\s\S])*>Draw<\/span>/)
    expect(html).toMatch(/data-panels-toggle[^>]*>(?:(?!<\/button>)[\s\S])*>Panels<\/span>/)
  })

  it('opened, the rail is a vertical toolbar and the icon column a vertical tablist; the panel still starts closed; the toggles are pressed', () => {
    const ctx = ctxFor(storyProps())
    const rail = panel('en', ctx, h(Rail))
    expect(rail).toMatch(/role="toolbar"[^>]*aria-orientation="vertical"[^>]*data-chart-rail|data-chart-rail[^>]*aria-orientation="vertical"|aria-orientation="vertical"[^>]*aria-label="Drawing tools"|aria-label="Drawing tools"[^>]*aria-orientation="vertical"/)
    const column = panel('en', ctx, h(RightPanel))
    expect(column).toMatch(/role="tablist"[^>]*aria-orientation="vertical"|aria-orientation="vertical"[^>]*role="tablist"/)
    expect(column).not.toContain('data-chart-panel=')
    const bar = panel('en', ctx, h(TopBar))
    expect(bar).toMatch(/data-draw-toggle=""[^>]*aria-pressed="true"/)
    expect(bar).toMatch(/data-panels-toggle=""[^>]*aria-pressed="true"/)
  })

  it('the series menu reads the word "Series", never the code: no snake_case text on the first screen (P09t)', () => {
    const trigger = /<button[^>]*aria-label="Series: [^"]*"[^>]*>([\s\S]*?)<\/button>/.exec(html)
    expect(trigger?.[1]).toContain('>Series</span>')
    expect(trigger?.[1]).not.toContain('AZ-PTU-WEU')
    // Every code-shaped text on the workspace's first screen sits in <code> (the header row's
    // muted ticker), where the budget gate reads it as an allowed code.
    const text = html.replace(/<code[^>]*>[^<]*<\/code>/g, '').replace(/<[^>]+>/g, ' ')
    expect(text).not.toMatch(/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/)
  })

  it('draws only ranges with ≥ 6 published days, and no range is lost to a pan at rest', () => {
    const ranges = [...html.matchAll(/data-range="(\w+)"/g)].map((m) => m[1])
    expect(ranges).toEqual(['1m', '3m', '6m', 'ytd', '1y', '5y', 'all'])
    expect(html).toMatch(/aria-pressed="true"[^>]*data-range="3m"/)
  })

  it('every published value is a figure; amber exactly on the transacted one; no bare digit anywhere', () => {
    expect(html).toContain('data-figure="chart:technical:header"')
    expect(html).toMatch(/data-figure-cell="chart:legend:value"[^>]*data-tone="signal"|data-tone="signal"[^>]*data-figure-cell="chart:legend:value"/)
    expect(bareDigits(html)).toEqual([])
  })

  it('no hand-written amber, no blur, no underline, no <abbr>', () => {
    expect(html).not.toMatch(/text-signal|backdrop-blur|(?<![\w-])underline\b|(?<![\w-])decoration-(?!clone)|<abbr/)
  })

  it('the mode link carries chart=simple and the memory attribute; Log is offered on positive data', () => {
    expect(html).toMatch(/href="\/series\/AZ-PTU-WEU\?chart=simple[^"]*"[^>]*data-chart-mode-link="simple"|data-chart-mode-link="simple"[^>]*href="\/series\/AZ-PTU-WEU\?chart=simple/)
    expect(html).toContain('>Log<')
  })

  it('the image buttons appear only with a licensee snapshot, never with a staff or sample layer', () => {
    expect(html).toContain('aria-label="Save image"')
    const staff = wrap('en', h(Workspace, storyProps({ sample: { ...storyProps().primary, id: 'index.sample.staff', points: [] } as never })))
    expect(staff).not.toContain('aria-label="Save image"')
    const unlicensed = wrap('en', h(Workspace, storyProps({ capabilities: { ...storyProps().capabilities, snapshot: false, stamp: null } })))
    expect(unlicensed).not.toContain('aria-label="Save image"')
  })

  it('EN and TR print the same number strings; the words differ', () => {
    const tr = wrap('tr', h(Workspace, storyProps({ locale: 'tr' })))
    expect(figureStrings(tr)).toEqual(figureStrings(html))
    expect(figureStrings(html).length).toBeGreaterThan(1)
    expect(tr).toMatch(/aria-valuetext="23 Sep 2026, \$\d+\.\d{2}\/PTU-mo, Endeks"/)
    expect(bareDigits(tr)).toEqual([])
  })

  it('with an indicator on the price pane, its legend words name the period, and its values are rates', () => {
    const withMa = wrap('en', h(Workspace, storyProps({ view: { ...storyProps().view, indicators: [{ kind: 'sma', params: { length: 20 } }] } })))
    expect(withMa).toContain('data-legend-indicator="sma1"')
    expect(withMa).toMatch(/Moving average · <span><span class="tabular-nums ">20<\/span><\/span> published days/)
    expect(withMa).toContain('calculated')
    expect(bareDigits(withMa)).toEqual([])
  })
})

describe('the panels', () => {
  const props = storyProps()

  it('Details: a zero count is not drawn — no assessment in range, no "Of which assessments" row', () => {
    const clean = { ...props, primary: { ...props.primary, points: props.primary.points.map((p) => ({ ...p, flagged: false })) } }
    const html = panel('en', ctxFor(clean, { baseRange: 'all' }), h(Details))
    expect(html).toContain('data-figure-cell="chart:details:days"')
    expect(html).not.toContain('data-figure-cell="chart:details:assessments"')
    expect(html).not.toContain('Of which assessments')
  })

  it('Details: a quiet figure, the state chip, key facts as figure cells, notices from real records', () => {
    const html = panel('en', ctxFor(props, { baseRange: 'all' }), h(Details))
    expect(html).toContain('data-figure="chart:technical:details"')
    expect(html).toContain('data-density="quiet"')
    expect(html).toContain('data-code="published"')
    for (const k of ['high', 'low', 'days', 'assessments']) expect(html).toContain(`data-figure-cell="chart:details:${k}"`)
    expect(html).toContain('ref-v0.2</code>')
    expect(html).toContain('A late print was restated')
    expect(bareDigits(html)).toEqual([])
  })

  it('Data window: the tracked day\'s value, sample, stamps and method, all through the figure family', () => {
    const ctx = ctxFor(props, { indicators: [specOf({ kind: 'rsi', params: { length: 14 } }, 'rsi1')] })
    const html = panel('en', ctx, h(DataWindow))
    expect(html).toContain('data-figure-cell="chart:data:value"')
    expect(html).toMatch(/Based on <span><span class="tabular-nums ">\d+<\/span><\/span> transactions/)
    expect(html).toContain('<time dateTime="2026-09-23T16:00:00.000Z"')
    expect(html).toContain('ref-v0.2</code>')
    expect(html).toContain('Relative strength (RSI)')
    expect(bareDigits(html)).toEqual([])
  })

  it('Data window at Week shows the candle\'s O H L C as four figure cells', () => {
    const html = panel('en', ctxFor(props, { type: 'candles', interval: 'week' }), h(DataWindow))
    for (const k of ['o', 'h', 'l', 'c']) expect(html).toContain(`data-figure-cell="chart:data:${k}"`)
  })

  it('Table: the house DataTable with column provenance, newest first; Series: rows are links', () => {
    const table = panel('en', ctxFor(props), h(DayTable))
    expect(table).toContain('data-figure-cell="chart:technical:table:value"')
    const dates = [...table.matchAll(/<time dateTime="(\d{4}-\d{2}-\d{2})"/g)].map((m) => m[1]!)
    expect(dates[0]).toBe(TODAY)
    expect([...dates].sort().reverse()).toEqual(dates)
    // The house DataTable's own page bar ("100 of 148 rows", "Page 1 of 2") prints its counts as
    // plain text — components/app/data-table.tsx is P0's, reported, not patched here.
    expect(bareDigits(table).filter((s) => !/ of .* rows$|^Page .* of /.test(s))).toEqual([])
    const series = panel('en', ctxFor(props), h(SeriesTable))
    expect(series).toMatch(/<a href="\/series\/OA-GC-USE\?chart=technical&amp;range=3m"[^>]*data-primary=""/)
    expect(series).toContain('data-direction="down"')
    expect(series).not.toMatch(/<button[^>]*data-direction/)
    expect(bareDigits(series)).toEqual([])
  })

  it('Objects: a reader\'s level prints as a rate, never as a published figure', () => {
    const ctx = ctxFor(props, { drawings: [{ id: 'h1', kind: 'hline', p: '104.5', style: { w: 1, dash: 'solid', ink: 'fg' } }] })
    const html = panel('en', ctx, h(Objects))
    expect(html).toContain('data-drawing="h1"')
    expect(html).toContain('$104.50/PTU-mo')
    expect(html).not.toContain('data-figure')
  })
})

describe('C-M2 on screen: the rail, compare, drawings, sets', () => {
  const props = storyProps({ compare: [storyCompare('AZ-PTU-SEC')], view: { ...storyProps().view, compare: ['AZ-PTU-SEC'] }, activity: storyActivity() })
  const html = wrap('en', h(Workspace, props))

  it('the rail is ONE vertical toolbar: the crosshair (pressed), five groups, snap on, lock and hide off', () => {
    const rail = panel('en', ctxFor(props), h(Rail))
    expect(rail).toMatch(/aria-orientation="vertical"/)
    expect(rail).toMatch(/aria-label="Crosshair" aria-pressed="true"/)
    for (const g of ['lines', 'fib', 'shapes', 'notes', 'measure']) expect(rail).toContain(`data-rail-group="${g}"`)
    for (const [name, on] of [['Snap to published days', 'true'], ['Lock drawings', 'false'], ['Hide drawings', 'false']]) expect(rail).toContain(`aria-label="${name}" aria-pressed="${on}"`)
    // Nothing drawn: no Remove all.
    expect(rail).not.toContain('Remove all drawings')
    // A flyout's chevron is named by its group.
    expect(rail).toContain('aria-label="Lines"')
  })

  it('the legend is ONE toolbar: its rows take the pointer over their words only, and a toggle keeps its name', () => {
    const legend = /<div[^>]*role="toolbar"[^>]*data-legend="true"[^>]*>|<div[^>]*data-legend="true"[^>]*role="toolbar"[^>]*>/.exec(html)?.[0] ?? ''
    expect(legend).toContain('aria-label="On this chart"')
    expect(html).toMatch(/data-legend-compare="AZ-PTU-SEC" data-focus-row="true" class="group pointer-events-auto flex w-fit/)
    // "Hide: AZ-PTU-SEC", not pressed; never a label that flips to "Show" with aria-pressed.
    expect(html).toMatch(/data-focus-key="hide"[^>]*aria-label="Hide: AZ-PTU-SEC" aria-pressed="false"/)
    // Inside the toolbar a control is a roving item: one tab stop for all of them.
    expect(html).not.toMatch(/data-focus-key="(hide|remove)"[^>]*tabindex="0"[\s\S]*data-focus-key="(hide|remove)"[^>]*tabindex="0"/)
  })

  it('a compared series: its identity dot beside its code, its value a figure cell in its own unit, its end label on the canvas', () => {
    expect(html).toContain('data-legend-compare="AZ-PTU-SEC"')
    expect(html).toMatch(/data-identity="azure_ptu"/)
    expect(html).toContain('data-figure-cell="chart:legend:compare"')
    expect(html).toContain('<code class="font-mono text-caption font-medium text-foreground">AZ-PTU-SEC</code>')
    expect(html).toContain('data-compare-open')
    expect(bareDigits(html)).toEqual([])
  })

  it('Data window: a compared row per series; a day only the compared series published reads "No publication on this day"', () => {
    const ctx = ctxFor(props)
    const slot = ctx.model.slots.findIndex((s) => s.bar === null)
    expect(slot).toBeGreaterThanOrEqual(0)
    ctx.stores.slot.set(slot)
    const dw = panel('en', ctx, h(DataWindow))
    expect(dw).toContain('No publication on this day')
    expect(dw).toContain('AZ-PTU-SEC</code>')
    expect(bareDigits(dw)).toEqual([])
  })

  it('Objects: each drawing\'s select button, lock, hide and delete; a note is the reader\'s words, not a figure', () => {
    const drawings = [
      { id: 'trend1', kind: 'trend', a: { t: '2026-09-01', p: '100' }, b: { t: '2026-09-10', p: '103' }, style: { w: 2, dash: 'solid', ink: 'fg' } },
      { id: 'note2', kind: 'note', a: { t: '2026-09-02', p: '101' }, text: 'Check the 4 Aug print', style: { w: 2, dash: 'solid', ink: 'fg' } },
    ] as const
    const ctx = ctxFor(props, { drawings: [...drawings] as never, selected: 'trend1' })
    const objects = panel('en', ctx, h(Objects))
    expect(objects).toMatch(/aria-pressed="true"[^>]*data-drawing-select="trend1"/)
    expect(objects).toContain('aria-label="Lock: Trend line"')
    expect(objects).toContain('<span data-allow-digits="true" class="truncate">Check the 4 Aug print</span>')
    expect(objects).toContain('Arrow keys move the selected drawing')
    expect(bareDigits(objects)).toEqual([])
  })

  it('the selection bar: a named toolbar with width, dotted, ink, extend, labels, lock, hide, delete', () => {
    const drawing = { id: 'trend1', kind: 'trend', a: { t: '2026-09-01', p: '100' }, b: { t: '2026-09-10', p: '103' }, style: { w: 2, dash: 'solid', ink: 'fg' } } as const
    const bar = panel('en', ctxFor(props, { drawings: [drawing] as never, selected: 'trend1' }), h(SelectionOverlay))
    expect(bar).toMatch(/role="toolbar"[^>]*aria-label="Trend line"|aria-label="Trend line"[^>]*role="toolbar"/)
    for (const name of ['Width', 'Dotted', 'Extend left', 'Extend right', 'Price labels', 'Lock', 'Hide', 'Delete']) expect(bar).toContain(`aria-label="${name}"`)
    expect(bar).not.toMatch(/shadow|backdrop-blur/)
  })

  it('the measure readout: Δ and Δ% as rates, days and published days as counts, and its Clear', () => {
    const ctx = { ...ctxFor(props), measure: { a: { t: '2026-09-01', p: '100' }, b: { t: '2026-09-08', p: '104.5' } } }
    const m = panel('en', ctx, h(DrawingHints))
    expect(m).toContain('data-measure')
    expect(m).toMatch(/\+\$4\.50\/PTU-mo/)
    expect(m).toMatch(/\+4\.5%/)
    expect(m).toContain('aria-label="Clear"')
    expect(m).not.toContain('text-signal')
    expect(bareDigits(m)).toEqual([])
  })

  it('Saved sets: each set by its name and its indicators\' words, Apply and remove; digits through the figure family', () => {
    const ctx = { ...ctxFor(props), sets: [{ name: 'Trend 2', indicators: [{ kind: 'sma', params: { length: 20 }, width: 1 }, { kind: 'rsi', params: { length: 14 }, width: 1 }] }] as never }
    const sets = panel('en', ctx, h(SavedSets))
    expect(sets).toContain('data-set="Trend 2"')
    expect(sets).toMatch(/Moving average · <span><span class="tabular-nums ">20<\/span><\/span> published days/)
    expect(sets).toContain('Apply')
    expect(sets).toContain('Sets are kept on this device only.')
    expect(bareDigits(sets)).toEqual([])
  })
})
