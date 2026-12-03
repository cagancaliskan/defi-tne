# Lane B (sonnet) — the pipeline and the runbook, go-live phase 1 — 18 Oct 2026

Status: B1 to B4 done. Nothing started (no server, no port), nothing committed, no account made, no key written, no `.env`
value printed. `pnpm build`, typecheck, Playwright, `pnpm test`, `test:db`, vitest: none run. The gate's :3100 server and
Postgres (:5432) were on the machine and were not touched.

## Files

Changed (before-copies in `/Users/cagancaliskan/Desktop/T&E/work/prod/before/`, same relative paths):

- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/.github/workflows/deploy.yml` (B1)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/scripts/smoke.ts` (B1: `smokeHeaders()`, the optional bypass header, a 401 hint)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/tests/unit/platform/deploy-scripts.test.ts` (one new case for `smokeHeaders`; NOT run)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/runbooks/deploy.md` (B3: header link to go-live, the new shape, the corrected Environment rule, Config not Secret, the seed note)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/connect-list.md` (B3: rows 1 and 2, a "Phase 1" sentence appended to the Live proof cell; statuses and dates untouched; still 49 rows x 10 cells)

New:

- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/runbooks/go-live.md` (B2, 465 lines). No ownership row needed: `docs/runbooks/**` is Q-platform's; `scripts/smoke.ts` is already listed.
- `/Users/cagancaliskan/Desktop/T&E/work/prod/LANE-B.md` (this file)

`ci.yml`, `vercel.json`, `.env.example`, `env-check.ts` and every message file: unchanged.

## The new deploy order, and why

```
ci green on staging (or on main once DEPLOY_PRODUCTION=1)
→ (production only) reviewer approves
→ names check → checkout, install → migration-lint --pending
→ vercel pull → pnpm env:check --tier   (DOTENV_CONFIG_PATH=.vercel/.env.production.local; names only)
→ vercel build --prod
→ pnpm db:migrate  (direct URL)
→ vercel deploy --prebuilt --prod --skip-domain   (STAGED: runs, serves no domain; URL = last stdout line, validated as https://*.vercel.app)
→ smoke.ts <staged url> --tier   (VERCEL_AUTOMATION_BYPASS_SECRET as x-vercel-protection-bypass)
→ vercel promote <staged url> --timeout=5m
→ smoke.ts $BETTER_AUTH_URL --tier   (domain, certificate, alias)
→ on failure: a step that prints where things stand
```

- **Staged production + promote, not a preview and not "smoke a preview, then deploy `--prod`".** Chosen because it is
  Vercel's documented staging path (`--prod --skip-domain` then `vercel promote`, both read on vercel.com/docs today). A
  preview deployment reads the Preview variables, a production deployment the Production ones, so a preview smoke would
  test the wrong environment. And a second `--prod` deploy after a preview smoke would ship a different artifact than the
  one tested. Here the tested deployment IS the promoted one, with no rebuild.
- **Side-effect-free steps first** (pull, env check, build): a missing variable or a failed build stops the run before the
  database or the domain is touched. The order change (build before migrate) is safe: `redaction` in `ci` builds with no
  database.
- **Migrate before the smoke**, because the smoke compares the database head with the checkout. Safe while the old
  deployment still serves, because every migration is an expand.
- **`pnpm env:check --tier ${APP_TIER}`** runs on the pulled Production file. dotenv's `DOTENV_CONFIG_PATH` was probed
  with a scratch file: it loads that file and never overrides a name the job already holds.
- **`staging` is the phase-1 target.** `main` starts the job only when the repository variable `DEPLOY_PRODUCTION` is `1`
  (my addition: without it every push to `main` in phase 1 would ask the production reviewer to approve a run that then
  fails at the names check). The `production` environment reviewer is kept.
- smoke.ts has **no `--base` flag**: the origin is its first positional argument, which is what the workflow uses. I did
  not add a flag. The only change is an optional header, set only from `VERCEL_AUTOMATION_BYPASS_SECRET`, sent only to the
  origin being checked (`redirect: 'manual'`, so no redirect carries it), never printed.

## Things I found that change the brief or the plan

1. **`vercel pull` cannot read a Secret-type variable** (vercel.com/docs/cli/env: "For Secret variables whose values cannot
   be read from Vercel, the CLI … writes a placeholder"), and Vercel's default type for Production is now Secret. So
   `env:check` on the pulled file would call a Secret missing or weak. go-live.md tells the founder to save every runtime
   variable as **Config**; the workflow's failure message says why. Same reason `vercel env run` (step 11) needs Config.
2. **GitHub Environment "deployment branches: `staging` only" would refuse the deploy.** A `workflow_run` job runs on the
   default branch. deploy.md step 1 said "staging `staging` only"; corrected to no restriction. By reasoning from
   GitHub's documented `workflow_run` behaviour, not by running Actions: confirm on the first run.
3. **`deploy.yml` is read from the default branch** even for a `staging` run. A change to the workflow must reach `main`
   first. Stated in the workflow header, deploy.md and go-live.md.
4. **The Vercel project must not be connected to the repository through Vercel's Git integration**, or it would deploy every
   push straight to production, before the migration and with no smoke. go-live.md has the founder make the project with
   `vercel link` and answer no to "connect the repository". `vercel.json` `git.deploymentEnabled: false` would be a belt;
   not applied (not my file, and `tests/unit/jobs/crons.test.ts` reads it).
5. **Standard Protection closes the staged deployment's own address** and leaves production domains open (vercel.com/docs,
   Deployment Protection). "All Deployments" would close the public site: go-live.md says not to choose it.
6. **The plan says "the outbox growing with unsent mail". It does not.** With `ADAPTER_MAILER=mock` the minute job
   `outbox_dispatch` marks every row sent (`sent_at` set, `provider_message_id` empty) and delivers nowhere
   (`adapters/mock/mailer.ts`, `lib/mail/dispatch.ts`). A mail with a link is stored masked (`unsealed_reason`), because a
   hardened tier seals only with KMS (stage C). go-live.md says so. Admin Test tools do not exist in a hardened tier, so
   the founder's view is two `psql` count queries as the migrator.
7. **`pnpm db:seed` with no `SEED_SCENARIO` seeds the demo set on a staging database without any refusal** (only
   `APP_ENV=production` is refused). go-live.md says `SEED_SCENARIO=production CONFIRM_SEED_PRODUCTION=1`, with
   `APP_ENV=staging` exported (the confirmation is required for this scenario in every tier; `production` would be the
   wrong tier for this database), and "never without".
8. **The development `.env` leaks into every script** (`import 'dotenv/config'`; probed, by name only). The runbook has the
   founder `export DOTENV_CONFIG_PATH=/dev/null` for bootstrap, seed, `te` and the hand smoke.
9. **`pnpm te org create` imports `lib/auth/server.ts`, which reads `BETTER_AUTH_SECRET` at import**, so the CLI needs the
   app's whole environment, not only the database URL. Under a refused mailer (a hardened tier with `ADAPTER_MAILER`
   unset) the closing `enqueueOutbox` throws AFTER the organisation is committed; a re-run answers `staff_org_exists`.
   Under `ADAPTER_MAILER=mock` in staging it succeeds and prints "told by mail" while nothing leaves. go-live.md uses
   `vercel env run -e production -- pnpm te org create …` (documented, so no file; a manual fallback is written).
10. **Cron limit (your open question, answered from the docs):** 100 cron jobs per project on every plan; Hobby runs a cron
    once a day at most and fails the deploy on anything more frequent. 41 crons incl. `* * * * *` therefore need **Pro**,
    and fit. Row 43 still wants the dashboard read on the real project.
11. **Protection bypass (answered):** header `x-vercel-protection-bypass: <secret>` (query parameter exists, not used);
    the secret is made under Project → Deployment Protection → Protection Bypass for Automation; Vercel exposes it to
    deployments as `VERCEL_AUTOMATION_BYPASS_SECRET`; available on all plans. In the workflow it is an optional GitHub
    Environment secret read by the smoke step only.
12. **Phase 2 is bigger than accounts.** Production refuses `mock` for any adapter and `judgeHealth` fails the smoke while
    any adapter reads `refused`. So a production deploy needs all fourteen switches off `mock`, including ones whose
    adapter is a stub (mailer, secrets) or not built (domain proof, row 37). Written in the phase-2 checklist.

## Open questions for the founder

- Canonical host (apex or `app.`): the only decision that blocks the deploy; it also fixes every passkey's host.
- The regulator-visibility test (`tests/db/invariants.test.ts`): if it fails today, `ci` is red and the deploy never starts.
- Config instead of Secret for the Vercel runtime variables in phase 1: accept, or want Secrets and a different pre-build
  check (then `env:check` cannot run on the pulled file)?
- `DEPLOY_PRODUCTION` repository variable: keep (my addition), or drop it and accept the red `main` runs in phase 1?
- Vercel CLI pin: 63.1.2 exists on npm; the newest is 64.5.0 today. Left at 63.1.2 (deploy.md step 6 says re-pin on the
  first deploy day).
- Phase 2 shape: a second Vercel and Neon project with the public domain moving (ADR-0017 §3 decision 13, as written), or
  flipping the phase-1 pair in place. Written as the first, marked "pending your line".
- Optional guard: `git.deploymentEnabled: false` in `vercel.json`.

## Commands and results

- `pnpm lint:fmt` — clean, 1453 files.
- `pnpm lint:copy` — clean, 1498 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending.
- `npx eslint scripts/smoke.ts tests/unit/platform/deploy-scripts.test.ts` — exit 0; the test file clean; `scripts/smoke.ts`
  is outside ESLint's scope by the project's ignore pattern (warning only).
- `ts.transpileModule` syntax pass on both TypeScript files — ok. `smokeHeaders` evaluated alone: no header without the
  secret or with blanks, trimmed secret as `x-vercel-protection-bypass`.
- `deploy.yml`: PyYAML `safe_load` ok (it caught one real error, a `: ` inside a step name, fixed); no tabs; 16 steps; all
  three `uses:` still pinned by 40-character SHA; `bash -n` ok on each of the 13 `run` blocks; the URL capture was dry-run
  against fake CLI output (takes the last line, rejects a non-URL).
- `docs/connect-list.md` shape re-checked with the tests' own split: 49 rows, 10 cells each, statuses intact; no ` | ` in
  my sentences; nothing added to the "Switch / env names" cell that `env-names.test.ts` scans.
- `npm view vercel version` — 64.5.0; `npm view vercel@63.1.2 version` — 63.1.2.
- Vercel docs read on 18 Oct 2026: promoting-a-deployment, cli/deploy, cli/promote, cli/pull, cli/env, deployment-protection,
  protection-bypass-automation, cron-jobs/usage-and-pricing, sensitive-environment-variables.
- `lsof` before reporting: ControlCenter, rapportd, Docker's :5432, the Figma agent, and the gate's node :3100. Nothing of mine.

## Not run, for the orchestrator after the gate

- The Actions workflow itself, and any Vercel CLI command (flags are from the docs, not executed).
- vitest on: `tests/unit/platform/deploy-scripts.test.ts` (one new case), `tests/perimeter/debt-register.test.ts`,
  `tests/perimeter/connect-list.test.ts`, `tests/perimeter/env-names.test.ts`, `tests/unit/messages/living-docs.test.ts`
  (the last four read the connect list or the runbooks).
