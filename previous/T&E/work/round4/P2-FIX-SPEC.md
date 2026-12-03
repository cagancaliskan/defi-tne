# Round 4 · Part 2 · FIX lane — the three sheets the first strict run of the 23 new exhibits flagged (12 Oct 2026)

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. Rules: house rules (no coloured edges, no underlines, selection = fill,
radical simplicity, no "officer"); the sheet composition of `docs/ui-rules.md` §11 (name-only title; `status` slot; the act
in the footer `[data-sheet-footer]`; subject first; sections 24 px apart; detail in `Fold`s; a `[data-sheet-next]` or
`[data-sheet-nothing]` sentence); the measure (`e2e/fixtures/measure.ts`, `e2e/budgets.ts` templates `record`/`flow`:
≤ 8 controls before the first fold, exactly 1 filled act, the fold's act inside the viewport at 390, no codes on screen).
MACHINE LIMIT 8 GB (NODE_OPTIONS=--max-old-space-size=3072, one heavy command at a time); no Playwright, no e2e reset
(end with PLAYWRIGHT_FOR_ORCHESTRATOR naming BUDGETS_ONLY rows); db tests only via `work/round4/dbtest.sh`; EN+TR together;
no git commits. The strict run's findings (slot 7, `work/round4/slot7/en.log`, grep `^✗ `):

1. **S27d `compliance.root#sheet:waitlist` (HC, 1440 + 390)** — `controls before the first fold 15 > 8 · filled 2 > 1 ·
   filled 2, not exactly 1 (and no [data-sheet-next] / [data-sheet-nothing] sentence)`. The waitlist applicant's sheet
   (`app/[locale]/(staff)/compliance/_sheets/` — the file that renders kind `waitlist`; find it) draws every field and two
   filled acts on the first screen. Make it a record sheet: the applicant as the subject (name, organisation, the domain
   challenge state as unboxed facts), ONE filled act in the footer (Approve) with the second act outline or in a `More…`
   fold (Refuse with its reason field inside the fold), the fields that are not the decision inside Folds, and a
   `[data-sheet-next]` sentence saying what happens after the act (or `[data-sheet-nothing]` when nothing waits).
2. **S27k `compliance.root#sheet:terms` (HC, 390)** — `fold action: 14 px past the viewport's bottom`. The terms-check
   sheet (`_sheets/terms.tsx`): the act inside its fold sits 14 px below the phone viewport. Dock the act in the sheet
   footer (`footerSlot`, as S22/S31 do) or shorten what precedes it on a phone (`max-md:` only).
3. **S38 `index.rules#sheet:propose` (IA, 1440 + 390)** — `fold sticky: 328 px past the first screen / 366 px past the
   viewport's bottom · codes on screen: r_out`. The Propose-a-change sheet (`app/[locale]/(index)/index/_sheets/propose.tsx`,
   with `components/index/method-params.tsx`): (a) the long parameter form must fold — the parameters beyond the one being
   changed go into Folds, the act into the footer, so nothing sticky sits past the first screen; (b) the code `r_out`
   (method-params.tsx:43, `dtok.r_out.*` labels) must be a word on screen (the message key `index.method.dtok.rOut` or the
   existing label family — EN "Output rate" / TR as the method doc names it; check `messages/*/index.json` for the family
   the other params use), the code kept in `data-code`/`title=` only.
Tests: the components' unit tests beside them (render: one filled act, the next sentence, no `r_out` text); tsc; eslint;
`pnpm lint:copy`; `tests/unit/messages` for the new key. Report PLAYWRIGHT_FOR_ORCHESTRATOR: `BUDGETS_ONLY=S27d,S27k,S38`
EN+TR plus compliance.spec / index.spec rows that open these sheets.

4. **workspace.spec.ts:309 (EN)** — `at 390 a row of "Your transfers" opens its sheet without scrolling the document`:
   `getByRole('dialog')` never appears within 20 s after the row press. It passed in slot 6 (before L-GATE's gate exhibits)
   and fails after them, so the gate seed now puts a different first row in front of that seat at 390 (a document row, or
   the new settled TR↔TR slice whose sheet opens elsewhere). Find which row the test presses on the gate seed
   (db/seed/gate-exhibits.ts, db/seed/transfers.ts GATE_EXHIBITS; the test's seat and selector at e2e/journeys/workspace.spec.ts
   ~309), then EITHER make the row open its sheet as the others do (a product bug) OR, if the row is a kind that rightly
   opens a page, make the test press a transfer row (`[data-blotter] tr` with `a[href*="sheet=transfer"]`). You may edit
   that one test for this item. Say which it was.
