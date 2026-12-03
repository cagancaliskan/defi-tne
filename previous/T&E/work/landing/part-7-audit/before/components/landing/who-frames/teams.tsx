/* The teams' screen · THE DESK — the Market on a wide screen (Round 4 · landing part 3, lane L3-WHO, 17 Oct 2026;
   REDRAWN in part 3b, lane L3B-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 3b records").

   WHY A DESK. The founder, on part 3 (17 Oct 2026): the three readers "cannot be easily visibly seperated" and the
   section was "repeating itself on each part". A finance team works at a wide screen, so the teams' screen is the
   WIDEST shape on the page: a desk panel the full width of the 7xl container, BELOW the words (who-for.tsx draws the
   words as a band above it), never beside them — the one row that breaks the how section's words-left / frame-right
   grammar outright.
     · THE PANEL: `rounded-xl bg-muted text-foreground`, one fill, no edge, `p-5 md:p-6 lg:p-8`, at least 24 rem tall;
       a bar — the Market's own title (`market-common.workspace.title`, "Market") at the left, "Sample"
       (`landing.tiles.sample`) at the right — then TWO BLOCKS side by side from `md` (`1.2fr` / `1fr`), stacked below:
     · LEFT, THE BOARD: the hero's quote board (components/landing/hero-tiles/quotes.tsx) at desk size, in its own
       words — titled "Asks and agreed prices" (`landing.tiles.quotes.title`: two of the sample's four rows are agreed
       prices, not asks, so "Offers" would be untrue), the instrument and its "per <unit>" word said ONCE under the
       title (`market-common.instrument.*`, `register.form.unit.*`) because every row shares them, then the sample's
       four quotes (`sampleQuotes()`), one row each: the units with the unit's own name (<Units>), the state as a MUTED
       WORD (`states.<kind>.<code>` — a fill on every row would be noise; never `data-landing-state`, which is the how
       section's), and the price (<Amount>) in the row's own settlement currency at its precision, right-aligned. A
       neutral `divide-y` hairline BETWEEN rows (structure), none round the board;
     · RIGHT, "YOUR TRANSFERS" (`market-common.views.label`): the team's own transfer, the sample's ticket
       (`sampleTicket()`), in the board's row grammar — the instrument under the title, then its units and its price
       per unit — and under it THE PATH (<Progress stagger>): On offer → Buyer found → Waiting for provider, the last on
       the light fill. The path IS what the team watches. Part 3's big "Status" focal line is gone: the founder saw the
       state twice, so it is said once, at the end of the path.
     · THE ANIMATION "path" (app/globals.css, inside `prefers-reduced-motion: no-preference`; the row carries
       `data-landing-who-anim="path"`): the desk rises with the row; then the path's three lines light ONE BY ONE —
       each line carries its index as `--i` and enters on `landing-enter` 0.45 s at `500ms + --i × 260ms`. Under
       reduced motion and without JavaScript every line is there at once.
   Every figure is the sample's (lib/landing/sample.json: four quotes; the ticket, 100 PTU-month at $118.00), each in
   `[data-landing-data]`, the same strings in English and Turkish. A picture: `aria-hidden`, `inert`, nothing to press.
   At most 64 elements (tests/unit/landing/who-frames.test.ts pins it). Catalog search: docs/ui-rules.md §5 part 3 and
   part 3b records. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { HOW_STATE } from '@/components/landing/how-steps'

import { currencyOf, perUnitKey, sampleQuotes, sampleTicket } from '../hero-tiles/sample-data'
import { Amount, Progress, Units, type FrameProps } from '../how-frames/parts'

/** The desk rises a beat after the words (the hero's `--enter-delay` idiom). */
const SCREEN_ENTER = { '--enter-delay': '150ms' } as CSSProperties

/** A block's title and the line under it: the board's and the transfers' alike. */
const BLOCK_TITLE = 'm-0 text-headline font-medium'
const BLOCK_LINE = 'm-0 mt-1 text-body text-muted-foreground'
/** A row: the units (and a muted word) at the left, the price pushed to the right (`ml-auto`) — the hero quote board's
 *  grammar, flat (no wrapper round the left words), wrapping on a narrow desk. */
const ROW = 'flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-body'

export async function TeamsFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const quotes = sampleQuotes()
  const [l, market, register, states] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'states' }),
  ])
  /* The board names the instrument and the unit once when every row shares them (they do in the sample). */
  const first = quotes[0]
  const shared = first !== undefined && quotes.every((q) => q.instrument === first.instrument && q.unitLabel === first.unitLabel) ? first : null
  const perUnit = shared !== null ? perUnitKey(shared.unitLabel) : null
  /** "Your transfers" says the unit its price is per, as the board does: $118.00 alone reads as a total. */
  const perUnitMine = perUnitKey(k.unitLabel)
  /* The path the ticket has travelled: the two states before it (part 2's steps one and two), then where it stands. */
  const path = [...[HOW_STATE.offer, HOW_STATE.buy].map((s) => ({ code: s.code, gloss: states(s.key) })), { code: k.state.code, gloss: states(`${k.state.kind}.${k.state.code}`) }]

  return (
    <div
      data-landing-who-screen="teams"
      data-landing-who-shape="desk"
      aria-hidden="true"
      inert
      className="landing-rise flex min-h-[24rem] min-w-0 flex-col gap-6 rounded-xl bg-muted p-5 text-foreground md:gap-8 md:p-6 lg:p-8"
      style={SCREEN_ENTER}
    >
      <div data-landing-who-screen-bar="" className="flex items-baseline justify-between gap-4 text-footnote text-muted-foreground">
        <span className="min-w-0">{market('workspace.title')}</span>
        <span data-landing-sample="" className="shrink-0">
          {l('tiles.sample')}
        </span>
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-10 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-8 lg:gap-12">
        <div data-landing-desk-block="board" className="flex min-w-0 flex-col">
          <p className={BLOCK_TITLE}>{l('tiles.quotes.title')}</p>
          {shared !== null ? (
            <p className={BLOCK_LINE}>
              {market(`instrument.${shared.instrument}`)}
              {perUnit !== null ? ` · ${register(perUnit)}` : null}
            </p>
          ) : null}
          <ol className="m-0 mt-5 flex list-none flex-col divide-y divide-border p-0">
            {quotes.map((q, i) => (
              <li key={`${q.kind}:${q.state.code}:${i}`} data-landing-desk-quote={q.kind} className={`${ROW} py-3 first:pt-0 last:pb-0`}>
                <Units units={q.units} unitLabel={q.unitLabel} />
                <span className="text-footnote text-muted-foreground">{states(`${q.state.kind}.${q.state.code}`)}</span>
                <Amount v={q.price} currency={currencyOf(q.currency)} decimals={q.decimals} className="ml-auto shrink-0 pl-4 font-medium" />
              </li>
            ))}
          </ol>
        </div>
        <div data-landing-desk-block="transfers" className="flex min-w-0 flex-col [&>ol]:mt-6">
          <p className={BLOCK_TITLE}>{market('views.label')}</p>
          <p className={BLOCK_LINE}>
            {market(`instrument.${k.instrument}`)}
            {perUnitMine !== null ? ` · ${register(perUnitMine)}` : null}
          </p>
          <div data-landing-desk-ticket="" className={`${ROW} mt-5`}>
            <Units units={k.units} unitLabel={k.unitLabel} />
            <Amount v={k.pricePerUnit} currency={currencyOf(k.currency)} decimals={k.decimals} className="ml-auto shrink-0 pl-4 font-medium" />
          </div>
          <Progress steps={path} stagger />
        </div>
      </div>
    </div>
  )
}
