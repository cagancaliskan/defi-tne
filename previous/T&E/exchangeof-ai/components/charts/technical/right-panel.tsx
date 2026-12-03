'use client'
/* The right panel and its icon column (spec §3.3.2): Details · Data window · Objects · Table ·
   Series. The icon column is a Radix Tabs list (vertical, manual activation: arrowing through the
   icons opens nothing, Enter or a click does) — one tab stop. The selected icon is a solid fill,
   never a rail beside it. The panel STARTS CLOSED (critique 1 D3) and a second press on the open
   tab closes it. The icon column itself is drawn only once the top bar's Panels toggle opens it
   (Round 4 · D8: the first screen is the chart, not five icons). 300 px (wider for the two tables); from 1280 up it pushes the plot, narrower it lies over the plot's right
   edge (a neutral hairline, no shadow: nothing on the chart floats with a shadow).

   Below 768 there is no icon column and no Data window (the long-press legend is the data
   window): ⋯ opens the same panels as a bottom Sheet. */
import { Info, List, ScanLine, Shapes, Table2 } from 'lucide-react'
import { Tabs } from 'radix-ui'
import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PanelTab } from '@/lib/charts/types'
import { useWorkspace } from './context'
import { DataWindow } from './panel/data-window'
import { Details } from './panel/details'
import { Objects } from './panel/objects'
import { DayTable, SeriesTable } from './panel/tables'

/** The panel is 300 px (spec §3.3.2) except where a house table needs its columns: the Table's
 *  Date · Value · Kind (the assessment word is long) and the Series list's three columns. A table
 *  squeezed into 300 px scrolls sideways under an overlay scrollbar nobody sees. */
const WIDTH: Record<PanelTab, string> = { details: 'w-[300px]', data: 'w-[300px]', objects: 'w-[300px]', table: 'w-[440px]', series: 'w-[340px]' }

const TABS: { tab: PanelTab; icon: ReactNode; word: string; phone: boolean }[] = [
  { tab: 'details', icon: <Info aria-hidden />, word: 'panel.details', phone: true },
  // A crosshair's read-out, not a second table beside Table's.
  { tab: 'data', icon: <ScanLine aria-hidden />, word: 'panel.data', phone: false },
  { tab: 'objects', icon: <Shapes aria-hidden />, word: 'panel.objects', phone: true },
  { tab: 'table', icon: <Table2 aria-hidden />, word: 'panel.table', phone: true },
  { tab: 'series', icon: <List aria-hidden />, word: 'panel.series', phone: true },
]

function PanelBody({ tab }: { tab: PanelTab }) {
  switch (tab) {
    case 'details':
      return <Details />
    case 'data':
      return <DataWindow />
    case 'objects':
      return <Objects />
    case 'table':
      return <DayTable />
    case 'series':
      return <SeriesTable />
  }
}

export function RightPanel() {
  const { state, dispatch, t } = useWorkspace()
  const open = state.panel.open
  const tab = state.panel.tab
  return (
    <Tabs.Root
      orientation="vertical"
      activationMode="manual"
      value={open ? tab : ''}
      onValueChange={(v) => dispatch({ type: 'openPanel', tab: v as PanelTab })}
      className="flex h-full shrink-0 max-md:hidden"
    >
      {open ? (
        <div data-chart-panel={tab} className={`h-full ${WIDTH[tab]} overflow-y-auto border-l bg-background p-3 max-xl:absolute max-xl:inset-y-0 max-xl:right-11 max-xl:z-10`}>
          {TABS.map((x) => (
            <Tabs.Content key={x.tab} value={x.tab} className="outline-none">
              {x.tab === tab ? <PanelBody tab={x.tab} /> : null}
            </Tabs.Content>
          ))}
        </div>
      ) : null}
      <Tabs.List aria-label={t('panel.label')} className="flex h-full w-11 flex-col items-center gap-1 border-l py-2">
        {TABS.map((x) => (
          <Tooltip key={x.tab}>
            <TooltipTrigger asChild>
              <Tabs.Trigger
                value={x.tab}
                aria-label={t(x.word)}
                // A second press on the open tab closes the panel. Radix activates a tab on
                // mousedown (and on Enter/Space in manual mode); preventing that default for the
                // open tab is how a press closes instead — a click handler would run after the
                // mousedown had already opened it, and close what it just opened.
                onMouseDown={(e) => {
                  if (e.button === 0 && open && tab === x.tab) {
                    e.preventDefault()
                    dispatch({ type: 'closePanel' })
                  }
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && open && tab === x.tab) {
                    e.preventDefault()
                    dispatch({ type: 'closePanel' })
                  }
                }}
                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground data-[state=active]:bg-accent-ui data-[state=active]:text-accent-ui-foreground [&_svg]:size-4"
              >
                {x.icon}
              </Tabs.Trigger>
            </TooltipTrigger>
            <TooltipContent side="left">{t(x.word)}</TooltipContent>
          </Tooltip>
        ))}
      </Tabs.List>
    </Tabs.Root>
  )
}

/** Below 768: the same panels as a bottom sheet, opened from ⋯. */
export function PanelSheet() {
  const { ui, focus, t } = useWorkspace()
  const tab = ui.sheetTab
  return (
    <Sheet open={tab !== null} onOpenChange={(o) => (o ? null : ui.setSheetTab(null))}>
      <SheetContent side="bottom" onCloseAutoFocus={focus.restore} onFocus={focus.track} className="max-h-[85svh] overflow-y-auto md:hidden">
        <SheetHeader className="pb-0">
          <SheetTitle>{tab ? t(TABS.find((x) => x.tab === tab)!.word) : ''}</SheetTitle>
          <SheetDescription className="sr-only">{t('panel.label')}</SheetDescription>
        </SheetHeader>
        <Tabs.Root value={tab ?? ''} onValueChange={(v) => ui.setSheetTab(v as PanelTab)} className="flex flex-col gap-3 px-4 pb-4">
          <Tabs.List aria-label={t('panel.label')} className="flex gap-1 overflow-x-auto">
            {TABS.filter((x) => x.phone).map((x) => (
              <Tabs.Trigger
                key={x.tab}
                value={x.tab}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-md px-3 text-footnote text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=active]:bg-accent-ui data-[state=active]:text-accent-ui-foreground [&_svg]:size-4"
              >
                {x.icon}
                {t(x.word)}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          {TABS.filter((x) => x.phone).map((x) => (
            <Tabs.Content key={x.tab} value={x.tab} className="outline-none">
              {x.tab === tab ? <PanelBody tab={x.tab} /> : null}
            </Tabs.Content>
          ))}
        </Tabs.Root>
      </SheetContent>
    </Sheet>
  )
}
