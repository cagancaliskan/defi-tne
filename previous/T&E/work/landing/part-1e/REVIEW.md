# Landing rebuild · Part 1e · 16 Oct 2026 — navbar Open lockup · candlestick hero · plain captions · the chart-into-tile morph

Founder (16 Oct): use lockup-open-reversed.svg in the navbar, bigger; the hero must make "sell / buy" understood — a
cryptocurrency-style graph; captions in plain words; the animation stick by stick, left to right, vertical; no whole-page
scale-down on scroll ("cheap PowerPoint") — make the morph homogeneous.

## What changed
- Header: the brand's Open lockup (lockup-open-reversed.svg, verbatim) at 32 px tall (209 px wide); the two Solid files
  removed from public/brand; ui-rules §9 row updated (one mark per surface: the Open lockup on the page, the Solid favicon
  on the browser's own surface).
- Chart (components/landing/index-chart.tsx + lib/landing/chart-geometry.ts, 42 unit tests): candlesticks from the sample's
  120 daily closes — 60 two-day candles at ≥ md, 30 four-day candles on phones; open = previous close, close = last value,
  high/low = the bucket's real max/min (no invented wicks); bodies in --up / --down (the house delta colours), flat candles
  in --flat; a 5 px ink dot at the latest close; no grid or guide lines; full-bleed band at the stage's bottom. Animation:
  from 1.6 s after mount, candle i at +24 ms, each body growing vertically from open to close over 160 ms ease-out (≈1.6 s
  for 60); one rAF loop that ends; static afterwards; reduced motion: all at once. Marks ("Offered/Bought/Approved/Sold")
  exist but draw only for events on the charted instrument and day — the sample's events are Azure, the chart is OpenAI
  (the only series with 120 days), so none is drawn today.
- Caption (DOM, server-rendered): "OpenAI compute index" · the latest value through the house figure component ·
  the day · "Sample" · "Sell what you won't use, or buy at the published price."
- First scroll (components/landing/hero-scene.tsx + use-scroll-progress.ts, CSS variables, no library): a 180svh (190 at md)
  track with a sticky stage; a passive rAF-throttled scroll listener writes an eased progress (cubic ease-out) as --p;
  the text block fades up and out by 0.4; the chart wrapper translates + uniformly scales (transform only, canvas never
  resized mid-morph) from the full-bleed band into the index tile's slot; the four other tiles fade in and rise from 0.45;
  the whole hero (stage + bento) is one dark surface (data-theme="dark" on the section). Reversible, scrubbed.
  21st #1849 retired (recorded).
- Fences: the colour helpers live in lib/ui/oklch.ts; no .toFixed outside lib/fmt; marks gated by instrument.

## Performance (scripts/landing-perf.ts, headless 1440×900): matrix → bars → candles+morph
hero DOM 2,359 → 149 → 152 · SVG 2,220 → 0 → 0 · filters 92 → 0 → 0 · load CPU 1,412 → 120 → 100 ms ·
scroll CPU 261 → 93 → 152 ms (the morph's work) · heap 44 → 16 → 14 MB. Files: work/landing/perf/*.json.

## Proof
shots/ (13; all requests same-origin) · scroll/ (16 frames) · sweep/ P01 strict · typecheck, lint (2 pre-existing
warnings), lint:copy, lint:tokens, lint:fmt clean · vitest landing/perimeter/messages green (hero-scene 27, chart-geometry 42).

## Open / for the founder
- Static (reduced-motion) tree shows the caption twice (band + index cell) — low; and with JS off the tiles are served
  inert (the no-JS CSS shows them) — low.
- The morph's "end" state is reached a few px before the track's end in the app pane (p 0.957 at the measured end);
  the e2e asserts 'end' at the track's end — read at the gate.
- Display face (Geist vs a licensed slab) and the index-tile caption duplication remain his calls.
