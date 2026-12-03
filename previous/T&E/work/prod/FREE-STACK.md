# The free stack, until the first revenue (18 October 2026)

The planner's synthesis of five reports of 18 Oct 2026: hosting; database, scheduler and CI; mail, monitoring and
verification; storage, secrets and domain; and the codebase map. It replaces the services in `work/prod/PLAN.md`, the first
version of `exchangeof-ai/docs/runbooks/go-live.md` (Vercel Pro and Neon), `docs/connect-list.md` and ADR-0017 §3, which
assumed Vercel Pro, Neon, AWS (KMS, S3 with Object Lock, OIDC), Postmark, Sumsub, Stripe and iyzico, Paraşüt, Sentry,
Better Stack and PagerDuty. The runbook that carries it out is `exchangeof-ai/docs/runbooks/go-live.md`, rewritten the same
day.

How to read it. A vendor fact carries a source tag in brackets; the URL and the page's own date are under **Sources** at the
end. "Unverified" means no report read it. No gap is filled from memory. Arithmetic marked "mine" is the planner's, from the
reports' figures.

Corrected after the fact-check of 18 Oct 2026: the domain (`exchangeof.ai` is already registered, so nothing is bought, and
its DNS is at Squarespace); the card sentence; Neon's compute size (Free allows up to 2 CU, so the runbook pins 0.25); the
`503 DEPLOYMENT_PAUSED` cause; the order of the runbook's secrets and database steps; the interrupted seed; and staged
deploys on Hobby (not stated, not confirmed). The runbook's step numbers below are the corrected ones.

## (a) What the founder said, and what it means

> "no AWS at first, we must keep everything free until we earn our first money. so re-plan the services we gonna use and remake the deployment plan accordingly."

> "at first the app wont be commercial, it will be used to show a demo to ventures and angels to find some fund for later commercial build"

What it means:

- **The first deployment is an investor demo, not a launch.** The live site shows venture funds and angels the landing and the
  product itself.
- The product runs the **demo set**: 8 organisations, 20 people with sign-ins, one shared password and a credentials book
  (scenario `walkthrough`, `db/seed/demo-set.ts`). It runs on the real date.
- **Every vendor is a mock.** A transfer can still be walked end to end: sell in one screen, buy in one sheet, the consent
  letter goes by itself, the provider says yes, delivery is recorded, the settlement job pays out, the proof pack is sealed.
- **The jobs must run by themselves, and promptly.** Admin › Test tools ("Run every job now", the demo clock) does not exist in
  the staging tier (`lib/clock.ts:99`; `app/[locale]/(staff)/admin/tools/page.tsx:80-81`). A scheduler is the only thing that
  moves a walked transfer, apart from the per-job "Run now…" button in Admin › Health › Job runs.
- Strangers can still contact or apply. Their rows are stored. Nothing is mailed. Nobody is approved.
- No mail, key store, identity or payment vendor is needed until the funded commercial build. AWS leaves the plan until then.
- **The commercial build comes after funding.** Its vendors are already built behind adapters (ADR-0017 §3). Phase 2 is when
  money is first spent on them.

## (b) The services

| Need | Old choice | Free choice | Free limits that matter here | Commercial use OK? | Card? | Stops being free / upgrade trigger |
|---|---|---|---|---|---|---|
| Hosting | Vercel Pro, two projects | **Vercel Hobby**, one project, `fra1` | Crons once a day at most; a faster cron fails the deploy [V2]. A month: 1M invocations, 4 Active CPU-hours, 100 GB transfer; past one, that feature stops until 30 days pass and no extra can be bought [V1]. Functions 300 s [V6]. One region [V7]. Logs kept 1 hour [V1]. Instant Rollback to the previous deployment only [V8]. Protection Bypass for Automation is included on Hobby [V11]. Staged deploy (`--skip-domain`) and `promote`: the pages name no plan and no restriction [V9, V20]; Hobby is not stated, an inference from silence, and the first deploy proves it. | Restricted to non-commercial personal use; Vercel Support decides (decision F1) [V4, V5] | Not stated (unverified) | Vercel calls the use commercial; the first payment is taken; a cap is hit; logs past 1 hour are needed. Then Pro (price not researched) |
| Database | Neon (Pro assumed), two projects | **Neon Free**, `aws-eu-central-1` (Frankfurt) | 100 compute-hours (CU-h) per project a month. Free supports computes up to 2 CU [N1, N2, N8] and the pages do not say the default range: at 2 CU the 100 CU-h last 50 hours, at 0.25 CU 400. The runbook pins the range at 0.25 in the console and checks it (step 5, item 6). The compute sleeps after 5 idle minutes (cannot be turned off on Free) and wakes in a few hundred ms. Used up: compute suspended until the next period. 1 GB storage per project. 5 GB egress. 6-hour history, 1 manual snapshot [N1, N2, N3]. Frankfurt is listed; whether Free may use it is not stated [N4]. | No clause found; the terms (14 Oct 2026) do not mention free or commercial; the production checklist advises against Free where uninterrupted availability matters [N6, N7] | No [N1] | Compute-hours or storage run short; a restore older than 6 hours is needed; the production tier. Then a paid plan (price not researched) |
| Scheduler | 41 Vercel crons | **Cloudflare Worker cron** (`ops/clock-worker`, built 19 Oct 2026) calling `/api/jobs/due` and, in a meeting window, four job routes | 5 cron triggers per account; 10 ms CPU per run (network waits do not count); 15-minute wall; 50 subrequests; 100,000 requests a day; UTC only; a trigger change takes up to 15 minutes [C1, C2] | No commercial distinction in the self-serve agreement; free services may be ended at Cloudflare's discretion; no card data on Free [C3] | Not stated; a marketing snippet says none (confirm at signup) [C4] | Far above need. Fallback: cron-job.org, free, one minute at the finest, 30 s timeout, fair use, disabled after 25 failures in a row [CJ1, CJ2] |
| CI | GitHub Actions with Environments and a reviewer | **GitHub Free, private repository**: the cheap lane on every push, e2e and a11y on demand | 2,000 minutes a month; partial minutes round up; failed and re-run jobs count; used up with no payment method on file, Actions stop and nothing is billed [GH1, GH2]. Environments only for public repositories on Free [GH3]. Full CI ≈ 145–200 billed minutes a push, so 10–13 pushes a month; the cheap lane ≈ 45–60 (researcher D's estimates, not measured) | Not read (unverified) | No [GH1] | A second committer, or production needs its reviewer gate again. Then a paid plan (price not researched) or a public repository |
| DNS | "your registrar" | **Squarespace DNS, where it is today** (nameservers `nse1` to `nse4.squarespacedns.com`), or **Cloudflare DNS (Free)** by changing the nameservers [D3] | Either way Vercel wants an A record at the apex and a CNAME for a subdomain [V17]. On 18 Oct 2026 the apex answered a Squarespace "Coming Soon" page and `www` was a CNAME to `ext-sq.squarespace.com`; those two records are replaced by the ones Vercel shows [D3]. Cloudflare DNS: full setup on Free [C5]; keep its proxy off, because Vercel's guidance on it was not checked | Squarespace: not researched. Cloudflare: as the scheduler row | Not stated (unverified) | None expected |
| Domain | `exchangeof.ai` | **`exchangeof.ai`, already registered**: 3 Sep 2026 to 3 Sep 2028, registrar Squarespace Domains LLC, registrant redacted, so who holds it is unconfirmed [D3]. Or $0: the project's `*.vercel.app` address | One .ai term is two years. At the renewal: registry price $80 a year since 5 Mar 2026 (trade press) [D1]; Porkbun lists $82.70 with a two-year minimum [D2]; so about $160 a term if prices hold (mine). Moving the registration to Cloudflare Registrar is optional and not needed: it sells at cost with no markup, needs a payment method and Cloudflare nameservers, and shows no .ai price [C6, C7]; a transfer needs DNS on Cloudflare first and a domain at least 60 days old, so not before 2 Nov 2026 [C8] | n/a | No, if the founder holds it. If not, the name is taken and a new name is needed (F2) | Renewal on 3 Sep 2028 |
| Mail | Postmark and mail DNS (stage D) | **None: the mock mailer** (the row is written, nothing leaves). Later Postmark Free (built) or Resend Free (new code) | Postmark Free: 100 a month, no overage, account review first (usually under 24 h) [M1]. Resend Free: 3,000 a month and 100 a day, a verified domain to send, data kept in the US [M2] | Postmark: a business's own mail, no reselling. Resend: no distinction [M1, M2] | No (both) | The first real sign-up that needs a link. Then Postmark paid, from $15 for 10,000 [M1] |
| Error tracking | Sentry | **Sentry Developer**, EU (Frankfurt) region | 5k errors (period not stated), 1 user, 30-day lookback; the region is chosen at creation and cannot change [S1, S2]. Works unchanged: server-only, an `https` `*.sentry.io` DSN (`instrumentation.ts:43-74`) | No non-commercial clause; licence for internal business purposes (§2.1); free access may end at any time (§17) [S3] | Not stated: the pricing page does not say whether Developer needs a card; its only "no credit card" line is for the Business trial [S1] | More users or errors |
| Uptime and status page | Better Stack | **UptimeRobot Free**, watching `/robots.txt` | 50 monitors, 5-minute interval, a status page on UptimeRobot's own address only, no SMS [U1]. Not `/api/health`: see trade-off 4 | Terms §3 allow any use, commercial included; the pricing page still frames free for hobby and non-profit projects; a Fair Use Policy since 26 May 2026 [U1]. Better Stack's free tier is labelled for personal projects [U2] | No [U1] | A `status.exchangeof.ai` page (paid; price not researched) |
| Paging | PagerDuty and Slack | **None.** The `ops.internal_alert` row is still written; Sentry and UptimeRobot email you | PagerDuty Free: permanence, card and EU region could not be confirmed; its button reads "Start Free Trial" [P1] | Not addressed | Unverified | The first real customer |
| Documents and blobs | S3 with SSE-KMS | **Postgres:** `ADAPTER_BLOBS=mock` writes `mock.blob` (bytea) | Counts toward Neon's 1 GB; the size after the demo seed is not measured. `scripts/blobs-migrate.ts` copies key for key later | As the database row | No | Strangers' uploads, or production (which refuses the mock). Then B2 (10 GB free, no card, Object Lock) [B1, B2, B3] or R2 (10 GB, a card likely) [R1, R2]; both need adapter code (Q7) |
| Secrets and mail-link sealing | AWS KMS | **Nothing to seal in the demo** (`ADAPTER_SECRETS=mock`, the mock mailer). Later an env-held key (Q2) or a cloud KMS | No free KMS found. AWS KMS $1 per key a month, 20,000 requests free [K1]; Google Cloud and Azure cost cents but need a card [K2, K3] | n/a | KMS: yes | Real mail with links in it |
| Audit archive | S3 Object Lock, compliance mode | **The Postgres hash chain** and the nightly `audit_verify` | No external write-once copy. The hourly anchor mail goes to the mock mailer, so nothing outside the database holds a chain head. `audit_ship` keeps one Sev-1 "audit ship refused" row open (`lib/jobs/audit.ts:344-419`) | n/a | n/a | The first real customer. Then B2 Object Lock in compliance mode (free within 10 GB) [B3] or S3 |
| Identity and KYB | Sumsub | **Mock in the demo.** Before funding: review by T&E staff (no code path for it yet, Q5) | Sumsub: no free plan; a 14-day trial with 50 checks; Basic $149 a month minimum; KYB priced on request; the sandbox is free [I1]. Didit: 500 free checks a month until 31 Oct 2026, then a $10 monthly credit (about 30 ID checks); AML $0.20, KYB from $2.00 [I2]. No free KYB or AML at any vendor read | Sumsub: unverified. Didit: business licence, no non-commercial clause; several organisations to multiply the free tier is barred [I2] | Didit: no. Sumsub: unverified | The first real company. Then Sumsub (built) or Didit (a new adapter) |
| Company domain proof | DNS TXT adapter (not built, row 37) | **Mock in the demo.** Later DNS over HTTPS through Cloudflare | Cloudflare DoH: free, no rate limit or terms on the page, its JSON format has no RFC [DNS1]. Google's endpoint host: unverified | Not stated | No | Not a cost; the adapter is code (Q3) |
| Payments | Stripe Connect (USD), iyzico (TRY) | **Mock** (`ADAPTER_PAYMENTS=mock`), no account | Not researched. See (g) | Unverified | Unverified | Real money moves (stage F) |
| Invoicing | Stripe Invoicing, Paraşüt | **Mock** (`ADAPTER_INVOICING=mock`) | Not researched | Unverified | Unverified | Real fee invoices (stage G) |
| FX | TCMB, ECB cross-check | **The same; already free.** The demo keeps `ADAPTER_FX=mock` (the note under this table) | Public XML, no key (ADR-0017 §3 decision 11; CONNECT LIST row 11 live-ready) | Terms not researched | No | Never a cost; switched on in phase 2 |
| Provider connectors | T&E's own provider accounts (F24) | **Mock** (`ADAPTER_PROVIDERS=mock`) | Not researched | n/a | n/a | Stage H |

Why the demo keeps FX and every other switch at `mock`: a personal account signs on mocks only when every `ADAPTER_*` reads
`mock` explicitly (`lib/auth/personal-texts.ts:65-67`, `adapters/select.ts:112-117`; the mapper's D10). One `real` switch
breaks the personal seat's walk.

## (c) The cost

- **Every month: $0.** Every row above is a free plan or a mock.
- **One-off: $0.** `exchangeof.ai` is already registered, until 3 Sep 2028, at Squarespace Domains (RDAP lookup, 18 Oct
  2026) [D3]. If the founder holds it, the cost is $0 until the renewal. The master brief (§25, item 15) listed the question
  as open; the lookup answers the first half. The registrant is redacted, so who holds it is not confirmed. If the founder
  does not hold it, the name is taken and a new name is needed: a decision (F2).
- **DNS** can stay at Squarespace, or move to Cloudflare's free DNS by changing the nameservers. Moving the registration to
  Cloudflare is optional and not needed.
- **The renewal on 3 Sep 2028** is about $160 for a two-year term if prices hold. The registry charges $80 a year since 5 Mar
  2026 [D1]; Porkbun lists $82.70 with a two-year minimum [D2]; Cloudflare shows no .ai price [C6]. The $160 is my
  inference.
- **The free alternative is the project's `*.vercel.app` address.** It is viable for the demo: Standard Deployment Protection
  keeps the production domain public [V19]. What it costs later, when the site moves to `exchangeof.ai`: `BETTER_AUTH_URL`
  changes, every session resets, every passkey is orphaned (a passkey belongs to its host; CONNECT LIST row 44), the
  canonical, hreflang, sitemap and Open Graph URLs change, and every link an investor holds stops pointing at the site. The
  demo seats sign in with a password, so the passkey cost is small now and grows once real people register passkeys.
- **With no card on file at Vercel, Neon or GitHub, an overage cannot be billed.** The service stops instead: Vercel pauses
  the feature until 30 days pass [V1], Neon suspends the compute until the next period [N2], GitHub blocks Actions [GH1]. $0
  is guaranteed by stopping, not by an alert.
- **Cards.** No page read says a card is needed for any service above. The pages of Vercel Hobby, Cloudflare Workers and
  Sentry do not say either way: confirm at signup. The domain needs no card, because it is registered.

## (d) The trade-offs

| # | Where free is weaker | What it means now | Upgrade trigger |
|---|---|---|---|
| 1 | **Hosting terms.** Hobby is for non-commercial personal use. Vercel may shut a Hobby project down without notice [V5]. A paused deployment shows visitors `503 DEPLOYMENT_PAUSED` [V14]. The cause is a passed cap, which lasts until 30 days have passed [V1], or Vercel's team pausing it under the commercial-use policy, which waiting does not cure: Vercel emails the details [V14, V5]. | The site can vanish before a meeting. The code and the database are untouched; Pro is a dashboard step [V1]. | Vercel says the use is commercial, or the first payment. |
| 2 | **Caps stop the site.** Past a Hobby cap the feature stops for up to 30 days and no extra can be bought [V1]. Neon suspends the compute until the next period [N2]. | Job cadence must be budgeted. All 41 jobs at today's cadence ≈ 72,600 calls a month ≈ 2.0 Active CPU-hours at an assumed 100 ms a call; eight jobs every minute all month ≈ 9.6 CPU-hours, over the 4 (researcher H; the 100 ms is not measured). | A cap comes within a week of the limit on the usage page. |
| 3 | **The jobs.** No Vercel crons. A Cloudflare Worker is the clock: one more account, and a second home for `CRON_SECRET`. | On today's hourly schedules "Paid" comes 0–60 minutes after delivery and the proof pack about 15 minutes later (mapper, from `vercel.json` and `lib/jobs/transfers.ts:275-297`). With the idle tick every 30 minutes, longer. With the meeting window (four jobs every minute), 1–2 minutes. Without it, "Run now…" in Admin › Health › Job runs, one press per job. | Commercial launch: Pro crons, or the same clock with a faster tick. |
| 4 | **Neon wakes for every caller.** Anything that calls every few minutes keeps the compute awake. A tick every minute all month ≈ 180 CU-h at 0.25 CU (about 1,440 at 2 CU), over the 100 (researcher D; the 2 CU figure is mine). | Mine, at 0.25 CU: a 30-minute tick ≈ 1,440 wake-ups × about 5.5 awake minutes ≈ 132 awake hours ≈ 33 CU-h a month, before visitors and meetings. A meeting window of four jobs every minute ≈ 0.25 CU-h an hour. At 2 CU, which Free allows and whose default range its pages do not state, the same tick is ≈ 264 CU-h, over the 100, and the window is 2 CU-h an hour; so the runbook pins the compute at 0.25 in the console and checks it (step 5, item 6). A 5-minute uptime check of `/api/health`, which asks the database, would keep it awake all month, so UptimeRobot watches `/robots.txt` (`app/robots.ts` reads no database). | Usage passes about 70 CU-h in a month. |
| 5 | **Cold starts.** Neon wakes in a few hundred ms [N3]. Vercel keeps pre-warmed instances for paid plans; this app's cold start was not measured [V13]. | Open the site five minutes before a meeting. | A visible delay in a meeting. |
| 6 | **Logs.** Vercel Hobby keeps runtime logs for 1 hour [V1]; no log drain. | Sentry events and `ops.job_run` rows are the record. A night's failure is gone from Vercel by morning. | The first incident nobody can reconstruct. |
| 7 | **Rollback.** Instant Rollback goes to the previous deployment only [V8]. | Further back is a revert on `staging` and a new deploy. | Pro. |
| 8 | **Backups.** 6-hour history and 1 manual snapshot on Neon Free [N1]. | The demo set is rebuilt by its seed. Strangers' contact and waitlist rows are not: the reset exports them first (P7). | Real customers' data. |
| 9 | **No key store.** | In the demo nothing is sealed: the mock mailer sends masked bodies and the secret store is the mock. If real mail starts before funding, an env-held key (Q2). **It protects:** a leaked dump, backup or snapshot; read-only SQL injection; console access to the database without the host; a wrong grant on `ops.secret_envelope`; sealed links stay unreadable in a dump. **It does not protect:** a compromised Vercel account, project or deploy pipeline (whoever runs code there holds the key and the database URL together); a code-execution or environment-leak bug. **It gives up, against KMS:** a per-use audit trail, a kill switch other than deleting the variable, hardware protection; it falls short of OWASP's advice to keep keys in a vault [K4]. ADR-0017 decision 9 refuses an env key in hardened tiers today, so Q2 needs your line. | Funding (KMS, as planned), or real mail before it. |
| 10 | **No Object Lock.** | The Postgres hash chain and the nightly `audit_verify` are the audit until revenue. A chain kept only inside the database can be rewritten whole by someone with full rights on it; a write-once copy outside is what stops that. B2's compliance retention cannot be removed by any user [B3]; R2's bucket locks can be removed by the account [R3]. A free daily timestamp of the chain digest (OpenTimestamps [T1]) is possible and not built. | The first real customer, or the first regulator read. |
| 11 | **Identity by hand.** | Demo: every check is a mock. Before funding, company and person checks would be T&E staff's review; no admission basis for it exists in code (Q5 weakens SEC-040 and is counsel's). No free KYB or AML exists at any vendor read [I1, I2]. | The first real company. |
| 12 | **Mail caps.** | None in the demo. Later: Postmark Free refuses the 101st mail of a month [M1]; Resend Free answers 429 after 100 a day until midnight UTC [M2]. | The first real sign-ups. |
| 13 | **Nobody is paged.** | `ADAPTER_PAGER=mock` writes the alert row. The real pager's fallback is a mail to `OPS_ALERT_TO` through the outbox, and the mock mailer never sends it; the Slack leg reads its URL from the KMS-backed store (researcher M). You learn of trouble from Sentry, UptimeRobot or the staff pages. | The first real customer. |
| 14 | **Status page** on UptimeRobot's own address only [U1]. | No `status.exchangeof.ai`. | The first real customer. |
| 15 | **CI minutes and the deploy gate.** | 2,000 minutes a month; e2e on demand; a deploy waits for the cheap lane only (P4). No GitHub Environments, so no reviewer gate and repository-wide secrets (P3) [GH3]. | A second committer, or the production tier. |
| 16 | **No support or SLA.** Neon's checklist advises against Free where availability matters [N7]. | A meeting can meet an outage nobody will fix for you. | Commercial launch. |
| 17 | **One database for strangers and the demo.** | Strangers' contact and waitlist rows sit beside the demo's staff seats; anyone signed in as Desk or Compliance reads them (mapper, `scripts/walkthrough.ts:194-195`). A reset deletes them. Mitigations: the export (P7), the staff seats' own password (P8), or a separate demo site (decision F9). | Real customers. |
| 18 | **Seeded figures in public.** | `/series` and the sitemap read the published series (`app/sitemap.ts`, `lib/queries/index/public.ts`). With the demo seed those are the seeded series, shown to strangers and, with `SITE_INDEXING=on`, offered to search engines. | Decision F3. |

## (e) The code and config changes

Owner of every row: Claude, on the founder's go. Sizes are the mapper's (S under a day, M a day or two, L more). "Security"
marks a row that changes a security rule or a test that pins one; those need the founder's line before they are built.

**Phase 1 — blocks the free demo deploy**

**Status, 19 Oct 2026: P1 to P8 are built**, each with its tests, in the working tree of `exchangeof-ai/`; the work is not yet committed. **Proven the same day:** typecheck exit 0 (after one return-type fix in `scripts/credentials-book.ts`); the database suite 1,938 passed in 130 files (`tests/db/jobs-due.test.ts` among them); the ten sign-in and staff journeys in EN and TR on a fresh production build, 614 passed and 102 skipped; a live `/api/jobs/due` on `next start` against the test database: 401 without or with a wrong bearer, then 41 kinds run (all done) in 28 s, then 0 on the next call. Still to do at commit time: untrack the two books (`git rm --cached docs/demo-accounts.md docs/walkthrough.md`). Not built: O1, O2 and O3. The "As built" text in each row below is what the lanes reported; the "Files" column keeps the planned names and adds, after "Built:", the files that were built.

| # | Change | Files | Size | Tests that move | Security |
|---|---|---|---|---|---|
| P1 (built) | **Jobs on a free clock.** One `/api/jobs/due`, behind the same `CRON_SECRET` check as `app/api/jobs/[kind]/route.ts:16-23`: runs every kind whose scheduled tick has passed since its last run (once for any number of missed ticks), in `JOB_ORDER`, with a lease (a `running` row younger than 10 minutes) and a time budget under 300 s. The `crons` block leaves `vercel.json`: Hobby refuses the deploy while it is there. **As built, 19 Oct 2026:** the lease is a `running` row younger than 10 minutes and the pass stops starting kinds at 240 s (`DUE_BUDGET_MS`); a kind is due when its latest scheduled tick is later than its last run's start, of any status, so a failed or killed run waits for its next tick instead of being retried on every call; two passes at once run each kind once (a per-kind advisory lock). The `[kind]` route's check moved, word for word, into `lib/jobs/cron-auth.ts`, so the route's security-test row in `api-route-guards.test.ts` now checks the `via` form (`cronAuthorised(request)` answering 401 before `runKind`): stricter, not looser, and the helper still refuses a weak secret and compares in constant time. | NEW `app/api/jobs/due/route.ts`, NEW `lib/jobs/schedule.ts`, `lib/jobs/runner.ts`, `vercel.json`, the comment in `app/[locale]/(staff)/admin/_views/jobs.tsx`, CONNECT LIST row 43, ADR-0017 §3 "Job kinds" **Built:** `app/api/jobs/due/route.ts`, `lib/jobs/schedule.ts` (41 rows, the expressions `vercel.json` carried), `lib/jobs/cron-auth.ts`, `lib/jobs/runner.ts` (`runScheduledDue`), `app/api/jobs/[kind]/route.ts`, `vercel.json` (`crons` is one entry: `/api/jobs/due` at `0 5 * * *`), `tsconfig.json` and `eslint.config.mjs` (`ops` kept out of the app's checks), the comment in `admin/_views/jobs.tsx`; tests `tests/unit/jobs/{schedule,due,due-route,clock-worker,crons}.test.ts`, `tests/db/jobs-due.test.ts` (written, not yet run), `tests/perimeter/api-route-guards.test.ts`. | M | `tests/unit/jobs/crons.test.ts:16-22, 36-63` (re-pointed at the schedule table; `:84-105` stays), `tests/perimeter/api-route-guards.test.ts` (a row for the new route), new unit and db tests for "due" and the lease | No |
| P2 (built) | **The clock.** A Cloudflare Worker of about fifteen lines: every 30 minutes `/api/jobs/due`; inside a meeting window, every minute `settlement_run`, `invoice_issue`, `evidence_assembly`, `outbox_dispatch` (the four a walked transfer needs, mapper); `Authorization: Bearer` with `CRON_SECRET` held as a Worker secret **As built, 19 Oct 2026:** one trigger, every minute, not two. On minutes 0 and 30 the Worker calls `/api/jobs/due`; inside a meeting window it calls the four jobs every minute, ahead of `due` on those minutes; in every other minute it calls nothing, so Neon can sleep. The window is a variable (`MEETING_WINDOWS`), so the trigger never changes and the 15-minute propagation wait does not apply. It sends `Authorization: Bearer ${CRON_SECRET}`, does not follow redirects (a redirect would drop the bearer), logs a path and a status only, and answers 404 on its own address. Names: `CRON_SECRET` (a Worker secret), `APP_URL` and `MEETING_WINDOWS` (plain variables in `wrangler.toml`). | **Built:** `ops/clock-worker/{wrangler.toml,README.md,src/index.js,src/schedule.js}`; test `tests/unit/jobs/clock-worker.test.ts` (the pure logic in `src/schedule.js`; the handler was exercised with a stubbed `fetch`, no network). | S | none in the app | No; `CRON_SECRET` gains a second home |
| P3 (built) | **Deploy on Hobby and GitHub Free.** No `environment:`; repository secrets; the `DEPLOY_PRODUCTION` gate kept **As built, 19 Oct 2026:** no `environment:` key; the same nine secrets and two variables (`BETTER_AUTH_URL`, `DEPLOY_PRODUCTION`) are read at repository level; the `if:` gate, the step order and every guard that keeps a secret out of the log are unchanged. The promote fallback of go-live step 11 is a comment above the staged-deploy step. `DEPLOY_PRODUCTION` must not be set to `1` before Environments return (the workflow header says so). Observation: the secrets sit at job-level `env`, so `pnpm install` sees them; with repository-wide secrets that is a place to tighten later. | `.github/workflows/deploy.yml`, `docs/runbooks/deploy.md` **Built:** `.github/workflows/deploy.yml`, `docs/runbooks/deploy.md` (intro, "Every deploy", and new "Accepted by dropping Environments" and "Phase 2" sections). | S | none (no test reads `deploy.yml`; checked) | **Yes**: drops environment-scoped secrets and the production reviewer (ADR-0017 §3 decision 13, F11) |
| P4 (built) | **CI split.** e2e and a11y move to their own workflow (manual, optionally weekly); `ci` keeps gates, tr-denylist, unit, db, db-tr-locale and redaction; the deploy follows `ci` as today **As built, 19 Oct 2026:** the `e2e` job left `ci.yml` and nothing else in it changed (the workflow is still named `ci`, so the deploy's `workflows: [ci]` matches). `e2e.yml` starts by `workflow_dispatch` only; its weekly schedule is written and commented out; it has a concurrency group and `timeout-minutes: 180` to protect the 2,000 minutes. e2e alone is about 100–140 billed minutes a run: L-CI's arithmetic on researcher D's unmeasured figures (145 − 45 and 200 − 60). GitHub behaviours stated from knowledge and not read on 18 Oct: the "Run workflow" button needing the file on the default branch, `gh workflow run e2e.yml --ref <branch>`, and a push to a branch other than `main` or `staging` starting no `ci` run. | `.github/workflows/ci.yml`, NEW workflow, `docs/runbooks/deploy.md` **Built:** `.github/workflows/ci.yml`, NEW `.github/workflows/e2e.yml`, `docs/runbooks/deploy.md` ("e2e and accessibility, by hand"); `tests/perimeter/inv-09-gates.test.ts` passes. | M | `tests/perimeter/inv-09-gates.test.ts:101-104` must stay green (CI runs the lint gates) | No; a deploy stops waiting for e2e (decision F6) |
| P5 (built) | **Two-step in the all-mock staging tier.** `mfaEnforced` returns false when the tier is staging, every adapter is explicitly mock, and an explicit switch is set (precedent `lib/auth/personal-texts.ts:65-67`; no "demo" in its name or words). Without it every walked seat but the provider engineer is held at two-step enrolment (`lib/auth/mfa.ts:69-89`, `lib/auth/session.ts:286-288`) **As built, 19 Oct 2026:** the switch is `TWO_STEP_ON_ALL_MOCK`, value `off` exactly (no trim, no case). `twoStepOffOnAllMock` is true only when the tier is staging, every `ADAPTER_*` reads `mock` explicitly (the dev `MOCK_*` aliases do not count) and the switch matches; `mfaEnforced` returns its negation in production and staging and still never reads the `mfa` flag there. Production refuses to start with the switch set to any value (`bootEnvProblems`); `pnpm env:check` calls it invalid in staging for any value but `off`. With one adapter on a real vendor two-step comes back. Step-up, passkeys, enrolment, recovery and the list of roles that require two-step are unchanged. | `lib/auth/mfa.ts`, `scripts/env-check.ts`, `.env.example`, ADR-0017 §3 "Environment names", CONNECT LIST cell **Built:** `lib/auth/mfa.ts`, `lib/env/secret.ts`, `scripts/env-check.ts` (the fields `exact` and `refusedIn`), `.env.example`, ADR-0017 §3 "Environment names" (92 names), CONNECT LIST row 2, `docs/runbooks/go-live.md`; tests `tests/unit/auth/mfa-policy.test.ts`, `tests/perimeter/{env-names,env-boot}.test.ts`. | S | `tests/unit/auth/mfa-policy.test.ts:60-71`, `tests/perimeter/env-names.test.ts`; `tests/perimeter/no-demo-switch.test.ts` must stay green | **Yes**: two-step is always enforced in a hardened tier today |
| P6 (built) | **The book out of git.** `credentials-book.ts --out <path>`, never `docs/`; `docs/demo-accounts.md` and `docs/walkthrough.md` untracked; the seed refuses the default password off loopback; the route's step 5 says how jobs move on the live site **As built, 19 Oct 2026:** `credentials-book.ts --out <folder>` (required) writes the investors' book (six organisations, fourteen seats, `SEED_PASSWORD` only) and `--staff-out` the founder's sheet; both folders must be outside the repository (links followed) and apart, files readable by the owner only; `--pdf` is gone (the PDF is written beside the Markdown, `--md-only` skips it). Off loopback the seed refuses `MOCK_CLOCK=1`, the local default password and any password under 16 characters; loopback is decided by the host in `DATABASE_MIGRATOR_URL`, and a missing URL counts as not loopback. `docs/demo-accounts.md` and `docs/walkthrough.md` are in `.gitignore` and stay tracked until `git rm --cached` is run on them. | `scripts/credentials-book.ts:224-225`, `scripts/walkthrough.ts`, `.gitignore`, `db/seed/demo-set.ts:139` and its route, `db/seed/auth.ts:351` **Built:** `scripts/credentials-book.ts`, `scripts/walkthrough.ts`, `scripts/db-reset.ts`, NEW `db/seed/passwords.ts`, `db/seed/{demo-set,auth,index,registry}.ts`, `.gitignore`, `.env.example`, `e2e/fixtures/auth.ts`, `tests/unit/messages/living-docs.test.ts`; tests `tests/unit/platform/{credentials-book,reset-hosted}.test.ts`. | S | `tests/unit/messages/living-docs.test.ts:34` (it reads `docs/walkthrough.md`) | No (it removes a committed default) |
| P7 (built) | **The hosted reset.** Refuses unless the host and database name match an allow-list and `CONFIRM_DB_RESET=1`; refuses `MOCK_CLOCK=1` off loopback (also in the seed itself); exports `core.lead` and `core.waitlist_entry` to a file outside the repository first (as the owner: `core.lead` forces row-level security, migration 0914); then truncate, migrate, the `walkthrough` seed and the book. Never `DROP DATABASE` (`work/demo/demo-drop.ts` would drop a hosted database of that name) **As built, 19 Oct 2026:** `reset-hosted.ts --export <folder> [--host] [--db]` (or `RESET_ALLOWED_HOST` and `RESET_ALLOWED_DB`, one exact value each). It refuses without `CONFIRM_DB_RESET=1`, with `MOCK_CLOCK=1`, with `APP_ENV` set to a hosted tier, and when any database URL the run can reach names another host or database; it runs the seed's own refusals before any write, then, in one transaction, locks both tables, exports them as JSON lines to a new owner-only file, reads it back and truncates, then migrates and seeds `walkthrough` and checks that no clock pin is left. It prints the book command and does not run it. It reads `core.lead` as the table owner through its existing policy; no policy changed. `pnpm db:reset` now refuses a migrator URL that is not on loopback. Open for the founder's line: `core.prices_subscriber` and the sign-up accounts strangers made are not exported and are lost at each reset. Not run against a hosted database: proven by unit tests only. | NEW script under `scripts/`, `db/seed/index.ts` **Built:** NEW `scripts/reset-hosted.ts`, NEW `scripts/lib/{reset,outside-repo}.ts` (the truncate, migrate and seed steps moved unchanged out of `db-reset.ts`), `db/seed/index.ts` (`assertSeedTarget`), `scripts/db-reset.ts`; test `tests/unit/platform/reset-hosted.test.ts`; `deploy-scripts.test.ts` passes. New shell-only names: `RESET_ALLOWED_HOST`, `RESET_ALLOWED_DB`. | S–M | a new unit test; `tests/unit/platform/deploy-scripts.test.ts:125-135` | No (guards only) |
| P8 (built) | **Staff and regulator seats get their own seed password**, kept out of the investors' book **As built, 19 Oct 2026:** `SEED_STAFF_PASSWORD` is the password of the six T&E staff and regulator seats (chosen by organisation type in `db/seed/demo-set.ts`); off loopback it must be set, 16 characters or more, not the local default, and different from `SEED_PASSWORD`; on loopback an unset one equals the seat password, so local tests and walkthroughs behave as before. The waitlist applicant moved from the investors' book to the staff sheet, since only compliance acts on it. 13 e2e journeys and two fixtures still type the local default, so they would not follow a custom `SEED_STAFF_PASSWORD` set on the dev machine. | `db/seed/demo-set.ts`, `db/seed/auth.ts`, `scripts/credentials-book.ts`, `scripts/walkthrough.ts`, `e2e/fixtures/auth.ts` **Built:** NEW `db/seed/passwords.ts`, `db/seed/{demo-set,auth}.ts`, `scripts/credentials-book.ts`, `scripts/walkthrough.ts`, `e2e/fixtures/auth.ts`. | S–M | the e2e sign-in fixtures | No (it narrows access). Only if investors get the book (F4) |

Optional in phase 1: **O1** `pnpm walkthrough --repark` on a hosted database (`scripts/walkthrough.ts:72-78` signs in as
`postgres`; S; a fresh seed pins the clocks itself, so a reset before each meeting does not need it). **O2** `AUDIT_SHIP=none`
in staging (`lib/jobs/audit.ts`, `scripts/env-check.ts`, `.env.example`, ADR; S–M; new cases beside
`tests/unit/jobs/audit-anchor.test.ts:45-52`; **Security**: a hardened tier ships to Object Lock today). **O3** the Staging
chip's words (`messages/{en,tr}/common.json:34`; S).

**Phase 2 — after funding, or earlier if one live path is wanted while still free**

| # | Change | Files | Size | Tests that move | Security |
|---|---|---|---|---|---|
| Q1 | Mail: Postmark's `send` (the request builders exist), or Resend (transport, Svix-signed verifier, bounce handler) | `adapters/real/mailer.ts:89-92`; Resend adds `lib/webhooks/verify/resend.ts`, a handler, `adapters/shared/http.ts`, the registry | S (Postmark) / M (Resend) | `tests/unit/mail/transport.test.ts`; Resend: `tests/perimeter/webhook-verifiers.test.ts:80`, `tests/db/webhook-inbox.test.ts` | No |
| Q2 | Sealing key: the KMS network half (after funding), or an env-held key with a previous-key rotation (to stay free) | `adapters/real/aws/kms.ts:54-59`; env key: `lib/crypto/envelope.ts:106-135`, `lib/env/secret.ts`, `scripts/env-check.ts:112`, `.env.example`, ADR, CONNECT LIST row 5, NEW rotate script | M | `tests/unit/crypto/envelope.test.ts:89-116`, `tests/db/outbox-sealed.test.ts:139-178`, `tests/db/secret-envelope.test.ts:105-108`, `tests/unit/mail/transport.test.ts:188-190` | **Yes** for the env key (ADR-0017 decision 9) |
| Q3 | Company domain proof by DNS over HTTPS | NEW `adapters/real/domain-proof.ts`, `adapters/shared/http.ts` (a `dns` rule), `adapters/index.ts`, NEW `tests/contract/dns` | M | `tests/perimeter/egress.test.ts`, CONNECT LIST row 37 | No (a new host under rule 8) |
| Q4 | An approver seat at T&E | `scripts/te.ts`, NEW action in `lib/actions/admin/`, `lib/actions/auth/trading-prohibition.ts` | M | new | No |
| Q5 | A `staff_review` admission basis (manual company review) | `lib/actions/auth/waitlist.ts`, `lib/actions/auth/create-tenant.ts:87`, a migration widening 0048, messages EN and TR | M | the waitlist tests | **Yes**: weakens SEC-040; counsel too |
| Q6 | Alerts without PagerDuty: the routing key optional; a small Slack-webhook or mail transport | `scripts/env-check.ts:164`, `adapters/real/pager.ts` | S | `tests/perimeter/env-names.test.ts` | No |
| Q7 | Blobs off AWS (R2 or B2): optional SSE-KMS and checksum header, a signing region, static-key credentials, allowlist hosts, lock handling | `adapters/real/aws/s3.ts`, `adapters/real/aws/credentials.ts`, `adapters/shared/http.ts:243-250` | M | `tests/unit/uploads/s3.test.ts:46, 64, 127-168`, `tests/unit/uploads/credentials.test.ts:21-24, 77` | **Yes**: static keys (ADR-0017 decision 9; `credentials.test.ts:77`) |

**Later — the production tier**

| # | Change | Files | Size | Tests that move | Security |
|---|---|---|---|---|---|
| L1 | A Postgres blob store for a tier that drops the mock schema (`ops.blob`) | NEW `adapters/real/pg-blobs.ts`, a migration, `adapters/index.ts` | M | new | No |
| L2 | The audit archive on B2 Object Lock | `adapters/real/aws/s3.ts` | M | `tests/unit/jobs/audit-anchor.test.ts`, `tests/db/audit-anchor.test.ts` | No (keeps write-once) |
| L3 | Production without the AWS names: the group required only with the real adapters and the audit switch | `scripts/env-check.ts:119-127` | S | `tests/perimeter/env-names.test.ts:178-192` | **Yes** |
| L4 | Connector identity if the app ever leaves Vercel (the OIDC token source) | `adapters/real/connectors/aws.ts`, `adapters/real/connectors/gcp.ts` | L | `tests/unit/connectors/keyless-connectors.test.ts` | Only if the host changes |

**Rows that need the founder's line: P3, P5, O2, Q2 (env key), Q5, Q7, L3.** P3 and P5 were answered on 19 Oct 2026 and are built.

## (f) The decisions

**Vercel's answer, 19 Oct 2026:** the founder asked Vercel Support in writing; Vercel accepted the investor demo on the Hobby (free) plan. Decision F1 is closed. The repository is `github.com/cagancaliskan/TnE` (private).

**ANSWERED, 19 Oct 2026:** host **Vercel Hobby**, after one written question to Vercel Support
about a pre-revenue investor demo, sent before the first meeting; the domain **`exchangeof.ai` is his** (Squarespace,
registered until 3 Sep 2028: $0); **index at launch** stays (`SITE_INDEXING=on`, the demo's seeded price pages included);
investors get **a sign-in sheet per meeting** (a fresh password at each reset; the T&E staff and regulator seats behind their
own password); **two-step off only in the all-mock demo**, by an explicit switch (P5); the deploy **without GitHub
Environments** for the demo phase (P3); **one site**. Defaults taken: a full reset before each meeting; e2e by hand before
meetings; the one "audit ship refused" row is expected; the repository stays private; counsel is asked about the seeded
provider name "Microsoft Azure (provider portal)".


Each line: my recommendation first. The runbook's decision numbers differ from these F numbers: its decisions 1 to 10 are F1
to F10, its decision 11 is F12, and it has no row for F11.

- **F1 — The host.** Vercel Hobby with the Worker clock, after one written question to Vercel Support: does a pre-revenue
  investor demo with a waitlist count as commercial? Vercel's fair-use page says: "Hobby teams are restricted to
  non-commercial personal use only." [V4] It defines commercial use as a deployment used for the financial gain of anyone
  involved in making it, paid staff and consultants included. Its examples include requesting or processing payment and
  advertising the sale of a product or service; donations are excluded; fundraising is not named either way; the page sends
  the unsure to Support [V4]. If Support says no, or does not answer before the first meeting: Vercel Pro (price not
  researched), or Oracle Always Free in Frankfurt (no commercial clause found; a card and a phone at signup; you run the server,
  TLS, patches and backups; capacity and idle reclamation risks) [O1, O2]. Cloud Run is third (a card, no hard cap, its custom
  domain mapping is Preview and not in Frankfurt) [G1, G6].
- **F2 — The domain.** `exchangeof.ai` is already registered (RDAP, 18 Oct 2026): 3 Sep 2026 to 3 Sep 2028, registrar
  Squarespace Domains LLC, registrant redacted [D3]. **Do you hold it?** If yes, the cost is $0 until the renewal on 3 Sep
  2028. DNS can stay at Squarespace (replace the apex A record and the `www` CNAME with what Vercel shows), or move to
  Cloudflare's free DNS by changing the nameservers at Squarespace. Moving the registration to Cloudflare Registrar is
  optional and not needed: it wants DNS on Cloudflare first and a domain at least 60 days old, so not before 2 Nov 2026
  [C8]. If no, the name is taken and a new name is needed: a decision, and every place that names the host changes. The $0
  path for the demo is the `*.vercel.app` address, with the later move costed in (c).
- **F3 — Indexing at launch.** Leave `SITE_INDEXING` unset while the demo seed serves. The sitemap lists `/series/<code>`
  for every published series, and with the demo seed those are the seeded series. Turn it on with the commercial build. You
  chose "index at launch" before saying the site is a demo: confirm once.
- **F4 — How investors get in.** One credentials book per meeting, made after that meeting's reset with a new password,
  listing the customer, provider and index seats; the T&E staff and regulator seats stay with you behind their own password
  (P8). The new password at each reset ends the previous book. The alternative: you drive every seat on your screen and hand
  out nothing. A separate set of seats per investor needs seed work and is not planned.
- **F5 — The reset between meetings.** A full reset before each meeting: export strangers' rows, truncate, reseed
  `walkthrough` with a new password, make the book (P7). It re-dates everything to that morning; a reseed on Saturday, Sunday
  or Monday before 09:00 UTC dates the set Friday (`docs/delivery.md`). Repark (O1) only matters when an older seed is reused.
- **F6 — CI e2e cadence.** The cheap lane on every push, and the deploy follows it. e2e and a11y by hand (`workflow_dispatch`)
  in the week before investor meetings, plus the full local gate on the Mac before each demo. Nightly e2e does not fit 2,000
  minutes (3,000–4,200 a month, researcher D).
- **F7 — Two-step in the demo (security).** Build P5: no two-step only in the staging tier with every adapter mocked and the
  switch set. Enrolling by hand per seat does not survive a reset.
- **F8 — The deploy without GitHub Environments (security).** Accept P3 for phase 1: you are the only pusher and phase 1 has
  no production. Environments and the reviewer return with phase 2.
- **F9 — One site or a separate demo site.** One site, as you described it. The alternative is a second free project at
  `demo.exchangeof.ai` with its own database: strangers' rows and an indexed landing on the apex, the demo apart and reset at
  will. It costs a second Vercel and Neon project and a deploy change. Vercel Hobby allows 200 projects [V1]; Neon Free's page states 20 GB across all projects and 10 branches per project, and no project count.
- **F10 — The audit-ship alert.** Live with the one expected "audit ship refused" row; skip O2.
- **F11 — Repository visibility.** Private. Public gives unlimited Actions minutes and Environments, but publishes the code
  and the seed's default password. The password sits in tracked files until P6 untracks them, and it stays in git history
  afterwards.
- **F12 — The seeded provider's name.** Ask counsel whether the provider seeded as "Microsoft Azure (provider portal)" may be
  shown to people outside the company; renaming it is a seed change.
- Still open from 18 Oct 2026: the "who we are" line and the operating company's name on the site.

## (g) What never changes

- **Stripe and iyzico per transaction: not confirmable from the plan.** `work/prod/PLAN.md`, the runbook, the CONNECT LIST and
  ADR-0017 §3 state no processor price, and no researcher read Stripe's or iyzico's pricing. The master brief's money notes model
  Stripe Connect per transaction (card about 2.9% + $0.30, ACH 0.8% capped at $5, a Connect payout 0.25% + $0.25), tagged
  [SOFT] (`work/brief/notes-money.md:153`). Any monthly or per-account fee: unverified. iyzico's prices: unverified. What is
  certain: the demo calls neither (`ADAPTER_PAYMENTS=mock`, no account), so they cost $0 until stage F. The cost of Stripe
  test mode and the iyzico sandbox (F22): unverified.
- **FX is already free.** TCMB's daily XML with ECB's cross-check, public, no key (ADR-0017 §3 decision 11; row 11
  live-ready). The demo keeps it a mock for the personal seat's sake.
- **The first-party e-signature has no vendor** (row 23, live-ready).
- Unchanged by this plan: hard rule 8 (no third party reaches the browser; one network path), the adapters and their stages
  B to J, the 157 migrations, the bootstrap, the expand-then-contract deploy that smokes before it promotes, the CONNECT LIST
  rule, and the founder's answers of 18 Oct 2026: the apex `exchangeof.ai` with `www` redirecting, the legal pages with the
  "Counsel is still reviewing" banner, the fees line "Not final", the budgets raised to measured + 5 %, the regulator blind to
  `core.two_step_recovery`, and `main` holding the work with no remote yet. "Index at launch" is asked again (F3).

## Where the reports disagree

- Neon Free storage: the mapper recalled 0.5 GB; researcher D read 1 GB per project on Neon's plans page. I trust D, who read
  the page today; the mapper had no web access.
- The jobs a walked transfer needs: researcher D listed seven; the mapper listed four from the code (`settlement_run`'s
  selection, the schedules). I trust the mapper: `execution_window`, for one, only fails late executions
  (`lib/jobs/transfers.ts:207-231`).
- `maxDuration` 300 on Hobby: the mapper was unsure; researcher H read a 300 s maximum [V6]. I trust H.
- GitHub Environments on a private Free repository: the mapper said "may need a paid plan"; researcher D read that Free allows
  them only on public repositories [GH3]. I trust D.
- Where the schedule lives: researcher H would keep it in the Worker (no app change); the mapper and researcher D put one
  `due` route in the app. I chose the app (P1): the schedule stays beside the code and its tests, and the lease stops double
  runs. The Worker-held table is the smaller app change if P1 slips.
- The commercial-use table in the codebase map was recalled from memory; the researchers' readings replace it.
- The domain: the first version of this page treated `exchangeof.ai` as possibly unregistered and priced a purchase at
  Cloudflare (about $160). The fact-check's RDAP lookup shows it registered since 3 Sep 2026 at Squarespace Domains [D3]; that
  replaces the first version.

## Not verified

- Whether Neon's Free plan may use Frankfurt; `tr-TR` among Neon's ICU locales; `SET LOCAL ROLE` through Neon's pooler; a
  `CREATEROLE` owner granting `INHERIT FALSE`. The first bootstrap (runbook step 9) proves or refuses all four.
- Neon Free's default compute range, and whether a 0.25 maximum can be set: its pages say only that Free supports computes up
  to 2 CU [N1, N2, N8]. The runbook sets and checks it (step 5, item 6).
- Whether Vercel Hobby allows a staged deploy (`--skip-domain`) and `promote`: no plan is named and no restriction found, an
  inference from silence. The first deploy (runbook step 11) proves it; the runbook has the fallback.
- The demo database's size after the seed; this app's cold start; the CPU per job call; billed CI minutes on GitHub's runner.
- GitHub behaviours the P4 lane stated from knowledge and not from the 18 Oct reading: that "Run workflow" appears only once `e2e.yml` is on the default branch, that `gh workflow run e2e.yml --ref <branch>` starts it, and that a push to a branch other than `main` or `staging` starts no `ci` run. The P1 lane did not re-read Vercel's note that a Hobby cron may fire anywhere in its hour; the daily `/api/jobs/due` is the safety net either way.
- The typecheck, the database tests and the e2e run of the P1 to P8 batch, which were still to be run when the batch was recorded here.
- A card at signup: no page read says one is needed; Vercel Hobby, Cloudflare Workers and Sentry do not say either way.
- Vercel's guidance on Cloudflare's proxy; Google's DoH host; PagerDuty Free's permanence; how many projects Neon Free allows
  (its page states 20 GB across all projects and 10 branches per project, and no count). Vercel Hobby allows 200 projects and
  50 domains per project [V1].
- Prices of Vercel Pro, Neon paid plans, GitHub paid plans, Stripe, iyzico, Stripe Invoicing and Paraşüt.
- Who holds `exchangeof.ai`: it is registered at Squarespace Domains and the registrant is redacted [D3].
- The hosted reset on Neon: truncation and reseed are proven on the local database only. So is the re-run of a seed that
  stopped half-way (it pins `ops.clock_override` first and removes it last); the runbook (step 10) gives the read-only check.

## Sources

Fetched by the researchers on 18 Oct 2026. The date is the page's own; "undated" when it shows none.

- **Vercel.** [V1] https://vercel.com/docs/plans/hobby (2026-09-14) · [V2] https://vercel.com/docs/cron-jobs/usage-and-pricing
  (2026-07-15) · [V4] https://vercel.com/docs/limits/fair-use-guidelines (2026-09-14) · [V5] https://vercel.com/legal/terms
  (last updated 1 Jun 2026) · [V6] https://vercel.com/docs/functions/limitations (2026-08-24) · [V7]
  https://vercel.com/docs/functions/configuring-functions/region (2026-08-11) · [V8] https://vercel.com/docs/instant-rollback
  (2026-07-07) · [V9] https://vercel.com/docs/deployments/promoting-a-deployment (2026-06-26) · [V11]
  https://vercel.com/docs/deployment-protection/usage-and-pricing (2026-09-15) · [V13] https://vercel.com/docs/fluid-compute
  (2026-08-24) · [V14] https://vercel.com/kb/guide/why-is-my-account-deployment-blocked (2026-10-02) · [V17]
  https://vercel.com/docs/domains/working-with-domains/add-a-domain (2026-09-16) · [V19]
  https://vercel.com/docs/deployment-protection (2026-09-15) · [V20] https://vercel.com/docs/cli/deploying-from-cli
  (2026-09-08)
- **Neon.** [N1] https://neon.com/pricing (undated) · [N2] https://neon.com/docs/introduction/plans (undated) · [N3]
  https://neon.com/docs/introduction/scale-to-zero (undated) · [N4] https://neon.com/docs/introduction/regions (undated) ·
  [N6] https://neon.com/terms-of-service (last updated 14 Oct 2026) · [N7]
  https://neon.com/docs/get-started/production-checklist (undated) · [N8] https://neon.com/docs/manage/computes (undated)
- **Cloudflare.** [C1] https://developers.cloudflare.com/workers/platform/limits/ (2026-10-12) · [C2]
  https://developers.cloudflare.com/workers/configuration/cron-triggers/ (2026-10-17) · [C3] https://www.cloudflare.com/terms/
  (2025-09-12) · [C4] search snippet of https://workers.cloudflare.com/ (undated) · [C5]
  https://developers.cloudflare.com/dns/zone-setups/full-setup/ (2026-08-14) · [C6]
  https://www.cloudflare.com/products/registrar/ (undated) · [C7]
  https://developers.cloudflare.com/registrar/get-started/register-domain/ (2026-04-24) · [C8]
  https://developers.cloudflare.com/registrar/get-started/transfer-domain-to-cloudflare/ (2026-04-24) · [R1]
  https://developers.cloudflare.com/r2/pricing/ (2026-10-01) · [R2] https://developers.cloudflare.com/r2/get-started/
  (2026-04-21) · [R3] https://developers.cloudflare.com/r2/buckets/bucket-locks/ (2026-04-30) · [DNS1] Cloudflare's DNS over
  HTTPS JSON endpoint `https://cloudflare-dns.com/dns-query` (researcher M; the documentation URL was not given)
- **cron-job.org.** [CJ1] https://cron-job.org/en/faq/ (undated) · [CJ2] https://cron-job.org/en/tos/ (undated)
- **GitHub.** [GH1] https://docs.github.com/en/billing/concepts/product-billing/github-actions (undated) · [GH2]
  https://docs.github.com/en/billing/reference/actions-runner-pricing (undated) · [GH3]
  https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments (undated)
- **Domain.** [D1] https://domainnamewire.com/2026/02/02/ai-domain-name-prices-going-up-20/ (2026-02-02, trade press) ·
  [D2] https://porkbun.com/tld/ai (undated) · [D3] RDAP
  https://rdap.identitydigital.services/rdap/domain/exchangeof.ai (database updated 2026-10-18T19:59Z), with `dig` for the
  nameservers and `curl` of https://exchangeof.ai, run by the fact-checker on 18 Oct 2026
- **Mail.** [M1] https://postmarkapp.com/pricing (undated) and Postmark's new-customer terms (effective 10 Dec 2024) ·
  [M2] https://resend.com/pricing (undated) and Resend's terms (updated 2026-08-27)
- **Monitoring.** [S1] https://sentry.io/pricing (undated) · [S2] https://docs.sentry.io/organization/data-storage-location/
  (undated) · [S3] Sentry's terms, §2.1 and §17 (researcher M; URL not given) · [U1] UptimeRobot's pricing page (2026-08-10)
  and terms §3 (researcher M; URL not given) · [U2] https://betterstack.com/pricing (undated) · [P1] PagerDuty's
  incident-management pricing page (undated; researcher M)
- **Storage and keys.** [B1] https://www.backblaze.com/cloud-storage/pricing (undated) · [B2]
  https://www.backblaze.com/sign-up/cloud-storage (undated) · [B3] https://www.backblaze.com/docs/cloud-storage-object-lock
  (2023-11-22) · [K1] https://aws.amazon.com/kms/pricing/ (© 2026) · [K2]
  https://docs.cloud.google.com/free/docs/free-cloud-features (2026-10-13) · [K3] https://azure.microsoft.com/en-us/free/
  (undated) · [K4] https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html (undated) · [T1]
  https://opentimestamps.org/ (undated)
- **Identity.** [I1] https://sumsub.com/pricing (undated) · [I2] https://docs.didit.me/getting-started/pricing (pricing checked
  2026-09-11), Didit's blog (2 Oct 2026) and Business Terms (23 Sep 2026)
- **Alternative hosts.** [O1] https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
  (undated, © 2026) · [O2] https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm (undated, © 2026) · [G1]
  https://docs.cloud.google.com/free/docs/free-cloud-features (2026-10-13) · [G6]
  https://docs.cloud.google.com/run/docs/mapping-custom-domains (2026-10-13)
- **The repository** (read on 18 Oct 2026): `vercel.json` (41 crons, 20 more often than daily), `.github/workflows/deploy.yml`,
  `.github/workflows/ci.yml`, `app/api/jobs/[kind]/route.ts`, `lib/auth/mfa.ts`, `lib/actions/admin/jobs.ts`,
  `scripts/db-reset.ts`, `scripts/walkthrough.ts`, `scripts/credentials-book.ts`, `db/seed/index.ts`, `app/robots.ts`,
  `app/sitemap.ts`, `docs/delivery.md`, `work/demo/demo-rebuild.sh`, `work/brief/notes-money.md`.
