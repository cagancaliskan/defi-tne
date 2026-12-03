# GATE FIX — 18 Oct 2026 (lane GATE FIX, opus)

Source: `work/gate/` (e2e 1285 passed / 19 failed; unit 4 failed; db 2 failed, not touched). Everything below is fixed in
code and proven by unit, perimeter, lint and parse runs. None of the e2e changes is proven in a browser: this lane ran no
Playwright. Rollback copies are in `work/prod/before/` (`rsync -R --ignore-existing`, taken before the first edit).

## 1 · Landing: the theme tests (landing.spec, EN and TR; now at lines 1883 and 1896)

- **Why it failed.** `STAGE_GROUND` accepted two spellings of the computed oklch ground, and this Chromium returned a third
  (`lab(2.75381 0 0)`).
- **Fix (test only, no third spelling).** `ground()` now also reads `reference`, the computed background of the closing
  section (`section[data-landing-section="closing"]`). That section is `data-theme="dark"` and painted from the same
  `var(--landing-stage-0)`, which app/globals.css defines once for both themes.
  - Light test: the hero stage EQUALS the reference, and the body does NOT.
  - Dark test: the stage equals the reference. Back in light, the poll expects `{ stage, reference }` to both equal the
    dark-run stage.
  - Kept as they were: no stamp, the reversed mark, the cookie test.
  - The regex is deleted, and the comments explain why colours are compared with each other and never with a spelling.
- **File:** e2e/journeys/landing.spec.ts.

## 2 · Landing: step four's jump (landing.spec:1107, EN and TR)

- **What the 0.706 really is.** It is not a share the jump landed on. The window never moved:
  - The test scrolls to the track's foot + 10 px.
  - At 1440 × 810 the track is 2430 px and the travel 1620 px, so that position is (2430 + 10) / 1620 = **1.50617** of the
    travel.
  - |1.50617 − 0.8| = **0.70617**, exactly the reported 0.7061728395061728.
- **Why it never moved.** The door already had the focus from the Tab tour just before. Calling `.focus()` on the focused
  element (Playwright's `focusNode` calls `node.focus()` twice) fires no focus event. So `onFocus` and `toStep(3)` never
  ran, and the browser did not scroll either.
- **It is not part 9.**
  - Part 9's own record (docs/ui-rules.md §5, part 9 "Spec follow-ups" item 3): "the marks stay at .1 / .3 / .5 / .8, and
    `stageTop === 0` is unaffected by the new top padding".
  - The marks and the jump both come from `stepMiddles(HOW_STARTS)` over the same 200svh travel. The stage's padding is
    inside the stage and plays no part.
  - The same test's pointer loop (all four links, ±0.01) passed at this gate.
  - The test was first run at this gate. Part 7's note (work/landing/part-7-audit/LANE-FIX.md): "Every new e2e expect,
    these two included, is unrun."
- **Test fix (setup only; the expectations stay 0.8 ± 0.01, stageTop 0 and the door's row raised).**
  - `door.blur()`, then scroll below the track.
  - Assert the stage is scrolled away (share > 1).
  - `door.focus()`, assert `:focus` is the door.
  - Poll the share.
- **Component change (hardening).** components/landing/use-section-progress.ts `toStep` runs the jump at once, as before,
  then once more in the next animation frame.
  - Why: HTML's `focus()` runs the focusing steps (the events) and only then scrolls the element into view. For an
    element on a sticky stage, Chromium can judge that scroll from where the stage stood before the jump, and carry a
    door focused from below off its step.
  - `jumpFor` answers null once the stage is pinned on the step, so the second run is a no-op unless the window was
    carried off.
  - This is the realistic Shift+Tab-from-below path. It is unit-tested only, not proven in a browser.
- **Unit test:** tests/unit/landing/how-scene.test.ts, the "toStep" case.
  - The stubbed window now moves where it is sent and queues frames.
  - New asserts: the next frame is a no-op when the stage is pinned, and a next frame after the window was carried past
    the track puts it back at 0.8.
  - Kept: the original inactive and already-pinned asserts.
- **Files:** e2e/journeys/landing.spec.ts, components/landing/use-section-progress.ts (code and header "THE JUMP"),
  tests/unit/landing/how-scene.test.ts.

## 3 · Budgets: S23 `settings.root#sheet:payment-method` (BO, 1440 and 390, EN and TR)

- **Why it failed.** The sheet adds a method only through the processor's page: `<VendorDoor>`, a plain anchor drawn as an
  outline Button, to `/go/payment-method` (ADR-0017 §3; CONNECT LIST row 20). The gate seat's tenant has no method on
  file, so the sheet draws no filled button, against the flow template's "exactly 1".
- **Fix.** Following S16 and S18: `set: { filled: { max: 0 } }`, with a comment that gives the decision.
  - It is a `set`, not an override, so OVERRIDE_MAX (9) is untouched.
  - `filled` is not a TOTALS key (controls, words, chips), so there is no ratchet.
  - The registry loader and the census tests pass (below).
- **File:** e2e/budgets.ts.
- **Should the sheet show a filled "Continue" instead?** No "Continue": the person is not partway through anything here,
  and the sheet only hands them on. But the door IS the sheet's one act. Drawing it filled (`variant="default"`, as the
  transfer sheet's payment-action door already is) would meet "exactly 1" without the `set`.
  - Catch: with a method on file, each row draws "Verify" and "Remove…" as FILLED buttons
    (components/market/payment-method-form.tsx: both default to `variant="default"`). Such a tenant would break
    "exactly 1" and `max 0` alike. The gate seat has none, so this is unmeasured.
  - A design call, not changed: see Founder decisions.
- **Not in the brief, still failing on the rerun.** The EN budgets run also failed `TOTALS · controls 386 > 355` and
  `TOTALS · words 5904 > 4986` (chips 90 ≤ 93). The S23 `set` does not touch these. A ceiling is "NEVER raised without a
  founder line" (e2e/budgets.ts TOTALS), so this goes to Founder decisions.
  - The 12 Oct report (e2e/.budgets/en.json) summed controls 341, words 4918, chips 87, and had no row for the four legal
    pages (P08p/t/c/k, census `page`, so counted).
  - Those pages, and the landing rebuild, are the likely growth. A `BUDGETS_REPORT=1` run would attribute it row by row.

## 4 · Unit and perimeter (vitest-unit.log, 4 failed)

### (a) tests/perimeter/inv-01-no-custody.test.ts

- **What matched.** `ops.processor_balance_tx` matched the custody scan by its name. The scan and its regexes are
  unchanged.
- **Fix.** A named allowlist, `NOT_CUSTODY`, with one row and its reason:
  - It comes from migration **0613** — the plan's 0612, renumbered (P3-CONTRACTS "0612 -> 0613 processor balance cache").
    The migration's own header says so; there is no 0612 for it.
  - The table is the processor's balance-transaction CACHE: a mirror of the processor's own statement, paged in by
    `processor_sync` for the money reconciliation (ADR-0017 §3 decision 5). The balance is the processor's, and T&E holds
    no funds.
- **Also asserted.** The test now also fails if an allowlisted row no longer exists in the schema, so the list only names
  what is there.

### (b) tests/perimeter/inv-19-desk.test.ts

- **The constraint was not renamed.** The catalog test in the same file, which checks `desk_fee_invoice_not_issued_while_blocked`
  by name, PASSED at the gate.
- **Why the probe returned null.** Since 0611 (lane L9; ADR-0017 §3 decision 12), the BEFORE UPDATE trigger
  `desk_fee_invoice_lifecycle` refuses any rewrite of an invoice's terms, and any change at all once it is issued. A
  trigger fires before the CHECKs, so the old probe was refused by the trigger (23514, no constraint name) and never
  reached the rule.
- **The rule is intact.** It is still the 0006 CHECK.
- **New probe.** It now tests where an issued invoice can still come from:
  - A pending, blocked invoice is inserted (allowed), then issued through the door `desk.fee_invoice_record(id, 'issued', '{}')`.
    The CHECK refuses, by name.
  - A blocked invoice is inserted already issued. The CHECK refuses, by name.
  - The old rewrite probe is kept as an assert: refused with 23514 `fee_invoice_issued_is_final|fee_invoice_terms_fixed`.
- **Rollback.** Everything runs inside the always-rolled-back probe.

### (c) tests/perimeter/staff-email-reads.test.ts

- **Fix.** `lib/invoicing/issue.ts` is added to FENCED_MAIL_SENDERS with its reason: the invoice-issued mail
  (`fee.invoice_issued`) goes to the billing email from Invoice details, else to the invoiced organisation's owner, whose
  address it reads. The citation is Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12, invoicing, CONNECT LIST
  rows 21 and 22.
- **Unchanged.** The fence (exact equality of callers) and the other rows.

### (d) tests/unit/facts/facts.test.ts

- **The diff.** 13 keys added, 0 removed:
  - `tm.repeat_after_days`
  - `tm.tm3.new_entity_days`, `tm.tm3.new_entity_listing_usd`, `tm.tm3.first_listing_multiple`
  - `tm.tm4.jurisdiction_window_days`, `tm.tm4.change_window_days`, `tm.tm4.large_settlement_usd`
  - `tm.tm5.buyer_share`, `tm.tm5.window_days`, `tm.tm5.min_trades`
  - `tm.tm8.near_misses`, `tm.tm8.window_days`
  - `tm.tm9.accounts`
- **Checked.** Every one has a `source` (08 §5 TM rows) and a provenance `tag`:
  - MED ×8.
  - EST ×5: `repeat_after_days`, `tm4.jurisdiction_window_days`, `tm4.large_settlement_usd`, `tm5.min_trades`,
    `tm8.window_days`. Each EST says where its number was taken from.
- **Origin.** Round 4 · Part 2, debt register #18 (content/facts.ts comment), read by lib/jobs/compliance.ts `tmRules`.
- **Snapshot.** Updated with `-u` on that one file. The diff is exactly those 13 lines.

## 5 · Journey triage

| Failure | Assertion | Cause | Done |
|---|---|---|---|
| [en] personal.spec:164 T1 | `speaksToAPerson`: "company" on `/settings?section=company&sheet=verify` | Part 3 stage A's Invoice details fold. Its hints say "Needed for a Turkish company's invoice." and "Only if your company receives e-invoices…", for a personal account too. The lane gave `waiting` a personal variant but not the hints. | **Fixed (small regression).** `invoice.taxOfficeHintPersonal`: "Needed only with a Turkish tax number." (TR "Yalnızca vergi kimlik numarasıyla gerekir.", matching the `vkn` rule in lib/actions/settings/tax-identity.ts). `invoice.aliasHintPersonal`: "Only if you receive e-invoices in Türkiye. We check it before sending." (TR "Yalnızca Türkiye'de e-fatura alıyorsanız. Göndermeden önce kontrol ederiz."). company.tsx picks them on `p.audience.personal`, as it already does for `waiting`. Files: messages/{en,tr}/settings.json, app/[locale]/(customer)/settings/_sections/company.tsx |
| [en+tr] settings.spec:69 | `[data-settings-body="company"]` filled buttons toHaveCount(0), got 1 | Stale test. The 1 is "Save invoice details", inside the CLOSED Invoice details `<details>`. It is in the markup but not drawn. The budget's own measure already excludes it (measure.ts `shown`: `details:not([open])`), and P20c (filled max 0, same Northwind owner) passed. | **Fixed.** `.filter({ visible: true })`, with the reason. File: e2e/journeys/settings.spec.ts |
| [en] staff-header.spec:171 g t | URL stayed `/compliance/records` | Hydration race. The awaited h1 is server-rendered, but `<Shortcuts>` attaches its listener in an effect. EN timed out (5.3 s); TR passed in 381 ms. The snapshot shows no dialog, menu or listbox open. | **Fixed.** The pair is retried in `expect(…).toPass()` until the URL moves (the auth and charts journeys' pattern). File: e2e/journeys/staff-header.spec.ts |
| [en+tr] try-book.spec:87 | no `main tr` with `TE-TR-\d+` on the Money view | Stale since 0611. Invoices are written `pending` and the Money view lists `issued` rows only (`orgFeeInvoices`: "a pending or failed row is not an invoice yet"). The test picked a TR party by `issued_at DESC`, and NULL (pending) sorts first. It picked Anadolu Enerji, whose Money view had only waivers and ledger rows. | **Fixed.** `AND i.status = 'issued'`. The skip reason now says that no issued TR invoice exists yet. File: e2e/journeys/try-book.spec.ts |
| [tr] account-security.spec:312 | `forgot.sent` "…sıfırlama bağlantısı gönderdik." not found | **Artefact.** The page showed the OLD TR text "…giden kutusunda bekliyor.". The build's `.next/BUILD_ID` is 15:11:34 and messages/*/auth.json changed at 15:40:51. EN passed as test #70, reading the old EN copy before the edit. | Left for the rerun on a fresh build, like the TR front-door ×3 and landing (d) "Erişim talep edin" failures (messages/tr/landing.json and nav.json changed 15:33:23). |

Observation, not changed: `speaksToAPerson`'s Turkish branch `/\bşirket/i` can never match. `\b` without the `u` flag
sees `ş` as a non-word character. `node -e` gives `false` for "bir şirketin faturası" and `true` for
`/(?<![\p{L}])şirket/iu`. Tightening it is out of this lane's scope: it could add failures on other TR personal pages.
It needs a small lane: tighten the regex and read every TR personal page.

## Commands and results (verbatim)

```
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/how-scene.test.ts
 Test Files  1 passed (1)
      Tests  26 passed (26)

NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/facts/facts.test.ts          (before -u)
  Snapshots  1 failed
 Test Files  1 failed (1)
      Tests  1 failed | 27 passed (28)
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/facts/facts.test.ts -u
  Snapshots  1 updated
 Test Files  1 passed (1)
      Tests  28 passed (28)

# DATABASE_* pointed at exchangeof_ai_e2e exactly as gate.sh does (values never printed); no e2e running, no slot lock
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/perimeter/inv-01-no-custody.test.ts tests/perimeter/inv-19-desk.test.ts tests/perimeter/staff-email-reads.test.ts
 Test Files  3 passed (3)
      Tests  19 passed (19)          (0 skipped: the describeDb blocks ran)

# final, after every edit (same env):
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/how-scene.test.ts tests/unit/facts/facts.test.ts \
  tests/perimeter/inv-01-no-custody.test.ts tests/perimeter/inv-19-desk.test.ts tests/perimeter/staff-email-reads.test.ts \
  tests/perimeter/page-census.test.ts tests/perimeter/debt-register.test.ts tests/perimeter/sheets-swept.test.ts \
  tests/perimeter/boxes-and-charts.test.ts tests/perimeter/landing-truth.test.ts tests/perimeter/house-style.test.ts \
  tests/perimeter/quiet-pass.test.ts tests/perimeter/tipping-off.test.ts tests/unit/messages tests/unit/settings \
  tests/unit/lib/audience.test.ts tests/unit/lib/i18n-missing-message.test.ts
 Test Files  37 passed (37)
      Tests  460 passed (460)

pnpm lint:fmt
  lint:fmt: clean — 1454 files

npx eslint components/landing/use-section-progress.ts tests/unit/landing/how-scene.test.ts tests/perimeter/inv-01-no-custody.test.ts \
  tests/perimeter/inv-19-desk.test.ts tests/perimeter/staff-email-reads.test.ts "app/[locale]/(customer)/settings/_sections/company.tsx"
  (no output) exit 0
npx eslint --no-ignore e2e/journeys/landing.spec.ts
  (no output) exit 0
npx eslint --no-ignore e2e/budgets.ts e2e/journeys/settings.spec.ts e2e/journeys/staff-header.spec.ts e2e/journeys/try-book.spec.ts
  (no output) exit 0

npx playwright test --list
Total: 1418 tests in 43 files          exit 0   (= 1285 + 19 + 112 skipped + 2 did not run)
```

## Files changed

e2e/journeys/landing.spec.ts · components/landing/use-section-progress.ts · tests/unit/landing/how-scene.test.ts ·
e2e/budgets.ts · tests/perimeter/inv-01-no-custody.test.ts · tests/perimeter/inv-19-desk.test.ts ·
tests/perimeter/staff-email-reads.test.ts · tests/unit/facts/__snapshots__/facts.test.ts.snap ·
e2e/journeys/settings.spec.ts · e2e/journeys/staff-header.spec.ts · e2e/journeys/try-book.spec.ts ·
messages/en/settings.json · messages/tr/settings.json · app/[locale]/(customer)/settings/_sections/company.tsx

## For the orchestrator's rerun (on a FRESH build: the TR artefacts need one)

- **Files:** landing.spec (1107, 1883, 1896; (d) 432), budgets.spec, personal.spec, settings.spec, staff-header.spec,
  try-book.spec, front-door.spec, account-security.spec.
- **budgets.spec (EN) will still fail on TOTALS** until the founder rules (below). S23 itself should pass.
- **try-book:87 may now SKIP** (stated reason) if the run issues no TR invoice. That is honest, not a pass.

## What I could not fix, and why

- **No browser proof.** Playwright is the orchestrator's (8 GB rule). The four e2e edits, the theme comparison and the
  next-frame jump are proven by parse, eslint and unit tests only.
- **TOTALS.** A ceiling is raised only with a founder line.
- **The Turkish regex gap in personal.spec.** Out of scope; recorded above.
- **The two new TR strings** have not had the native Turkish pass. They join the PLAN's "Turkish native pass" item.
- **The vitest-db failures.** Not touched: `invariants.test.ts` is reserved, and `index-intake-hold` is not this lane's.

## Founder decisions

1. **The budget totals.** EN 1440, primary seats: controls 386 against a ceiling of 355, words 5904 against 4986. Either
   raise the ceilings with your line, or cut. The four legal pages (counted since 12 Oct) and the landing are the likely
   growth. A `BUDGETS_REPORT=1` run would give the numbers row by row first.
2. **The "Payment method" sheet.** Should "Add a payment method" (the door to the processor's page) be the sheet's one
   filled button, as the transfer sheet's payment-action door is? Today it is outline, and the budget now records "no
   filled button".
   - Related: a method on file shows a filled "Verify" and a filled "Remove…" on every row, so a company with methods has
     several filled buttons.
   - Proposed default: the door filled only while no verified method exists, and the row buttons outline. Not changed.
3. **The regulator and `core.two_step_recovery`** (tests/db/invariants.test.ts): already reserved by you; not touched.
4. **The Turkish wording** of the two personal hints: "Yalnızca vergi kimlik numarasıyla gerekir." and "Yalnızca
   Türkiye'de e-fatura alıyorsanız. Göndermeden önce kontrol ederiz." These go to the Turkish native pass.

## Machine state

I started no server, watcher or background process, and stopped nothing. Listening at the end: ControlCenter :7000,
rapportd, the Figma agent :44950 and the Docker Postgres :5432 — all already there. No git, no `.env` value printed.

## Rerun and close (the orchestrator, 18 Oct 2026, 17:31–18:05)

- Typecheck exit 0 after removing the dev server's stale `.next/dev/types` (it still named the landing page's old path).
- Rerun of the eight failed spec files on a FRESH production build, EN + TR (work/prod/rerun-e2e.log): **191 passed, 3 failed, 2 skipped (28.1 m)**. The landing's step-four jump, both theme tests and the Turkish CTA artefacts pass; personal, staff-header, try-book (one honest skip: no issued TR invoice in the gate seed), front-door and account-security pass; S23 passes. Left red: `budgets.spec` EN on **TOTALS only** (controls 386 > 355, words 5906 > 4986; chips 90 ≤ 93; no strict row), the founder's ceiling; `settings.spec` on a second stale count after Cancel — the Invoice details fold's form in the markup — made visible-only (line 102), then **settings.spec 26 passed in both locales (2.7 m)**.
- Database tests: `tests/db/index-intake-hold.test.ts` passes after the adjacency fix; `tests/db/invariants.test.ts` still fails on `core.two_step_recovery` without a `reg_r` policy — the founder's decision (the classifier refused the exemption edit, rightly).
- Production checks on the fresh build (`work/prod/prod-checks.sh`, `next start -p 3100` with the e2e server's dev-tier env, then stopped): robots.txt (Disallow all + the always-noindex prefixes, the switch off), sitemap.xml (the public routes × locales with hreflang en/tr/x-default), favicon.ico 277 B · icon.svg · apple-icon.png · og/landing.png all 200 with the brand files, the head of `/en` carries description, canonical, the three alternates, og:image and the icon links, `/tr` its own canonical, `/en/forgot` noindex, `/en/method` one footer for strangers, CSP/HSTS/X-Frame present, `/api/health` ok (157 migrations, every adapter mock). With the plain `.env` (no tier) the same build refuses to boot — "BETTER_AUTH_URL must be an https URL in production" — which is the boot guard working.
- The local demo database brought forward: `pnpm db:migrate` applied 46 migrations (1300–1303 last); the perimeter's new anti-stale allowlist row no longer trips on it.

## After the founder's answers (18 Oct 2026)

- Budgets: TOTALS raised to controls 406, words 6202 (the founder: "Raise to measured + 5%"); `budgets.spec` EN strict on a fresh build: 4 passed (work/prod/budgets-rerun.log).
- Regulator: `REGULATOR_BLIND` names `core.two_step_recovery` (the founder: "No, exempt that table") and `ops.secret_envelope` (1302 / ADR-0017 §3 decision 9 — the second table the first failure had hidden); both asserted to stay without `reg_r`. invariants + index-intake-hold + grants-rls-coverage + secret-envelope: 100 passed.
- Git: nine commits by layer on `simplification`, `main` fast-forwarded to them (the founder: "Yes, commit and move to main"). No remote; pushing is the founder's.
