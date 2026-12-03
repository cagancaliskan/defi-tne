'use client'
/* ⋯ (spec §3.3.9): chart settings and Reset chart; Save image and Copy image (licensees only);
   Copy link; whatever the top bar folded away at this width (the scale, undo and redo, below 768
   the panels, below 360 the interval and the chart type); and one muted line when the layout
   cannot be kept on this device.

   Chart settings is a stock Popover ANCHORED to ⋯, opened from here or from the context menu:
   the four switches are house `Chip`s with `pressed`, inside a `role="group"` (critique 2 C4) —
   grid lines, snap to published days, last value on the scale, invert scale. Below 768 ⋯ also
   holds Draw (the rail as a sheet) and Compare. */
import { Camera, CirclePlus, Copy, Ellipsis, Info, Link as LinkIcon, List, PencilLine, Settings2, Shapes, Table2 } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { Chip } from '@/components/app/toolbar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { CHART_TYPES, INTERVALS, type ChartType, type Interval, type Scale } from '@/lib/charts/types'
import { useWorkspace } from './context'
import type { Settings } from './state'
import { ScaleText, barButton, useScales } from './controls'

const SETTINGS: { key: keyof Settings; word: string }[] = [
  { key: 'grid', word: 'settings.grid' },
  { key: 'snap', word: 'draw.magnet' },
  { key: 'lastValue', word: 'settings.lastValue' },
  { key: 'invert', word: 'settings.invert' },
]

export function ChartSettings() {
  const { state, dispatch, t } = useWorkspace()
  return (
    <div role="group" aria-label={t('menu.settings')} data-chart-settings className="flex flex-col gap-2 text-footnote">
      <p className="m-0 font-medium">{t('menu.settings')}</p>
      <div className="flex flex-wrap gap-1.5">
        {SETTINGS.map((s) => (
          <Chip key={s.key} pressed={state.settings[s.key]} onClick={() => dispatch({ type: 'setSetting', key: s.key, value: !state.settings[s.key] })}>
            {t(s.word)}
          </Chip>
        ))}
      </div>
    </div>
  )
}

const PHONE_TABS = [
  { tab: 'details', icon: <Info aria-hidden />, word: 'panel.details' },
  { tab: 'objects', icon: <Shapes aria-hidden />, word: 'panel.objects' },
  { tab: 'table', icon: <Table2 aria-hidden />, word: 'panel.table' },
  { tab: 'series', icon: <List aria-hidden />, word: 'panel.series' },
] as const

export function MoreMenu() {
  const { state, dispatch, t, canUndo, canRedo, commands, snapshot, storage, status, ui } = useWorkspace()
  const scales = useScales()
  return (
    <Popover open={ui.settingsOpen} onOpenChange={ui.setSettingsOpen}>
      <DropdownMenu>
        <PopoverAnchor asChild>
          <DropdownMenuTrigger asChild>
            <Toolbar.Button type="button" className={barButton} aria-label={t('toolbar.more')}>
              <Ellipsis aria-hidden />
            </Toolbar.Button>
          </DropdownMenuTrigger>
        </PopoverAnchor>
        <DropdownMenuContent
          align="end"
          className="w-64"
          // Chart settings opens a popover as this menu closes: focus must go into the popover,
          // not back to ⋯, or the popover reads the returning focus as "outside" and closes.
          onCloseAutoFocus={(e) => {
            if (ui.settingsOpen) e.preventDefault()
          }}
        >
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => commands.openSettings()}>
              <Settings2 aria-hidden />
              {t('menu.settings')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => commands.askReset()}>{t('toolbar.reset')}</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {snapshot ? (
              <>
                <DropdownMenuItem onSelect={() => commands.saveImage()}>
                  <Camera aria-hidden />
                  {t('toolbar.snapshot')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => commands.copyImage()}>
                  <Copy aria-hidden />
                  {t('toolbar.copyImage')}
                </DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuItem onSelect={() => commands.copyLink()}>
              <LinkIcon aria-hidden />
              {t('toolbar.copyLink')}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <div className="lg:hidden">
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!canUndo} onSelect={() => dispatch({ type: 'undo' })}>
              {t('toolbar.undo')}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canRedo} onSelect={() => dispatch({ type: 'redo' })}>
              {t('toolbar.redo')}
            </DropdownMenuItem>
          </div>
          <div className="xl:hidden">
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t('scale.label')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={state.scale} onValueChange={(v) => dispatch({ type: 'setScale', value: v as Scale })}>
              {scales.map((s) => (
                <DropdownMenuRadioItem key={s} value={s}>
                  <ScaleText s={s} />
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </div>
          <div className="md:hidden">
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => ui.setDrawOpen(true)}>
              <PencilLine aria-hidden />
              {t('draw.open')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ui.setCompareOpen(true)}>
              <CirclePlus aria-hidden />
              {t('compare.add')}
            </DropdownMenuItem>
            {PHONE_TABS.map((p) => (
              <DropdownMenuItem key={p.tab} onSelect={() => ui.setSheetTab(p.tab)}>
                {p.icon}
                {t(p.word)}
              </DropdownMenuItem>
            ))}
          </div>
          <div className="min-[360px]:hidden">
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t('interval.label')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={state.interval} onValueChange={(v) => dispatch({ type: 'setInterval', value: v as Interval })}>
              {INTERVALS.map((iv) => (
                <DropdownMenuRadioItem key={iv} value={iv}>
                  {t(`interval.${iv}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t('type.label')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={state.type} onValueChange={(v) => dispatch({ type: 'setType', value: v as ChartType })}>
              {CHART_TYPES.map((ty) => (
                <DropdownMenuRadioItem key={ty} value={ty}>
                  {t(`type.${ty}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </div>
          {storage !== 'ok' || status ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">
                {status ?? t(storage === 'tooLarge' ? 'states.storageFull' : 'states.noStorage')}
              </DropdownMenuLabel>
            </>
          ) : null}
          {state.drawings.length ? <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t('draw.deviceOnly')}</DropdownMenuLabel> : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <PopoverContent align="end" className="w-72">
        <ChartSettings />
      </PopoverContent>
    </Popover>
  )
}
