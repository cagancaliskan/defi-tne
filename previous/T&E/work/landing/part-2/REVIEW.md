# Landing rebuild · Part 2 · 17 Oct 2026 — "How a transfer works"

Founder's choice: openhome's SDK beat with our subject — a dark band, a letter-reveal headline, the four steps shown with
the product's own screens rebuilt in HTML inside a dark frame that changes state as you scroll, pinned, scrubbed, reversible.

## What is on the page (hero → how → published → who → never → questions → closing)
- components/landing/how-scene.tsx (+ how-steps.ts, use-section-progress.ts, lit-on-view.tsx; lit-letters.tsx gained
  trigger='view'): a 400svh track with a sticky 100svh stage on the same dark surface as the hero; the h2 "How a transfer
  works" lights letter by letter when the section reaches 65 % of the viewport (openhome's trigger); four step rows
  (the approved words + the state glosses from states.json, CSS-counter numbers): the active row is raised by a light
  fill and its line opens (grid-rows 0fr → 1fr), the others show title + state; step = floor(--p × 4) from a passive
  rAF-throttled scroll listener (linear --p: the quarters are thresholds; the visible changes ease in time); the fourth
  row carries the outline Request access (the page still counts exactly two outline CTAs). The frame (rounded-xl bg-card,
  no border/shadow, aria-hidden, inert, nothing interactive inside) crossfades between the four rebuilt screens.
- components/landing/how-frames/{offer,buy,consent,paid}.tsx (+ parts.tsx): the Sell screen (commitment, units, your price,
  the tick, a fake "Offer it" → "On offer"), the Buy sheet (capacity, units, price per unit, total $11,800.00 computed from
  the sample, Pay with · Card, fake "Buy" → "Buyer found"), the provider's consent letter (Seller → Buyer, Azure AI Foundry,
  instrument, units, fake "Approve" → "Provider approved", signed 4 Sep 2026), the Money screen (payout, receives Seller,
  "Paid to seller"); every figure through the house components; "Sample" on each.
- Phones and reduced motion: no pin; the h2, then each step row with its frame under it, all lines open; each block rises
  in when reached (and is lit at once when already scrolled past).
- Retired: 21st #25275 stacking-cards (struck record + sha); how-it-works.tsx and step-stack.tsx deleted.
- Orchestrator fixes after the checker: the frames' catalog search pasted into ui-rules §5; the words column top-anchored
  (pt-[18svh], content-start) so the headline no longer moves when step four's door opens; a stale comment refreshed.

## Proof
- frames/ (1440 dark at −15 %, 5 %, 20 %, 40 %, 60 %, 85 %, 102 % of the track: steps 0 → 3, reversible) ·
  shots/ (390 EN/TR; how-390-tr-read.png after reading the page) · sweep/ P01 strict 0 findings × 8.
- perf (scripts/landing-perf.ts): hero 142 nodes, page 594 nodes, 0 filters, load CPU 61 ms, scroll CPU 146 ms, heap 16 MB.
- Gates: strict merge (7059 keys), typecheck, lint (2 pre-existing warnings), lint:copy, lint:tokens, lint:fmt clean;
  vitest landing/perimeter/messages/components green (how-scene 13, how-frames 49); checker PASS WITH NOTES.

## Open (low)
- The door in step four is focusable while folded (focus opens the row but the frame stays on the current step).
- The Money and Sell screens leave the lower part of the frame empty (the frame keeps the tallest screen's height).
- The h2 size (36–72 px clamp) is above the type roles like the h1 — the founder's line.
- Keyboard/no-JS: only the first screen is visible without JavaScript (the words carry the story).
