# Landing rebuild · Part 1 (header + hero) · review record · 14 Oct 2026

Built by L1-HERO (opus) + L1-SHOTS (sonnet); checked by a read-only sonnet checker (PASS WITH NOTES); notes fixed by the orchestrator.
Server: the app's preview `dev` on :3000 (kept up for the founder's review; stopped at any pause). Docker + `exchangeof-ai-db` running (Docker opened by me).

## What is on the page now
- Header: the brand's `lockup-solid.svg` (24 px tall; reversed twin under dark), three links (How a transfer works · Prices · Questions) from `md`, ghost Sign in. 44 px targets. No filled button.
- Hero: hero-05 as before, h1 rolled in per word by text-roll (#56, verbatim; C5 = `title: ReactNode`), CTA unchanged (the page's one filled button).
- Band: tilted-grid-hero (#36749, verbatim) streaming 8 real product screens (theme-matched, locale-matched, shell cropped, Anthropic row cut; 1184×754 each, ≤ 30 KB), curve 40, speed 6 s/tile; Pause/Play (44 px, aria-pressed) + off-screen/hover/focus pause through one globals rule; static under reduced motion; caption "Screens from the product we have built, shown with sample data."
- Theme: strangers (no session cookie) get `system` → light by default, dark under a dark OS; signed-in stays dark.
- Keys: 13 EN + 13 TR added; nothing existing changed.

## Proof
- `work/landing/part-1/shots/`: hero × {1440,390} × {light,dark} × {en,tr}, reduced, system-light (body white), system-dark (body near-black), hero-{en,tr}.webm. 13 page loads, 509 requests, all same-origin.
- `work/landing/part-1/sweep/`: P01 strict measure on the dev server: 8 measurements, 0 findings.
- vitest (landing set, messages, theme, hero-title, perimeter): 21 files / 256 tests green; typecheck, lint (2 pre-existing warnings), lint:copy, lint:tokens clean.
- Rule 16: both catalog files byte-identical to fresh 21st pulls (sha256 9e02885b… / 830cd1b3…); only hero-05.tsx (C5) changed among components/ui.

## Decisions taken (reversible)
- Header = the brand's Solid lockup file (the README names it the primary / site-header lockup); the Open mark is not on the page (Solid + Open never share a surface). The §9 row records the brand fill as the one brand-coloured element.
- Three shorter crops (commitments, prices, signup) extended to 1184×754 with the page ground so every tile shares one aspect.
- Band on lg = what the text row leaves, min 160 px, max 46svh; below lg 40svh.
- Pause label constant ("Pause the screens"), aria-pressed carries the state.
- TR `screens.sell.alt` reworded descriptively.

## Known / deferred
- `tests/unit/charts/prices-page.test.ts` fails at import on a pre-existing chain (closing.tsx → server action → lib/db): Part 4 rewrites it.
- `tests/perimeter/staff-email-reads.test.ts`: extra `lib/invoicing/issue.ts` — Round 4 Part 3 residue, for the gate, not the landing.
- TOTALS `words` ceiling (4986, 4748 measured 11 Oct): text-roll triples the hero's letters as text nodes (+120–180 words). Read at the Part 8 / round gate; if it trips, the fix is a founder line or counting aria-hidden text out of `wordsAboveFold`.
- D21 JS weight: measured after a production build, i.e. at a pause (a build cannot run beside the dev server). Baseline 171 KB gz.
- Sign-in restamp to dark after a stranger signs in: `router.refresh()` re-renders the root layout; verified at Part 8 by the auth journeys.
- Header "Questions" link targets `#landing-questions` (the heading's id); Part 6 may add `id="questions"`.
