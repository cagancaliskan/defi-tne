# Landing rebuild · Part 0 · catalog audit (14 Oct 2026)

Payloads pulled through the 21st MCP (`get_component`); large ones saved as JSON under `work/landing/catalog/`.
Rule 16: every installed file is written verbatim from `component.componentCode`; the checker re-pulls and diffs.

| id | component | verdict | why |
|---|---|---|---|
| 36749 | `ruixen.ui/tilted-grid-hero` | **install** (Part 1) | no deps; CSS keyframes + one ResizeObserver; band is `aria-hidden`; built-in `prefers-reduced-motion` → `animation-play-state: paused` (freezes as a still); `<img src>` from props (local paths); tiles `rounded-l-lg/-r-lg`, `bg-muted`; preloads images with `new Image()`. Demo's `border border-border` is demo code, not used. Pause control = house wrapper + `[data-motion-paused]` rule. |
| 56 | `ibelick/text-roll` | **install** (Part 1) | `motion/react` (already a dependency); per-letter spans `aria-hidden` + an `sr-only` copy of the text (accessible name intact); no reduced-motion escape → the house wrapper renders plain text under `reduce`; default delay `i*0.1` is far too slow for a headline → pass `getEnterDelay`. Lives in `components/ui/`, so landing-truth (c) holds. |
| 37625 | `kedhareswer/glass-folder-cards` | **install** (Part 2) | pure React, 47 KB source, no network; `@media (prefers-reduced-motion: reduce)` block present; `image` prop for the back panel, `files[]`, `action="none"` hides the key, `appear`/`appearDelay`, `tone` light/dark, `width`; 4 `<button>`s inside (hit area + key + files) → landing.spec (f) excludes `[data-landing-folder] button`; focus-visible underline on `.gf-title` is a focus indicator inside the catalog file (check `no-underlines.test.ts` scope at install). Loaded with `next/dynamic` (below the fold). |
| 18041 | `felipemenezes098/scroll-01` | **reject** (Part 3) | string-only `items[{title,description,media}]`; renders its own `<h3>`/`<p>`/`<img alt={title}>`; no way to carry `[data-landing-step]` / the `[data-landing-state]` gloss → ≥ 3 deviations. The "how" section is built house-side (sticky media column + IntersectionObserver swap, no library). |
| 26064 | `hyperiux/sticky-content-wrapper` | **reject** (Part 3) | needs `gsap` + `gsap/ScrollTrigger` (new dependency), uses scroll-snap, `text-[1.2vw]` sizing. |
| 27521 | `meschacirung/footer-2` | **reject** (Part 7) | a static block: link columns hardcoded in the file, `next/link` (locale `Link` needed), a Tailark `Logo` util, six social icons, a © line. Using it means rewriting it. House `landing-footer.tsx`, search recorded. |
| 28470 · 20110 · 19171 · 35089 | market-chart · watchlist · ticker · stats-band | **reject** (Part 4) | candles/tape = the crypto aesthetic; watchlist/ticker imply live markets; stats band = counters (banned) and the figures are estimates. House `Table` + `LineChart`. |
| 33953 | `anark17r/ai-thiking-orb-and-input` | **skipped** | founder's answer, 14 Oct. |
