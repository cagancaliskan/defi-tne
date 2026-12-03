'use client'
/* The range bar (spec §3.3.2, 36 px): the ranges that hold at least 6 published days — a range
   under 6 is not drawn (§6) — then Go to date, then the axis's two honest notes at the right:
   days without a publication are skipped (one slot per published day, C16) and all times are UTC
   (a static line; no clock, no countdown). One Radix Toolbar: one tab stop, arrows inside; below
   768 it scrolls sideways as one region.

   The current range is a solid fill. A free pan or zoom lets it go (`range: null`), and the base
   of %, Indexed and "since {date}" stays the last range's (§2.6).

   The bar is `relative`: a figure's visually hidden provenance panel is absolutely positioned,
   and without a positioned scroller it would escape the sideways scroll and widen a phone's
   page. */
import { CalendarSearch } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { useState } from 'react'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { availableRanges } from '@/lib/charts/shape'
import { RANGES } from '@/lib/charts/types'
import { dateOnly } from '@/lib/fmt/fmt-v0'
import { useWorkspace } from './context'
import { Sep, barButton } from './controls'
import { Day } from './text'
import { RangeText, rangeName } from './words'

function GoToDate() {
  const { published, model, commands, t } = useWorkspace()
  const [open, setOpen] = useState(false)
  const days = [...published].reverse()
  const go = (day: string) => {
    // The bar that holds the day: the day itself at Day, its week or month otherwise.
    const at = model.bars.findIndex((b) => (b.bucket ? b.bucket.o.t <= day && day <= b.close.t : b.close.t === day))
    setOpen(false)
    if (at >= 0) commands.trackTo(at)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Toolbar.Button type="button" className={barButton}>
          <CalendarSearch aria-hidden />
          <span className="max-sm:sr-only">{t('range.goTo')}</span>
        </Toolbar.Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64 p-0">
        <Command>
          <CommandInput placeholder={t('range.goToSearch')} />
          <CommandList>
            <CommandEmpty>{t('indicators.none')}</CommandEmpty>
            {days.map((p) => (
              <CommandItem key={p.t} value={`${dateOnly(p.t)} ${p.t}`} onSelect={() => go(p.t)}>
                <Day t={p.t} />
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

export function RangeBar() {
  const { props, state, dispatch, published, t } = useWorkspace()
  const ranges = availableRanges(published, props.today, RANGES)
  return (
    <Toolbar.Root aria-label={t('range.label')} data-chart-ranges className="relative flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto border-t px-1.5 max-md:h-12">
      {ranges.map((r) => (
        <Toolbar.Button key={r} type="button" aria-pressed={state.range === r} aria-label={rangeName(r, t)} data-range={r} className={barButton} onClick={() => dispatch({ type: 'setRange', value: r })}>
          <RangeText r={r} t={t} />
        </Toolbar.Button>
      ))}
      <Sep />
      <GoToDate />
      <span className="ml-auto shrink-0 pl-3 text-caption text-muted-foreground max-lg:hidden">
        {t('axis.skipsDays')} {t('axis.utc')}
      </span>
      <span className="ml-auto shrink-0 pl-3 text-caption text-muted-foreground lg:hidden">{t('axis.utc')}</span>
    </Toolbar.Root>
  )
}
