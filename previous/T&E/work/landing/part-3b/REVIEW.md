# Landing rebuild · Part 3b · 17 Oct 2026 — "Who it is for", redesigned

Founder, on the first cut (three alike rows, text-link doors): "good but different kind of users cannot be easily
visibly seperated, they must be, maybe with another animation or sth else. also "call to action" buttons are hard to
notice. this part needs to be improvised visually, and it must be easier to understand and not repeating itself on
each part".

## What changed (lane L3B-WHO, opus; checker sonnet: PASS WITH NOTES, no blocker)
- Three readers, three SHAPES, three COMPOSITIONS, three ANIMATIONS, three visible DOORS:
  - people · THE PHONE — words left, a portrait device right (a dark shell as a fill, the page's ground as its
    screen): the sign-up question, A company / Just me, the Email field, the full-width "Request access" press
    docked at the foot. Animation "choose": the phone rises, then "Just me" becomes chosen (the fill transitions in
    after 600 ms), then the press rises at 900 ms.
  - teams · THE DESK — a band of words above (name and line left, the door at the band's right end), then a
    full-width desk panel: "Market" — the board (Asks and agreed prices: the four sample quotes with their state as a
    muted word) and "Your transfers" (the ticket, 100 PTU-month at $118.00 per PTU-month, and its path On offer →
    Buyer found → Waiting for provider). The big "Status" line is gone. Animation "path": the desk rises, then the
    path's lines light one by one (260 ms apart).
  - providers · THE LETTER — a paper sheet on a desk panel, LEFT of the words: "Consent letter", Azure AI Foundry,
    Seller → Buyer, Instrument, Units, "This transfer only. Consent is given per transaction.", then Consent →
    Provider approved. Animation "sign": the letter rises, the press is pressed at 700 ms, the state appears at 950 ms.
  - Doors: the landing's outline Button (h-11, the control radius) wrapping the kept links — Join as yourself →
    sign-up, How a transfer works → #how, Enrol as a provider → the provider page. Not the two signup doors' attribute
    (their count stays two). Spec (f) now carries a per-section button map (`who: 3`) with the founder's line.
  - Reduced motion and no JS: everything visible at once (the rules sit inside the motion media query; the noscript
    rule paints the chosen fill, the path and the act).
- Orchestrator follow-ups after the captures: "Your transfers" names the unit its price is per (the board already
  did; $118.00 alone read as a total); the page comment rewritten for the redesign.
- No message key added in either locale. Named deviations recorded in docs/ui-rules.md §5 part 3b records:
  `PHONE_FOCAL_SIZE` (the phone's one inline clamp) and the phone's corner radii outside the five tiers; one catalog
  search for device/letter frames (12 ids: SVG/image frames, status bars, carousels, motion — nothing fits).

## Proof
- frames/who-light-{000,045,100}.png (1440×900 after the animations), frames/who-dark-045.png, shots/who-390-tr.png.
- Gates: tests/unit/landing 286/286 (who-frames 46, who-for 27, rewritten); perimeter landing-truth / no-coloured-edges
  / no-underlines / house-style / quiet-pass + messages 225 passed, 1 skipped; lint:copy, lint:fmt, eslint (the spec
  under --no-ignore) clean; typecheck clean (server stopped for it). The rewritten e2e "(i) who" test and the (f)
  map run at the round's gate, not here.

## Open (for the founder's line)
- The doors are the stock outline Button, the same as how step 4 and the closing. If still too quiet: a size or label
  change needs his line (the page keeps one filled button).
- "Waiting for provider" appears on the board's last row (the team's own transfer among the market's) and at the
  path's end — honest, but two sightings.
- The phone screen keeps ~100 px of air above its docked press (a phone's own pattern).
- The old published band still follows this section; its fate is a later part.

## Follow-up (the same day)
Founder, on the first 3b capture of the letter: "the outer grey thing is looking bad, fix". The desk under the sheet
is gone: the sheet is the one container (`rounded-xl bg-muted`, portrait, at most 560 px), no second ground. Tests
286/286, lint:fmt, eslint clean; frames/who-{light,dark}-100.png re-captured.
