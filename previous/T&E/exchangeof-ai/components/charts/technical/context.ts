'use client'
/* What every part of the workspace reads: the props, the state and its dispatch, the model, the
   stores, the words and the commands. One context instead of a dozen drilled props; it changes
   when the state or the model does, never on a mouse move (those go through the stores). */
import { createContext, useContext, type Dispatch, type FocusEvent } from 'react'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Anchor, SavedSets } from '@/lib/charts/layout-schema'
import type { FixingPoint, PanelTab } from '@/lib/charts/types'
import type { ToolKind } from './drawings/tools'
import type { StoreStatus } from './layout-store'
import type { WorkspaceStores } from './hooks'
import type { ChartModel } from './model'
import type { TechnicalProps } from './props'
import type { Action, Facts, Notice, WorkspaceState } from './state'
import type { ChartsT } from './words'

export type Commands = {
  resetView: () => void
  openIndicators: (search?: boolean) => void
  /** Put the crosshair on bar i (the slider, Go to date). */
  trackTo: (i: number) => void
  copyLink: () => void
  saveImage: () => void
  copyImage: () => void
  /** Chart settings popover (from ⋯ or the context menu). */
  openSettings: () => void
  /** The confirm for Reset chart. */
  askReset: () => void
  /** The confirm for Remove drawings. */
  askRemoveDrawings: () => void
  /** A horizontal level at a drawn-scale price (the context menu). */
  addHline: (drawnPrice: number) => void
  /** "Copy this day's value" for bar i. */
  copyValue: (i: number) => void
  /** Arm a drawing tool (null = the crosshair); arming the armed tool again disarms it unless
   *  `toggle` is false (a pick from a flyout or the Draw sheet always arms). */
  armTool: (tool: ToolKind | null, toggle?: boolean) => void
  /** The note being placed: its text (committed), or nothing (cancelled). */
  finishNote: (text: string) => void
  cancelNote: () => void
  clearMeasure: () => void
  /** Delete the selected drawing. */
  deleteSelected: () => void
  /** Move a drawing by `ds` slots and `steps` price steps at the column's precision (arrow keys). */
  nudge: (id: string, ds: number, steps: number) => void
  /** Compare: add or remove a series (a router change: the server sends its payload). */
  addCompare: (code: string) => void
  removeCompare: (code: string) => void
  /** Saved sets (Indicators › Saved sets), kept on this device per viewer. */
  saveSet: (name: string) => void
  applySet: (name: string) => void
  deleteSet: (name: string) => void
}

export type WorkspaceCtx = {
  props: TechnicalProps
  state: WorkspaceState
  notice: Notice | null
  facts: Facts
  canUndo: boolean
  canRedo: boolean
  dispatch: Dispatch<Action>
  model: ChartModel
  /** The primary's published days, ascending. */
  published: FixingPoint[]
  stores: WorkspaceStores
  t: ChartsT
  /** A published day's observation, at the column's precision. */
  obs: (p: FixingPoint) => AppObservation
  commands: Commands
  /** Save/Copy image: licensee only, never with a staff or sample layer (C14). */
  snapshot: boolean
  storage: StoreStatus
  /** A transient status for the ⋯ menu and the live region ("Copied"). */
  status: string | null
  /** The finished transient Measure, until it is cleared. */
  measure: { a: Anchor; b: Anchor } | null
  /** A note placed and waiting for its words. */
  noteAt: Anchor | null
  /** The viewer's saved indicator sets, and whether the device keeps them. */
  sets: SavedSets['sets']
  setsStatus: StoreStatus | 'limit'
  /** A touch screen: no hover, tools are tapped, the armed tool shows a Cancel chip. */
  coarse: boolean
  /** Open surfaces the workspace owns (one of each at a time). */
  ui: {
    settingsOpen: boolean
    setSettingsOpen: (open: boolean) => void
    /** Below 768 the right panel is a bottom sheet; this is its tab, or null when closed. */
    sheetTab: PanelTab | null
    setSheetTab: (tab: PanelTab | null) => void
    /** Below 768 the drawing rail is a bottom sheet (⋯ › Draw). */
    drawOpen: boolean
    setDrawOpen: (open: boolean) => void
    /** Below 768 Compare is a bottom sheet (⋯ › Compare). */
    compareOpen: boolean
    setCompareOpen: (open: boolean) => void
    /** From 768 up: the drawing rail, CLOSED until the top bar's Draw opens it (Round 4 · D8). */
    railOpen: boolean
    setRailOpen: (open: boolean) => void
    /** From 768 up: the panels' icon column, CLOSED until the top bar's Panels opens it (D8). */
    panelsOpen: boolean
    setPanelsOpen: (open: boolean) => void
  }
  /** Focus is never dropped to <body> (workspace.tsx header): `track` goes on a surface outside
   *  the workspace's section (a dialog, a sheet) whose rows can remove themselves; `restore` is
   *  the `onCloseAutoFocus` of a dialog or sheet with no trigger of its own; `plot` focuses the
   *  chart (a note field that closes). */
  focus: {
    track: (e: FocusEvent<HTMLElement>) => void
    restore: (e: Event) => void
    plot: () => void
  }
  /** Points already placed from the keyboard for the armed tool (the slider's hint counts them). */
  kbAnchors: number
}

export const Ctx = createContext<WorkspaceCtx | null>(null)

export function useWorkspace(): WorkspaceCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('components/charts/technical: used outside the workspace')
  return c
}
