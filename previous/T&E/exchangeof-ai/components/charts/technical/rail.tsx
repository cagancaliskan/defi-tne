'use client'
/* The drawing rail (spec §3.3.7): a vertical Radix Toolbar at the plot's left — ONE tab stop,
   arrows move inside it — holding the crosshair, the five tool groups and the four global
   controls (Snap, Lock drawings, Hide drawings, Remove all drawings).

   Each group is a split control: its button arms the group's current tool (the last one picked,
   as TradingView does), and the chevron beside it opens the group's flyout, where every tool has
   its word and its shortcut. The chevron is a 16 × 32 target 4 px clear of the tool button (WCAG
   2.2 2.5.8: a 24 px circle on it touches no other target), and a right-click on the tool button
   opens the same flyout — a second pointer path to Ray, Channel or Fibonacci extension.
   Shortcuts are written as the platform names them (⌥ on a Mac, keys.ts `shortcutText`). The armed tool is `aria-pressed` and a solid fill — never a
   line beside it. Tooltips name the tool and its shortcut in <Kbd>. Remove all drawings asks
   first (the house confirm) and can be undone; it is drawn only when there is a drawing.

   The rail is CLOSED until the reader opens it (Round 4 · D8): the top bar's Draw toggle, or a
   tool's shortcut, draws it; the workspace mounts it only then.

   Below 768 there is no rail: ⋯ › Draw opens <DrawSheet>, a bottom sheet with a four-column grid
   of 44 px targets, each an icon AND its word (touch has no tooltips). */
import { ArrowRightFromLine, ArrowUpRight, CalendarRange, ChevronRight, Crosshair, EyeOff, Lock, Magnet, Minus, MoveUpRight, RectangleHorizontal, Ruler, SeparatorVertical, Trash2, Type } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { useState, type MouseEvent, type ReactNode } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Kbd } from '@/components/ui/kbd'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useWorkspace } from './context'
import { useMac } from './hooks'
import { shortcutText } from './keys'
import { TOOL_GROUPS, TOOL_SHORTCUT, TOOL_WORD, TOOLS, type ToolGroup, type ToolKind } from './drawings/tools'
import { ChannelIcon, ExtendedLineIcon, FibExtIcon, FibIcon, TrendLineIcon } from './icons'
import type { Settings } from './state'

/** Each tool's glyph (spec §3.3.12; lucide where it has one, the house SVGs where it has not). */
export const TOOL_ICON: Record<ToolKind, ReactNode> = {
  trend: <TrendLineIcon />,
  ray: <MoveUpRight aria-hidden />,
  extended: <ExtendedLineIcon />,
  hline: <Minus aria-hidden />,
  hray: <ArrowRightFromLine aria-hidden />,
  vline: <SeparatorVertical aria-hidden />,
  channel: <ChannelIcon />,
  fib: <FibIcon />,
  fibExt: <FibExtIcon />,
  rect: <RectangleHorizontal aria-hidden />,
  note: <Type aria-hidden />,
  arrow: <ArrowUpRight aria-hidden />,
  measure: <Ruler aria-hidden />,
  range: <CalendarRange aria-hidden />,
}

const railButton =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground aria-pressed:bg-accent-ui aria-pressed:text-accent-ui-foreground [&_svg]:size-4'

function Tip({ label, shortcut, children }: { label: string; shortcut?: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" className="flex items-center gap-2">
        {label}
        {shortcut ? <Kbd>{shortcut}</Kbd> : null}
      </TooltipContent>
    </Tooltip>
  )
}

function RailButton({ label, shortcut, pressed, onClick, onContextMenu, children }: { label: string; shortcut?: string; pressed?: boolean; onClick: () => void; onContextMenu?: (e: MouseEvent) => void; children: ReactNode }) {
  return (
    <Tip label={label} shortcut={shortcut}>
      <Toolbar.Button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} onContextMenu={onContextMenu} className={railButton}>
        {children}
      </Toolbar.Button>
    </Tip>
  )
}

function Group({ group }: { group: ToolGroup }) {
  const { state, commands, t } = useWorkspace()
  const mac = useMac()
  const [current, setCurrent] = useState<ToolKind>(group.tools[0]!)
  const [open, setOpen] = useState(false)
  const armed = state.tool !== null && group.tools.includes(state.tool)
  const shown = armed ? state.tool! : current
  const flyout = group.tools.length > 1
  const shortcut = (tool: ToolKind) => {
    const k = TOOL_SHORTCUT[tool]
    return k ? shortcutText(k, mac) : undefined
  }
  return (
    <div data-rail-group={group.id} className="flex items-center gap-1">
      <RailButton
        label={t(TOOL_WORD[shown])}
        shortcut={shortcut(shown)}
        pressed={armed}
        onClick={() => commands.armTool(shown)}
        onContextMenu={
          flyout
            ? (e) => {
                e.preventDefault()
                setOpen(true)
              }
            : undefined
        }
      >
        {TOOL_ICON[shown]}
      </RailButton>
      {flyout ? (
        <DropdownMenu open={open} onOpenChange={setOpen}>
          <DropdownMenuTrigger asChild>
            <Toolbar.Button type="button" aria-label={t(group.word)} className="inline-flex h-8 w-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground [&_svg]:size-3">
              <ChevronRight aria-hidden />
            </Toolbar.Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" className="w-64">
            <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t(group.word)}</DropdownMenuLabel>
            {group.tools.map((tool) => (
              <DropdownMenuItem
                key={tool}
                data-tool={tool}
                onSelect={() => {
                  setCurrent(tool)
                  commands.armTool(tool, false)
                }}
              >
                <span className="text-muted-foreground [&_svg]:size-4">{TOOL_ICON[tool]}</span>
                {t(TOOL_WORD[tool])}
                {shortcut(tool) ? <DropdownMenuShortcut>{shortcut(tool)}</DropdownMenuShortcut> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}

/** The four global controls, as data: the rail and the Draw sheet draw the same ones. */
const GLOBALS: { key: keyof Pick<Settings, 'snap' | 'lockAll' | 'hideAll'>; word: string; icon: ReactNode }[] = [
  { key: 'snap', word: 'draw.magnet', icon: <Magnet aria-hidden /> },
  { key: 'lockAll', word: 'draw.lock', icon: <Lock aria-hidden /> },
  { key: 'hideAll', word: 'draw.hide', icon: <EyeOff aria-hidden /> },
]

export function Rail() {
  const { state, dispatch, commands, t } = useWorkspace()
  return (
    <Toolbar.Root orientation="vertical" aria-label={t('draw.rail')} data-chart-rail className="flex w-14 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r py-2 max-md:hidden">
      <RailButton label={t('draw.cursor')} pressed={state.tool === null} onClick={() => commands.armTool(null)}>
        <Crosshair aria-hidden />
      </RailButton>
      {TOOL_GROUPS.map((g) => (
        <Group key={g.id} group={g} />
      ))}
      {/* A group break is space, not a drawn rule. */}
      <Toolbar.Separator className="h-2 w-full shrink-0" />
      {GLOBALS.map((g) => (
        <RailButton key={g.key} label={t(g.word)} pressed={state.settings[g.key]} onClick={() => dispatch({ type: 'setSetting', key: g.key, value: !state.settings[g.key] })}>
          {g.icon}
        </RailButton>
      ))}
      {state.drawings.length ? (
        <RailButton label={t('draw.removeAll')} onClick={commands.askRemoveDrawings}>
          <Trash2 aria-hidden />
        </RailButton>
      ) : null}
    </Toolbar.Root>
  )
}

const cell =
  'flex min-h-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-center text-caption text-foreground transition-colors hover:bg-muted aria-pressed:bg-accent-ui aria-pressed:text-accent-ui-foreground [&_svg]:size-4'

/** Below 768: the rail as a bottom sheet, every target 44 px with its word. */
export function DrawSheet() {
  const { state, dispatch, commands, ui, focus, t } = useWorkspace()
  const arm = (tool: ToolKind | null) => {
    commands.armTool(tool, false)
    ui.setDrawOpen(false)
  }
  return (
    <Sheet open={ui.drawOpen} onOpenChange={ui.setDrawOpen}>
      <SheetContent side="bottom" onCloseAutoFocus={focus.restore} className="max-h-[85svh] overflow-y-auto md:hidden">
        <SheetHeader className="pb-0">
          <SheetTitle>{t('draw.open')}</SheetTitle>
          <SheetDescription className="sr-only">{t('draw.rail')}</SheetDescription>
        </SheetHeader>
        <div data-draw-sheet className="grid grid-cols-4 gap-1 px-4 pb-4">
          <button type="button" className={cell} aria-pressed={state.tool === null} onClick={() => arm(null)}>
            <Crosshair aria-hidden />
            {t('draw.cursor')}
          </button>
          {TOOLS.map((tool) => (
            <button key={tool} type="button" data-tool={tool} className={cell} aria-pressed={state.tool === tool} onClick={() => arm(tool)}>
              {TOOL_ICON[tool]}
              {t(TOOL_WORD[tool])}
            </button>
          ))}
          {GLOBALS.map((g) => (
            <button key={g.key} type="button" className={cell} aria-pressed={state.settings[g.key]} onClick={() => dispatch({ type: 'setSetting', key: g.key, value: !state.settings[g.key] })}>
              {g.icon}
              {t(g.word)}
            </button>
          ))}
          {state.drawings.length ? (
            <button
              type="button"
              className={cell}
              onClick={() => {
                ui.setDrawOpen(false)
                commands.askRemoveDrawings()
              }}
            >
              <Trash2 aria-hidden />
              {t('draw.removeAll')}
            </button>
          ) : null}
        </div>
        <p className="m-0 px-4 pb-4 text-caption text-muted-foreground">{t('draw.deviceOnly')}</p>
      </SheetContent>
    </Sheet>
  )
}
