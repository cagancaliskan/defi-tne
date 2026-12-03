/* The teams' screen · THE DESK — the Market on a wide screen (Round 4 · landing part 3, lane L3-WHO, 17 Oct 2026;
   REDRAWN in part 3b, lane L3B-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 3b records"; the board
   TAKEN OUT in part 7, lane C, 17 Oct 2026 — the landing audit's rank 13; LAID ACROSS in part 8c, 18 Oct 2026, by the
   orchestrator — the founder, shown the desk: "the space usage here is also terrible, fix this too").

   WHY A DESK. The founder, on part 3 (17 Oct 2026): the three readers "cannot be easily visibly seperated" and the
   section was "repeating itself on each part". A finance team works at a wide screen, so the teams' screen is the
   WIDEST shape on the page: a desk panel the full width of the 7xl container, BELOW the words (who-for.tsx draws the
   words as a band above it), never beside them — the one row that breaks the how section's words-left / frame-right
   grammar outright.

   PART 7 (the audit's rank 13, "the bento repeats the who desk"): part 3b drew the hero's quote board again as the
   desk's left block, row for row, five screens after the hero's bento showed it. The board now appears ONCE, in the
   bento; the desk draws only what the team watches — its own transfer — at the full width.

   PART 8C (the space). After part 7 the desk was a 24 rem floor with its one block in the top-left quarter: the title,
   the line, a body-size row and a vertical path, and three quarters of the panel empty. Now the panel is as tall as
   its content (no floor) and the content spans the width:
     · THE PANEL: `rounded-xl bg-muted text-foreground`, one fill, no edge, `p-5 md:p-6 lg:p-8`; a bar — the Market's
       own title (`market-common.workspace.title`, "Market") at the left, "Sample" (`landing.tiles.sample`) at the
       right — then ONE BLOCK at the panel's full width:
     · "YOUR TRANSFERS" (`market-common.views.label`) at the title role, the team's own transfer, the sample's ticket
       (`sampleTicket()`) — the instrument and its "per <unit>" word under the title (`market-common.instrument.*`,
       `register.form.unit.*`; $118.00 alone reads as a total); then THE ROW at the display role: the units with the
       unit's own name (<Units>) at the left edge and the price per unit (<Amount>) in the ticket's settlement currency
       at its precision at the right edge, as a Market row draws it — the two figures hold the row's two ends;
     · THE PATH ACROSS (<Progress stagger across>): from `md` the three states run LEFT TO RIGHT, one column each —
       On offer → Buyer found → Waiting for provider — at the title role, the last on the light fill; a timeline the
       width of the desk, which is what the team watches. The state is said once, at the path's end. Below `md` the
       path stacks as before.
     · THE ANIMATION "path" (app/globals.css, inside `prefers-reduced-motion: no-preference`; the row carries
       `data-landing-who-anim="path"`): the desk rises with the row; then the path's three states light ONE BY ONE —
       each carries its index as `--i` and enters on `landing-enter` 0.45 s at `500ms + --i × 260ms` — left to right on
       the desk. Under reduced motion and without JavaScript every state is there at once.
   Every figure is the sample's (lib/landing/sample.json: the ticket, 100 PTU-month at $118.00), each in
   `[data-landing-data]`, the same strings in English and Turkish. A picture: `aria-hidden`, `inert`, nothing to press.
   At most 32 elements (tests/unit/landing/who-frames.test.ts pins it; part 3b's cap was 64 with the board). Catalog
   search: docs/ui-rules.md §5 part 3 and part 3b records. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { HOW_STATE } from '@/components/landing/how-steps'

import { currencyOf, perUnitKey, sampleTicket } from '../hero-tiles/sample-data'
import { Amount, Progress, Units, type FrameProps } from '../how-frames/parts'

/** The desk rises a beat after the words (the hero's `--enter-delay` idiom). */
const SCREEN_ENTER = { '--enter-delay': '150ms' } as CSSProperties

/** The block's title and the line under it (part 8c: the title at the title role). */
const BLOCK_TITLE = 'm-0 text-title font-medium'
const BLOCK_LINE = 'm-0 mt-1 text-body text-muted-foreground'
/** The ticket's row at the display role: the units at the left edge, the price at the right (`ml-auto`) — a Market
 *  row's grammar, the figures holding the row's two ends; wrapping on a narrow desk. */
const ROW = 'flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-display'

export async function TeamsFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const [l, market, register, states] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'states' }),
  ])
  /** "Your transfers" says the unit its price is per: $118.00 alone reads as a total. */
  const perUnitMine = perUnitKey(k.unitLabel)
  /* The path the ticket has travelled: the two states before it (part 2's steps one and two), then where it stands. */
  const path = [...[HOW_STATE.offer, HOW_STATE.buy].map((s) => ({ code: s.code, gloss: states(s.key) })), { code: k.state.code, gloss: states(`${k.state.kind}.${k.state.code}`) }]

  return (
    <div
      data-landing-who-screen="teams"
      data-landing-who-shape="desk"
      aria-hidden="true"
      inert
      className="landing-rise flex min-w-0 flex-col gap-6 rounded-xl bg-muted p-5 text-foreground md:gap-8 md:p-6 lg:p-8"
      style={SCREEN_ENTER}
    >
      <div data-landing-who-screen-bar="" className="flex items-baseline justify-between gap-4 text-footnote text-muted-foreground">
        <span className="min-w-0">{market('workspace.title')}</span>
        <span data-landing-sample="" className="shrink-0">
          {l('tiles.sample')}
        </span>
      </div>
      <div data-landing-desk-block="transfers" className="flex min-w-0 flex-col [&>ol]:mt-8">
        <p className={BLOCK_TITLE}>{market('views.label')}</p>
        <p className={BLOCK_LINE}>
          {market(`instrument.${k.instrument}`)}
          {perUnitMine !== null ? ` · ${register(perUnitMine)}` : null}
        </p>
        <div data-landing-desk-ticket="" className={`${ROW} mt-6`}>
          <Units units={k.units} unitLabel={k.unitLabel} />
          <Amount v={k.pricePerUnit} currency={currencyOf(k.currency)} decimals={k.decimals} className="ml-auto shrink-0 pl-4 font-medium" />
        </div>
        <Progress steps={path} stagger across />
      </div>
    </div>
  )
}
