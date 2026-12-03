# Lane L3-WHO — landing part 3, "Who it is for" (17 Oct 2026)

## Files

Added
- `components/landing/who-frames/people.tsx`: the sign-up's first question. The focal line is "Who is this account for?" at FOCAL_SIZE with no label. Below it are two chooser rows, with "Just me" chosen, then the Email field row and a lone "Request access" press. 19 elements.
- `components/landing/who-frames/teams.tsx`: a transfer in "Your transfers" (`market-common.views.label`). The focal line is "Waiting for provider", labelled "Status" (`market-common.rows.col.status`). Fact rows: Capacity, Units 100 PTU-month, Price per unit $118.00, and Matched 12 Sep 2026 (`market-seller.detail.matchedAt`, drawn with `<Stamp mode="date">`). The foot is the path On offer → Buyer found → Waiting for provider, the last one on the fill. 36 elements.
- `components/landing/who-frames/providers.tsx`: a request in the provider's inbox (`provider.inbox.title`). The focal block is "Consent request" over Seller → Buyer, with Azure AI Foundry under it. Fact rows: Instrument, Units, and Status (`landing.colState`) showing "Waiting for an answer" (`data-landing-frame-state="sent"`). The press is "Consent" → Provider approved. 29 elements.
- `tests/unit/landing/who-frames.test.ts`: 41 tests.
- `tests/unit/landing/who-for.test.ts`: 17 tests.

Changed
- `components/landing/who-for.tsx`: rebuilt. It now takes a `locale` prop and has `id="who"`. Three `<LitOnView data-landing-reader>` rows sit on the how section's columns, words left and screen right. Each screen is a panel with `data-landing-who-screen`: `rounded-xl bg-muted`, `aria-hidden`, `inert`, a bar with the screen's name and "Sample". New exports: `WHO_NAME_SIZE` and `whoTitleSize`. The section has a `<noscript>` rule. In total it is 131 elements, with 26 English prose words by the (f) count.
- `components/landing/how-frames/parts.tsx`: added `WHO_FRAMES` / `WhoFrameKey`, and `FrameScreen` now accepts a who key. `Focal`'s `label` and `Act`'s `state` are now optional. The how screens render the same markup as before, and how-frames.test.ts is green.
- `app/[locale]/page.tsx`: `<WhoFor locale={lang} />` now comes directly after `<HowScene>` (hero → how → who → published → …). The header comment is updated.
- `app/globals.css`: two `.landing-rise` rules inside the first `@media (prefers-reduced-motion: no-preference)` block, next to `.landing-enter`, with a house comment.
- `e2e/journeys/landing.spec.ts`:
  - `SECTIONS` is in the new order and the header comment is updated.
  - New test (not run): `(i) "who": three reader rows after the dark island, each with its screen on the right, words on the left; the rows rise when reached; the panels are pictures`. It covers 1440, then 390, then reduced motion.
  - No other test assumed that published came right after how.
- `docs/ui-rules.md`:
  - New §5 table row: `landing "Who it is for"` (rebuilt 17 Oct 2026, part 3 records).
  - The Stage 10 "Who it is for" mention now carries "rebuilt 17 Oct 2026, part 3 records".
  - New section "### Round 4 · landing part 3 records (17 Oct 2026, lane L3-WHO; the who section, rebuilt)" before "## 6 · Type". It includes the WHO_NAME_SIZE named deviation and the catalog search record as given.

Backups: `app/globals.css` and `components/landing/how-frames/parts.tsx` were not in `work/landing/part-3/before/`, so I copied them there before editing. Nothing was restored.

## Commands run (results verbatim)

- `NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing`
  `Test Files  7 passed (7)` / `Tests  271 passed (271)`
- `NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/perimeter/landing-truth.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts tests/unit/messages`
  `Test Files  18 passed (18)` / `Tests  225 passed | 1 skipped (226)`
- `pnpm lint:copy`
  `lint:copy: clean — 1501 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending`
- `pnpm lint:fmt`
  `lint:fmt: clean — 1456 files`
- `npx eslint` on the 9 changed or added files
  `✖ 1 problem (0 errors, 1 warning)`. The warning is that `e2e/journeys/landing.spec.ts` is ignored by the eslint config.

Not run, per the rules: typecheck, `pnpm build`, Playwright (the new e2e test is unexecuted), the full vitest suite, and the dev server. I started no process, and nothing of mine is listening.

## Deviations from the brief, and items for the founder

1. **"Just me" is chosen on the solid `bg-primary text-primary-foreground` fill, not `bg-accent-ui`.**
   - Why: on the `bg-muted` panel in light, the accent fill is only a 0.97 → 0.925 step. That is the "faint grey" the founder refused for a selection (walk loop 2, 10 Oct 2026). The CLAUDE.md checklist also gives a chosen radio `bg-primary`.
   - The product's own chooser (signup-form `KindRow`) draws a checked answer exactly this way, with its hint at `opacity-80`.
   - It is one class to flip if he wants the light fill. The test pins `bg-primary`.
2. **The panel's body uses grid rows, not `flex-1`.** The panel is `grid grid-rows-[auto_1fr]`, so the body takes the rest of the minimum height. A `h-full` screen inside a flex item whose container has only a min-height would not resolve. The min-height class is exactly the brief's.
3. **The teams screen says its state twice**: large at the top, and again at the end of the path. The brief asked for this; the founder may prefer to drop the path.
4. **The teams focal label** uses the product's own list column word, `market-common.rows.col.status` ("Status"). The providers Status row uses `landing.colState`, as the brief named it. Both read "Status" / "Durum".
5. **The h2 size** is `whoTitleSize` in who-for.tsx, the same formula as `howTitleSize`. It cannot be imported because how-scene.tsx is a `'use client'` module, and calling its exports from a server component would throw. A unit test holds the two equal.
6. **Added beyond the brief**:
   - `<Unbroken>` keeps "one-person" from breaking at its hyphen in the h3. The text is unchanged.
   - The providers status word sits in an `inline-flex` box, so its fill counts in the row's height.
7. **Contrast**: muted ink on `bg-muted` in light is about 4.34:1 (5.83:1 in dark). The panel is an inert picture, and axe's color-contrast rule skips `inert` subtrees. This is recorded in the docs.
8. **Not seen in a browser.** The founder judges this live; the orchestrator runs the captures. Estimated panel heights at 1440 are people ~510 px, teams ~560 px and providers ~465 px. Those are all above the 26rem minimum, so the panels carry no air but are not exactly equal in height.

## Pre-existing, not fixed

`docs/ui-rules.md` §5: the components table already broke after the "How a transfer works" row. A blank line is followed by a bullet ("Hand-written on purpose: the four rebuilt product screens …") that ends with a pasted code fragment, `*/ import { getTranslations } from 'next-intl/server'`. As a result the rows after it (weekly activity, session-wide strip, state chip) no longer render as a table. I put the new who row inside the intact part of the table and left the rest alone.

## Keys added

None, in either locale. Every word on the three screens is an existing product key, so `pnpm merge-messages` was not needed.
