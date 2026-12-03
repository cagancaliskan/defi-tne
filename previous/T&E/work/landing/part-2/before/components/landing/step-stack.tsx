'use client'

/* <StepStack> — the four step cards of "How a transfer works", pinned and overlapping as the reader
   scrolls (Round 3 · Stage 10, lane A; landing plan §3 row 3, §4). A thin client wrapper over the
   catalog's `danielpetho/stacking-cards` #25275 (components/ui/stacking-cards.tsx, written verbatim —
   docs/ui-rules.md §5).

   Reduced motion is the wrapper's prop, as the plan's install table says: under
   `prefers-reduced-motion: reduce` it passes `scaleMultiplier={0}`, so every card keeps scale 1
   (the catalog's `scaleTo` is `1 - n × multiplier`). The cards still pin — pinning is layout, not
   animation — and nothing moves on its own. The list semantics are ours (`role="list"`); each
   step's number is the CSS counter the server's card draws, never a digit in the DOM.

   Each item is the scroll distance a card holds before the next covers it. Round 4 (D4) shortens
   the runway from 46svh to 36svh (less scrolling past cards already read). The tallest card plus
   the catalog's stacking offset (`top: 5% + index × 3%` of the item) must fit inside its item, or
   the last card runs into the section below. Measured (Round 4 lane L, headless Chromium on the
   rendered classes with the self-hosted Geist, EN and TR alike): at 1440×810 the item is 292 px,
   the fourth card's room 251 px and the card (title row, one line, the outline door) 202 px; at
   390×760 the item is 274 px, the room 235 px and the fourth card 216 px — the tallest on a phone,
   where card 3's title wraps to two lines but stays shorter. So one height serves every width.
   No ancestor of the stack sets `overflow: hidden` (sticky would break, plan risk 3). House code
   never imports `motion`. */
import type { ReactNode } from 'react'

import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import StackingCards, { StackingCardItem } from '@/components/ui/stacking-cards'

export function StepStack({ cards }: { cards: readonly { key: string; card: ReactNode }[] }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  return (
    <StackingCards totalCards={cards.length} scaleMultiplier={reduced ? 0 : undefined} role="list" className="[counter-reset:landing-step]">
      {cards.map(({ key, card }, index) => (
        <StackingCardItem key={key} index={index} role="listitem" className="h-[36svh] [counter-increment:landing-step]">
          {card}
        </StackingCardItem>
      ))}
    </StackingCards>
  )
}
