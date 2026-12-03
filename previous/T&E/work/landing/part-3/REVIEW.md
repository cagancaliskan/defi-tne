# Landing rebuild · Part 3 · 17 Oct 2026 — "Who it is for"

Founder: "aight next part" (no direction given → the orchestrator chose the section after the dark island, in page order).

## What is on the page (hero → how → who → published → never → questions → closing)
- components/landing/who-for.tsx (rebuilt; lane L3-WHO, opus): the FIRST LIGHT section after the dark island — the
  visitor's own theme (light by default, dark when the OS asks; theme tokens only). h2 "Who it is for" at the how
  section's display size, rising in. THREE ROWS in the founder's order (people → teams → providers) on the how
  section's grammar: WORDS LEFT (the reader's name at `WHO_NAME_SIZE`, the kept one-line sentence, the kept door as
  <InlineLink>: Join as yourself → sign-up, How a transfer works → #how, Enrol as a provider → the provider page) and
  the PRODUCT RIGHT: a light panel (`rounded-xl bg-muted`, one fill, no edge), aria-hidden + inert, a bar with the
  screen's name and "Sample", and the screen that reader meets first, rebuilt from the how-frames parts:
  - people → the sign-up's first question "Who is this account for?" — A company / Just me (chosen, on the solid
    primary fill as the product's own chooser draws a checked answer), the Email field with its hint, "Request access".
  - teams → "Your transfers": Status "Waiting for provider" as the focal line; Capacity · Units 100 PTU-month · Price
    per unit $118.00 · Matched 12 Sep 2026 (all from the sample); the path On offer → Buyer found → Waiting for
    provider.
  - providers → "Consent requests": Consent request Seller → Buyer, Azure AI Foundry; Instrument · Units · Status
    "Waiting for an answer"; Consent → Provider approved.
- Entrance: each row rises when it reaches the lower 35 % of the viewport (<LitOnView> → `data-lit` → `.landing-rise`,
  the screen 150 ms after the words); reduced motion and no-JS: static at once. Phones: words, then the screen, stacked.
- Page order: <WhoFor> moved to directly after <HowScene>; landing.spec SECTIONS updated; one new (i) "who" e2e test
  written (NOT yet run — the gate runs it). No message key added in either locale; all 26 prose words are the three
  kept lines.
- Catalog searched (three searches, 30 ids read, two pulled: #28297 Content Section, #28310 Split Content Section) —
  nothing fits unmodified (icons, hues, borders/spotlight edges, motion imports, filters, stat tiles, carousels):
  hand-written from house pieces; recorded in docs/ui-rules.md §5 "Round 4 · landing part 3 records".
- Named deviation: `WHO_NAME_SIZE = clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)` for the reader names (the second inline
  clamp after FOCAL_SIZE), recorded in §5.
- Orchestrator fix on the side: the §5 components table was split by a stray code fragment from the part 2 paste
  (my doing); the bullet now sits below the table and the fragment is gone.

## Proof
- frames/who-{light,dark}-{000,050,100}.png (1440×900, the three rows) · shots/who-390-tr.png (the Turkish phone tree).
- Checker (sonnet): PASS WITH NOTES, no blocker. Gates: tests/unit/landing 271/271 (two new files: who-frames 41,
  who-for 17); perimeter landing-truth / no-coloured-edges / no-underlines / house-style / quiet-pass + messages
  225 passed, 1 skipped; lint:copy clean (1501 files); lint:fmt clean; eslint clean on the changed files (the spec
  under --no-ignore); typecheck clean (server stopped for it).
- Pre-existing, unchanged: tests/unit/charts/prices-page.test.ts fails on its import chain (DATABASE_URL in the unit
  config), not on this part.

## Open (for the founder's line)
- The teams screen names its state twice (the focal line and the path's last line); the path is the first thing to
  cut if he wants it tighter.
- The three panels are not equal in height (people ~445, teams ~540, providers ~450 px at 1440); a shared taller
  minimum would equalise them at the cost of air.
- "Just me" on the solid primary fill vs the light location fill — one class to flip.
- Muted ink on the light panel is ~4.34:1; the panels are inert pictures (axe skips inert), recorded in §5.
- The old published band now follows this section; its fate is a later part.
