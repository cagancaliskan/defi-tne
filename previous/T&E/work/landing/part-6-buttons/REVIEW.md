# Landing rebuild · Part 6 · 17 Oct 2026 — the doors

Founder: "enhance the buttons, some of them has visual bugs and unnecessary background borders. find fix them all".

## What was found (every button and door photographed at 2× in both themes, at rest and on hover: ./*.png)
- Every door but the hero's filled CTA was the stock `outline` Button: on the dark island a translucent box
  (`dark:bg-input/30`) inside a hairline (`dark:border-input`), on the light page a white box inside a grey border, and
  on the how section's lit row a box inside a box. That is the "unnecessary background border".
- Clean already: the hero's filled CTA, the header's ghost Sign in (a soft fill on hover), the screens' drawn presses
  (solid fills), the waitlist link.
- The "unreachable" hovers in the first photo pass were Playwright's stability wait during the rows' entrance, not a
  dead control: a probe with elementFromPoint reaches the how door at the track's end and both who doors.

## Fix
- The five doors (how step four, the three reader doors, the closing's Request access) are now the stock `secondary`
  Button: a fill with a transparent border — no hairline, no shadow; the hover a 5 % mix toward the ink. Dark: a soft
  dark-grey fill on the stage and an inset on the lit row; light: a soft light-grey fill.
- The `data-landing-cta="request-access-outline"` id stays (the spec and the budget key on it); the budget counts
  "filled" by `data-variant="default"` only, so P01's one filled button holds. Pins updated in tests/unit/landing
  (closing, how-scene, who-for) and the spec; docs/ui-rules.md §5 Part 6 bullet.

## Proof
- after/*.png (dark and light, at rest and on hover). Gates: vitest landing 317/317; eslint (the spec under
  --no-ignore), lint:fmt clean; typecheck clean (server stopped).
