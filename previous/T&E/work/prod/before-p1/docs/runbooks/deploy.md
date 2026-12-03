# Deploy — putting a commit on staging or production

One page, for whoever ships (CONNECT LIST rows 1 and 2; ADR-0017 §3 decision 13; plan "PART 3", Platform). Written in
Round 4 · Part 3 · Stage A (lane L8, 12 Oct 2026); first run in stage B, once the founder has the GitHub Environments
(F11), the two Vercel projects (F12) and the two Neon projects (F13). No step puts a key in a file, a ticket or chat:
every value goes into the GitHub Environment or the Vercel project it belongs to.

**See also: `go-live.md`**, the founder's first-day order (18 Oct 2026): phase 1 puts the staging tier on the public
domain, phase 2 is the move to production. It names every account, secret and command in the order you do them. This page
is what the pipeline does; that one is what you do.

## The shape

`.github/workflows/deploy.yml` runs after `ci` passes on a push to `main` (production) or `staging` (staging). Since
go-live phase 1 (18 Oct 2026) the smoke comes BEFORE the domain moves:

1. **Approval** — production only: the `production` GitHub Environment's required reviewer (the founder) approves the
   job. Staging's environment has no reviewer and deploys by itself. A push to `main` starts the job only once the
   repository variable `DEPLOY_PRODUCTION` is `1` (phase 2).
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
   sends the project's Protection Bypass for Automation secret (`VERCEL_AUTOMATION_BYPASS_SECRET`, a GitHub Environment
   secret) as the `x-vercel-protection-bypass` header. A failure stops the run with the domain where it was.
7. **Promote** — `vercel promote <staged url>`: the domains move to the deployment that passed, with no rebuild.
8. **Smoke the public origin** — the same script against `BETTER_AUTH_URL`: the domain, certificate and alias. If only this
   fails the new deployment is already live: go to `rollback.md`.

Why a staged production deployment and not a preview: a preview reads the Preview environment's variables, a production
deployment the Production ones. The smoke must test the variables the promoted deployment will serve on, and the deployment
it tests is the one that is promoted.

## Before the first deploy of a tier (once)

1. **GitHub Environments** `staging` and `production` (F11). Production gets the founder as required reviewer and
   "deployment branches: `main` only"; staging gets no reviewer and NO branch restriction (a `workflow_run` job runs on the
   default branch, so "staging only" would refuse it; the environment's secrets are the control). Secrets in each:
   `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (that tier's project), `DATABASE_MIGRATOR_URL` and
   `DATABASE_ADMIN_URL` (that tier's Neon DIRECT endpoint), `DB_PASSWORD_APP_LOGIN`, `DB_PASSWORD_APP_AUTH`,
   `DB_PASSWORD_APP_MIGRATOR` (each `openssl rand -hex 32`), and `VERCEL_AUTOMATION_BYPASS_SECRET` (the project's Protection
   Bypass for Automation secret: without it the smoke of the staged deployment answers 401). Variable (not secret):
   `BETTER_AUTH_URL`, the tier's public https origin. Repository variable: `DEPLOY_PRODUCTION=1` only when production is
   to deploy (phase 2). `deploy.yml` is read from the default branch: change it on `main` first.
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

Merge to `staging`; watch the run; read both smoke lines (the staged deployment's, then the public origin's). Then, once
production exists (`DEPLOY_PRODUCTION=1`), merge `staging` into `main`; approve the production job when GitHub asks; read
the smoke lines; record the run id on CONNECT LIST rows 1 and 2 the first time.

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
