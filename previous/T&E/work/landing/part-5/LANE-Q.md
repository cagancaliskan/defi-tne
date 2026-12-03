# LANE L5-Q — the questions section removed, the header repointed (17 Oct 2026, part 5)

Founder: below the readers the landing keeps only the closing. This lane removed the questions section and repointed the header's third link at the readers, ahead of L5-CLOSE's rebuild of the closing. Mechanical; no UI was designed.

Result: green on every command the rules allow (listed at the end). Typecheck, build, Playwright and the full vitest suite were NOT run (standing rule); the orchestrator runs typecheck, the performance probe and the browser captures.

## Backups (rollback only, never restored)

`rsync -R --ignore-existing` into `/Users/cagancaliskan/Desktop/T&E/work/landing/part-5/before/`:
- `app/[locale]/page.tsx`
- `components/landing/questions.tsx`
- `components/landing/landing-header.tsx`
- `e2e/journeys/landing.spec.ts`
- `docs/ui-rules.md`

## Files changed

1. `app/[locale]/page.tsx`
   - `import { Questions } ...` and `<Questions />` removed. Render order is now hero → how → who → closing (then `<Beacon>`).
   - Header comment: "Five sections" → "Four sections"; the `questions` line of the section list removed; new paragraph "Questions REMOVED (17 Oct 2026, part 5): the founder — below the readers only the closing ..." after the part 4 "What we never do" paragraph.
2. `components/landing/questions.tsx` — DELETED. Its only imports were `next-intl/server` and the house `<Fold>` (`components/app/fold.tsx`), which stays (used by the app's forms and sheets; nothing else in `components/landing/` imported `Fold`). No other file was orphaned by the deletion.
3. `components/landing/landing-header.tsx`
   - Third link: `href="#who"` (native in-page anchor, like the how link), `data-landing-nav-link="who"`, label `l('who.title')` ("Who it is for" / "Kimler için"). No new message key. Order how · prices · who. `#who` already exists on the who section (`id="who"` in `components/landing/who-for.tsx`).
   - Header comment updated (the Questions link record replaced by the Who it is for link and why).
4. `e2e/journeys/landing.spec.ts`
   - `SECTIONS = ['hero', 'how', 'who', 'closing']`; the order test is retitled "four sections in order, and the hero is an h1". `BELOW_THE_HERO` follows (how, who, closing).
   - The test "(f) the questions are house folds, closed on arrival" is deleted.
   - "(i) the overlay header": the nav list is `['how', 'prices', 'who']`; the third link asserts `href="#who"` and text `msg(locale, 'landing', 'who.title')`; `#who` must exist once ("the anchor lands on the readers"); `#landing-questions` assertion removed.
   - "(h)": the lenient `take('[data-fold]')` allowance is REMOVED. What it allowed: the EN word `credits` inside `[data-fold]` elements, i.e. the questions' folds only (it was first meant for "What we never do", removed in part 4). Nothing on the page needs it: no `data-fold` exists anywhere under `components/landing/**`, the five answers never said "credits", and `landing.neverDo.keys` (the only landing string with the word) has no reader. So the walker is now one pass over the whole page text, the `lenient?` field is gone from the `EN`/`TR` entries, the `credits` entry is held like every other word, and the comment is rewritten. Behaviour-neutral for every node outside a `[data-fold]`, and strictly tighter. Never loosened.
   - "(f) prose": `NOT_PROSE` lost `summary` and `details:not([open])` (they existed only for the question folds; no `details` is drawn on the page at load), and its comment is updated. Strictly tighter.
   - The (f) "word count" comment ("closed folds are not prose") and the header DOM-contract comment lose the questions lines (sections list, nav-link list, the "five questions" sentence, a part 5 note added). The hero's `CONTROL` selector (`summary` there mirrors `e2e/fixtures/measure.ts`) is untouched.
   - The "fold" hits left in the spec are the screen fold (`above the fold`, `below the fold`, `fold: 'title'`), not the Fold component.
5. `docs/ui-rules.md`
   - The `mohammadshehadeh/faq-05` #26656 bullet (the Stage 10 list) is struck in the house way ("REMOVED 17 Oct 2026 (landing part 5, lane L5-Q ...): the founder — below the readers only the closing; the file `components/landing/questions.tsx` is deleted. This bullet stays, struck, as the record.").
   - The Round 4 landing rebuild record of the header links: "Questions → `#landing-questions`, the questions heading's id ..." is struck and followed by "the third link is Who it is for → `#who` since 17 Oct 2026, part 5 ...".
   - The polish-system sentence "the landing FAQ's box and divider" gets "(the FAQ itself removed 17 Oct 2026, part 5)".
   - The §5 table has NO row for the questions (checked: rows 269–273 are hero, headline, figure, how, who, never); nothing to strike there.
   - New section `### Round 4 · landing part 5 records (17 Oct 2026, lanes L5-Q and L5-CLOSE; the questions removed, the closing rebuilt)` inserted immediately before `## 6 · Type`, holding this lane's bullet. L5-CLOSE appends its own bullet(s) under it.
   - Older part 2, 3, 3b and part 4 records that name the order "... who → questions → closing" are history and were left as written; the part 5 records supersede them.

Not changed: `messages/en/landing.json`, `messages/tr/landing.json` (see Messages).

## Specs / unit tests that read the questions

- `e2e/journeys/front-door.spec.ts`, `e2e/journeys/auth.spec.ts`, `e2e/fixtures/*`: grep "questions", "landing-questions", "faq" found nothing about the landing (their hits are the contact form's "question" interest and prose). No change.
- `tests/unit/landing/*`, `tests/perimeter/*`, `tests/unit/messages/*`: nothing reads the questions section or `landing.questions.*`. No change. No test globs for `questions.tsx`.

## Messages

`landing.questions.*` (title and five q/a pairs) has no reader now: grep over `app components lib tests e2e i18n hooks` for `questions.(title|allowed|money|cost|person|prices)` returns 0 hits, and no orphan-key test exists (`tests/unit/messages` has none). LEFT in place in both locales (the sentences may return elsewhere; same handling as `landing.neverDo.*` in part 4). No key was added, removed or changed, so `pnpm merge-messages` was not needed and was not run; `header.nav.prices` stays. The message files' mtimes are from 13:00 and 13:14, before this lane.

## One stale pointer left for the orchestrator

`scripts/codemods/type-roles.ts` line 44 (a comment in a finished codemod): "... is written out (`text-callout/5`), as components/landing/questions.tsx does." It now names a deleted file. Outside the files this lane was told to touch; comment only, no behaviour. Left as written.

## Greps (after the change)

```
$ grep -rIn -i "landing-questions|landing/questions|<Questions|data-landing-section=\"questions\"|section(page, 'questions')|landing-question-|landing\.questions|'questions\.title'|questions\.(allowed|money|cost|person|prices)" app components lib tests e2e i18n hooks scripts
app/[locale]/page.tsx:42:   (components/landing/questions.tsx) are deleted; ...            (the removal comment)
components/landing/landing-header.tsx:33:       The third link was Questions (`#landing-questions`) until ...   (the header comment)
scripts/codemods/type-roles.ts:44:   ... as components/landing/questions.tsx does.                (stale pointer, above)

$ grep -rIn "questions\.(title|allowed|money|cost|person|prices)" app components lib tests e2e i18n hooks | wc -l
0

$ grep -n "data-fold|lenient|details|summary" e2e/journeys/landing.spec.ts
360:  (hero CONTROL selector, mirrors measure.ts: `summary`)
390–391: (the NOT_PROSE comment that records the removal)
```

Listening ports after the lane (nothing started by this lane, nothing to stop): `ControlCenter :7000`, `rapportd :61974`, `figma_agent :44950`, `node :3000` (the founder's dev server, untouched), `docker :5432` (the database, untouched).

## Commands and verbatim results

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  28 passed (28)
      Tests  529 passed | 1 skipped (530)

$ pnpm lint:copy
  lint:copy: clean — 1495 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending

$ pnpm lint:fmt
  lint:fmt: clean — 1450 files

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint "app/[locale]/page.tsx" components/landing/landing-header.tsx
(no output) exit=0

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
(no output) exit=0

$ node <ts.transpileModule check> e2e/journeys/landing.spec.ts
syntax diagnostics: 0 output bytes: 87043   exit=0
```

## What L5-CLOSE inherits

- The page renders hero → how → who → closing; `components/landing/closing.tsx` is untouched and still the last section (the spec's `SECTIONS` ends with `closing`).
- The spec still holds, for the closing: at most one button plus its one form submit (`PricesSubscribe`), at most 30 words of EN prose, no chip, exactly two `a[data-landing-cta="request-access-outline"]` on the page (how step 4 and the closing), one chart on the page. If the closing's rebuild adds a decorative canvas it must stay `aria-hidden="true"`, no `role="img"`, no `data-chart`, no `data-landing-figure`.
- The header has three links (how · prices · who) and one door; `#how` and `#who` are the in-page anchors, `#landing-questions` no longer exists.
- docs/ui-rules.md: append the closing's bullet(s) to `### Round 4 · landing part 5 records ...` (before `## 6 · Type`).
