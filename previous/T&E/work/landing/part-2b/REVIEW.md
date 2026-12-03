# Landing rebuild · Part 2b · 17 Oct 2026 — the four screens, enhanced

Founder, after Part 2: "good. can u enhance the right hand side visuals, this simplicity is perfect but they are too small
and too bad whitespace usage. enhance it".

## What changed (components/landing/how-frames/*, how-scene.tsx)
- Lane L-FRAMES-2 (opus) recomposed every screen as a real sheet: ONE large focal figure at `FOCAL_SIZE`
  (clamp 2rem → 3.25rem by container width, the only inline size), fact rows under it (`Facts`: label muted left, value
  right, one neutral hairline between rows), the press → result as an action row (`Act`: the fake button, an arrow, the
  state word on the light fill), "Sample" at the top-right of every bar. The frame column grew to 600–720 px at xl.
- Orchestrator follow-ups after viewing the frames:
  - The foot takes the rest of the height (`flex-1 justify-between`): rows sit under the figure, the action row is
    docked at the foot — the product's own sheet composition (content hugs the top, the act is docked). Before, a
    `mt-auto` foot left a ~200 px hole between the figure and the rows.
  - `SCREENS_HEIGHT` 33/35rem → 29/30rem so the frame no longer carries height its content never uses.
  - Money: the path rows take the fact-row rhythm (`py-3.5`, first and last flush) so the four states fill the height
    the tallest screen (Buy) gives every frame, instead of a hole between "Receives" and the list.
  - Sell: the product's own origin question as a fact row, answered No (`market-seller.sell.unusual.question`,
    `market-seller.wizard.no`), between the chosen commitment and the tick — the one-screen Sell asks exactly this.
- Result: all four frames share one rhythm — figure, rows, the result docked at the foot with 60–100 px of air above
  it (Sell ~100, Buy ~60, Consent ~80, Money ~90). The four crossfade in one grid cell, so they share the tallest
  one's height; the air is the price of a steady frame edge between steps.

## Proof
- frames/how-dark-{005,040,060,085}.png — 1440 dark, steps 0 → 3 (Sell, Buy, Provider portal, Money).
- shots/how-390-tr.png — the stacked phone tree in Turkish; the long question wraps, the answer drops to its own line
  (the Buy rows already behave so).
- Gates: tests/unit/landing 213/213 (how-frames pins updated: the foot classes, the 29/30rem heights); typecheck
  (`pnpm gen && next typegen && tsc --noEmit`) clean; lint:copy clean (1498 files); lint:fmt clean; eslint on the
  changed files clean. No new message keys (reuse of market-seller keys, EN + TR present). e2e landing.spec, budgets P01
  and a11y run at the round's ONE gate, not here.

## Open
- The docked air (60–100 px) is by composition; if the founder wants the frames tighter, the Buy screen's four rows set
  the height — drop one row there or let the frame hug its content and accept the frame edge moving between steps.
- TR strings: the founder's native review (standing D17).
- Low: step-4 door focusable while folded; reduced-motion tree shows the hero caption twice (recorded in part-2).
