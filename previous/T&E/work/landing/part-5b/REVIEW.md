# Landing rebuild · Part 5b · 17 Oct 2026 — the closing's figure is the hero's chart

Founder, on the first closing (a tape of thin sticks floating mid-column): "the graph you created looks independent from
the part it belongs, so that makes it look weird, also in the hero section we made this graph thing a 'candle graph' I
think it will be better like that. enhance the design of that".

## What changed (lane L5B-CLOSE, opus; checker sonnet: PASS WITH NOTES, no blocker)
- The figure is the STAGE'S BACKDROP, the hero's own idiom: a full-bleed band at the sticky stage's foot
  (`absolute inset-x-0 bottom-0 z-0`, 46–50svh, min 300/340 px) under the words (`z-10`), with the hero's top fade.
- The field is the hero's candlestick chart on the same closes, through the same geometry module (bodies, wicks,
  2-day candles from md, 4-day below), the same inks (up green, down grey, flat grey — never red), revealed stick by
  stick when 90 % of the band is on screen, once, then still (the breathing loop is gone).
- The flight: each of the 60 candles becomes one column of the Open mark (15/27/18 columns for the bars 9/16/11; 7/14/9
  on phones): the body flies in a straight line to its column, the wick shrinks to nothing, the ink goes to white; the
  columns touch, so the bars fuse into the solid logo. The mark stands at the band's bottom-right, right-aligned to the
  content edge, 12 px above the foot. Reversible. The band's fade lifts as the mark forms (a mask driven by `--p`), so
  the top bar is never faded.
- The words are top-anchored: LEFT the message (`landing.lede`, lit letters), Request access, the waitlist line; RIGHT
  the weekly prices form, its right edge on the mark's right edge. Below md and under reduced motion: the words, the
  form, then the band in the flow with the finished mark; no-script bars in the same box.
- Nothing in hero-scene.tsx or index-chart.tsx changed (the checker verified by mtimes).

## Proof
- frames/closing-dark-{000,050,075,100}.png (the chart along the foot, mid-flight, landing, the mark),
  shots/closing-390-tr.png.
- Performance probe (work/landing/perf/after-part5b.json): page nodes 662, load CPU 57 ms, scroll CPU 158 ms, frame
  p95 16.7 ms, no frame over 34 ms, heap 16 MB.
- Gates: vitest landing + messages + the perimeter set green (mark-geometry 24, closing tests rewritten); lint:copy,
  lint:fmt, eslint (the spec under --no-ignore) clean; typecheck clean (server stopped). The spec's closing test
  (canvas sampling at the mark's bar centres) runs at the round's gate.

## Open (for the founder's line)
- On a 1280 × 641–720 px window in Turkish the form's last line may come close to the mark's top bar at the end of
  the track (windows ≤ 640 px tall get the static tree).
- The field shows many flat candles (thin dashes): the sample's own data, the same the hero shows.
- The closing's h2 is the hero's lede (a bookend); `closing.title` is the alternative.
