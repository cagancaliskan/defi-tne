# Landing rebuild · Part 1g · 17 Oct 2026 — no red candles; the chart as the stage's backdrop (the text inside the visual)

Founder (17 Oct): red candles read as negative → none; the text parts (h1 · lede · CTA · never line, "they are good")
should bend into the visual instead of sitting above it as a separate layer.

## What changed
- Colours (components/landing/index-chart.tsx CHART_INKS): up = --up (green), down = --landing-stage-4 (muted grey),
  flat = --landing-stage-3 (faint); wicks follow their body; the end dot stays the ink. No --down anywhere on the chart.
- Layout (components/landing/hero-scene.tsx): the band is the stage's backdrop — absolute, edge to edge, 62svh at ≥ md
  (≥ 380 px), 50svh on phones (≥ 280 px), under the text in z-order; the text block is centred in the whole stage, so
  its lower part stands on the band; the moving wrapper carries a top fade (mask-image, transparent → black at 30 %) so
  the candles rise out of the ground; the morph maths unchanged (the measured frame carries no mask).
- Plot (lib/landing/chart-geometry.ts plotTop(width)): the series' high at 22 % of the band on wide bands — the latest,
  highest candles at the right rise into the room up to the lede, outside the centred text columns; 42 % on phones (the
  text spans the width). The lane had chosen 40 % everywhere (nothing above the CTA), which left the chart under the text —
  amended by the orchestrator; recorded in ui-rules §5 part 1g.
- Tests: unit (hero-scene 27, chart-geometry 54: the stage cases per size and language) and e2e expectBackdrop pin the
  rule (centre columns under the CTA; the right side below the h1 and above the CTA on wide; all under the CTA on phones;
  zero red pixels; one masked element).

## Proof
shots/ (13, all same-origin) · sweep/ P01 strict 0 findings × 8 · perf: hero DOM 142, 0 filters, load CPU 111 ms,
scroll CPU 131 ms, heap 12 MB · vitest landing set green; typecheck/lint/copy/fmt run after the amendment (see below).

## Open
- The lane's note: at 1440×810 and 1280×720 the geometry is tighter; the e2e runs at 1440×810 — read at the gate.
- The reduced-motion static tree still shows the caption twice (low).
