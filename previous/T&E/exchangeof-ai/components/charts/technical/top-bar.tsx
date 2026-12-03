'use client'
/* The top bar (spec §3.3.2, 40 px): a Radix Toolbar, so the whole bar is ONE tab stop and the
   arrow keys move inside it (critique 2 E4). Selection is a solid fill (`bg-accent-ui`), never a
   line; hover is a neutral fill. Every control that does not apply is not drawn — Log when a
   loaded value is ≤ 0, % and Indexed without a positive base, image buttons without a licence —
   never disabled with a tooltip (critique 1 D2).

     [‹] [Series ▾] │ [Day Week Month] │ [type ▾] │ [ƒx Indicators] [✎ Draw] │ [↶ ↷]      [Auto % 100 Log] [▯ Panels] [⛶] [📷] [⋯]

   The series menu's trigger is the WORD "Series", never the code (Round 4 · P09t: a code such as
   `TE.openai_gc…` in a button is a snake_case string on the screen); the code is in its
   accessible name, in the header row's muted <code>, and in the menu's own rows. Draw and Panels
   (Round 4 · D8) open the drawing rail and the panels' icon column, which start closed; each is a
   pressed toggle, from 768 up (below it ⋯ holds Draw and the panels).

   Narrower, in this order, things fold into ⋯ (§3.3.3): the scale group (< 1280), undo and redo
   (< 1024), the Indicators word (< 1024, icon stays); below 768 the interval becomes a menu and
   the mode link becomes "‹"; below 360 (WCAG 1.4.10's 320) the interval and the chart type move
   into ⋯ as well. Compare sits beside the series (its label folds below 1280, and below 768 it
   is ⋯ › Compare, a bottom sheet). */
import { Camera, ChevronDown, ChevronLeft, Maximize, Minimize, PanelRight, PencilLine, Redo2, SquareFunction, Undo2 } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Link, useRouter } from '@/i18n/navigation'
import { seriesChartHref } from '@/lib/charts/url'
import { BUCKET_TYPES, CHART_TYPES, INTERVALS, type ChartType, type Interval, type Scale } from '@/lib/charts/types'
import { routes } from '@/lib/routes'
import { useWorkspace } from './context'
import { IconButton, ScaleText, Sep, TYPE_ICON, barButton, useScales } from './controls'
import { useFullscreen } from './hooks'
import { CompareButton } from './compare'
import { MoreMenu } from './more-menu'
import { viewOf } from './state'

function SeriesMenu() {
  const { props, state, t } = useWorkspace()
  const router = useRouter()
  const others = props.comparable.filter((c) => c.code !== props.primary.code)
  const go = (code: string) => router.push(seriesChartHref(routes.series(code), { ...viewOf(state, props.view), compare: [] }))
  // Below md the code is the one control that gives way: it may shrink under its 8rem and
  // truncate, so ‹, the interval, the type, ƒx and ⋯ always fit. At 390 with the page's gutter
  // the bar has 346px of room for 381px of controls — the ⋯ stuck out 13px and the page
  // scrolled sideways (e2e charts 17).
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Toolbar.Button type="button" className={`${barButton} min-w-0 font-medium text-foreground max-md:max-w-[8rem] max-md:shrink`} aria-label={`${t('series.select')}: ${props.primary.code}`}>
          <span className="truncate">{t('series.select')}</span>
          <ChevronDown aria-hidden className="size-3.5!" />
        </Toolbar.Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <Command>
          <CommandInput placeholder={t('compare.search')} />
          <CommandList>
            <CommandEmpty>{t('indicators.none')}</CommandEmpty>
            <CommandGroup heading={t('series.select')}>
              <CommandItem value={props.primary.code} disabled>
                <span className="font-mono text-caption">{props.primary.code}</span>
                <span className="truncate text-muted-foreground">{props.primary.name}</span>
              </CommandItem>
              {others.map((c) => (
                <CommandItem key={c.code} value={`${c.code} ${c.name}`} onSelect={() => go(c.code)}>
                  <span className="font-mono text-caption">{c.code}</span>
                  <span className="truncate text-muted-foreground">{c.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function IntervalGroup() {
  const { state, dispatch, t } = useWorkspace()
  return (
    <>
      <Toolbar.ToggleGroup
        type="single"
        value={state.interval}
        onValueChange={(v) => v && dispatch({ type: 'setInterval', value: v as Interval })}
        aria-label={t('interval.label')}
        title={t('interval.onePerDay')}
        className="flex items-center gap-0.5 max-md:hidden"
      >
        {INTERVALS.map((iv) => (
          <Toolbar.ToggleItem key={iv} value={iv} className={barButton}>
            {t(`interval.${iv}`)}
          </Toolbar.ToggleItem>
        ))}
      </Toolbar.ToggleGroup>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Toolbar.Button type="button" className={`${barButton} md:hidden max-[359px]:hidden`} aria-label={`${t('interval.label')}: ${t(`interval.${state.interval}`)}`}>
            {t(`interval.${state.interval}`)}
            <ChevronDown aria-hidden className="size-3.5!" />
          </Toolbar.Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">
          <DropdownMenuRadioGroup value={state.interval} onValueChange={(v) => dispatch({ type: 'setInterval', value: v as Interval })}>
            {INTERVALS.map((iv) => (
              <DropdownMenuRadioItem key={iv} value={iv}>
                {t(`interval.${iv}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t('interval.onePerDay')}</DropdownMenuLabel>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

function TypeMenu() {
  const { state, dispatch, t } = useWorkspace()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Toolbar.Button type="button" className={`${barButton} max-[359px]:hidden`} aria-label={`${t('type.label')}: ${t(`type.${state.type}`)}`}>
          {TYPE_ICON[state.type]}
          <span className="max-xl:sr-only">{t(`type.${state.type}`)}</span>
          <ChevronDown aria-hidden className="size-3.5!" />
        </Toolbar.Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t('type.label')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={state.type} onValueChange={(v) => dispatch({ type: 'setType', value: v as ChartType })}>
          {CHART_TYPES.map((ty) => (
            <DropdownMenuRadioItem key={ty} value={ty} className="items-start">
              <span className="mt-0.5 text-muted-foreground">{TYPE_ICON[ty]}</span>
              <span className="flex flex-col">
                <span>{t(`type.${ty}`)}</span>
                {(BUCKET_TYPES as readonly ChartType[]).includes(ty) ? <span className="text-caption text-muted-foreground">{t('type.rangeHint')}</span> : null}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ScaleGroup() {
  const { state, dispatch, t } = useWorkspace()
  const scales = useScales()
  return (
    <Toolbar.ToggleGroup type="single" value={state.scale} onValueChange={(v) => v && dispatch({ type: 'setScale', value: v as Scale })} aria-label={t('scale.label')} className="flex items-center gap-0.5 max-xl:hidden">
      {scales.map((s) => (
        <Toolbar.ToggleItem key={s} value={s} className={barButton}>
          <ScaleText s={s} />
        </Toolbar.ToggleItem>
      ))}
    </Toolbar.ToggleGroup>
  )
}

export function TopBar() {
  const { props, state, dispatch, t, canUndo, canRedo, commands, snapshot, ui } = useWorkspace()
  const fs = useFullscreen()
  const simpleHref = seriesChartHref(props.hrefBase, { ...viewOf(state, props.view), chart: 'simple' })
  return (
    <Toolbar.Root aria-label={t('toolbar.label')} data-chart-topbar className="relative flex h-10 min-w-0 shrink-0 items-center gap-0.5 border-b px-1.5 max-md:h-12">
      <span className="md:hidden">
        <Toolbar.Link asChild>
          <Link href={simpleHref} data-chart-mode-link="simple" className="inline-flex size-11 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted">
            <ChevronLeft aria-hidden className="size-4" />
            <span className="sr-only">{t('mode.toSimple')}</span>
          </Link>
        </Toolbar.Link>
      </span>
      <SeriesMenu />
      <CompareButton />
      <Sep />
      <IntervalGroup />
      <Sep />
      <TypeMenu />
      <Sep />
      <Toolbar.Button type="button" className={barButton} onClick={() => commands.openIndicators()} aria-label={t('indicators.open')}>
        <SquareFunction aria-hidden />
        <span className="max-lg:sr-only">{t('indicators.open')}</span>
      </Toolbar.Button>
      <Toolbar.Button type="button" data-draw-toggle="" className={`${barButton} max-md:hidden`} aria-pressed={ui.railOpen} onClick={() => ui.setRailOpen(!ui.railOpen)}>
        <PencilLine aria-hidden />
        <span className="max-lg:sr-only">{t('draw.open')}</span>
      </Toolbar.Button>
      <Sep className="max-lg:hidden" />
      <IconButton label={t('toolbar.undo')} onClick={() => dispatch({ type: 'undo' })} off={!canUndo} className="max-lg:hidden">
        <Undo2 aria-hidden />
      </IconButton>
      <IconButton label={t('toolbar.redo')} onClick={() => dispatch({ type: 'redo' })} off={!canRedo} className="max-lg:hidden">
        <Redo2 aria-hidden />
      </IconButton>
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <ScaleGroup />
        <Sep className="max-xl:hidden" />
        <Toolbar.Button type="button" data-panels-toggle="" className={`${barButton} max-md:hidden`} aria-pressed={ui.panelsOpen} onClick={() => ui.setPanelsOpen(!ui.panelsOpen)}>
          <PanelRight aria-hidden />
          <span className="max-lg:sr-only">{t('panel.label')}</span>
        </Toolbar.Button>
        {fs.enabled ? (
          <IconButton label={fs.on ? t('toolbar.exitFullscreen') : t('toolbar.fullscreen')} onClick={fs.toggle} className="max-md:hidden">
            {fs.on ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
          </IconButton>
        ) : null}
        {snapshot ? (
          <IconButton label={t('toolbar.snapshot')} onClick={commands.saveImage} className="max-md:hidden">
            <Camera aria-hidden />
          </IconButton>
        ) : null}
        <MoreMenu />
      </div>
    </Toolbar.Root>
  )
}
