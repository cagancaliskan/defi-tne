/* serafimcloud/badge-delta (21st.dev id 513), pulled 18 Sep 2026 on the founder's
   direction and their explicit waiver of the primitives-only rule.

   REWRITTEN TO THE TRUTH 22 Sep 2026. This header used to say the Tremor palette had been
   repointed "to our tokens" so the badge was "the same emerald and rose as the rest of the
   product". By the time anyone read it that was false twice over: the 19 Sep stock theme
   (ADR-0006) has no emerald and no rose, and the file painted `increase` in plain
   `--foreground` — so up and flat looked alike and there was no green in the product at all.

   What differs from the author's file, and why (the edit is recorded on docs/ui-rules.md §5):
     · The compound variants paint DIRECTION from the theme: `increase` → `text-up`,
       `decrease` → `text-down`, `neutral` → `text-flat` (app/globals.css, ADR-0008, founder
       decision 4 of 22 Sep 2026). The author's raw `emerald-`/`red-`/`gray-` scales are
       Tailwind palette hues, which `lint:tokens` bans in house code; the tokens follow a
       retune and the palette classes would not.
     · `solid` / `solidOutline` tint at 10% of the same ink, not the 18% the first plan
       said: composited over the page in light, 18% measures 4.26:1 for up and 4.32:1 for
       down, below AA; 10% measures 4.80 and 4.96. `neutral` paints NO surface — `--flat` is
       `--muted-foreground`, which is 4.34:1 on the author's `bg-muted` and still misses on
       a 6% tint of itself. Every pair is measured by tests/unit/lib/contrast.test.ts, which
       reads the percentages out of this file.
     · `data-delta` on the root span, hard-coded after the spread so no caller can drop it:
       it is the anchor the e2e direction gate scopes directional colour to. Callers add
       `data-direction="up|down|flat"` (lib/fmt/direction.ts `DIRECTION_ATTR`).
     · `value` is a STRING the caller has already formatted, and the direction the caller
       passes comes from `directionOf()` at the same precision — so the arrow can never
       contradict the printed number. Nothing here does arithmetic or formatting: CLAUDE.md
       rule 1 has no exception for a badge.

   Colour is never the only carrier: the arrow says the same thing the ink does. */
import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { RiArrowDownLine, RiArrowDownSFill, RiArrowRightLine, RiArrowRightSFill, RiArrowUpLine, RiArrowUpSFill } from '@remixicon/react'

import { cn } from '@/lib/utils'

const badgeDeltaVariants = cva('inline-flex items-center gap-x-1 text-[12px] leading-none font-semibold tabular-nums', {
  variants: {
    variant: {
      outline: 'rounded-sm px-2 py-1 ring-1 ring-inset ring-border',
      solid: 'rounded-sm px-2 py-1',
      solidOutline: 'rounded-sm px-2 py-1 ring-1 ring-inset',
    },
    deltaType: { increase: '', decrease: '', neutral: '' },
    iconStyle: { filled: '', line: '' },
  },
  compoundVariants: [
    { deltaType: 'increase', variant: 'outline', className: 'text-up' },
    { deltaType: 'decrease', variant: 'outline', className: 'text-down' },
    { deltaType: 'neutral', variant: 'outline', className: 'text-flat' },
    { deltaType: 'increase', variant: 'solid', className: 'bg-[color-mix(in_srgb,var(--up)_10%,transparent)] text-up' },
    { deltaType: 'decrease', variant: 'solid', className: 'bg-[color-mix(in_srgb,var(--down)_10%,transparent)] text-down' },
    { deltaType: 'neutral', variant: 'solid', className: 'text-flat' },
    {
      deltaType: 'increase',
      variant: 'solidOutline',
      className: 'bg-[color-mix(in_srgb,var(--up)_10%,transparent)] text-up ring-[color-mix(in_srgb,var(--up)_30%,transparent)]',
    },
    {
      deltaType: 'decrease',
      variant: 'solidOutline',
      className: 'bg-[color-mix(in_srgb,var(--down)_10%,transparent)] text-down ring-[color-mix(in_srgb,var(--down)_30%,transparent)]',
    },
    { deltaType: 'neutral', variant: 'solidOutline', className: 'text-flat ring-border' },
  ],
})

type DeltaType = 'increase' | 'decrease' | 'neutral'

interface BadgeDeltaProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeDeltaVariants> {
  /** Already formatted by fmt-v0. This component never formats a number. */
  value: string
}

function DeltaIcon({ deltaType, iconStyle }: { deltaType: DeltaType; iconStyle: 'filled' | 'line' }) {
  const icons = {
    increase: { filled: RiArrowUpSFill, line: RiArrowUpLine },
    decrease: { filled: RiArrowDownSFill, line: RiArrowDownLine },
    neutral: { filled: RiArrowRightSFill, line: RiArrowRightLine },
  }
  const Icon = icons[deltaType][iconStyle]
  return <Icon className="-ml-0.5 size-3.5" aria-hidden />
}

export function BadgeDelta({ className, variant = 'solid', deltaType = 'neutral', iconStyle = 'line', value, ...props }: BadgeDeltaProps) {
  return (
    <span className={cn(badgeDeltaVariants({ variant, deltaType, className }))} {...props} data-delta="">
      <DeltaIcon deltaType={deltaType as DeltaType} iconStyle={iconStyle as 'filled' | 'line'} />
      {value}
    </span>
  )
}
