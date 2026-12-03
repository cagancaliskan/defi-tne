'use client'
/* The plot: the engine's host, the legend over it, the keyboard slider over it, the context menu
   around it, and the one notice line.

   ACCESSIBILITY (C12, §3.3.10). The canvases are `aria-hidden`. Over the plot sits ONE focusable
   `role="slider"` (pointer-events: none, so the engine keeps the mouse) whose value text is
   "{date}, {value}, {kind}", formatted by fmt-v0 — so EN and TR read the same number. ←/→ step
   one bar, Home/End go to the ends, PageUp/PageDown one screen, ± zoom, ⇧←/⇧→ pan; Esc and blur
   put the chart back to rest. A pointer move never changes `aria-valuenow`: a screen reader is
   not flooded by the mouse (critique 1 D1). NVDA and JAWS in browse mode swallow arrows on a
   group; they do not on a slider (critique 2 E1).

   TOUCH. A horizontal drag pans, a pinch zooms, a vertical drag scrolls the page (the engine's
   `vertTouchDrag: false`), and a long-press tracks. The host never starts an iOS text selection
   (`-webkit-touch-callout: none; user-select: none`). The context menu is a desktop affordance:
   on a coarse pointer its items are all in ⋯, so a long-press stays the engine's.

   CONTEXT MENU (§3.3.9, the stock components/ui/context-menu.tsx): Reset view · Add horizontal
   line here (at the pointer's price: the reader's level, never a stored value) · Copy this day's
   value ("{code} · {date} · {value} · {kind}", a published day, formatted by fmt-v0) · Remove
   drawings · Chart settings.

   FOCUS. The plot itself takes focus (`tabIndex=-1`, not a tab stop) when the canvas is pressed:
   the slider is a guarded target (keys.ts), and the chart's own keys — Delete, Esc, Alt-letters,
   ⌘Z — must keep working after a click on the chart or on a drawing. */
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode, type Ref, type RefObject } from 'react'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut, ContextMenuTrigger } from '@/components/ui/context-menu'
import { dateOnly, display } from '@/lib/fmt/fmt-v0'
import { CHART_LIMITS } from '@/lib/charts/types'
import { useWorkspace } from './context'
import { useCoarsePointer, useMac } from './hooks'
import { DrawingHints, SelectionOverlay } from './drawing-bar'
import { shortcutText } from './keys'
import { Legend } from './legend'
import { kindKey } from './observation'
import type { Notice } from './state'
import { Count, Day } from './text'
import { Names, Phrase } from './words'
import { LAYOUT_LIMITS } from '@/lib/charts/layout-schema'

/** "{date}, {value}, {kind}" for bar i: what the slider announces. */
export function useValueText(): (i: number) => string {
  const { model, obs, t } = useWorkspace()
  return (i) => {
    const bar = model.bars[i]
    if (!bar) return ''
    return t('simple.valueText', { date: dateOnly(bar.close.t), value: display(obs(bar.close)), kind: t(kindKey(bar.close)) })
  }
}

type SliderProps = { index: number; onKey: (e: KeyboardEvent<HTMLDivElement>) => void; onFocus: () => void; onBlur: () => void; sliderRef: Ref<HTMLDivElement> }

/** The plot slider: one tab stop over the canvas. */
export function PlotSlider({ index, onKey, onFocus, onBlur, sliderRef }: SliderProps) {
  const { model, state, t } = useWorkspace()
  const valueText = useValueText()
  const hint = useId()
  return (
    <>
    <span id={hint} className="sr-only">
      {t('simple.scrubHint')}
      {/* With a tool armed, the slider places it (keys.ts): say how. */}
      {state.tool !== null ? ` ${t('draw.hintEnter')}` : null}
    </span>
    <div
      ref={sliderRef}
      role="slider"
      tabIndex={0}
      data-plot-slider
      aria-label={t('simple.sliderLabel')}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, model.bars.length - 1)}
      aria-valuenow={index}
      aria-valuetext={valueText(index)}
      aria-describedby={hint}
      onKeyDown={onKey}
      onFocus={onFocus}
      onBlur={onBlur}
      className="pointer-events-none absolute inset-1 z-[2] rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-foreground"
    />
    </>
  )
}

/** How long the notice line stays on the plot. The live region has already said it; the line is
 *  for the eye, and a sentence left on the plot for good would become part of the chart. */
const NOTICE_MS = 8000

/** A notice in words: what the plot's notice line shows, what the live region reads and what the
 *  Indicators dialog says where the reader tried to add. Every count through <Count>; a limit on
 *  the price pane names what fills it (its indicators and its compared series). */
export function NoticeWords({ notice }: { notice: Notice }) {
  const { model, t } = useWorkspace()
  switch (notice.key) {
    case 'scale.pctNotice':
      return model.base ? <Phrase t={t} k="scale.pctNotice" nodes={{ date: <Day t={model.base.t} /> }} /> : null
    case 'draw.limit':
      return <Phrase t={t} k="draw.limit" nodes={{ n: <Count n={LAYOUT_LIMITS.drawings} /> }} />
    case 'indicators.limit': {
      const parts = (notice.uids ?? []).map((uid) => model.indicators.find((i) => i.spec.uid === uid)?.parts).filter((x) => x !== undefined)
      return <Phrase t={t} k="indicators.limit" nodes={{ n: <Count n={CHART_LIMITS.priceAdditions} />, names: <Names parts={parts} codes={model.compare.map((c) => c.code)} t={t} /> }} />
    }
    case 'indicators.panesLimit':
      return <Phrase t={t} k="indicators.panesLimit" nodes={{ n: <Count n={CHART_LIMITS.extraPanes} /> }} />
    default:
      return <>{t(notice.key)}</>
  }
}

function NoticeLine() {
  const { notice } = useWorkspace()
  const [gone, setGone] = useState<number | null>(null)
  const seq = notice?.seq ?? null
  useEffect(() => {
    if (seq === null) return
    const id = setTimeout(() => setGone(seq), NOTICE_MS)
    return () => clearTimeout(id)
  }, [seq])
  // Every notice belongs here, the indicator limits too: a stored layout or a link can bring
  // more than the chart holds, and then nobody tried to add — the dialog is not open to say it.
  if (!notice || gone === notice.seq) return null
  return (
    <p data-chart-notice className="m-0 rounded-sm bg-background px-1 text-caption text-muted-foreground">
      <NoticeWords notice={notice} />
    </p>
  )
}

export function Plot({ hostRef, plotRef, slider }: { hostRef: RefObject<HTMLDivElement | null>; plotRef: RefObject<HTMLDivElement | null>; slider: ReactNode }) {
  const { state, stores, commands, t, ui } = useWorkspace()
  const coarse = useCoarsePointer()
  const mac = useMac()
  // A press on the canvas focuses the plot. Listened for natively, in the CAPTURE phase on the
  // plot, because the drawing controller stops a press it owns (placing, selecting or dragging a
  // drawing) at the host before React's root listener could see it — and a selected drawing is
  // exactly what Delete must reach.
  useEffect(() => {
    const plot = plotRef.current
    const host = hostRef.current
    if (!plot || !host) return
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && host.contains(e.target) && document.activeElement !== plot) plot.focus({ preventScroll: true })
    }
    plot.addEventListener('pointerdown', onDown, true)
    return () => plot.removeEventListener('pointerdown', onDown, true)
  }, [plotRef, hostRef])
  // What the menu acts on is fixed when it opens: the pointer's price and the bar under it.
  const [at, setAt] = useState<{ price: number | null; bar: number | null }>({ price: null, bar: null })
  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (open) setAt({ price: stores.pointer.get(), bar: stores.track.get() })
      }}
    >
      <ContextMenuTrigger disabled={coarse} asChild>
        <div
          ref={plotRef}
          tabIndex={-1}
          data-chart-plot
          className="relative min-h-0 min-w-0 flex-1 outline-none [-webkit-touch-callout:none] select-none max-md:h-[70svh] max-md:min-h-[360px]"
        >
          <div ref={hostRef} aria-hidden="true" data-chart-host className="absolute inset-0 isolate" />
          <Legend />
          {/* Bottom left, above the time axis: a notice, the armed tool, the measure. */}
          <div className="pointer-events-none absolute bottom-8 left-2 z-[3] flex max-w-[calc(100%-5rem)] flex-col items-start gap-1">
            <NoticeLine />
            <DrawingHints />
          </div>
          <SelectionOverlay />
          {slider}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent
        className="w-60"
        // As in ⋯: Chart settings opens a popover while this menu closes, and focus goes there.
        onCloseAutoFocus={(e) => {
          if (ui.settingsOpen) e.preventDefault()
        }}
      >
        <ContextMenuItem onSelect={() => commands.resetView()}>
          {t('menu.resetView')}
          <ContextMenuShortcut>{shortcutText('Alt+R', mac)}</ContextMenuShortcut>
        </ContextMenuItem>
        {at.price !== null ? <ContextMenuItem onSelect={() => commands.addHline(at.price!)}>{t('menu.addHline')}</ContextMenuItem> : null}
        {at.bar !== null ? <ContextMenuItem onSelect={() => commands.copyValue(at.bar!)}>{t('menu.copyValue')}</ContextMenuItem> : null}
        {state.drawings.length ? <ContextMenuItem onSelect={() => commands.askRemoveDrawings()}>{t('menu.removeDrawings')}</ContextMenuItem> : null}
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => commands.openSettings()}>{t('menu.settings')}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
