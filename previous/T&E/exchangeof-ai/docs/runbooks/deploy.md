# Deploy — putting a commit on staging or production

One page, for whoever ships (CONNECT LIST rows 1 and 2; ADR-0017 §3 decision 13; plan "PART 3", Platform). Written in
Round 4 · Part 3 · Stage A (lane L8, 12 Oct 2026). Changed on 19 Oct 2026 for the free stack (`work/prod/FREE-STACK.md`
P3 and P4, the founder's "Yes, for the demo phase"): the deploy has **no GitHub Environments** and reads **repository
secrets**, and **e2e and accessibility left `ci`** for a workflow you start by hand. The first run is `go-live.md` step 11,
with one Vercel project and one Neon project. No step puts a key in a file, a ticket or chat: every value goes into the
GitHub repository's secrets or the Vercel project it belongs to.

**See also: `go-live.md`**, the founder's first-day order (18 Oct 2026): phase 1 puts the staging tier on the public
domain, phase 2 is the move to production. It names every account, secret and command in the order you do them. This page
is what the pipeline does; that one is what you do.

## The shape

`.github/workflows/deploy.yml` runs after `ci` passes on a push to `main` (production) or `staging` (staging). **`ci` is
the cheap lane since 19 Oct 2026: gates, tr-denylist, unit, db, db-tr-locale and redaction. e2e and accessibility are not
in it, so a deploy does not wait for them** (see "e2e and accessibility, by hand" below). Since go-live phase 1 (18 Oct
2026) the smoke comes BEFORE the domain moves:

1. **The gate** — nobody approves a deploy. GitHub Free has no protected environments for a private repository, so the job
   has no `environment` key and no required reviewer. A push to `staging` starts it by itself once `ci` is green. A push
   to `main` starts it only once the repository variable `DEPLOY_PRODUCTION` is `1`, and that is phase 2: read "Phase 2"
   below before you set it.
2. **Expand, then contract** — `pnpm exec tsx scripts/migration-lint.ts --pending` reads which migrations the target has
   not applied and refuses a drop, rename, retype or tightening that is not marked `-- contract-after: NNNN <why>` with
   an expand step already applied. The old code runs on the new schema for minutes during a deploy and for longer after
   a rollback: a migration may only take away what no shipped code uses.
3. **Pull, check, build** — `vercel pull` (the project's Production variables), then `pnpm env:check --tier <tier>` on the
   pulled file (names only; it stops the run before anything is touched), then `vercel build --prod`. None of the three
   has a side effect, so they come first.
4. **Migrate** — `pnpm db:migrate` on the DIRECT endpoint as `app_migrator`; roles and passwords as the database owner
   (`DATABASE_ADMIN_URL`). `sslmode=verify-full` is added by `lib/db/urls.ts`. The previous deployment still serves, which
   expand-only makes safe.
5. **Stage** — `vercel deploy --prebuilt --prod --skip-domain`: a production deployment that runs on the Production
   variables and serves no domain. The CLI's last stdout line is its URL; the job reads it.
6. **Smoke the staged deployment** — `pnpm exec tsx scripts/smoke.ts <staged url> --tier <tier>`: `/api/health` is `ok` in
   the right tier at the checkout's migration head; `/en/login` renders with `connect-src 'self'`; the job routes refuse a
   caller without the cron secret; `/` lands on a locale. Deployment Protection closes the staged address, so the smoke
   sends the project's Protection Bypass for Automation secret (`VERCEL_AUTOMATION_BYPASS_SECRET`, a repository secret) as
   the `x-vercel-protection-bypass` header. A failure stops the run with the domain where it was.
7. **Promote** — `vercel promote <staged url>`: the domains move to the deployment that passed, with no rebuild. Vercel's
   pages do not say whether Hobby allows a staged deploy or `promote`; the first deploy proves it. If Vercel refuses
   either, nothing has gone live: the fallback is in `go-live.md` step 11 (item 5) and, as a comment, in `deploy.yml`
   above the staging step. It is not active code.
8. **Smoke the public origin** — the same script against `BETTER_AUTH_URL`: the domain, certificate and alias. If only this
   fails the new deployment is already live: go to `rollback.md`.

Why a staged production deployment and not a preview: a preview reads the Preview environment's variables, a production
deployment the Production ones. The smoke must test the variables the promoted deployment will serve on, and the deployment
it tests is the one that is promoted.

## Before the first deploy of a tier (once)

1. **GitHub repository secrets and variables** (`go-live.md` step 8; Settings → Secrets and variables → Actions). There are
   no Environments: GitHub Free offers them to public repositories only (FREE-STACK F8 and F11), so the names are the ones the workflow
   always used and only the place changed. Repository secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (the
   project's), `DATABASE_MIGRATOR_URL` and `DATABASE_ADMIN_URL` (the Neon DIRECT endpoint), `DB_PASSWORD_APP_LOGIN`,
   `DB_PASSWORD_APP_AUTH`, `DB_PASSWORD_APP_MIGRATOR` (each `openssl rand -hex 32`), and `VERCEL_AUTOMATION_BYPASS_SECRET`
   (the project's Protection Bypass for Automation secret: without it the smoke of the staged deployment answers 401).
   Repository variable (not secret): `BETTER_AUTH_URL`, the public https origin. Leave the repository variable
   `DEPLOY_PRODUCTION` unset: it is for phase 2 only. `deploy.yml` is read from the default branch: change it on `main`
   first.
2. **Vercel project** (F12): region `fra1` is in `vercel.json`; the staging project's production branch is `staging`.
   Make the project with `vercel link`, never by importing the repository: Vercel's own Git deploy would put every push
   live with no migration, no variable check and no smoke. Deployment Protection: Standard (not "All Deployments", which
   closes the public domain). Paste the runtime variables into the project (Production environment) **as Config, not
   Secret** (`vercel pull` cannot read a Secret, and the workflow's `env:check` runs on the pulled file):
   `APP_ENV` (`staging` or `production`),
   `DATABASE_URL` (the POOLED endpoint as `app_login`), `DATABASE_AUTH_URL` (pooled, `app_auth`), the app secrets, every
   `ADAPTER_*` switch said out loud (`mock` for a vendor not connected yet; production refuses `mock`), `SENTRY_DSN` when
   F15 has it. Previews: Deployment Protection on; Neon's integration gives each preview its own branch, and
   `lib/db/urls.ts` builds the preview's URLs from `PGHOST*` with the app's own roles — set the three `DB_PASSWORD_APP_*`
   on the Preview environment too.
3. **Check the names** (never the values) for the tier, from a shell that has the tier's variables:
   `pnpm env:check --tier production`. Every line must be `ok` or `optional`. The workflow runs the same check on the
   pulled Production variables (`DOTENV_CONFIG_PATH=.vercel/.env.production.local pnpm env:check --tier <tier>`) before it
   builds; `go-live.md` step 6 ("Check the names") shows the by-hand form.
4. **Bootstrap the database** once, from a trusted machine with the tier's `DATABASE_ADMIN_URL`,
   `DATABASE_MIGRATOR_URL` and `DB_PASSWORD_APP_*` in its environment:
   `APP_ENV=production pnpm exec tsx scripts/db-bootstrap.ts --tier production --dry-run`, then without `--dry-run`.
   It installs the extensions and the `tr_tr` collation, creates the roles and sets their passwords (refused when weak),
   sets `app.env` on the database, migrates, and in production leaves no `mock` schema. It prints names and counts only.
5. **The reference set**, once, for a database that serves the public (production; and the staging tier on the public
   domain in go-live phase 1, with `APP_ENV=staging`):
   `SEED_SCENARIO=production CONFIRM_SEED_PRODUCTION=1 APP_ENV=production pnpm db:seed` — the instrument rules, the cited
   list rates and price points, the licence tiers; no organisation, no person, no synthetic FX. Never without
   `SEED_SCENARIO=production`: the default scenario is the demo set, and the staging tier does not refuse it. Then
   `pnpm te org create` for the first real organisation (`go-live.md` step 10 and Phase 2 "The switch" say what to expect under the mock mailer).
6. **Confirm the Vercel CLI pin** in `deploy.yml` (`VERCEL_CLI_VERSION`, 63.1.2 as of 12 Oct 2026 from `npm view vercel
   version`; re-pin to that day's version if it moved), commit, and push to `staging` first. The job refuses an empty pin.

## Every deploy

Run e2e by hand first when the change is large or a meeting is near (next section). Push to `staging`; watch `ci`, then
`deploy`; read both smoke lines (the staged deployment's, then the public origin's). There is nothing to approve. The first
time, record the run id on CONNECT LIST rows 1 and 2. Production is phase 2: read "Phase 2" before you touch
`DEPLOY_PRODUCTION`.

## e2e and accessibility, by hand

`.github/workflows/e2e.yml` is the job that used to sit in `ci.yml`: a Postgres service, Playwright's Chromium,
`pnpm test:e2e` (English and Turkish), then `pnpm test:a11y`. A failure uploads the traces for 7 days. It starts by
`workflow_dispatch` only. **A deploy does not wait for it and a run of it does not start a deploy.**

- **Why it left `ci`.** GitHub Free gives a private repository 2,000 minutes a month. The old full `ci` took about 145–200
  billed minutes a push, so 10 to 13 pushes used the month, and the deploy waited about two hours. The cheap lane takes
  about 45–60. Both figures are researcher D's estimates of 18 Oct 2026, not measured. The e2e job alone is about 100–140
  (the difference; the same as D's nightly sum of 3,000–4,200 a month divided by 30).
- **The sum for a month** (mine, from those figures): a run before each meeting, say 4, is about 400–560. A weekly run is 4
  or 5 runs, about 400–700. Ten pushes of the cheap lane are about 450–600. A month with a weekly run and ten pushes is about
  850–1,300, under 2,000. A nightly run is 3,000–4,200 and does not fit. A failed or re-run job counts again, and a partial
  minute rounds up. With no payment method on file, Actions stop when the minutes run out and nothing is billed; Settings →
  Billing shows the count.
- **When.** In the week before an investor meeting, after a change that touches a journey, and before you push a large change
  to `staging`. Plus the full local gate on the Mac before each meeting (FREE-STACK F6). Not on every push.
- **How.** Actions → `e2e` → Run workflow → pick the branch. Or `gh workflow run e2e.yml --ref <branch>`. The button
  appears once `e2e.yml` is on `main`. It runs on whatever branch you pick, and any branch works: a push to a branch other
  than `main` or `staging` starts no `ci` run (unless a pull request is open), so a throwaway branch costs the e2e run and
  nothing else.
- **In what order.** The deploy will not wait, so run it on the commit you are about to deploy and push that commit to
  `staging` once it is green. A red e2e after a deploy is a reason to roll back (`rollback.md`), not something the pipeline
  does for you.
- **What a green `ci` does not prove.** `ci` has the gates, the unit and database tests and the redaction check. It has no
  browser. Between a green `ci` and the live site stand the smoke of the staged deployment and the smoke of the public
  origin, which check health, the sign-in page, the job routes and the locale redirect, and nothing else.
- **An optional weekly run** is written in `e2e.yml` and commented out. Remove the `#` from its two lines to turn it on. It
  runs on `main`, in UTC.

## Accepted by dropping Environments (FREE-STACK P3 and F8)

The founder accepted this for the demo phase, on 19 Oct 2026. It is the whole list.

- **No required reviewer.** A green `ci` on `staging` deploys. In phase 1 there is no production, and you are the only pusher.
- **Repository-wide secrets.** Every workflow in the repository can read a repository secret (`go-live.md` step 8). So
  `ci.yml` and `e2e.yml` read no secret and must stay that way, and only you push. Keep the repository private and give
  nobody write access.
- **One set of secrets, one project.** The set belongs to the staging project and its database. There is no second set for
  production (see "Phase 2").

What still keeps a secret out of the log: every secret reaches the job through `env`, never through the text of a `run`
script, and GitHub masks the values it holds; the check at the top of the job prints names only; `env:check` prints names
only; the smoke sends the bypass secret to the origin it checks and prints nothing of it; the checkout does not persist
its credentials; the job's token can read the repository and nothing else (`permissions: contents: read`).

## Phase 2: production, and Environments back

Do these in this order, and only then set `DEPLOY_PRODUCTION` to `1` (`go-live.md`, "The switch"). Environments for a private
repository need a paid GitHub plan, or a public repository (FREE-STACK F11).

1. Make the `production` and `staging` Environments. Production: you as the required reviewer, "deployment branches: `main`
   only", and its own values for every secret above and for `BETTER_AUTH_URL`. Staging: no reviewer and NO branch
   restriction (a `workflow_run` job runs on the default branch, so "staging only" would refuse it). Move the staging values
   into `staging`, then delete the repository-level copies, so that nothing falls back to them.
2. Put the key back in `deploy.yml`, on `main`, between `timeout-minutes` and the job's `env`:

   ```
       environment:
         name: ${{ github.event.workflow_run.head_branch == 'main' && 'production' || 'staging' }}
         url: ${{ vars.BETTER_AUTH_URL }}
   ```

   That is the block the file had before 19 Oct 2026 (it is in git history).
3. Only then set the repository variable `DEPLOY_PRODUCTION` to `1`. Until step 1 is done, a push to `main` with it set
   would deploy to the staging project and database, with the production tier's name.
4. Decide whether e2e goes back into the gate of the deploy (FREE-STACK F6): a `workflow_run` on `e2e` is one way, a job
   in `ci.yml` the other. With a paid plan the minutes allow it.

## The database pool on Vercel (why there is no `attachDatabasePool`)

Decided 12 Oct 2026 (Round 4 · Part 3 · Stage A, the SEAMS lane, item 10; orchestrator decision, pending the founder's
line): **`@vercel/functions` is not installed and `attachDatabasePool` is not called.** Its types (`@vercel/functions`
3.9.11, `db-connections/index.d.ts`, read from the registry's published files, nothing installed) take a `DbPool` that is
one of `PgPool | MySQLPool | MySQL2Pool | MariaDBPool | MongoDBPool | RedisPool | CassandraPool`, and it works by
duck-typing the pool's EVENTS — `on('release', …)` with `options.idleTimeoutMillis` for `pg`, connection events for the
others — to release idle clients before Fluid compute suspends the instance. Every member of those interfaces is
optional, so postgres.js's `sql` handle would even type-check, but it emits none of those events: the call would attach
to nothing and say nothing. So `lib/db/urls.ts` `poolOptions()` stays the stand-in: with `VERCEL=1` a pooled client is
closed after 5 s idle (`idle_timeout`, 20 s elsewhere) and recycled after 300 s (`max_lifetime`), and the runtime and
auth URLs go through Neon's `-pooler` endpoint. If the founder wants the literal call, the route is a `pg`-based pool
for the runtime connection — a driver change, not a flag — and then `attachDatabasePool(pool)` in `lib/db/client.ts`
under `VERCEL=1`.

## What it never does

It never runs `db:reset`, never seeds a demo scenario, never drops anything outside a reviewed contract migration, and
never prints a variable's value.
