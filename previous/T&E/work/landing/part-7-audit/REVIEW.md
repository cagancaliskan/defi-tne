# Landing rebuild · Part 7 · 17–18 Oct 2026 — the audit's fifteen, applied

Founder: "inspect the website and list if there's anything we can improvise for better UX and to keep focus of users"
→ work/landing/audit/AUDIT.md (five lenses, fifteen ranked items) → "do these all".

## How it was built
Pre-work by the orchestrator (the shared files): every copy change in EN and TR (hero.lede new; the hero figure's
labels; the quotes title; tiles.yourProvider; the four step lines; the consent press "Sign"; the three reader lines;
"Join as a company"; "Not ready to apply?"; "Price index"; closing.fees + feesLink), the shared door
(components/landing/door.tsx + `.landing-door`: the location fill; the stage ground on the how section's lit row) and
the quieter drawn press (8 % of the ink over its ground). Then four opus lanes on disjoint files in parallel
(A hero/header/footer/bento, B how, C who/closing, D sign-up), lane E (sonnet) applying their recorded spec and docs
changes, the checker (FAIL: two blockers — the how consent frame still named the provider; stale comments), the fix
lane (both closed).

## What each item became
1. Doors: the shared <Door> on the how step, the three readers and the closing; drawn presses one tier quieter.
2. The how track 300svh (was 400); the step starts 0 / .2 / .4 / .6 of `--p`, so step four is the long end and its
   door opens about a screen earlier.
3. The teams door is forward: "Join as a company" → /signup?kind=company.
4. The sign-up reads ?kind= (personal | company; else the default) and opens on that answer; "Join as yourself" →
   ?kind=personal.
5. Step four: "A licensed payment firm pays the seller."; a still footnote under the closing row — "Sellers pay a
   share only when a transfer completes." with a Fees link to /method#fees; the header link is "Price index".
6. The hero's own line: "Sell unused AI capacity, or buy it from those with too much."; the closing keeps the lede.
7. The chart's plot top keys on height (0.42 under a 700 px stage): at 1000 × 540 the never line clears the candles by
   20 px EN / 8 px TR. The bento under 700 px tall is laid by content in two bands (the last-row `auto` would have
   left the chart one pixel) — the end-of-track composition in a short pane changed: FOR THE FOUNDER'S EYE.
8. The first-scroll ease is square (was cubic): the words go at ~183 px, the tiles are whole at ~695 px.
9. "Not ready to apply?" before "Join the waitlist".
10. The step rows are in-page links to their part of the track (zero-height, inert marks); focusing the step-four
    door jumps the window to step four; phones and the static tree unchanged.
11. The static bento (reduced motion / no JS) is laid by content; the index tile shows its value at the display role.
12. The landing's footer row starts with "Sign in" and "Price index" (SiteFooter additive props; other pages
    byte-identical); the phone header's Sign in sits at the right edge, 44 px tall.
13. The bento's labels in plain words; the provider named by role ("Your provider") in the consent tile, the how
    consent frame and the who letter; the teams desk draws only "Your transfers".
14. A hydration flag on <html> and a CSS failsafe that reveals the entrances and the lit letters after six seconds if
    the script never arrives; the production skeleton check is still open (needs a build).
15. The step and reader lines say outcomes; the letter's press is "Sign" (the who letter still says "Consent" — the
    portal's own word; FOR THE FOUNDER'S EYE).

## Gates
vitest landing + messages + auth + perimeter: 47 files, 828 passed, 1 skipped; lint:copy, lint:fmt clean; eslint on
every touched file and the spec (--no-ignore) clean; typecheck clean (server stopped). The spec's new and changed
tests (the step links and focus jump, the failsafe, the 1000 × 540 pixel test, the static tree) run at the round's
gate. Rollback copies: before/.
