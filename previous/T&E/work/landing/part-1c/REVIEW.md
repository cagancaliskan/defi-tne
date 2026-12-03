# Landing rebuild · Part 1c (openhome-literal hero + first scroll) · review record · 16 Oct 2026

Direction: the founder's choice (16 Oct) after rejecting the glass headline: openhome-literal. References captured and
analysed in work/landing/references/ (DIGEST.md); catalog sweep + judges + audits in work/landing/catalog/SHORTLIST.md.
Built by L-HERO + L-TILES (opus), L-TR (haiku), checked by a read-only sonnet checker (FAIL on 4 small blockers, fixed by
the orchestrator: snapshot import, docs records for the tiles' catalog searches, the figure's e2e assertion, the
"never a party" line re-homed under the CTA). Notes fixed too: the stage is a dark island via data-theme="dark" on the
stage element, 100svh, the matrix starts 1.6 s after mount, leftovers of the rejected part 1 removed (screens, keys, the
data-motion-paused rule).

## On the page
- Header: transparent overlay on the stage (reversed lockup, three links, ghost Sign in); fades in at 500 ms.
- First screen (dark in both themes): h1 "Transfer what you won't use." in Geist light ~96 px (44 px at 390), letters
  resolving from a 30 px glow in shuffled order (0.5 s each, 0.02 s stagger, from 1.2 s) — CSS only, static under
  reduced motion; the lede as description; ONE filled CTA; the never-a-party line; the OpenAI GC index drawn as an LED
  dot matrix (21st #24868, verbatim + C6: three lint-enums-allow comments) 24 × 92 pixels at 1440 (24 × 45 at 390),
  brand light tint on the dark ground, drawing in column by column over ~2 s from 1.6 s; it is the landing's one chart
  (CHART_ROUTES 'home').
- First scroll (21st #1849, verbatim): over a 300vh track the stage scales away while five live tiles grow into a
  full-screen bento: index (typographic), provider consent, who it is for, a transfer ticket, asks — from frozen seed
  sample data (lib/landing/sample.json), labelled "Sample", figures through the house components, no chart, no chips,
  no strokes. Tiles follow the page theme (light OS → the openhome dark→light flip; dark OS → linearity's all-black).
- Below: the old sections unchanged for now (published band, who, never, questions, how, closing).

## Proof
- work/landing/part-1c/shots (13: hero × sizes × themes × locales, reduced, system-light/dark, 2 webm; 351 requests,
  all same-origin) · scroll/ (16 frames at 8 scroll positions × 2 themes) · sweep/ (P01 strict: 8 measurements, 0 findings).
- typecheck, lint (2 pre-existing warnings), lint:copy, lint:tokens clean; vitest landing/perimeter/messages: 345 + 84 green.
- Rule 16: #1849 byte-identical; #24868 = payload + the recorded C6 comments; no new npm dependency.

## Decisions taken (reversible)
- Geist at 96 px for the h1 (openhome uses a 103 px light slab serif; a licensed face is the founder's purchase).
- The matrix is the one chart; the index tile is typographic.
- The stage is dark in both themes; the bento follows the theme.
- First scroll = #1849's scale-out (the catalog); openhome's clip-path capsule (digest M1) is the proposed next step:
  the LED figure would become the index tile instead of scaling away.

## Known / deferred
- The index tile is mostly empty space (the figure belongs there — M1).
- The h1 inline size is outside the type roles (landing-only; needs the founder's sign-off).
- tests/unit/charts/prices-page.test.ts pre-existing import failure (Part 4 rewrite); staff-email-reads extra entry
  (Round 4 Part 3 residue, for the gate).
- auth.spec:459 now satisfied (never line in the hero); landing.spec rewritten, not yet run (Playwright at the gate).
- D21 JS weight: measured at a pause (needs a build with the dev server down). Baseline 171 KB gz.
