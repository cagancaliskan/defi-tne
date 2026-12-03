# Landing rebuild · Part 1h · 17 Oct 2026 — the load choreography

Founder: "some assets load faster than others and page looks buggy … all must have animation and load at the same time".
Cause: the lede, button and never line were server-rendered with no entrance; the letters lit from 1.2 s and the candles
from 1.6 s. Fix (components/landing/{lit-letters,index-chart,hero-scene,landing-header}.tsx, app/globals.css): header from
0.3 s; letters from 0.3 s; lede 0.8 s, button 0.95 s, never line 1.1 s (0.6 s rise, CSS keyframes, `both` fill — invisible
until their delay); candles from 0.9 s. Reduced motion: everything at once (the rules live under `no-preference`).
Proof: entrance/ frames 0.15–2.8 s (contact.png); vitest landing + perimeter 176 green; typecheck, lint, tokens clean.
Note: in dev the first paint itself comes ~1 s after navigation on a cold hit (Next streaming); production paints at once.
