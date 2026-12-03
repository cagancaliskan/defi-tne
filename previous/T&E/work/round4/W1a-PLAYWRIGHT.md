# PLAYWRIGHT_FOR_ORCHESTRATOR — W1a (surfaces → specs)

## L-AUTH
PLAYWRIGHT_FOR_ORCHESTRATOR: at the gate, run the auth/settings/account journeys, which see the new passkey controls on /login, /account/security and Settings › Security and the 'Lost your phone?' link on /mfa for customer challenges. Write and run the virtual-authenticator passkey journey (spec in unfinished). Re-measure budgets for /login, /mfa, /account/security and /settings?section=security.

## L-AUTH
#3 GATE JOURNEY: the e2e journey with a Chromium virtual authenticator is not written. Playwright and e2e/** belong to the orchestrator and L-GATE. The journey: open a CDP session and call WebAuthn.enable, then WebAuthn.addVirtualAuthenticator {protocol:'ctap2', transport:'internal', hasResidentKey:true, hasUserVerification:true, isUserVerified:true}. Sign in as a seat with two-step on, use /account/confirm, then on /account/security#passkeys fill 'Name this passkey' and press 'Add a passkey' (data-testid=passkey-add). Expect 'Passkey added.' Sign out, then on /login press data-testid=passkey-sign-in and expect the seat's landing with no /mfa step. rpID must be 'localhost': playwright.config already uses http://localhost:3100 and BETTER_AUTH_URL=HOST. An IP-address host would break WebAuthn.

## L-AUTH
The whole lane is built and green on targeted tests, tsc, eslint, lint:schema and lint:copy. The only open piece is the e2e virtual-authenticator journey; Playwright is the orchestrator's.

Design choices that go further than the plan:
- Every `/passkey/*` endpoint is closed over HTTP, including the ceremony endpoints. The browser runs only navigator.credentials, in components/auth/passkey-ceremony.ts, a hand-written WebAuthn JSON conversion. No @simplewebauthn/browser (not hoisted under pnpm) and no client plugin. Options and verification go through the four Server Actions, so passkey sign-in gets the address meter, a generic failure, the audit rows, the suspension hook, recordSignIn and the landing, like the password path.
- User verification is enforced, though the plugin hard-codes requireUserVerification:false. Registration selection is userVerification:'required' plus residentKey:'required'. The request options are rewritten to 'required'. The afterVerification hooks call assertUserVerified, so no row or session exists without UV. tests/db/passkey.test.ts proves this with a software authenticator.
- registration.requireSession:false is set so the plugin's freshSessionMiddleware (session younger than a day) cannot overrule our ten-minute step-up window. resolveUser always throws, and the endpoints are closed over HTTP anyway.
- A completed recovery also removes every passkey, since the lost phone may hold one.
- Disabling TOTP does not remove passkeys; flagging it in case the founder wants that coupling.
- The 'Lost your phone?' link is offered only when every seat is a customer or provider seat (the same predicate as trustOffered), so staff never reach a dead end.

Test runs: DB tests went through dbtest.sh. The DB-backed tests under vitest.config.ts (tests/actions/auth/*, tests/perimeter/outbox-no-secrets, tests/actions/admin/users) ran under a scratch wrapper (scratchpad/locked-unit.sh). It takes the same work/round4/db-test.lock with dbtest.sh's protocol and calls neither vitest.db.config nor pnpm test:db. No server was started. Nothing new is listening (ControlCenter, rapportd, figma_agent and the pre-existing docker Postgres on 5432 only). No lock dir is left behind. No git commits. .env not touched.

## L-MONO-DEAD
PLAYWRIGHT_FOR_ORCHESTRATOR (none run by this lane). Specs to run: e2e/journeys/workspace.spec.ts (the Ask sheet around line 222, `[data-rfq-form]`), e2e/journeys/rfq.spec.ts (around line 61, the same form), and e2e/journeys/market-happy.spec.ts (the buy sheet, the request/quote sheet, and the refusal at lines 250 and 258 via `[data-ticket-outcome] [role="alert"]`, which both sheet layouts still render). Look for: (1) the Ask-for-prices sheet and the request-sheet quote form still show their one button in the sheet footer, named by form=, and `ask-submit`, `submit-quote`, `quote-price` and `quote-units` still resolve; (2) the Buy sheet is unchanged (`buy-submit`, `buy-units`, `buy-last4`, footer total and ceiling), since it is the same code moved to a new file; (3) the quote price and units inputs and the listing wizard's date input are now sans (no monospace), and the skeleton dashes, QualityChip text and the index action textarea are sans too, so check nothing reads cramped; (4) the market pages still lay out at the document measure now that MarketFrame has no width prop (it never used one, so no change is expected); (5) the S05 Activity sheet range tabs read Quarter, Half year, Year with no digits (row 77 check).

Not done on purpose: I ran no e2e, a11y, golden, whole-suite or db tests, started no server, and made no commits. I did not run `pnpm lint:copy`; the only message-adjacent change is test text, and no message file was touched.

Not mine to rule on: tests/perimeter/ownership.test.ts reports a changed or deleted file nobody owns. The deleted components are covered by their area globs, so I expect no new unowned file. buy-sheet-form.tsx was already in ownership.json under D-market-buyer.

## L-AUTHORITY
I closed both rows: Q2 (authority_review_pending in sellAction and buyAction, with 0113 as the database backstop on listing → listed and on slice insert) and Q1 (personal texts are 'provisional', in force only on the mock bundle, refused in production).

One test now fails until another lane adds a row. tests/db/tenant-read-perimeter.test.ts checks the definer list exhaustively, and 0113 adds `core.authority_review_pending`. The exact rows to add are in `unfinished`.

The bigger leftover is on the pages. Because the status is now 'provisional', a personal account on mocks (dev and e2e) can sign and trade. But the pages that show the texts (buy.tsx, buyer-steps.tsx, read.tsx, sell.tsx) still show the company text. Until each owner switches to `bindingTextKey`, a personal account would sign a company text recorded as 'v1-personal'. The exact sites are in `unfinished`.

Design choices: I kept one new definer and made the two trigger functions plain invoker functions, so only one catalogue row is needed. The definer adds three conditions on top of 0106's `core.authority_confirmed`: the person holds live authority, the account is a company, and the tier is T1+. That keeps T0 answering `tier_required` and leaves personal accounts and people without trading verbs alone. The backstop names are `listing_authority_review` and `slice_authority_review`, so they fire before `listing_transition` and `slice_capacity`. Checking `created_by` means the desk's attest and the listing_advance job are held too. On the seller side, if the database refuses at listed after the up-front check passed, the listing is held, not rejected (advance.ts). sellAction then returns the refusal sentence ("…within two business days") rather than 'offer_waiting'.

The migration depends on 0001, 0007, 0048, 0106 and 0107; its FRESH vs LIVE note is in the file header. No Drizzle mirror changes.

In the vitest process no MOCK_* switches are set, so action and unit tests still see personal texts as not in force. The 205 existing tests in that area pass unchanged.

PLAYWRIGHT_FOR_ORCHESTRATOR:
- e2e/journeys/personal.spec.ts:138 will fail, because on mocks the personal account no longer sees the pending sentence.
- Any journey where an owner grants authority or appoints a Seller, Buyer or Trader after T1 and that person then sells or buys in the same run will now get authority_review_pending until the review is cleared. The seeded demo is not affected, because seeds run as the migrator and open no reviews.

Background processes: dbtest.sh ran once in the background and exited 0, and its lock was released by its own trap. I started no server and nothing of mine is still running.

## L-UI-CORE
I started no processes (no server, no Playwright, no database) and made no git commits. I ran git reset on one accidental `git rm --cached`, and the working tree is unstaged. app/[locale]/dev/components/kanban-demo.tsx shows as deleted and components/ui/stacked-activity.tsx as new; neither is from my lane. The new files are in owned areas (i18n/** and tests/unit/lib, which pass STRICT_OWNERSHIP). My first location for the i18n test, tests/unit/i18n/, was unowned and failed the ownership test, so I moved it to tests/unit/lib/. If any lane adds a message to a customer file, keep the market-seller funnel keys out of reach of 'orphan' tests until the integrator prunes them. PLAYWRIGHT_FOR_ORCHESTRATOR: none from this lane. The only db test file touched is tests/db/clock-coherence.test.ts, which the gate's db run should include."

## L-ADMIN-SEC
PLAYWRIGHT_FOR_ORCHESTRATOR: nothing in this lane needs a journey of its own. At the gate, /admin/audit as ops_admin should list no 'Exchange of AI Index Administration' chain; erasing an owner who holds sign or buy from /admin/users should succeed and the other owner should get the authority.revoked mail.

## L-COPY
PLAYWRIGHT_FOR_ORCHESTRATOR: nothing to run for this lane at the lane stage. At the gate, the specs that read the changed English are e2e/journeys/provider.spec.ts (briefing.notEnough, still matches) and any page budget that measures the market/listings table headers or the Sell terms row ('Allowed price range' is longer than 'Corridor').

## L-COPY
Nothing in the lane's scope is open. Not done, by design: no Playwright/e2e/a11y/golden run (the gate is the orchestrator's). Not read: the rendered pages, so the longer column headers ("Allowed price range" where the header said "Corridor") have not been looked at in a browser or checked against e2e/budgets.ts widths. If a header wraps or a budget row trips at the gate, shorten the key in messages/en/market-buyer.json (browse.corridor), market-seller.json (listings.col.corridor, sell.terms.corridor) in the same change.

## L-COMPLY
PLAYWRIGHT_FOR_ORCHESTRATOR: no e2e run here. Journeys that may move: compliance › Members (a search box above the table: label 'Search by name or organisation', Enter submits, sr-only 'Search' button), and Records › Halts (a halt in force past 4 h shows the 'Past the member notice window' chip beside Yes). Budgets: Members gains one form region.

## L-AUTH (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR: unchanged from the previous pass — run the auth/settings/account journeys (new passkey controls on /login, /account/security and Settings › Security; 'Lost your phone?' on /mfa for customer challenges), write and run the virtual-authenticator passkey journey per the spec in unfinished, re-measure budgets for /login, /mfa, /account/security and /settings?section=security.

## L-AUTH (escalated)
#3 GATE JOURNEY (orchestrator / L-GATE, not this lane — e2e/** is L-GATE's and Playwright is never run by a lane). Spec to re-issue verbatim: new e2e/journeys/passkey.spec.ts. Open a CDP session (context.newCDPSession(page)), send WebAuthn.enable, then WebAuthn.addVirtualAuthenticator {options:{protocol:'ctap2', transport:'internal', hasResidentKey:true, hasUserVerification:true, isUserVerified:true}}. Sign in as a customer seat with two-step on, pass /account/confirm (step-up), open /en/account/security#passkeys, fill 'Name this passkey' inside the form data-testid=passkey-add and submit; expect 'Passkey added.' and a row in the Passkeys card. Sign out; on /en/login press data-testid=passkey-sign-in (drawn only when window.PublicKeyCredential exists — Chromium: yes) and expect the seat's landing with no /mfa step; then ops.audit_event holds auth.sign_in with meta.method='passkey'. rpID must be 'localhost': playwright.config.ts already uses HOST=http://localhost:3100 and BETTER_AUTH_URL=HOST; an IP host breaks WebAuthn. Also re-measure budgets for /login, /mfa, /account/security and /settings?section=security.

## L-AUTH (escalated)
The previous lane's work was verified and kept as is; nothing in it was wrong. Of its seven unfinished items, three were closed here (sign-in-record union + cast, guard.ts comment, .env.example), one was checked and found not stale (members.ts:278), and three belong elsewhere and are restated precisely for re-issue (the Playwright virtual-authenticator journey and the budget rows are L-GATE/orchestrator since e2e/** is not this lane's; the account.pointer orphan keys are L-COPY's customer file). The schema-drift and journey-isolation reds are other lanes' and unchanged. Extra: an action-level #31 cookie test was added after the test log showed the marker write was only a swallowed warning under the old next/headers mock. Process: DB-backed action tests ran under the same db-test.lock protocol as dbtest.sh (scratch wrapper, one invocation, serial), tests/db through dbtest.sh once; no pnpm test:db, no e2e, no server started, no Postgres reset, no git commit, .env untouched; no lock directory remains; the listening set is ControlCenter, rapportd, figma_agent and the pre-existing docker Postgres on 5432 only.

## L-MONO-DEAD (escalated)
I edited no files this pass. I checked and kept the earlier sonnet run's work. Its fourth item (the row-37 marker convention) is resolved: swallowed-reads.test.ts has landed and both of this lane's sites pass. Its other three items (stale comments, the ownership.json line, orphan message keys) are all in files this lane does not own, so I left them and re-issued them under unfinished. I started no server or background process, ran no db, e2e, a11y, golden or whole-suite test, made no commits and did not touch .env. PLAYWRIGHT_FOR_ORCHESTRATOR is the same as the earlier run's: e2e/journeys/workspace.spec.ts (Ask sheet, [data-rfq-form]), e2e/journeys/rfq.spec.ts, and e2e/journeys/market-happy.spec.ts (buy sheet buy-submit/buy-units/buy-last4; quote sheet submit-quote/quote-price/quote-units; refusal via [data-ticket-outcome] [role=alert]). Check that the sans quote inputs, skeletons, QualityChip and index action textarea do not read cramped, and that the S05 Activity range tabs read Quarter / Half year / Year.

## L-AUTHORITY (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR: run e2e/journeys/personal.spec.ts (test 3 changed, unrun). On mocks the personal account can now reach the Buy sheet, the buyer steps, Settings › Agreements › Read and the Sell screen and must see the PERSONAL sentences there (market-buyer.nda.bodyPersonal, onboarding.acknowledgements.kinds.*.bodyPersonal, market-seller.sell.act.confirmPersonal) with signing-as 'for yourself'; the acknowledgement rows record v1-personal, the NDA row still records 'nda-v1' (see unfinished). Re-measure budgets for /market?sheet=buy, /settings?section=agreements&sheet=read and /market/transfers/new if the personal texts are longer than the company ones.

## L-AUTHORITY (escalated)
e2e/journeys/personal.spec.ts test 3 was edited but NOT run (no Playwright for a lane): the assertion at the Market is now `[data-personal-pending]` toHaveCount(0) plus `main` not containing market-common.personalPending, and speaksToAPerson as before. At the gate, if the T0 personal Market renders predictable text, the orchestrator may tighten it to `[data-sell-refusal="tier_required"]` containing market-common.header.sellTierPersonal (lib/queries/market/workspace.ts marketPlan → variant('header.sellTier', { personal, canFix })).

## L-UI-CORE (escalated)
I kept all of the sonnet lane's work, since none of it was wrong. This pass did four things. (1) It ran the edited db test tests/db/clock-coherence.test.ts once through dbtest.sh, and it is green. (2) It closed the two #43(a) shapes that were still undetected, in tests/perimeter/no-underlines.test.ts, the only file changed. (3) It re-checked swallowed-reads: L-COMPLY has landed, so the test is now red only on the three L-DESK sites, which belong to a lane outside this wave. (4) It left #72 and the stale references in files this lane does not own as they were. I made no edits outside the lane's files.

Processes: the only thing I started was the one dbtest.sh run in the background. It ended on its own (exit 0) and its lock was released. I started no server, Playwright run or watcher, and stopped nothing, so nothing of mine is left listening. I made no git commits and did not touch .env.

PLAYWRIGHT_FOR_ORCHESTRATOR: none from this lane.

## L-ADMIN-SEC (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR: nothing new. At the gate, /admin/audit as ops_admin should list no 'Exchange of AI Index Administration' chain; erasing an owner who holds sign or buy from /admin/users should succeed and the other owner should get the authority.revoked mail.

## L-COPY (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR: nothing to run at the lane stage. At the gate, check the market and listings table headers and the Sell terms row ('Allowed price range' is longer than 'Corridor') against e2e/budgets.ts. e2e/journeys/provider.spec.ts still matches briefing.notEnough.

## L-COMPLY (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR: no e2e run here. At the gate, any journey or audit assertion that watches the Compliance › Members search must expect ONE required row with action 'compliance.members.search' (keyed hash, length, shape, results; or outcome 'refused', reason 'search_budget'), not 'admin.orgs.search'. Journeys that may move are unchanged from the opus report: compliance › Members (search box above the table, label 'Search by name or organisation', Enter submits, sr-only Search button; Members gains one form region in budgets) and Records › Halts (the 'Past the member notice window' chip beside Yes on a halt in force past 4 h).

## L-REPORT (escalated)
I changed no files in this pass. All three items the sonnet run left belong to files outside L-REPORT's list, so they are re-issued above with exact paths:
- package.json, pnpm-workspace.yaml and pnpm-lock.yaml belong to C0a.
- next.config.ts belongs to L-REGISTER.
- The Plex woff2 files are not on L-REPORT's delete list, which named only the Newsreader files. They should go together with the @ibm packages.

I checked the earlier run's work. lib/documents/render.ts and lib/report/pdf.ts read correctly. The Plex-to-Geist change, forPdf, the serial queue and the per-document font registration are all in place. The work by other lanes (hairline headline, withheld mark, the printAt palette lookup) is intact. Nothing in app, lib, components or tests reads 'Plex' as a font family or anything under node_modules for fonts.

Two small observations, neither changed:
- renderDocumentPdf (evidence pack, provider briefing) does not pass its strings through forPdf. Only the report's strings are checked for glyph coverage. If a generic document ever carries Greek or ₺, it will print the wrong characters silently. Today none does.
- render.ts also reads app/globals.css at run time, which is why the tracing note lists it.

I started no server, ran no e2e, a11y, db or Playwright, did not touch Postgres or .env, and ran no git or pnpm install commands. Listeners at the end were only ControlCenter :7000, rapportd, figma_agent 127.0.0.1:44950 and Docker 127.0.0.1:5432, all pre-existing. PLAYWRIGHT_FOR_ORCHESTRATOR: nothing for this lane. At the gate, a download of /api/r/[id]/pdf should open in a PDF viewer with Geist embedded and the Turkish letters selectable.

## checker
COMBINED PLAYWRIGHT_FOR_ORCHESTRATOR: (1) NEW e2e/journeys/passkey.spec.ts, from L-AUTH's spec. Use a CDP WebAuthn virtual authenticator (ctap2, internal, resident key, UV) and a customer seat with two-step on. Go /account/confirm, then /en/account/security#passkeys, fill 'Name this passkey', submit data-testid=passkey-add, expect 'Passkey added.'. Sign out, press data-testid=passkey-sign-in on /en/login, expect the landing with no /mfa step and an auth.sign_in row with meta.method='passkey'. rpID must be localhost. (2) auth.spec.ts, front-door.spec.ts, solo.spec.ts, account-security.spec.ts, settings.spec.ts: /login gains the 'or' line and the outline 'Sign in with a passkey' button. /mfa gains 'Lost your phone?' for customer/provider challenges, plus the ?recovery=1 and ?cancel= states. /account/security gains the Passkeys card. Settings › Security gains a 'Passkeys' row with 'Manage passkeys'. Re-measure budgets for /login, /mfa, /account/security and /settings?section=security. (3) workspace.spec.ts (Ask sheet [data-rfq-form], ask-submit), rfq.spec.ts, market-happy.spec.ts (buy-submit, buy-units, buy-last4; submit-quote, quote-price, quote-units; refusal at [data-ticket-outcome] [role=alert]). Check that quote inputs, skeletons, QualityChip and the index action textarea are sans and not cramped, and that the Activity range tabs read Quarter / Half year / Year. (4) personal.spec.ts, edited and unrun: the personal account on mocks no longer sees [data-personal-pending] and can trade. (5) authority.spec.ts, market-seller.spec.ts, full-lifecycle.spec.ts, market-happy.spec.ts: watch for authority_review_pending wherever an owner grants or appoints after T1 and that person then sells or buys, and check that the seeded sellers and buyers are not under review once 0113 is migrated. (6) admin.spec.ts: /admin/audit as ops_admin lists no 'Exchange of AI Index Administration' chain, and erasing an owner who holds sign/buy succeeds with an authority.revoked mail to the other owner. (7) compliance.spec.ts: Members has a search box ('Search by name or organisation', Enter submits) and a@b input gives ?retry=1. halt.spec.ts: a halt in force past 4 hours shows the 'Past the member notice window' chip. Budgets: Members gains a form region. (8) provider.spec.ts: briefing.notEnough still matches. budgets.spec.ts: market/listings headers now read 'Allowed price range'. (9) report.spec.ts: /api/r/[id]/pdf opens with Geist embedded and selectable Turkish letters. (10) Before any of these, migrate the e2e database (0052, 0109, 0111–0113).


# PLAYWRIGHT_FOR_ORCHESTRATOR — W1b

## L-TRANSFERS
PLAYWRIGHT_FOR_ORCHESTRATOR: no journey changed. The desk transfer sheet's More fold gains a 'Re-freeze the settled price…' control only for a desk lead, and only while an rfq/desk slice's settled-price copy cannot be read back. No seeded exhibit has such a copy, so budgets are unaffected. The demo seed's azure intra_group carve-out is signed but not applied, so no seeded letter becomes a notice.

## L-DESK
PLAYWRIGHT_FOR_ORCHESTRATOR: Desk › Reports › Weekly review has a new footnote [data-last-week-none] when no snapshot exists. With a snapshot, the transfers and consent groups have a third column, 'Last week', and the fill rate row shows [data-last-week]. The desk journeys at e2e/journeys/desk.spec.ts:110-112 and reports.spec.ts count [data-weekly-group] = 3 and do not count columns, so they should be unaffected. The page budget (L-GATE) now sees at most 3 columns in each group once a snapshot exists.

## L-DESK
["Design choice, no founder decision needed: 'Last week' for the snapshot groups follows the filing group's existing rule. The column is drawn only when something was saved for that week, never a column of em dashes. The footnote says so once, instead of repeating 'not saved' in every cell.","Timing caveat: if the job first runs late in a week (for example `pnpm clock advance` on a Wednesday), the first reading of that week is that day's state. recorded_at carries the truth and is shown as the figure's observation time. The job does not refuse a non-Monday run, so the demo clock still produces rows.","The job reads inside one transaction per group (market five, provider five, fill rate), because a failed statement poisons the transaction it ran in. I did not touch fridaySheet's single transaction. A missing relation there still degrades through readOrNull as before, and a plain `rows` failure still throws.","Nothing was started or left running: no dev server, no Playwright, no container changes. The only database use was the dbtest.sh wrapper, which released its lock."]

## L-PROVIDER
PLAYWRIGHT_FOR_ORCHESTRATOR: (a) e2e/journeys/budgets.spec.ts row P40 provider.briefing: on the uncleared seed no rail entry is lit and the header's back link goes to Requests (parentOf → the provider root). Check that the 'lit entry reads the h1' and bottom-bar rules treat the page as not owned by a menu entry. (b) e2e/journeys/full-lifecycle.spec.ts:398 and index.spec.ts:441 fill input[name=buyerProviderTenantRef]. It now starts filled with the buyer's live Azure account (e.g. 'mca-anadolu-enerji' from db/seed/register.ts); Playwright fill() replaces it, so the recorded value is unchanged. (c) e2e/journeys/provider.spec.ts opens /provider/briefing by URL and is unaffected. (d) Any viewport/budget snapshot that lists the provider rail will show 2 entries.

## L-INGEST
PLAYWRIGHT_FOR_ORCHESTRATOR: e2e/journeys/register.spec.ts 'csv: chosen adapter → validation report → load → reload' selects 'azure_cost_management_export' by value, so it is unaffected. It should stay green; check that. In the Settings › upload sheet (app/[locale]/(customer)/settings/_sheets/upload.tsx, EN and TR), the #csv-adapter select and the adapters/headers fold now list 8 entries. Look for: (1) the two new options read as words, not 'litellm_spend_logs' / 'openrouter_activity', which needs the register.json adapterName hand-off first; (2) the upload sheet's page budget row in e2e/.budgets/{en,tr}.json still holds with 2 more fold rows.

## L-INDEX
Two e2e journeys still drive the old two-step act and will fail at the gate. They are not this lane's files, so the orchestrator or L-GATE needs to rewrite them; the details are under PLAYWRIGHT_FOR_ORCHESTRATOR in notes. Files: e2e/journeys/index.spec.ts around lines 182-203, and e2e/journeys/full-lifecycle.spec.ts around lines 550-560.

## L-INDEX
PLAYWRIGHT_FOR_ORCHESTRATOR (journey edits the gate needs; these files are not this lane's):
(1) e2e/journeys/index.spec.ts ~182-203. Replace the compute step with:
  - expect `[data-page-header] [data-page-actions] [data-index-form="publish"]` to be visible;
  - read `[data-sheet-next]`'s data-preview-flagged attribute to choose the label;
  - click the trigger button named I('series.publishToday') ("Publish today's value…");
  - check that the open question contains the value and the day (series.publishQuestion);
  - click the inner submit named I('series.publishUnflagged') or I('series.publishFlagged');
  - expect `[data-index-form="publish"] [data-index-ok="published_unflagged"]`. The old step-up before publishing is harmless; publishTodayAction does not require step-up, the same as publishPointAction.
(2) e2e/journeys/full-lifecycle.spec.ts ~550-560. Same flow:
  - no [data-index-form="compute"] and no 'draft_unflagged' code any more;
  - assert `getByText(series.draftUnflagged)` (now 'All four thresholds hold: today's value publishes unflagged.') BEFORE pressing;
  - then trigger series.publishToday, then submit series.publishUnflagged;
  - the DB poll on index.series_point published unflagged stays as it is.
(3) Look for at the gate:
  - /index/series/<id> as IA: one outline header trigger, no filled button, the [data-sheet-next] sentence (record budget orReason), the act inside the first screen at 1440 and 390;
  - after publishing: the 'This day is already published' sentence and no act;
  - two tabs where the second presses after a new print → the preview_changed sentence and no second point.
Started no servers or containers and ran no DB tests (this lane lists none), so nothing to stop. No git commits. The repo shows as non-git in this environment.

## L-SEED-TEST
["Machine state at the end: `docker ps` shows only exchangeof-ai-db, healthy, as before. Nothing listens on :5434. The dbtest.sh lock is released. No dev server, no Playwright and no commits. .env is untouched. package.json is untouched; I added vitest.locale.config.ts rather than a script.","What numeric-locale.test.ts proves, in a session with `SET lc_numeric = 'tr_TR.UTF-8'`: (a) to_char(1234567.891, 'FM9G999G999D99') gives '1.234.567,89', so the locale is live and not a C-locale pass; (b) NUMERIC to text is dot-decimal at the schema widths (20,6), (20,10) and (5,4), including sum and avg; (c) '1234,5' and '1.234,5' are rejected with 22P02; (d) a bound-parameter insert reads back byte-identical as text and via postgres.js; (e) round(), jsonb and float8 text are locale-free.","The test uses a TEMP table with the schema's real column widths and does not run the repo migrations on the tr database. That is deliberate: it keeps the profile light and independent of the template.","The Dockerfile pins the `postgres:17` tag, as the compose file does for alpine. Digest pinning, like the CI action SHAs, is not done here and could be added by the integrator.","The CI job `db-tr-locale` depends on `unit` and needs no Postgres service container. It builds the image and runs it with `docker run` because a service container cannot be built from a Dockerfile."]

## L-REGISTER
I started no servers or background processes and stopped nothing. No database tests were run or needed: every test here mocks SQL, and dbtest.sh was not used.

CsvForm (components/register/csv-form.tsx) is now two forms in sequence. The VALIDATE form is a plain multipart <form method=post action=/<locale>/register/usage-csv>. With JavaScript it posts through fetch (Accept: JSON) and renders the returned RegisterState in place. Without JavaScript it gets the 303 back, the form reads the csv* query parameters with useSearchParams, and it opens on the load step for the stored fingerprint. The LOAD form is the existing RegisterForm(csvAction) with no file input and no multipart. Both forms contain #csv-adapter and one submit, so the selector the e2e uses (submitOf('#csv-adapter')) still finds the right button at each step. The data-csv-step, data-rows-new and cost-delta test hooks are unchanged.

PLAYWRIGHT_FOR_ORCHESTRATOR:
(1) e2e/journeys/register.spec.ts 'csv: chosen adapter → validation report → load → reload is 0 new rows, 0 cost delta'. The validate step now goes through fetch to the handler.
(2) e2e/journeys/commitment-form.spec.ts, the Order Form upload with and without JavaScript. The proxy no longer runs on /<locale>/register/commitments/order-form. A manual check worth doing: an Order Form PDF over 2 MB still stores. It would fail if the proxy matcher change were missing.
(3) Reports as a Departments seat (anadolu-enerji has 2 departments). Check the chip row on /register/reports and the 'Department' select in ?sheet=generate&kind=monthly, and re-measure the budgets for both. The extra chip row and select may exceed the e2e/budgets.ts rows for those pages.
(4) e2e/journeys/report.spec.ts, as a regression check that whole-company reports are unchanged.
(5) The no-JavaScript CSV path (validate, 303, Load) has no journey yet. It would need a javaScriptEnabled:false case in register.spec.ts, which is not my file.

I did not edit e2e/routes.ts: the 'register.usageCsv' skip ('upload handler (POST only)') is correct as it stands. The comments in lib/actions/register/order-form-handler.ts and app/[locale]/(customer)/settings/_sheets/upload.tsx still mention the old 26 MB / CsvForm-unchanged state. Those files are not mine, and the stale comments are cosmetic.

## L-PRICES
The weekly prices email is built and every targeted test is green: action 12/12, job 7/7, retention unit 3/3, perimeter 39/39, DB 15/15 through dbtest.sh. tsc, eslint, lint:schema, lint:copy and lint:fmt are clean.

Decisions I took (reversible, pending the founder's line):
- **Always 'Check your inbox':** the network limit answers the same as every other path. The plan says the form always answers that, so unlike /contact it never refuses with `lead_limited`.
- **Invalid links are a sentence, not a refusal:** an unknown, used or expired link returns `ok` with code `prices_link_invalid`, and the page shows the C0b `invalid` sentence. The confirm page adds a 'Sign up again' link to `routes.home`, where the landing form is.
- **Kind word:** each mail line uses the word the Prices table's chip shows, 'Index' or 'Assessment (few trades)' (TR: Endeks / Değerlendirme (az işlem)). C0b's mail fixture sample said 'transacted'.
- **One date format:** dates in the lines and `weekOf` go through fmt-v0 `dateOnly` in both languages ('12 Oct 2026'), the same as the two-step recovery mails.
- **Unsubscribe token:** it is an HMAC of the row id under BETTER_AUTH_SECRET, so every weekly mail can carry a working link while the table keeps only the hash.

21st.dev was searched before writing the form ('newsletter email subscribe inline form'). I pulled #35256 'Newsletter' and installed nothing: it posts from the browser only, so it does not work with JavaScript off. It also brings its own heading and lede, and its install overwrites components/ui/button.tsx. The form is built from the house form parts; the reasoning is in the file header.

I ran `npx next typegen` so the two new routes have types. It only regenerates `.next/types` and starts no server. No server, Playwright or e2e database was touched. Listening ports at the end: ControlCenter, rapportd, the Figma agent and Docker's Postgres on 5432, none of them mine.

PLAYWRIGHT_FOR_ORCHESTRATOR:
1. **`e2e/journeys/landing.spec.ts` (EN and TR):** test (f) will fail on section 'closing', which now has two buttons ('Request access' and 'Email me the prices weekly'). L-GATE should allow two there or count a form's submit separately. Its prose count is about 25 words in EN, under 30. Also check that (d) still finds exactly two request-access-outline links and at most five controls on the hero's first screen.
2. **The budgets journey for P07s and P07u:** measure `/en/subscribe/walkthrough-unknown-subscribe` and `/en/unsubscribe/walkthrough-unknown-unsubscribe` and their TR versions on the T6 card template. Each should draw one sentence and one filled button, in the same layout as P07v.
3. **P01 home:** confirm the hero first-screen fold is unchanged. The new form is far below the fold, at the bottom of the closing section.
4. **Optional journey:**
   1. On `/en`, type an address in `#prices-email` and press 'Email me the prices weekly'; expect the 'Check your inbox' status (`[data-prices-done]`).
   2. Check that `ops.outbox_message` holds a `prices.confirm` row whose /subscribe/ link is masked. The real token never reaches the outbox, so the journey cannot read it there; finish the confirm step through a seeded token or a store call.

## L-TRANSFERS (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR: no journey changed. New hooks for a seeded covered slice (none exists in the demo seed today — the azure intra_group carve-out is signed but not applied): [data-consent-basis="standing_carve_out"] row + [data-consent-carve-out] sentence inside [data-transfers="consent"] on the desk transfer sheet, the customer transfer sheet and the provider request sheet's History fold; [data-carve-out-letter-note] on the desk sheet at the letter step. For an ordinary consented slice the Consent section now has ONE more row ('Basis · Asked for this transfer', [data-consent-basis="per_transaction"]) — the budgets rows for Desk › transfer sheet (Proof fold), /market?sheet=transfer and the provider request sheet's History fold gain one fact row when a consent instrument exists; before an answer nothing changes.

## L-DESK (escalated)
I reviewed the earlier pass's work and kept it as it was. The earlier pass had no unfinished items in scope. The only follow-ups it left were the two stale comments, and both are fixed now. The remaining reds are in other lanes' files: loading-states (L-PRICES's auth pages) and schema-drift (L-PRICES and L-TRANSFERS). I did not start any server, Playwright run or container. The only database use was dbtest.sh, which took its lock and released it on exit, so nothing is left running.

## L-INGEST (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR (unchanged from the opus lane, now with the key hand-off done): e2e/journeys/register.spec.ts selects 'azure_cost_management_export' by value and should stay green. In the upload sheet the #csv-adapter select and the adapters/headers fold list 8 entries; the two new options read 'LiteLLM spend logs' / 'OpenRouter activity' (TR: 'LiteLLM harcama kayıtları' / 'OpenRouter etkinliği'). L-GATE should check the upload sheet's page budget row in e2e/.budgets/{en,tr}.json with 2 more fold rows.

## L-INDEX (escalated)
The three UNFINISHED items from the previous run are confirmed to belong to W2 lanes by P2-W2-W3-SPEC.md, not to L-INDEX: the e2e journeys to the orchestrator's Playwright slot / L-GATE, tests/perimeter/sheets-swept.test.ts to L-GATE (#73), the orphan index keys (series.prepare, series.publish, series.publishConsequence, series.compute) to the Integrator ('the old compute/publish buttons'). They are listed under unfinished with the exact fix each needs; none makes a W1 targeted test red except sheets-swept.

## L-INDEX (escalated)
NOT this lane's, by the spec's ownership rows — re-issue to the orchestrator's Playwright slot / L-GATE (W2): e2e/journeys/index.spec.ts lines 182-203 and e2e/journeys/full-lifecycle.spec.ts lines 550-563 still drive the removed two-step act ([data-index-form="compute"], I('series.prepare'), the draft_unflagged code, then I('series.publish')). They will fail at the gate until rewritten; the exact replacement flow is under PLAYWRIGHT_FOR_ORCHESTRATOR in notes. I did not edit them: P2-W1-SPEC.md says Playwright and the e2e files stay the orchestrator's / L-GATE's, and the L-INDEX file list (PART2-PLAN.md line 10) has no e2e file.

## L-INDEX (escalated)
What this re-run did: read P2-W1-SPEC.md, PART2-PLAN.md line 10 (the L-INDEX file list: lib/actions/index/{series,registry}.ts, app/[locale]/(index)/index/** pages/sheets + the two loading.tsx, components/index/hrefs.ts deleted, messages/*/index.json, tests/actions/index/publish-today.test.ts; NOT action-form.tsx or guard.ts) and P2-W2-W3-SPEC.md, verified every claim of the previous L-INDEX run against the files, and reran the lane's targeted tests plus tsc, eslint and lint:copy. All green inside the lane's scope. The three leftover items are each owned by a W2 lane (named in the spec), so by the one-writer rule and the 'Playwright stays the orchestrator's' rule I did not edit e2e/journeys/*, tests/perimeter/sheets-swept.test.ts or prune the keys; each is reported under unfinished with its owner and the precise fix.

PLAYWRIGHT_FOR_ORCHESTRATOR (ready to paste; these files are not L-INDEX's):
(1) e2e/journeys/index.spec.ts ~182-203 — replace the compute block with:
  await expect(page.locator('[data-page-header] [data-page-actions] [data-index-form="publish"]')).toBeVisible()
  const flagged = (await page.locator('[data-sheet-next]').getAttribute('data-preview-flagged')) === 'true'
  const publish = page.locator('[data-index-form="publish"]')
  await publish.getByRole('button', { name: I('series.publishToday'), exact: true }).click()   // "Publish today's value…"
  // the open question is series.publishQuestion with the same value and day the page shows
  await publish.getByRole('button', { name: I(flagged ? 'series.publishFlagged' : 'series.publishUnflagged'), exact: true }).click()
  await expect(publish.locator(`[data-index-ok="${flagged ? 'published_flagged' : 'published_unflagged'}"]`)).toBeVisible({ timeout: 15_000 })
  The bareDigits() check stays before the press. The stepUp(page) before publishing is harmless (publishTodayAction needs no step-up, like publishPointAction) and may stay or go. Drop I('series.prepare'), I('series.publish') and the draft_* codes.
(2) e2e/journeys/full-lifecycle.spec.ts ~550-563 — same flow: no [data-index-form="compute"] and no 'draft_unflagged'; assert `page.getByText(msg(locale,'index','series.draftUnflagged'))` (now "All four thresholds hold: today's value publishes unflagged.") BEFORE pressing; then series.publishToday, then series.publishUnflagged inside [data-index-form="publish"]; the DB poll on index.series_point published unflagged stays as it is.
(3) At the gate look for: /index/series/<id> as IA has one outline header trigger and 0 filled buttons until the confirm opens, the [data-sheet-next][data-preview-flagged] sentence (the record template's orReason accepts it), the act inside the first screen at 1440 and 390; after publishing, the 'This day is already published' sentence and no act; two tabs where the second presses after a new print → the preview_changed sentence and no second point.

Background processes: none started, none stopped, no DB test run (the lane lists none), no git commits, .env untouched.

## L-SEED-TEST (escalated)
The previous lane flagged two caveats, and both are dealt with.

(1) The skip branch had changed after the only live run. I re-proved the live path on the final file. I started the tr-locale profile once and stopped it again with `docker compose --profile tr-locale down db-tr`. Compose printed "Network exchangeof-ai_default Resource is still in use"; that is expected and harmless, because the main db is still on that network.

While doing this I found and fixed the CI problem described under contracts. The skip test's name would have put the word SKIPPED into every live CI log, and the job fails on that word.

(2) The CI job has not run on GitHub. That needs a push, which is outside this lane.

Machine state at the end:
- `docker ps` shows only exchangeof-ai-db, healthy and untouched.
- Nothing listens on :5434. The only listeners are ControlCenter :7000, rapportd, the Figma agent and Docker's :5432 for the dev db.
- No dev server, no Playwright, no dbtest.sh lock held, and no commits. .env is untouched.

I did not re-run numeric-locale through dbtest.sh. That wrapper rebuilds the shared template, and this file never uses it. The previous lane already ran the skip path through vitest.db.config.ts twice, and my edit only changes how the file declares its tests.

## L-REGISTER (escalated)
PLAYWRIGHT_FOR_ORCHESTRATOR (additions to the opus lane's list): (6) on a Departments seat, open a department report's sheet (?sheet=report&id=…) and check [data-sheet-title] ends with ' · <department name>'; the longer title is the only visual change, and the page budget rows for register.reports with the sheet open may need re-measuring only for department reports. (7) the Generate sheet's 'For' select (#generate-for) now carries the label 'For' / 'Kapsam' and the first option 'Whole company' / 'Tüm şirket' instead of 'Department' / 'All'; any journey that selected the option by its label text must use the new words (none in e2e/ selects it by label today, as far as grep shows: report.spec.ts posts no departmentId).

## L-REGISTER (escalated)
Nothing from the three hand-over items. Items that belong elsewhere and were deliberately not done: (a) the no-JavaScript CSV journey (validate → 303 → Load) still has no Playwright case; e2e/journeys/register.spec.ts is the orchestrator's (PLAYWRIGHT_FOR_ORCHESTRATOR); (b) the stale '26 MB' / 'CsvForm unchanged' comments in lib/actions/register/order-form-handler.ts and app/[locale]/(customer)/settings/_sheets/upload.tsx are cosmetic and those files are not this lane's; (c) native review of the two new TR strings (register.reports.gen.for = 'Kapsam', register.reports.gen.wholeCompany = 'Tüm şirket') belongs to L-COPY's r4-tr-review list (gen-tr-review.mjs GROUPS); I did not edit that generator or the review file.

## L-PRICES (escalated)
Belongs to the end-of-round gate, not this lane: the Playwright checks listed under PLAYWRIGHT_FOR_ORCHESTRATOR in notes (P07s/P07u budget rows, P01 hero fold, the optional subscribe journey).

## L-PRICES (escalated)
This pass finished the lane by verification only. The Opus pass's three 'unfinished' items were: (1) nothing open in scope, (2) .env.example already correct, (3) an e2e/journeys hand-off that belongs to L-GATE. Items 1 and 2 were confirmed true on disk; item 3 is re-stated under unfinished for re-issue one level up because e2e/journeys/** is not this lane's file.

Reviewed for correctness and kept: subscribePricesAction's guard order (network bucket public.prices:<coarse ip> 10/60 min, then the `website` honeypot, then public.prices.email:<sha256> 3/1440 min, then writePending with ON CONFLICT (email_sha256) DO UPDATE ... WHERE status = 'pending', so a confirmed address gets nothing and the answer never says so); confirmByToken and deleteByUnsubscribeToken both refuse any token outside PRICES_TOKEN_SHAPE before touching the database; the job pages confirmed rows by id, re-mints a stale unsubscribe hash after a secret rotation, stamps last_sent_week only after the outbox write, and throws after finishing the page when any mail failed to queue so ops.job_run records failed and a rerun sends only the rest; a week with nothing published reads no subscriber.

Machine hygiene: no server started, no Playwright, no e2e reset, no git commit, .env untouched. The DB tests ran only through the round-4 dbtest.sh wrapper (lock taken after 0s). tsc ran alone after the DB run released the machine. Final listener check shows only ControlCenter, rapportd, the Figma agent and Docker's Postgres.

PLAYWRIGHT_FOR_ORCHESTRATOR (unchanged from the Opus pass):
1. e2e/journeys/landing.spec.ts (EN and TR): test (f) will fail on section 'closing' (two buttons: 'Request access' and 'Email me the prices weekly'). L-GATE should allow two there or count a form's submit separately. Check (d) still finds exactly two request-access-outline links and at most five controls on the hero's first screen.
2. Budgets journey for P07s and P07u: measure /en/subscribe/walkthrough-unknown-subscribe and /en/unsubscribe/walkthrough-unknown-unsubscribe plus TR on the card template; each draws one sentence and one filled button, as P07v does.
3. P01 home: confirm the hero first-screen fold is unchanged; the new form is at the bottom of the closing section.
4. Optional: on /en type an address in #prices-email, press 'Email me the prices weekly', expect [data-prices-done]; ops.outbox_message holds a prices.confirm row whose /subscribe/ link is masked, so the confirm step needs a seeded token or a store call.

## checker
PLAYWRIGHT_FOR_ORCHESTRATOR, collected from all lanes. Every lane with UI impact gave an explicit list; L-SEED-TEST and L-BENCH have no UI change, and e2e runs with MOCK_CLOCK=1 (playwright.config.ts:5,49), so the weekend epoch roll does not apply. Items: (1) L-TRANSFERS: no journey changed. As desk lead, the desk transfer sheet's More fold shows 'Re-freeze the settled price…' only while an rfq or desk slice's settled-price copy is unreadable; no seeded exhibit has one, so budgets are unchanged. (2) L-DESK: on Desk › Reports › Weekly review, expect [data-last-week-none] when nothing is saved; with a snapshot, a third 'Last week' column in the transfers and consent groups and [data-last-week] on the fill-rate row. desk.spec.ts:110-112 and reports.spec.ts count [data-weekly-group]=3 and should hold. (3) L-PROVIDER: budgets.spec P40 provider.briefing has no lit rail entry on the uncleared seed, and its back link goes to Requests. The provider rail draws 2 entries, not 3. In full-lifecycle.spec.ts:398 and index.spec.ts:441, input[name=buyerProviderTenantRef] is now prefilled ('mca-anadolu-enerji'); fill() replaces it. provider.spec.ts opens /provider/briefing by URL and is unaffected. (4) L-INGEST: register.spec 'csv: chosen adapter → validation report → load → reload' should stay green. The Settings › upload sheet #csv-adapter select and its fold now list 8 entries in EN and TR, the two new options must read as words, and the upload-sheet budget must be re-measured. (5) L-INDEX: rewrite index.spec.ts:182-203 and full-lifecycle.spec.ts:550-563 to the one-act flow. Assert [data-page-header] [data-page-actions] [data-index-form="publish"]; read [data-sheet-next]@data-preview-flagged; click I('series.publishToday'); click I('series.publishFlagged'|'series.publishUnflagged'); expect [data-index-ok="published_flagged|published_unflagged"]. In full-lifecycle, assert the series.draftUnflagged sentence before pressing. At the gate, check that /index/series/<id> has one outline trigger and 0 filled buttons, that the act sits in the first screen at 1440 and 390, that after publishing the page reads 'already published', and that a second tab pressing after a new print gets preview_changed. (6) L-REGISTER: the register.spec CSV validate step now goes through fetch to the handler. commitment-form.spec Order Form upload, with and without JavaScript, should still store a PDF over 2 MB. Check Reports as a Departments seat (anadolu-enerji): the chip row on /register/reports and the Department select in ?sheet=generate&kind=monthly, and re-measure both budgets. Run report.spec as a regression check. A no-JavaScript CSV journey (validate → 303 → Load) does not exist yet. (7) L-PRICES: landing.spec (f) fails on the closing section's 2 buttons; (d) should still find exactly 2 request-access-outline links. Measure P07s and P07u at /en|tr/subscribe/walkthrough-unknown-subscribe and /en|tr/unsubscribe/walkthrough-unknown-unsubscribe on the card template. Check that the P01 hero fold is unchanged. Optional: #prices-email submit → [data-prices-done], and the prices.confirm outbox row has its link masked. (8) New for this checker: as a desk seat, upload a 3 MB consent PDF on the desk consent form. With the 2mb limit it is expected to fail, not show evidence_too_large (see the high finding).
