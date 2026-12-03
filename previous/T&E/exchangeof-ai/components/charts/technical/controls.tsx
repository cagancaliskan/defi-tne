'use client'
/* The controls the top bar, ⋯ and the range bar share: the button look (a fill for the current
   one, never a line), the toolbar separator, a labelled icon button, the chart-type glyphs, the
   scale words and the scales the data allows. */
import { ChartCandlestick, ChartLine, ChartNoAxesColumn } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import type { ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ChartType, Scale } from '@/lib/charts/types'
import { useWorkspace } from './context'
import { MarkersLineIcon, RangeAreaIcon, StepLineIcon } from './icons'
import { Count } from './text'
import { Phrase } from './words'

/** A toolbar control: 32 px on a desk, 44 px below 768 (touch has no hover to aim with). */
export const barButton =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-footnote text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground aria-pressed:bg-accent-ui aria-pressed:text-accent-ui-foreground data-[state=on]:bg-accent-ui data-[state=on]:text-accent-ui-foreground max-md:h-11 max-md:min-w-11 max-md:justify-center [&_svg]:size-4'

/** A group break in a toolbar: space, not a drawn rule (a short filled bar reads as a line used
 *  as a marker — tests/perimeter/no-underlines.test.ts R6). It keeps the separator role. Below md
 *  the 44 px targets are their own spacing, and a phone's bar has no width to spare. */
export function Sep({ className = '' }: { className?: string }) {
  return <Toolbar.Separator className={`w-2 shrink-0 max-md:hidden ${className}`} />
}

/** A labelled icon button with its name in a tooltip (and in its accessible name). */
export function IconButton({ label, onClick, children, pressed, off = false, className = '' }: { label: string; onClick: () => void; children: ReactNode; pressed?: boolean; off?: boolean; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toolbar.Button type="button" aria-label={label} aria-pressed={pressed} aria-disabled={off || undefined} onClick={off ? undefined : onClick} className={`${barButton} aria-disabled:opacity-40 ${className}`}>
          {children}
        </Toolbar.Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export const TYPE_ICON: Record<ChartType, ReactNode> = {
  line: <ChartLine aria-hidden />,
  lineMarkers: <MarkersLineIcon />,
  step: <StepLineIcon />,
  hlcArea: <RangeAreaIcon />,
  candles: <ChartCandlestick aria-hidden />,
  bars: <ChartNoAxesColumn aria-hidden />,
}

/** Scale words: `Indexed to 100` carries its count through the figure family. One span, so a
 *  flex parent's gap never opens inside the phrase. */
export function ScaleText({ s }: { s: Scale }) {
  const { t } = useWorkspace()
  return <span>{s === 'indexed' ? <Phrase t={t} k="scale.indexed" nodes={{ n: <Count n={100} /> }} /> : t(`scale.${s}`)}</span>
}

/** The scales the data allows, in order (a refused one is not drawn). */
export function useScales(): Scale[] {
  const { model } = useWorkspace()
  return (['auto', 'pct', 'indexed', 'log'] as const).filter((s) => (s === 'log' ? model.allows.log : s === 'pct' || s === 'indexed' ? model.allows.pct : true))
}

