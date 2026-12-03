# Go live — phase 1 (the public site), then phase 2 (accounts that complete)

One page, for the founder, in the order you do things. Written 18 Oct 2026 (go-live phase 1, lane B). It sits on top of
`deploy.md` (what the pipeline does), `rollback.md` (the way back) and the CONNECT LIST (`docs/connect-list.md`, what is
still a mock). No value goes in a file, a ticket or chat. Every variable below is a NAME. The few values written out are
the ones that are not secret: `staging` and `mock`.

## What phase 1 is

The public site on the real domain, in the **staging tier**: `APP_ENV=staging`, every adapter `mock`. It is the only tier
in which the code boots on a public address today. Production refuses a mock, and the real mail, key-store, identity,
payment and domain-proof adapters are not connected yet.

What works:

- The landing, `/method`, `/series`, `/contact`, the four legal pages, sign-in and sign-up, in English and Turkish.
- Every form stores its row. A contact message becomes a `core.lead`. A waitlist request becomes a
  `core.waitlist_entry`. A sign-up becomes an account that waits.
- You, as the first person at T&E, once step 11 is done.

What does not:

- **No mail leaves.** The mailer is the mock. It writes the row and delivers nowhere. A sign-up, a reset and a welcome
  all end there.
- **Nobody is approved.** An approved person is sent a sign-in link that never arrives. Do not approve anyone yet.
- Money, identity checks, documents and signatures are mocks.
- The Staging chip shows on signed-in pages. A stranger never sees it.

## The order

| # | Step | Where |
|---|---|---|
| 1 | Answer the decisions | here |
| 2 | The repository | GitHub |
| 3 | The database | Neon |
| 4 | The seven secrets | your terminal and password manager |
| 5 | The Vercel project | Vercel |
| 6 | DNS | your registrar |
| 7 | The deploy's secrets | GitHub Environment `staging` |
| 8 | Bootstrap the database | your terminal |
| 9 | The reference seed | your terminal |
| 10 | The first deploy | GitHub Actions |
| 11 | The first operator | the live site, then your terminal |
| 12 | Smoke it by hand | your terminal and a browser |
| 13 | The first 24 hours | Vercel logs |

Keep one terminal open from step 8 to step 11 and close it at the end. The values you paste live only in that shell.

## 1. The decisions

Answer in one line each. Only the first is needed to start.

| Decision | What it changes | Blocks the first deploy? |
|---|---|---|
| The canonical host: `exchangeof.ai` or `app.exchangeof.ai` | `BETTER_AUTH_URL`, the DNS records, and every passkey. A passkey belongs to its host, so a later change orphans them. | Yes |
| Index now, or at phase 2 | The switch `SITE_INDEXING`. It ships off: pages say `noindex`. Leave it unset until you say so. | No |
| The legal pages: show them with the banner "Counsel is still reviewing these texts" (18 of 38 sections pending), or hide the footer links until counsel delivers | A code change either way. | No |
| The fees line on `/method#fees`: close the rates, or keep "Not final" | Copy. | No |
| The regulator-visibility test (`tests/db/invariants.test.ts`): exempt `core.two_step_recovery`, or grant it by migration | CI. The deploy waits for a green `ci`, and `ci` runs that test. If it fails today, this blocks. | Yes, while it fails |
| The "who we are" line and the operating company's name on the site | Copy, and the name you give in step 11. | No |

## 2. The repository

1. Create a private repository on GitHub. The folder has no remote yet.
2. Get the work onto `main`. Today it sits on the branch `simplification`, mostly uncommitted. A push sends commits, not the
   folder. Then push `main`. Create `staging` locally and push it later, in step 10.

   ```
   git remote add origin git@github.com:<owner>/<repository>.git
   git push -u origin main
   git switch -c staging
   git switch main
   ```

3. Keep `main` as the default branch. **`deploy.yml` is read from the default branch**, even for a run that `ci` started on
   `staging`. A change under `.github/` reaches a `staging` deploy only once it is on `main`.
4. Settings → Environments → New environment → `staging`.
   - No required reviewer. It deploys by itself.
   - No branch restriction. A job started by another workflow runs on the default branch, so "staging only" would
     refuse it. The environment's secrets are the control.
5. Do not create `production` yet, and do not create the repository variable `DEPLOY_PRODUCTION`. Until you do, a push to
   `main` deploys nothing and asks nobody for approval.

The push of `main` starts `ci`. Nothing deploys from it.

## 3. The database (Neon)

1. Create one project in **AWS Europe (Frankfurt), `aws-eu-central-1`**. Postgres 17 (CI tests on 17).
2. Keep the default database and its owner role. Neon shows the owner's password once. Put it in your password manager.
3. Open "Connect". Note the database name, the owner's name, the host with `-pooler` in it and the host without.
4. Four URLs. Each is Neon's connection string with the user and password swapped.

   | Variable | Role | Endpoint | Goes in |
   |---|---|---|---|
   | `DATABASE_URL` | `app_login` | pooled (`-pooler` host) | Vercel |
   | `DATABASE_AUTH_URL` | `app_auth` | pooled | Vercel |
   | `DATABASE_MIGRATOR_URL` | `app_migrator` | direct | GitHub `staging`, and your shell in steps 8 and 9 |
   | `DATABASE_ADMIN_URL` | the owner | direct | GitHub `staging`, and your shell in step 8 |

   - The three `app_*` roles do not exist yet. Step 8 creates them with the passwords from step 4.
   - The migrator and admin URLs name the same server and database.
   - The app moves a URL to the pooled or direct endpoint by its role, and adds `sslmode=verify-full`. A host mix-up
     is corrected. A wrong user is refused, by name (`lib/db/urls.ts`).
5. **Do not add Neon's Vercel integration.** It writes the owner's URL into `DATABASE_URL`. The app refuses that on
   purpose.

## 4. The seven secrets

| Secret | Kind |
|---|---|
| `BETTER_AUTH_SECRET` | app |
| `REPORT_TOKEN_PEPPER` | app |
| `CRON_SECRET` | app |
| `UBO_NAME_KEY` | app |
| `DB_PASSWORD_APP_LOGIN` | database role |
| `DB_PASSWORD_APP_AUTH` | database role |
| `DB_PASSWORD_APP_MIGRATOR` | database role |

1. Make each one with its own run of `openssl rand -hex 32 | pbcopy`. That is 64 characters. The floor is 32.
2. Paste it into your password manager at once. Run the command again for the next one.
3. All seven are different. The app refuses to start if two of the four app secrets match.
4. Never in chat, a file, a ticket or the repository.

Where each goes:

| Name | Vercel (Production, as Config) | GitHub `staging` (secret) | Your shell |
|---|---|---|---|
| `BETTER_AUTH_SECRET`, `REPORT_TOKEN_PEPPER`, `CRON_SECRET`, `UBO_NAME_KEY` | yes | no | no (step 11 hands them over) |
| `DB_PASSWORD_APP_LOGIN`, `DB_PASSWORD_APP_AUTH`, `DB_PASSWORD_APP_MIGRATOR` | yes | yes | yes, in step 8 |

The same three passwords are the passwords inside `DATABASE_URL`, `DATABASE_AUTH_URL` and `DATABASE_MIGRATOR_URL`.

## 5. The Vercel project

### The plan

Create a **Pro** team. `vercel.json` holds 41 crons, among them one every minute and several every 15 and 30 minutes.
A Hobby project runs a cron once a day at most, and the deploy would fail. Vercel's limit is 100 crons per project on
every plan, so 41 fits (read on vercel.com/docs, 18 Oct 2026; CONNECT LIST row 43 closes with the dashboard).

### The project

Make the project from the terminal. **Do not use "Import Git Repository".** Vercel's own Git deploy would build every
push to `staging` and put it live, with no migration, no variable check and no smoke. The workflow is the only thing
that deploys.

```
pnpm dlx vercel@63.1.2 login
pnpm dlx vercel@63.1.2 link
```

Choose the team. "Link to existing project?" No. Pick a name. Directory `./`. Accept the Next.js settings it detects. If
it asks to connect the Git repository, say **no**. It writes `.vercel/project.json` (git ignores it). Two values in it
are secrets in the workflow: `orgId` is `VERCEL_ORG_ID` and `projectId` is `VERCEL_PROJECT_ID`.

If the project already has a repository connected: Settings → Git → Disconnect.

### The settings

- Node.js Version: 24.x (the number in `.nvmrc`).
- Production Branch: `staging`. It changes nothing for a CLI deploy. It keeps the record honest (ADR-0017 §3, deviation 6).
- Deployment Protection: **Standard Protection** with Vercel Authentication. Not "All Deployments": that closes your public
  domain too. Standard closes the staged deployment's own `vercel.app` address and leaves your domain open.
- Deployment Protection → Protection Bypass for Automation → create a secret. This is `VERCEL_AUTOMATION_BYPASS_SECRET`.
  The deploy's smoke sends it as a header to reach the staged address. Put it in your password manager. Do not
  regenerate it casually: that breaks earlier deployments.
- Settings → Domains → add the host from decision 1. If it is the apex, add `www` too, set to redirect to the apex.

### The variables

Settings → Environment Variables. **Production** only. There are no previews in phase 1.

**Choose the type Config for every one. Vercel's default is Secret.** `vercel pull` cannot read a Secret: the CLI writes a
placeholder. The deploy's variable check would then call a variable you set missing or weak, and step 11 could not hand
it to the first-operator command. Config values stay readable to people on your Vercel team. You are the only one. Revisit
this in phase 2.

| Name | Value |
|---|---|
| `APP_ENV` | `staging` |
| `ADAPTER_PROVIDERS` | `mock` |
| `ADAPTER_SECRETS` | `mock` |
| `ADAPTER_KYB` | `mock` |
| `ADAPTER_SANCTIONS` | `mock` |
| `ADAPTER_DOMAIN_PROOF` | `mock` |
| `ADAPTER_LIVENESS` | `mock` |
| `ADAPTER_ESIGN` | `mock` |
| `ADAPTER_PAYMENTS` | `mock` |
| `ADAPTER_INVOICING` | `mock` |
| `ADAPTER_MAILER` | `mock` |
| `ADAPTER_PAGER` | `mock` |
| `ADAPTER_FX` | `mock` |
| `ADAPTER_BLOBS` | `mock` |
| `ADAPTER_ATTESTATION` | `mock` |
| `BETTER_AUTH_URL` | `https://` and the host from decision 1. No path, no trailing slash. |
| `DATABASE_URL` | step 3 |
| `DATABASE_AUTH_URL` | step 3 |
| `DB_PASSWORD_APP_LOGIN`, `DB_PASSWORD_APP_AUTH`, `DB_PASSWORD_APP_MIGRATOR` | step 4 |
| `BETTER_AUTH_SECRET`, `REPORT_TOKEN_PEPPER`, `CRON_SECRET`, `UBO_NAME_KEY` | step 4 |

That is fourteen switches, `APP_ENV`, the app's address, two database URLs and seven secrets.

Leave these **unset**:

- `NODE_ENV`. Vercel sets it.
- `SITE_INDEXING`. Unset means `noindex`.
- `MOCK_CLOCK`. The app refuses to start with it on.
- `NEXT_PUBLIC_APP_URL`. `BETTER_AUTH_URL` wins. If you set it, it must be https.
- `PASSKEY_RP_ID` and `PASSKEY_ORIGIN`. Unset means the host of `BETTER_AUTH_URL`.
- Every `AWS_*`, `KMS_*`, `S3_*`, `POSTMARK_*`, `STRIPE_*`, `SUMSUB_*` name. Phase 2.

Optional now: `SENTRY_DSN` (CONNECT LIST row 35), `OPS_ALERT_TO`.

### The token

Account Settings → Tokens → create one for the team. Name it `github-deploy`. It goes to GitHub in step 7 and nowhere else.

### Check the names

From the repository folder, before the first deploy:

```
pnpm dlx vercel@63.1.2 pull --yes --environment=production
DOTENV_CONFIG_PATH=.vercel/.env.production.local pnpm env:check --tier staging
rm .vercel/.env.production.local
```

It prints names and verdicts, never a value. Every line must be `ok` or `optional`. Delete the pulled file after: it holds
every secret in plain text.

## 6. DNS

1. In the Vercel project, Settings → Domains shows the records. `pnpm dlx vercel@63.1.2 domains verify <host> --project <name>`
   prints them too. Use exactly those. An apex takes an A record. A subdomain takes a CNAME.
2. **No mail records in phase 1.** No SPF, DKIM, return-path or DMARC for this site. Mail DNS is stage D (`mail-dns.md`).
   Any MX record the domain already has for other mail stays as it is.
3. If the zone has a CAA record, allow `letsencrypt.org`. Vercel issues the certificate once DNS checks out.
4. Wait until Domains says the configuration is valid. The deploy can run before it. Its last step needs the domain to answer.

## 7. The deploy's secrets

GitHub → Settings → Environments → `staging`.

Secrets:

| Name | Comes from |
|---|---|
| `VERCEL_TOKEN` | step 5, the token |
| `VERCEL_ORG_ID` | `.vercel/project.json`, `orgId` |
| `VERCEL_PROJECT_ID` | `.vercel/project.json`, `projectId` |
| `DATABASE_MIGRATOR_URL` | step 3 |
| `DATABASE_ADMIN_URL` | step 3 |
| `DB_PASSWORD_APP_LOGIN` | step 4 |
| `DB_PASSWORD_APP_AUTH` | step 4 |
| `DB_PASSWORD_APP_MIGRATOR` | step 4 |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | step 5, Protection Bypass for Automation |

Variable (not a secret): `BETTER_AUTH_URL`, the same `https://` address as on Vercel.

The second step of `deploy.yml` stops the run and prints any missing name from the first eight secrets and the variable.
The ninth is not in that list. Without it the smoke of the staged deployment answers 401 and says why.

## 8. Bootstrap the database

Once per database. Every step is safe to run again. From the repository folder, at the commit you are about to deploy:

```
export DOTENV_CONFIG_PATH=/dev/null
export APP_ENV=staging
read -rs DATABASE_ADMIN_URL;       export DATABASE_ADMIN_URL
read -rs DATABASE_MIGRATOR_URL;    export DATABASE_MIGRATOR_URL
read -rs DB_PASSWORD_APP_LOGIN;    export DB_PASSWORD_APP_LOGIN
read -rs DB_PASSWORD_APP_AUTH;     export DB_PASSWORD_APP_AUTH
read -rs DB_PASSWORD_APP_MIGRATOR; export DB_PASSWORD_APP_MIGRATOR
```

Each `read -rs` waits. Paste the value from your password manager and press Return. Nothing shows. The first line keeps the
development `.env` in this folder from leaking into the run.

```
pnpm exec tsx scripts/db-bootstrap.ts --tier staging --dry-run
pnpm exec tsx scripts/db-bootstrap.ts --tier staging
```

It installs the extensions and the `tr_tr` collation, creates the three roles and sets their passwords (it refuses a weak
one), sets `app.env = staging` on the database, and runs every migration. It prints names and counts. The last line reads
`done`, the migration count and head, and `mock schema present`. Present is right in staging: the mock adapters run on it.
`--tier` and `APP_ENV` must say the same tier.

## 9. The reference seed

Same terminal.

```
SEED_SCENARIO=production CONFIRM_SEED_PRODUCTION=1 pnpm db:seed
```

- `SEED_SCENARIO=production` seeds the reference rows only: instrument rules, the cited list rates and price points, the
  licence tiers. No organisation, no person, no FX.
- `CONFIRM_SEED_PRODUCTION=1` is required for this scenario in every tier. Without it the seed refuses.
- `APP_ENV=staging` is already exported. It must be `staging`. `production` would be the wrong tier for this database.
- **Never run `pnpm db:seed` here without `SEED_SCENARIO=production`.** The default is the demo set: eight organisations,
  twenty people, accounts with one printed password. The staging tier does not refuse it. The first line of the log must
  say `the production reference set`.

It needs only `DATABASE_MIGRATOR_URL`.

## 10. The first deploy

1. Check the Vercel CLI pin. `npm view vercel version` names the newest release. `deploy.yml` pins `63.1.2`, which
   exists. To move the pin, change `VERCEL_CLI_VERSION` on `main`.
2. Push the branch:

   ```
   git switch staging
   git push -u origin staging
   ```

3. Actions → `ci`, then `deploy`. The deploy starts by itself once `ci` is green. A red `ci` means no deploy.
4. What `deploy` does, in order, and what stops it:

   | Step | If it stops |
   |---|---|
   | The Vercel CLI is pinned | `VERCEL_CLI_VERSION` is empty. |
   | The environment has what the deploy needs | The log names the missing secret or variable (step 7). |
   | Expand, then contract | A migration takes something away without a marker (`deploy.md`). |
   | `vercel pull`, then the variable check | The log names variables missing, weak or invalid. One you did set is a Secret: save it as Config (step 5). |
   | `vercel build` | The build failed. Nothing else has been touched. |
   | Migrate | A database URL or role password is wrong. Run step 8 again. |
   | Deploy, staged | The deployment exists but no domain points at it. |
   | Smoke of the staged deployment | 401: the bypass secret is missing or wrong. Anything else: read the lines. The site is not live yet. |
   | Promote | The domain moves to the deployment that passed. |
   | Smoke of the public origin | The domain, certificate or alias. The new deployment is already live. See rollback below. |

5. It is done when the run is green and the last line reads `healthy as staging`. Write the run id next to CONNECT LIST rows
   1 and 2. Do not change their status.

Why the smoke comes before the promote: a failed smoke leaves the previous deployment in front of people. The database
may be ahead by expand-only migrations, which the previous code tolerates.

## 11. The first operator

1. Open `https://<host>/en/signup`. Sign up with your own address and a password of 12 characters or more. No mail is
   sent. The account waits.
2. Make the operating organisation. The command runs as the app does, so it needs the app's secrets and all fourteen
   switches. Let Vercel hand them over without writing a file:

   ```
   export DOTENV_CONFIG_PATH=/dev/null
   pnpm dlx vercel@63.1.2 env run -e production -- pnpm te org create --type te_staff --name "<the operating company's name>" --first <your email> --country TR
   ```

   If your CLI has no `env run`, paste the names of step 5's table into the shell with `read -rs`, as in step 8, and run
   `pnpm te org create …` with `APP_ENV=staging` exported.

3. What to expect:
   - `te: created te_staff organisation <id> (<slug>); <email> holds its first seat and was told by mail`. "Told by mail"
     is the CLI's wording. In phase 1 the mock mailer holds the row. Nothing leaves.
   - **If it prints an error after the organisation was made**, the last step, the welcome mail, was refused. That happens
     when `ADAPTER_MAILER` is missing from its environment: a hardened tier names every switch. The organisation exists. Do
     not run the command again: it answers `staff_org_exists`. Sign in.
   - `first_person_no_account`: you have not signed up, or the address differs. `first_person_has_seat`: that person
     already holds a seat.
4. Sign in at `https://<host>/en/login`. You are the first person of the only operating organisation.
5. A second T&E seat has no path yet. That is phase 2.

## 12. Smoke it by hand

From a checkout of the deployed commit (the smoke compares the migration head with the checkout):

```
export DOTENV_CONFIG_PATH=/dev/null
pnpm exec tsx scripts/smoke.ts https://<host> --tier staging
```

It checks four things: `/api/health` says `ok`, tier `staging`, the database answered and the migration head matches;
`/en/login` renders with the house content-security policy; `/api/jobs/retention` answers 401 without the cron secret;
`/` redirects to a locale.

Then look:

- `curl -s https://<host>/api/health` shows `"tier":"staging"` and every adapter `mock`.
- A browser, signed out, English and Turkish: `/`, `/method`, `/series`, `/contact`, the four pages under `/legal/`,
  `/signup`, `/login`. No Staging chip.
- Send one message at `/contact` and one waitlist request with your own address. Each stores a row. Nothing is mailed.

## 13. The first 24 hours

| You see | It means | You do |
|---|---|---|
| `/api/health` says `degraded` | An adapter switch is missing or invalid. Pages that do not use it still serve. | Fix the Vercel variable. Run the deploy again. |
| `/api/health` answers 503 | The database did not answer within three seconds. | Neon: is the project awake? Check the `DATABASE_URL` role and password. Read the Vercel logs. |
| Every `/api/jobs/*` call answers 401 in the logs (`admin.jobs.cron_unauthorised`) | `CRON_SECRET` is missing, shorter than 32, or was changed after the deploy. The routes fail closed. | Set it on Vercel. Run the deploy again (GitHub → Actions → the last `deploy` run → Re-run all jobs). A changed variable reaches only new deployments. |
| Warnings `mail.outbox.unsealed` | Expected. A stored mail keeps its link masked until the key store exists (stage C). | Nothing. |
| The outbox grows. Its rows are marked sent. Their provider id is empty. | By design in phase 1. The mock mailer delivers nowhere. | Nothing. Stage D changes it. |
| One internal alert, "audit ship refused" | Expected until the audit bucket exists (stage C). The archive job reports `s3_unconfigured`. | Nothing. |
| The count of given-up mails rises | A mail failed eight times. | Read `last_error`. |

Counts, from your terminal, as the migrator (the shell of step 8, or paste the URL again). They show no address:

```
psql "$DATABASE_MIGRATOR_URL" -c "select count(*) as queued, count(sent_at) as marked_sent, count(failed_at) as given_up from ops.outbox_message"
psql "$DATABASE_MIGRATOR_URL" -c "select kind, status, count(*) from ops.job_run group by 1, 2 order by 1, 2"
```

In Vercel: the project's Logs, filtered to errors, and the Cron Jobs page. It lists all 41 with their last run.
Row 43 closes after a week with no missed run.

## Rollback

Code rolls back. The database does not (`rollback.md`: every migration is an expand, so the previous code runs on the new
schema).

- **Dashboard:** the project → Deployments → the deployment that was Current before this one → ⋯ → Instant Rollback.
- **Terminal:** `pnpm dlx vercel@63.1.2 rollback <deployment url>`. You are logged in from step 5.

Then run the smoke from a checkout of the commit you rolled back to. Expect one difference: the migration head (the
database is ahead). Revert the bad commit on `staging` and push, so the next deploy does not bring it back. Record both
deployment ids and the reason.

---

# Phase 2 — accounts that complete

Phase 2 is the move to `APP_ENV=production` with real adapters. Today it needs more than accounts. Several adapters are
shapes without a network call, and one is not built. Each item names its CONNECT LIST rows.

## The way a person completes sign-up

- [ ] **Keys and storage — AWS (stage C, F17).** KMS keys for secrets and documents, the documents bucket, the audit bucket
  with Object Lock, a role for Vercel to assume. Rows 3, 4, 5, 39. Switches `ADAPTER_SECRETS=real`, `ADAPTER_BLOBS=real`.
  Names `AWS_REGION`, `AWS_ROLE_ARN`, `KMS_KEY_ID_SECRETS`, `KMS_KEY_ID_DOCUMENTS`, `S3_BUCKET_DOCUMENTS`, `S3_BUCKET_AUDIT`,
  `S3_AUDIT_RETENTION_DAYS`. Mail depends on it: a link can only be sealed with a key, so a confirm or reset link
  cannot be sent before it.
- [ ] **Mail — Postmark and mail DNS (stage D, F18).** Rows 6, 7, 9, 34. Switch `ADAPTER_MAILER=real`. Names
  `POSTMARK_SERVER_TOKEN`, `POSTMARK_STREAM_TRANSACTIONAL`, `POSTMARK_STREAM_BROADCAST`, `POSTMARK_WEBHOOK_USER`,
  `POSTMARK_WEBHOOK_PASSWORD`, `MAIL_FROM_ADDRESS`, `MAIL_REPLY_TO`. The DNS records are `mail-dns.md`. The Postmark calls are
  not written yet: the account and the code arrive together.
- [ ] **An approver seat path at T&E.** New work. Today no code adds a second staff seat, so nobody but you can approve.
- [ ] **Proof of who a company is** — one of two. The domain-proof adapter (row 37, `ADAPTER_DOMAIN_PROOF`, not built), or
  the registry path through Sumsub (stage E, F21, rows 12 to 15: `ADAPTER_KYB`, `ADAPTER_LIVENESS`, `ADAPTER_SANCTIONS`).

## Before production boots

Production refuses a mock, and the smoke fails while any adapter reads `refused`. So all fourteen switches leave `mock`.

- [ ] Payments (stage F, F22): rows 17 to 20, `ADAPTER_PAYMENTS`. Invoicing (stage G, F23): rows 21 and 22, `ADAPTER_INVOICING`.
- [ ] Connectors and attestation (stage H, F24): rows 25 to 33, `ADAPTER_PROVIDERS`, `ADAPTER_ATTESTATION`.
- [ ] Pager (F19, F20): rows 9 and 10, `ADAPTER_PAGER`, and `OPS_ALERT_TO`, which production requires.
- [ ] Two are one switch each: `ADAPTER_FX=real` (row 11) and `ADAPTER_ESIGN=first_party` (row 23).
- [ ] Sentry (row 35, F15), `SENTRY_DSN`, which production requires. The status page (row 36, F16).
- [ ] Counsel's texts (F31): the legal pages (row 38), KVKK, İYS (row 8).

## The switch

- [ ] A second Vercel project and a second Neon project for production (ADR-0017 §3 decision 13). The public domain moves
  to it. The phase-1 project keeps a `staging.` address. Pending your line: flipping the phase-1 project in place instead.
- [ ] GitHub Environment `production`: you as the required reviewer, branch `main`, its own secrets and `BETTER_AUTH_URL`.
- [ ] `APP_ENV=production` and the real switches on the production project. `pnpm env:check --tier production` is all `ok`.
- [ ] `APP_ENV=production pnpm exec tsx scripts/db-bootstrap.ts --tier production`, then
  `SEED_SCENARIO=production CONFIRM_SEED_PRODUCTION=1 APP_ENV=production pnpm db:seed`, then `pnpm te org create` for T&E.
- [ ] The repository variable `DEPLOY_PRODUCTION` set to `1`. Merge `staging` into `main`. Approve the production job.
- [ ] `SITE_INDEXING=on` on the production project, when you have said index. Run the deploy again.
- [ ] Every cron runs for a week with no missed run (row 43). Record the Vercel dashboard export.
