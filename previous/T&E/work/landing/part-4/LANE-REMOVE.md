# LANE-REMOVE (L4-REMOVE) — "What we never do" removed from the landing page

Repo: /Users/cagancaliskan/Desktop/T&E/exchangeof-ai. The founder (17 Oct 2026), on the section built an hour earlier: "this looks terrible. "what we never do" is not a necessary part on a landing page I think, so this is terrible build by you". The section is REMOVED, not reverted to its old inverted band. L4-BAND's band retirement stands. Page order now: hero → how → who → questions → closing.

Rollback copies (rsync -R, made before editing; never restored): /Users/cagancaliskan/Desktop/T&E/work/landing/part-4/before-remove/ holds app/[locale]/page.tsx, app/globals.css, components/landing/lit-letters.tsx, components/landing/never-band.tsx, docs/ui-rules.md, e2e/journeys/landing.spec.ts, e2e/journeys/auth.spec.ts, tests/unit/landing/never-band.test.ts, and (precaution, unchanged) tests/unit/landing/{who-for,how-scene,hero-scene}.test.ts.

## Files deleted

- components/landing/never-band.tsx
- tests/unit/landing/never-band.test.ts (its 22 tests went with it)

## Files restored

- components/landing/lit-letters.tsx: copied from work/landing/part-4/before-never/components/landing/lit-letters.tsx. `cmp` result: identical (exit 0). `LitLetters` has no `offsetMs`, no `lineHeight`, and `as` is `'h1' | 'h2'` again; the "A LITANY" header paragraph is gone.
- app/globals.css: removed the Part 4 sentence from the letters' comment, restored `animation-delay: var(--lit-delay);` (was `calc(var(--lit-offset, 0ms) + var(--lit-delay))`), removed the "What we never do" comment and the two `[data-landing-section="never"] [data-landing-never-lit]…` `.landing-rise` rules from the first `prefers-reduced-motion: no-preference` block. `cmp` against work/landing/part-4/before-never/app/globals.css: identical (exit 0), i.e. the only remaining difference is none, and L4-BAND's marquee removal is intact (the before-never copy already lacks it).

## Files changed

- app/[locale]/page.tsx: `<NeverBand … />` and its import removed; render order hero → how → who → questions → closing. Header comment: "Five sections" (was "Six"), the `never` line out of the section list, and a new paragraph after the band-retirement one: "What we never do" REMOVED (17 Oct 2026, part 4): the founder — not a necessary part of a landing page; the hero's never line under its button carries the promise.
- e2e/journeys/landing.spec.ts (started from the before-never copy, which is the file as it stood after L4-BAND, then edited; diff vs that copy is only the items below):
  - `SECTIONS = ['hero', 'how', 'who', 'questions', 'closing']`; test retitled "five sections in order, and the hero is an h1".
  - The '(i) "never"' test is deleted.
  - Header: the intro paragraph drops "what we never do" and says it was removed; the DOM contract loses `never` in the section list, the `[data-landing-never-line=…]` block and the "never h2s' / never section's four lines" wording of `.landing-lit`; "What is held (i)" loses the part 4 paragraph; `a[data-landing-link=…]` reads signup · how · provider · waitlist (no fees).
  - (g) doors test: the `main a[data-landing-link="fees"]` assertion is removed and the title no longer says "the fees". The only fees door lived in the removed section; leaving the assertion would fail by timeout. The method is still asserted as the footer's link. This is a check removed because the element it checked is gone, not loosened; flagged here because it means the landing page has no door to the method page's `#fees` any more.
  - (h): read in full. It never asserted the never sentences are present, so no assertion was dropped. Its `credits` allowance, `lenient: take('[data-landing-section="never"], [data-fold]')`, is now `take('[data-fold]')` (the dead selector would have kept an allowance for any future section of that name), and the comment says so. The forbidden-words checks are unchanged.
  - (f): names no never section; `BELOW_THE_HERO` is now four sections. No change.
- e2e/journeys/auth.spec.ts: comment only (line 447-449). It said the "What we never do" band below the hero says the same things in its own words; it now says that section was removed on 17 Oct 2026 and the hero's line carries the promise alone. Not in the brief; it was the one stale reference outside the listed files.
- docs/ui-rules.md:
  - §5 table row "landing 'What we never do'": struck, with "(removed 17 Oct 2026, part 4: the founder, "not a necessary part on a landing page"; the file is deleted)" and "Struck, not removed: the record stays."
  - §5 Stage 10 hand-written list: the `"What we never do" (components/landing/never-band.tsx …)` entry is struck and followed by "(removed 17 Oct 2026, part 4: the founder, "not a necessary part on a landing page"; the file is deleted — part 4 records)".
  - "Round 4 · landing part 4 records" heading now names lanes L4-BAND, L4-NEVER and L4-REMOVE and "rebuilt and then removed". The band-retirement bullets are kept as they were, except that "The page renders hero → how → who → never → questions → closing" now reads hero → how → who → questions → closing, with a parenthesis pointing to the last bullet.
  - The whole "Lane L4-NEVER" block (heading and its 11 bullets) is struck, one `~~…~~` per bullet, and its heading carries "REMOVED 17 Oct 2026, part 4 (lane L4-REMOVE; the last bullet). This block stays, struck, as the record of what was built."
  - One new bullet in the house voice, "Lane L4-REMOVE: 'What we never do' removed": the founder's words, the removal (files deleted, page order), lit-letters restored (cmp), the CSS reverted (diff empty), the hero's never line carrying the promise, the `landing.neverDo.*` keys left in place, and the spec changes.
  - `grep -nE "never-band|NeverBand|What we never do" docs/ui-rules.md`: every remaining hit is struck or is the new removal record. Two older records (the part 2 lane's "hero → how → published → who → never → questions → closing" at about line 1260 and the part 3 lane's page-order bullet at about line 1492) describe the order as it was on their dates; left alone.

## Messages

`landing.neverDo.*` (title, money, keys, consent, price, fees) now has no reader. `grep` over app, components, lib, tests, e2e, scripts: no reader (only the auth.spec.ts comment, now rewritten). No orphan-key test exists (tests/unit/messages passes untouched), so the keys are LEFT in both locales (the sentences may return elsewhere). `landing.never` (the hero's line) untouched. No key changed, so `pnpm merge-messages` was not run.

## Checks on the other brief items

- tests/unit/landing/who-for.test.ts "`.landing-rise` nowhere else": green with no edit (the CSS is back to before-never).
- how-scene.test.ts / hero-scene.test.ts letter-rule checks: green with no edit.
- No lit-letters unit test existed (the LitLetters prop cases lived in never-band.test.ts, now deleted), so there were no `offsetMs`/`lineHeight` cases to remove elsewhere.
- Repo-wide grep (excluding node_modules, .next, .git) for `neverDo|landing-never|data-landing-never|data-landing-section=never|NeverBand|never-band|What we never do|lit-offset|NEVER_LINE|neverTitleSize`: only the messages files, the page.tsx and spec removal notes, the auth.spec.ts note and docs/ui-rules.md (struck or record). No `#never` anchor is linked from anywhere.

## Commands and verbatim results

`NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts`

     Test Files  28 passed (28)
          Tests  529 passed | 1 skipped (530)
       Duration  4.21s (tests 67%, import 17%, transform 15%, worker 1%)

(Before this lane: 29 files, 549 passed + 1 skipped in the checker's run, plus 2 beacon cases the orchestrator added later. Minus never-band.test.ts's 22 tests = 529.)

- `pnpm lint:copy` → `lint:copy: clean — 1496 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending`
- `pnpm lint:fmt` → `lint:fmt: clean — 1451 files`
- `npx eslint 'app/[locale]/page.tsx' components/landing/lit-letters.tsx e2e/journeys/auth.spec.ts` → exit 0 (auth.spec.ts is in the eslint ignore list: "File ignored because of a matching ignore pattern", a warning, 0 errors)
- `npx eslint --no-ignore e2e/journeys/landing.spec.ts` → exit 0, no output
- `node -e` with `typescript.transpileModule` (reportDiagnostics): landing.spec.ts `diagnostics: 0`, auth.spec.ts `diagnostics: 0`, app/[locale]/page.tsx `diagnostics: 0`, lit-letters.tsx `diagnostics: 0`
- `cmp components/landing/lit-letters.tsx work/landing/part-4/before-never/components/landing/lit-letters.tsx` → identical
- `cmp app/globals.css work/landing/part-4/before-never/app/globals.css` → identical

Not mine to fix, noted: `npx eslint --no-ignore e2e/journeys/auth.spec.ts` reports four `Date.now()` errors at lines 163, 181, 202, 220. They are in code this lane did not touch (e2e is eslint-ignored by config; only landing.spec.ts is checked with --no-ignore). tests/unit/charts/prices-page.test.ts stays the pre-existing exception and was not run.

NOT run, per the standing rules: typecheck, `pnpm build`, Playwright, the full vitest suite, `pnpm merge-messages`. For the orchestrator's typecheck the only typed risk I see is none new: page.tsx only lost an import and a JSX line; lit-letters.tsx is the pre-part-4 file, whose `as` is `'h1' | 'h2'` and which no remaining caller passes `'p'`, `lineHeight` or `offsetMs` to (hero-scene and how-scene use `as`, `size`, `trigger`, `id`, `className` only). The landing spec's removed (g) fees assertion and the new "five sections" test are for the round's Playwright pass.

## Processes

I started no server, watcher or background process and touched none. `lsof -nP -iTCP -sTCP:LISTEN` at the end: ControlCenter :7000, rapportd :61974, figma agent :44950, docker (postgres) :5432, node :3000 (the orchestrator's dev server, untouched).
