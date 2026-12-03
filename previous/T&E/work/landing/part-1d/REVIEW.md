# Landing rebuild · Part 1d (the hero figure: a light, full-bleed chart grown from the Open mark) · 16 Oct 2026

Founder (16 Oct): "hero is too heavy so it's lagging"; the graph should fit the width of the screen; it should suit price-graph
and earning themes; the Open mark (three bars 9·16·11 × 3.4, gap 1.9) looks like a graph and reads as T and E sideways —
turn the logo into the graph and animate it.

## What changed
- The LED matrix (21st #24868) is retired (files deleted, C6 struck, retirement note + catalog search in ui-rules §5).
- components/landing/index-chart.tsx: ONE canvas (DPR ≤ 1.5), full-bleed at the bottom of the 100svh stage, 38svh tall at
  ≥ md (307 px at 1440×810, 342 at 900), 30svh on a phone (min 240). The area under the OpenAI GC index line is built from
  horizontal bars in the mark's 3.4 : 1.9 rhythm (8 px / 4.5 px at 1440, 27 rows); the line is a 2 px ink stroke with a soft
  end dot. Before the reveal the Open mark sits large at the band's bottom-left (its three bars = the band's bottom three
  rows, long bar 180 px); 1.6 s after mount (after the letters) a 1.8 s ease-out sweep extends the mark's bars to the right
  and grows every other row from the left edge, the line drawn with the same sweep; then the canvas is static. Reduced
  motion: the finished chart at once. Caption (DOM, server-rendered): series name · latest value (house figure, [data-
  landing-data], EST provenance) · kind · day · "Sample". Pure geometry in lib/landing/chart-geometry.ts (37 unit tests).
- The colour helpers moved from the Technical engine to lib/ui/oklch.ts (engine re-exports; perimeter fence intact).
- The stage root gained min-h-svh (reduced-motion tree); stale matrix comments refreshed.

## Performance (scripts/landing-perf.ts, headless 1440×900, same machine) — before → after
hero DOM nodes 2,359 → 149 · SVG elements 2,220 → 0 · elements with a filter 92 → 0 · canvases 0 → 1 ·
load CPU (first 6 s) 1,412 → 120 ms · layouts 152 → 58 · scroll CPU (40-step sweep) 261 → 93 ms · heap 44 → 16 MB.
Files: work/landing/perf/before-matrix.json, after-chart.json.

## Proof
- shots/ (13; 351 requests, all same-origin) · scroll/ (16 frames) · sweep/ P01 strict: 8 measurements, 0 findings.
- typecheck, lint (2 pre-existing warnings), lint:copy, lint:tokens clean; vitest 26 files / 371 tests green incl.
  charts-engine-imports, theme, chart-geometry, hero-scene, boxes-and-charts.
- Checker: FAIL → fixed (the engine import); notes applied.

## Open
- The index tile in the bento is still a typographic card; openhome's capsule move (the chart landing in that tile) is
  the proposed next step if the founder wants the literal first scroll.
- Display face (Geist vs a licensed slab) and after-scroll ground (black vs light) remain the founder's calls.
