# Go live — phase 1 (the investor demo), then phase 2 (after funding: the commercial build)

> **Superseded, 18 Oct 2026:** this page's first version (Vercel Pro, Neon, AWS KMS and S3 with Object Lock, Postmark,
> Sumsub) is replaced by the free stack. Why each service was chosen, its limits and its sources:
> `work/prod/FREE-STACK.md` in the T&E work folder, outside this repository.

One page, for the founder, in the order you do things. Rewritten 18 Oct 2026 for the free stack and the investor demo, and
corrected the same day after a fact-check. It sits on top of `deploy.md` (what the pipeline does), `rollback.md` (the way back) and the CONNECT LIST
(`docs/connect-list.md`, what is still a mock). No value goes in a file, a ticket or chat. Every variable below is a NAME.
The few values written out are the ones that are not secret: `staging`, `mock` and `on`.

## What phase 1 is

**The investor demo.** The site on its real domain, `exchangeof.ai`, in the **staging tier**: `APP_ENV=staging`, every
adapter `mock`. The domain is already registered, until 3 Sep 2028, at Squarespace Domains; whether you hold it is decision 2.
Staging is the only tier in which the code boots on a public address today: production refuses a mock. The database holds the
**demo set** (scenario `walkthrough`: 8 organisations, 20 people, one password), on the real date. Venture funds and angels
see the landing and the product itself.

What works:

- The landing, `/method`, `/series`, `/contact`, the four legal pages, sign-in and sign-up, in English and Turkish.
- The product, as the twenty demo seats: the register, the market, the desk, compliance, the provider portal, the index and
  the regulator's read.
- A transfer walked end to end: sell in one screen, buy in one sheet, the consent letter goes by itself, the provider says yes
  and records delivery, the settlement job pays the seller, the proof pack is sealed. The jobs run on a free clock (step 12).
- A stranger's contact message becomes a `core.lead`. A waitlist request becomes a `core.waitlist_entry`. A sign-up becomes an
  account that waits.

What does not:

- **No mail leaves.** The mailer is the mock. It writes the row and delivers nowhere.
- **Nobody outside the demo set is approved.** An approved person would be sent a sign-in link that never arrives.
- Money, identity checks, documents, signatures, invoices, FX and the provider connectors are mocks.
- **Admin › Test tools does not exist in the staging tier.** "Run every job now" and the demo clock are dev tools. The clock
  of step 12 moves a transfer; "Run now…" on Admin › Health › Job runs is the manual way.
- **A reset deletes strangers' rows.** The reset exports them first (step 15).

What investors see:

- The Staging chip ("Staging", "Test ortamı") on signed-in pages. A signed-out visitor never sees it.
- Addresses ending in `.example`.
- The mock vendor pages, when they add a card, a payout account or a new identity check.
- A payout account they add waits the real 24 hours before its first payout. The seeded ones do not.
- The provider seeded as "Microsoft Azure (provider portal)" (decision 11, counsel's line).

## The free stack

| Need | Service | The limit that bites |
|---|---|---|
| Hosting | Vercel Hobby, `fra1` | Non-commercial personal use only (decision 1). Crons once a day at most. 4 Active CPU-hours, 1M invocations and 100 GB a month; past one, that feature stops for up to 30 days. Logs kept 1 hour. |
| Database | Neon Free, Frankfurt | 100 compute-hours a month per project; the compute sleeps after 5 idle minutes; used up, it is suspended until the next month. 1 GB. 6 hours of history. |
| Jobs | A Cloudflare Worker cron | 5 triggers per account, 10 ms CPU a run. |
| CI | GitHub Free, private | 2,000 minutes a month. No Environments. |
| DNS and domain | `exchangeof.ai`, registered until 3 Sep 2028 at Squarespace Domains. DNS at Squarespace, or Cloudflare's free DNS | $0 if you hold the domain, until the renewal on 3 Sep 2028. If you do not, the name is taken (decision 2). |
| Errors, uptime | Sentry Developer (EU), UptimeRobot Free | 1 Sentry user. UptimeRobot every 5 minutes, status page on its own address. |
| Mail, keys, identity, payments, documents, audit archive | none: mocks, and Postgres | Phase 2. |

No page read says that anything above needs a card. The pages of Vercel Hobby, Cloudflare Workers and Sentry do not say
either way. Confirm at each signup.

## Before the first deploy (code)

> **Not built yet.** Owner: Claude, on your go. Each item is one change with its tests. Items marked **your line** change a
> security rule and wait for your one-line answer (decisions 7 and 8).
>
> - **P1 · `/api/jobs/due` and no crons in `vercel.json`.** Hobby refuses a deploy whose `vercel.json` holds a cron that runs
>   more than once a day, and 20 of today's 41 do. One route behind the same `CRON_SECRET` check as `/api/jobs/<kind>` runs
>   every job whose time has come since its last run, with a lease against double runs. The `crons` block leaves
>   `vercel.json`. Size M.
> - **P2 · The clock.** A Cloudflare Worker of about fifteen lines: every 30 minutes it calls `/api/jobs/due`; inside a
>   meeting window it calls the four jobs a walked transfer needs every minute. Size S. Step 12.
> - **P3 · The deploy without GitHub Environments.** GitHub Free offers Environments to public repositories only.
>   `deploy.yml` reads repository secrets instead, and keeps the `DEPLOY_PRODUCTION` gate. Size S. **Your line**: it drops
>   environment-scoped secrets and the production reviewer.
> - **P4 · The CI split.** The full `ci` costs about 150–200 of the 2,000 monthly minutes a push and holds the deploy about two
>   hours. e2e and accessibility move to their own workflow, run by hand; `ci` keeps the gates, unit, database and redaction
>   jobs, and the deploy follows it. Size M.
> - **P5 · Two-step in the demo tier.** In a hardened tier every walked seat but the provider engineer is held at two-step
>   enrolment on its first sign-in. One explicit switch turns that off, and only in the staging tier with every adapter
>   mocked. Size S. **Your line.**
> - **P6 · The credentials book out of git.** Today the book is written into `docs/demo-accounts.md`, which git tracks, and the
>   seed's default password is in the source. The book goes to a folder you name, outside the repository; the seed refuses the
>   default password off your own machine. Size S.
> - **P7 · The hosted reset.** One command that refuses any host and database it was not told about, refuses the demo clock,
>   exports strangers' contact and waitlist rows to a file outside the repository, truncates, migrates, reseeds `walkthrough`
>   and writes the book. It never drops a database. Size S–M.
> - **P8 · The staff seats' own password** (only if investors get the book, decision 4). The T&E staff and regulator seats
>   read strangers' rows; they get a second seed password that is not in the investors' book. Size S–M.
>
> Optional: repark on a hosted database (O1), an `AUDIT_SHIP=none` switch (O2, your line), the Staging chip's words (O3).

Each step below names the item it needs. Without P1 Vercel refuses the deploy; without P3 the deploy cannot read its
secrets on a private Free repository; without P5 no walked seat gets past sign-in.

## The order

| # | Step | Where |
|---|---|---|
| 1 | Answer the decisions | here |
| 2 | The code lands | Claude, on your go |
| 3 | The repository | GitHub |
| 4 | The secrets | your terminal and password manager |
| 5 | The database | Neon |
| 6 | The Vercel project | Vercel |
| 7 | The domain and DNS | Squarespace (or Cloudflare), Vercel |
| 8 | The deploy's secrets | GitHub repository secrets |
| 9 | Bootstrap the database | your terminal |
| 10 | The demo seed and the book | your terminal |
| 11 | The first deploy | GitHub Actions |
| 12 | The clock | Cloudflare |
| 13 | Watching it | Sentry, UptimeRobot |
| 14 | Smoke it and walk it once | your terminal and a browser |
| 15 | Before each meeting | your terminal, Cloudflare, the site |
| 16 | The first 24 hours | Vercel, Neon, your terminal |

Keep one terminal open from step 9 to step 10 and close it at the end. The values you paste live only in that shell.

## 1. The decisions

**Answered by the founder, 19 Oct 2026 (the demo):** host **Vercel Hobby**, after one written question to Vercel Support
about a pre-revenue investor demo, sent before the first meeting; the domain **`exchangeof.ai` is his** (Squarespace,
registered until 3 Sep 2028: $0); **index at launch** stays (`SITE_INDEXING=on`, the demo's seeded price pages included);
investors get **a sign-in sheet per meeting** (a fresh password at each reset; the T&E staff and regulator seats behind their
own password); **two-step off only in the all-mock demo**, by an explicit switch (P5); the deploy **without GitHub
Environments** for the demo phase (P3); **one site**. Defaults taken: a full reset before each meeting; e2e by hand before
meetings; the one "audit ship refused" row is expected; the repository stays private; counsel is asked about the seeded
provider name "Microsoft Azure (provider portal)".

**Answered by the founder, 18 Oct 2026:** the canonical host is **`exchangeof.ai`** (the apex; `www` redirects to it); the
legal pages **ship with the banner**; the fees line **keeps "Not final"**; the regulator is **exempt from recovery rows**
(`core.two_step_recovery`, the invariant test's one named exemption); the page-budget ceilings were **raised to measured +
5 %**; `main` holds the work and there is no remote yet. "Index at launch" was answered before the site became a demo, so it
is asked again below. Still open: the "who we are" line and the company's name.

Open for the demo. My recommendation comes first in each row.

| # | Decision | Recommendation | Blocks the first deploy? |
|---|---|---|---|
| 1 | The host | Vercel Hobby, after one written question to Vercel Support: does a pre-revenue investor demo with a waitlist count as commercial use? Hobby is for non-commercial personal use; Vercel's examples of commercial use include taking payment and advertising a product for sale; fundraising is not named. If Support says no: Vercel Pro, or Oracle Always Free (you run the server). | Yes |
| 2 | The domain: `exchangeof.ai` if it is yours, or the free `*.vercel.app` address | `exchangeof.ai` is already registered: 3 Sep 2026 to 3 Sep 2028, at Squarespace Domains, the owner's name hidden. **Is it yours?** If yes, use it: the cost is $0 until the renewal. DNS can stay at Squarespace, or move to Cloudflare's free DNS by changing the nameservers; moving the registration is optional and not needed (step 7). If no, the name is taken and you need a new one. That is a decision, and every `exchangeof.ai` on this page changes. The free address works for the demo; moving later changes `BETTER_AUTH_URL`, resets every session, orphans any passkey and changes the link investors hold. | Yes |
| 3 | Index at launch | **Leave `SITE_INDEXING` unset** while the demo seed serves: the sitemap lists every published series, and those are the seeded ones. On with the commercial build. Confirm once. | No |
| 4 | How investors get in | One book per meeting, made after that meeting's reset with a new password, listing the customer, provider and index seats. The staff and regulator seats stay with you (P8). Or: you drive every seat and hand out nothing. | No |
| 5 | The reset between meetings | A full reset before each meeting (step 15). | No |
| 6 | CI e2e cadence | The cheap lane on every push; e2e and accessibility by hand in the week before meetings; the full local gate on the Mac before each demo. | No (P4 does) |
| 7 | Two-step in the demo tier (security) | Build P5. | Yes |
| 8 | The deploy without GitHub Environments (security) | Accept P3 for phase 1. Environments and the reviewer return in phase 2. | Yes |
| 9 | One site, or a separate demo site at `demo.exchangeof.ai` | One site. A separate site keeps strangers' rows and an indexed landing apart from the demo, at the cost of a second project, database and deploy change. | No |
| 10 | The "audit ship refused" alert | Live with it (no O2). | No |
| 11 | The seeded "Microsoft Azure" provider shown outside the company | Ask counsel. Renaming it is a seed change. | No |

## 2. The code lands

Claude builds the items of "Before the first deploy (code)" on your go, each with its tests, and commits them on `main`. Your
lines for decisions 7 and 8 come first. Nothing is pushed: the repository has no remote until step 3.

## 3. The repository

1. Create a **private** repository on GitHub, on the Free plan. The folder has no remote yet.
2. Push `main`. The work is committed on it (18 Oct 2026: commits by layer on top of 20 September's, then the step-2 changes; the
   old branch `simplification` points at an earlier commit and can be deleted). Create `staging` locally and push
   it later, in step 11.

   ```
   git remote add origin git@github.com:<owner>/<repository>.git
   git push -u origin main
   git switch -c staging
   git switch main
   ```

3. Keep `main` as the default branch. **`deploy.yml` is read from the default branch**, even for a run that `ci` started on
   `staging`. A change under `.github/` reaches a `staging` deploy only once it is on `main`.
4. **No Environments.** GitHub Free offers them to public repositories only. After P3 the deploy reads repository secrets
   (step 8).
5. Do not create the repository variable `DEPLOY_PRODUCTION`. Until you do, a push to `main` deploys nothing.
6. Actions minutes: 2,000 a month on a private repository. Once they are used up, with no payment method on file, Actions
   stop; nothing is billed. Settings → Billing shows the count. Each push to `main` or `staging` is one `ci` run.

The push of `main` starts `ci`. Nothing deploys from it.

## 4. The secrets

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
5. The three database role passwords go into the database URLs in step 5.

One more, made fresh at every reset: **`SEED_PASSWORD`**, the password of every demo seat. Investors type it, so let your
password manager make a passphrase of 16 characters or more rather than hex. It never goes to Vercel, GitHub or Cloudflare.
After P8 the staff seats have a second one, under the name P8 gives it.

`SEED_PASSWORD` is a seed-only shell name. Only the seed and the walkthrough scripts read it (`db/seed/demo-set.ts`,
`scripts/walkthrough.ts`). `.env.example` lists it as a comment, beside `SEED_SCENARIO` and `SEED_RNG`; `pnpm env:check` does
not list it. Set it in your shell for the seed and nowhere else.

Where each goes:

| Name | Vercel (Production, as Config) | GitHub repository secret | Cloudflare Worker secret | Your shell |
|---|---|---|---|---|
| `BETTER_AUTH_SECRET`, `UBO_NAME_KEY` | yes | no | no | no |
| `REPORT_TOKEN_PEPPER` | yes | no | no | yes, steps 10 and 15: the seeded report link is hashed with it |
| `CRON_SECRET` | yes | no | yes, step 12 | no |
| `DB_PASSWORD_APP_LOGIN`, `DB_PASSWORD_APP_AUTH`, `DB_PASSWORD_APP_MIGRATOR` | yes | yes | no | yes, steps 9 and 15 |
| `SEED_PASSWORD` | no | no | no | yes, steps 10 and 15 |

The same three role passwords are the passwords inside `DATABASE_URL`, `DATABASE_AUTH_URL` and `DATABASE_MIGRATOR_URL`,
which step 5 builds.

## 5. The database (Neon Free)

1. Sign up. Neon asks for no card on Free. Create one project in **AWS Europe (Frankfurt), `aws-eu-central-1`**, Postgres 17
   (CI tests on 17). If the Free plan does not offer Frankfurt, stop and tell Claude: that was not verified. Then set the
   compute's size (item 6) before you go on.
2. Keep the default database and its owner role. Neon shows the owner's password once. Put it in your password manager.
3. Open "Connect". Note the database name, the owner's name, the host with `-pooler` in it and the host without.
4. Four URLs. Each is Neon's connection string with the user and password swapped. The three role passwords are the ones
   you made in step 4.

   | Variable | Role | Endpoint | Goes in |
   |---|---|---|---|
   | `DATABASE_URL` | `app_login` | pooled (`-pooler` host) | Vercel, and your shell in steps 10 and 15 |
   | `DATABASE_AUTH_URL` | `app_auth` | pooled | Vercel, and your shell in steps 10 and 15 |
   | `DATABASE_MIGRATOR_URL` | `app_migrator` | direct | GitHub, and your shell in steps 9, 10 and 15 |
   | `DATABASE_ADMIN_URL` | the owner | direct | GitHub, and your shell in steps 9 and 15 |

   - The three `app_*` roles do not exist yet. Step 9 creates them with the passwords from step 4.
   - The migrator and admin URLs name the same server and database.
   - The app moves a URL to the pooled or direct endpoint by its role, and adds `sslmode=verify-full`. A host mix-up
     is corrected. A wrong user is refused, by name (`lib/db/urls.ts`).
5. **Do not add Neon's Vercel integration.** It writes the owner's URL into `DATABASE_URL`. The app refuses that on purpose.
6. **Set the compute's size, and check it.** Neon's Free plan supports computes up to 2 CU, and its pages do not say what
   range a new project starts with. In the Neon console, open the project's compute settings and set the autoscaling range to
   **min 0.25 and max 0.25 CU**, or the smallest the console allows. Once the project exists, open the settings again and
   check that they read 0.25 and 0.25. If the console will not take 0.25, write down what it does take and tell Claude: the
   arithmetic below changes. What the free plan gives and what spends it:
   - 100 compute-hours a month for the project. At 0.25 CU that is 400 hours awake. At 2 CU it is 50.
   - The compute sleeps after 5 idle minutes and wakes in a few hundred milliseconds. **Every caller wakes it**: the clock,
     a visitor, an uptime check. At 0.25 CU a call every minute all month would spend about 180 compute-hours (at 2 CU, about
     1,440). That is why the clock ticks every 30 minutes and the uptime check reads a page that does not touch the
     database.
   - Used up, the compute is suspended until the next month, and the site answers 503.
   - 1 GB of storage. Documents live in it too (`mock.blob`).
   - 6 hours of history and one manual snapshot. The demo set is rebuilt by its seed. Strangers' rows are not: the reset
     exports them.

## 6. The Vercel project (Hobby)

### The plan

**Hobby**, on your personal account (decision 1). What it allows, as Vercel's pages read on 18 Oct 2026:

- **Non-commercial personal use only.** Vercel may shut a Hobby project down without notice. Ask Support first (decision 1).
- **Crons once a day at most.** A faster cron fails the deploy. P1 takes the crons out; the clock of step 12 runs the jobs.
- **A month: 4 Active CPU-hours, 1M function invocations, 100 GB of transfer.** Past any of them that feature stops until 30
  days have passed, and more cannot be bought. The way out is upgrading the account to Pro in the dashboard.
- Functions up to 300 seconds; the job routes are set to 300. One region: `fra1`.
- Runtime logs are kept for **1 hour**.
- Instant Rollback reaches the **previous** production deployment only.
- Standard Deployment Protection and Protection Bypass for Automation are on Hobby.
- **Staged deploys** (`--skip-domain`) and **`vercel promote`**: Vercel's pages name no plan and no restriction for them.
  Whether Hobby allows them is not stated. The first deploy (step 11) proves it, and step 11 has the fallback.

### The project

Make the project from the terminal. **Do not use "Import Git Repository".** Vercel's own Git deploy would build every
push to `staging` and put it live, with no migration, no variable check and no smoke. The workflow is the only thing
that deploys.

```
pnpm dlx vercel@63.1.2 login
pnpm dlx vercel@63.1.2 link
```

Choose your personal account as the scope. "Link to existing project?" No. Pick a name. Directory `./`. Accept the Next.js
settings it detects. If it asks to connect the Git repository, say **no**. It writes `.vercel/project.json` (git ignores it).
Two values in it are secrets in the workflow: `orgId` is `VERCEL_ORG_ID` and `projectId` is `VERCEL_PROJECT_ID`.

If the project already has a repository connected: Settings → Git → Disconnect.

### The settings

- Node.js Version: 24.x (the number in `.nvmrc`).
- Production Branch: `staging`. It changes nothing for a CLI deploy. It keeps the record honest (ADR-0017 §3, deviation 6).
- Deployment Protection: **Standard Protection** with Vercel Authentication. Not "All Deployments": that closes your public
  domain too. Standard closes the staged deployment's own `vercel.app` address and leaves your domain open.
- Deployment Protection → Protection Bypass for Automation → create a secret. This is `VERCEL_AUTOMATION_BYPASS_SECRET`.
  The deploy's smoke sends it as a header to reach the staged address. Put it in your password manager. Do not
  regenerate it casually: that breaks earlier deployments.
- Settings → Domains → add `exchangeof.ai` and `www.exchangeof.ai`, set to redirect to the apex. Only once decision 2 says
  the domain is yours (step 7 has the records). On the free address, skip this: the project's production `vercel.app` address
  is the host.

### The variables

Settings → Environment Variables. **Production** only. There are no previews in phase 1.

**Choose the type Config for every one. Vercel's default is Secret.** The CLI writes a placeholder for a Secret it cannot
read. Vercel documents that for `vercel env pull`; the page for `vercel pull` is silent on it, and the deploy relies on the
same. The deploy's variable check would then call a variable you set missing or weak. Config values stay readable to
people on your Vercel account. You are the only one. Revisit this in phase 2.

| Name | Value |
|---|---|
| `APP_ENV` | `staging` |
| `ADAPTER_PROVIDERS` | `mock` |
| `ADAPTER_SECRETS` | `mock` |
| `ADAPTER_KYB` | `mock` |
| `ADAPTER_SANCTIONS` | `mock` |
| `ADAPTER_DOMAIN_PROOF` | `mock` |
| `ADAPTER_LIVENESS` | `mock` |
| `ADAPTER_ESIGN` | `mock`. Not `first_party`: the personal seat signs on mocks only when every switch reads `mock` (`lib/auth/personal-texts.ts`). |
| `ADAPTER_PAYMENTS` | `mock` |
| `ADAPTER_INVOICING` | `mock` |
| `ADAPTER_MAILER` | `mock` |
| `ADAPTER_PAGER` | `mock` |
| `ADAPTER_FX` | `mock`. FX is free (row 11), but `real` here would break the personal seat for the same reason. |
| `ADAPTER_BLOBS` | `mock` |
| `ADAPTER_ATTESTATION` | `mock` |
| `TWO_STEP_ON_ALL_MOCK` | `off`, exactly (P5, decision 7). It works only with `APP_ENV=staging` and every `ADAPTER_*` above at `mock`. Production refuses to start with it. |
| `BETTER_AUTH_URL` | `https://exchangeof.ai`, or the project's production `vercel.app` address (decision 2). No path, no trailing slash. |
| `SITE_INDEXING` | **unset** (decision 3). Exactly `on` only if you confirm index at launch. |
| `DATABASE_URL` | step 5 |
| `DATABASE_AUTH_URL` | step 5 |
| `DB_PASSWORD_APP_LOGIN`, `DB_PASSWORD_APP_AUTH`, `DB_PASSWORD_APP_MIGRATOR` | step 4 |
| `BETTER_AUTH_SECRET`, `REPORT_TOKEN_PEPPER`, `CRON_SECRET`, `UBO_NAME_KEY` | step 4 |

Leave these **unset**:

- `NODE_ENV`. Vercel sets it.
- `MOCK_CLOCK`. The app refuses to start with it on.
- `NEXT_PUBLIC_APP_URL`. `BETTER_AUTH_URL` wins. If you set it, it must be https.
- `PASSKEY_RP_ID` and `PASSKEY_ORIGIN`. Unset means the host of `BETTER_AUTH_URL`.
- `OPS_ALERT_TO`. With the mock mailer it reaches nobody.
- `SEED_PASSWORD`. Your shell only.
- Every `AWS_*`, `KMS_*`, `S3_*`, `POSTMARK_*`, `STRIPE_*`, `IYZICO_*`, `SUMSUB_*`, `PARASUT_*`, `PAGERDUTY_*` name. Phase 2.

Optional now: `SENTRY_DSN` (step 13).

### The token

Account Settings → Tokens → create one scoped to your account. Name it `github-deploy`. It goes to GitHub in step 8 and nowhere
else.

### Check the names

From the repository folder, before the first deploy:

```
pnpm dlx vercel@63.1.2 pull --yes --environment=production
DOTENV_CONFIG_PATH=.vercel/.env.production.local pnpm env:check --tier staging
rm .vercel/.env.production.local
```

It prints names and verdicts, never a value. Every line must be `ok` or `optional`. Delete the pulled file after: it holds
every secret in plain text.

## 7. The domain and DNS

**On `exchangeof.ai` (decision 2):**

1. **It is already registered.** A public lookup on 18 Oct 2026 shows it registered on 3 Sep 2026 and expiring on 3 Sep 2028,
   at Squarespace Domains, with the owner's name hidden. Sign in at Squarespace and check that it is in your account. If it
   is not yours, stop: the name is taken. A new name is a decision (2), and every `exchangeof.ai` on this page changes.
2. **If it is yours, the cost is $0 until the renewal on 3 Sep 2028.** Nothing is bought in this step, and no card is needed.
   Moving the registration to Cloudflare Registrar is optional and not needed. If you ever do, Cloudflare wants the DNS on
   Cloudflare first and a domain at least 60 days old: not before 2 Nov 2026.
3. **DNS: pick one.** Either way, use exactly the records Vercel shows: Settings → Domains in the Vercel project, or
   `pnpm dlx vercel@63.1.2 domains verify exchangeof.ai --project <name>`. An A record at the apex, a CNAME for `www`.
   - **Stay at Squarespace.** In the domain's DNS settings, replace the apex A record and the `www` CNAME with Vercel's. On
     18 Oct 2026 the apex answered a Squarespace "Coming Soon" page, and `www` pointed at `ext-sq.squarespace.com`.
   - **Move the DNS to Cloudflare's free DNS.** Add the site in Cloudflare, copy the same records there, then change the
     nameservers at Squarespace to the two Cloudflare gives you. The registration stays at Squarespace. The demo does not
     need this.
4. **On Cloudflare only:** set each of those records to **DNS only** (the grey cloud), not proxied. Vercel's guidance on
   Cloudflare's proxy was not checked; DNS only is the safe choice.
5. **No mail records in phase 1.** No SPF, DKIM, return-path or DMARC for this site. Mail DNS is phase 2 (`mail-dns.md`).
6. If the zone has a CAA record, allow `letsencrypt.org`. Vercel issues the certificate once DNS checks out.
7. Wait until Domains says the configuration is valid, and do it before step 11. The deploy runs without it, but its last
   step, the smoke of the public origin, needs the domain to answer. With DNS not yet valid it goes red after the promote; the
   new deployment is already live then.

**On the free address:** skip this step. Use the project's production `vercel.app` address wherever this page says
`https://<host>`, and keep `SITE_INDEXING` unset, so search engines never index the wrong host.

## 8. The deploy's secrets

After P3. GitHub → Settings → Secrets and variables → Actions.

Repository secrets:

| Name | Comes from |
|---|---|
| `VERCEL_TOKEN` | step 6, the token |
| `VERCEL_ORG_ID` | `.vercel/project.json`, `orgId` |
| `VERCEL_PROJECT_ID` | `.vercel/project.json`, `projectId` |
| `DATABASE_MIGRATOR_URL` | step 5 |
| `DATABASE_ADMIN_URL` | step 5 |
| `DB_PASSWORD_APP_LOGIN` | step 4 |
| `DB_PASSWORD_APP_AUTH` | step 4 |
| `DB_PASSWORD_APP_MIGRATOR` | step 4 |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | step 6, Protection Bypass for Automation |

Repository variable (not a secret): `BETTER_AUTH_URL`, the same `https://` address as on Vercel.

A repository secret is readable by every workflow in the repository. You are its only pusher, and phase 1 has no production.
The second step of `deploy.yml` stops the run and prints any missing name from the first eight secrets and the variable. The
ninth is not in that list. Without it the smoke of the staged deployment answers 401 and says why.

## 9. Bootstrap the database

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

**This first run is also the proof that Neon Free takes the app.** Neon documents `btree_gist`, `pgcrypto`, ICU collations
and an owner that can create roles; it does not name `tr-TR`, and it does not say how its pooler treats `SET LOCAL ROLE`. If
the bootstrap stops on the collation or a role, stop there and tell Claude.

## 10. The demo seed and the book

Same terminal. The seed runs today; the book needs P6.

```
unset APP_ENV
export MOCK_CLOCK=0
export NODE_OPTIONS=--max-old-space-size=3072
read -rs DATABASE_URL;        export DATABASE_URL
read -rs DATABASE_AUTH_URL;   export DATABASE_AUTH_URL
read -rs REPORT_TOKEN_PEPPER; export REPORT_TOKEN_PEPPER
read -rs SEED_PASSWORD;       export SEED_PASSWORD
SEED_SCENARIO=walkthrough pnpm db:seed
```

- **`APP_ENV` is unset on purpose.** In this shell the seed runs as the development tier. With `APP_ENV=staging` it would mint
  random report-link tokens, so the seeded report link would open nothing, and it would need all fourteen switches. The
  database still says `staging` for itself (step 9).
- **`MOCK_CLOCK=0`.** The demo runs on the real date. A `1` here would leave a pinned clock in the hosted database that SQL
  obeys and the staging app does not check. After P7 the seed refuses it.
- `NODE_OPTIONS` is the heap the local rebuild uses (`work/demo/demo-rebuild.sh`); this Mac has 8 GB.
- `REPORT_TOKEN_PEPPER` must be the value on Vercel, or the seeded report link opens nothing.
- **It prints every address and the password.** Run it only in your own terminal, never in CI. Clear the scrollback after.
- What it seeds: eight organisations and twenty people on one password, dated "this morning": the most recent weekday 09:00
  UTC. On a Saturday, a Sunday or a Monday before 09:00 UTC it dates the set Friday (`docs/delivery.md`). Locally it takes
  about two minutes; over the network to Frankfurt it takes longer (not measured).
- **Never `SEED_SCENARIO=production` on this database.** The reference set is phase 2's, for an empty production database.
- There is no first-operator step. The seeded T&E organisation is the operating organisation, and a database takes one:
  `pnpm te org create` would answer `staff_org_exists`.
- **If the seed stops half-way** (the network drops over the Frankfurt link, the Mac sleeps): run the same seed command
  again, to the end. The seed is idempotent (`scripts/db-reset.ts` says so); a re-run on the hosted database has not been
  tried. This matters because the seed pins the clock (`ops.clock_override`) before it writes anything and removes the pin on
  its last step. A run cut off in between leaves the pin. SQL obeys it (`ops.now()`), and the staging app does not check for
  it at boot, so the app would read the real date and SQL the pinned one. After the re-run, run the second check below: it
  must read `0`. If it reads `1` after a complete run, stop and tell Claude. Do not use `pnpm clock reset` on this database:
  it is a write that was never tried against a hosted staging database, and no read-only `pnpm clock` command exists.

Check the size against Neon's 1 GB, and that no clock pin is left:

```
psql "$DATABASE_MIGRATOR_URL" -c "select pg_size_pretty(pg_database_size(current_database()))"
psql "$DATABASE_MIGRATOR_URL" -c "select count(*) from ops.clock_override"
```

The second must read `0`. It only reads.

Then the book, to a folder outside the repository (P6 adds `--out`):

```
pnpm exec tsx scripts/credentials-book.ts --out <a folder outside the repository>
```

It needs the same `SEED_PASSWORD` in the shell. It writes the PDF and the Markdown copy there and nowhere else. Until P6 has
landed, do not run it: today it writes the password into `docs/demo-accounts.md`, which git tracks.

Close the terminal.

## 11. The first deploy

1. Check the Vercel CLI pin. `npm view vercel version` names the newest release. `deploy.yml` pins `63.1.2`, which
   exists. To move the pin, change `VERCEL_CLI_VERSION` on `main`.
2. Push the branch:

   ```
   git switch staging
   git push -u origin staging
   ```

3. Actions → `ci`, then `deploy`. The deploy starts by itself once `ci` is green. A red `ci` means no deploy. After P4, `ci`
   is the cheap lane (about 45–60 billed minutes, an estimate).
4. What `deploy` does, in order, and what stops it:

   | Step | If it stops |
   |---|---|
   | The Vercel CLI is pinned | `VERCEL_CLI_VERSION` is empty. |
   | The environment has what the deploy needs | The log names the missing secret or variable (step 8). |
   | Expand, then contract | A migration takes something away without a marker (`deploy.md`). |
   | `vercel pull`, then the variable check | The log names variables missing, weak or invalid. One you did set is a Secret: save it as Config (step 6). |
   | `vercel build` | The build failed. Nothing else has been touched. |
   | Migrate | A database URL or role password is wrong. Run step 9 again. |
   | Deploy, staged | The deployment exists but no domain points at it. If Vercel refuses it over a cron, P1 has not landed. If it refuses `--skip-domain` on Hobby: see item 5. |
   | Smoke of the staged deployment | 401: the bypass secret is missing or wrong. Anything else: read the lines. The site is not live yet. |
   | Promote | The domain moves to the deployment that passed. If Vercel refuses `promote` on Hobby: see item 5. |
   | Smoke of the public origin | The domain, certificate or alias. The new deployment is already live. See rollback below. |

5. **Staged deploys and `promote` on Hobby: not stated for Hobby; this first deploy proves it.** Vercel's pages on promoting
   a deployment and on deploying from the CLI name no plan and no restriction, which is silence, not a promise. If Vercel
   refuses `--skip-domain` or `promote`, nothing has gone live: stop and tell Claude. The fallback is a change to
   `deploy.yml` on `main` (step 3.3): the smoke runs against a preview deployment's URL, and when it passes, a plain
   `vercel deploy --prebuilt --prod` puts the build on the domain. It has two costs. A preview reads the Preview variables,
   not the Production ones, so the same names must be set for Preview first. And the smoke then tests a deployment other
   than the one that goes live, which leaves the smoke of the public origin as the only check on the live one.
6. It is done when the run is green and the last line reads `healthy as staging`. Write the run id next to CONNECT LIST rows
   1 and 2. Do not change their status.

Why the smoke comes before the promote: a failed smoke leaves the previous deployment in front of people. The database
may be ahead by expand-only migrations, which the previous code tolerates.

## 12. The clock

Needs P1 and P2. Vercel Hobby runs no job more than once a day, so a Cloudflare Worker calls the job routes.

1. A Cloudflare account, on the free plan. It does not need to hold the domain: the Worker calls the site by its address.
   If you moved the DNS to Cloudflare in step 7, it is the same account. Whether Workers ask for a card on the free plan is
   not stated in Cloudflare's documentation; a snippet of its Workers page says not. Confirm at signup.
2. Create the Worker from the folder P2 adds. P2 writes its deploy command here.
3. Its secret: `CRON_SECRET`, the same value as on Vercel. Its variable: the site's `https://` origin, under the name P2 gives
   it.
4. Its triggers, in UTC:
   - **Idle, always:** every 30 minutes, one call to `/api/jobs/due`. It runs every job whose time has come since its last
     run, once.
   - **The meeting window, only when you arm it (step 15):** every minute, `settlement_run`, `invoice_issue`,
     `evidence_assembly` and `outbox_dispatch`. With it, "Paid" follows delivery in a minute or two. Without it, up to about an
     hour.
   - A trigger change takes up to 15 minutes to reach Cloudflare's network. Arm the window at least 15 minutes ahead.
5. Check, within half an hour, as the migrator:

   ```
   psql "$DATABASE_MIGRATOR_URL" -c "select kind, status, max(started_at) from ops.job_run group by 1, 2 order by 3 desc"
   ```

   New rows mean the clock works. None, and the Worker's log shows 401: the two `CRON_SECRET` values differ.

The free plan gives 5 cron triggers per account and 10 ms of CPU per run; waiting on the network does not count. The fallback
if Workers fail you is cron-job.org: free, one minute at the finest, but it gives up on a call after 30 seconds and disables a
job after 25 failures in a row.

## 13. Watching it

Free, optional, and worth the ten minutes.

- **Sentry Developer.** Create the organisation in the **EU (Frankfurt)** region: it cannot be changed later. Copy the DSN into
  Vercel as `SENTRY_DSN` (Config) and deploy again. One user, 5,000 errors. Sentry runs on the server only; nothing reaches the
  browser.
- **UptimeRobot Free.** One monitor on `https://<host>/robots.txt`, every 5 minutes, alerts to your email. **Not
  `/api/health`:** it asks the database each time, and a reading every 5 minutes would keep Neon awake all month. The status
  page lives on UptimeRobot's own address; `status.exchangeof.ai` is a paid feature.
- **Nobody is paged.** An alert writes its `ops.internal_alert` row; the pager and the mailer are mocks. You hear of trouble
  from Sentry, UptimeRobot and the staff pages.

## 14. Smoke it and walk it once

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
- Sign in as a seat from the book. No two-step prompt (P5).
- Send one message at `/contact` with your own address. It stores a row. Nothing is mailed.

Then walk the book's ten steps once, yourself, before any investor does. Arm the meeting window first (step 15) and note how
long "Paid" takes after "Record delivery".

## 15. Before each meeting

The demo set ages on the real clock: offers expire as the jobs run, the report link lasts 13 days, the broker statement 90
days, and the Series A chart ends further in the past each day. A reset that morning puts everything back.

1. **The reset.** Needs P7 (and P8 if investors get the book). In a fresh terminal, from the repository folder: everything of
   step 9 except `APP_ENV`, everything of step 10, and a **new** `SEED_PASSWORD`. Then the reset command P7 adds; its exact form
   goes here when it lands. It refuses any host and database it was not told about, exports strangers' contact and waitlist
   rows to a file outside the repository, truncates, migrates, reseeds and writes the new book. Keep the export: it is the only
   copy of those people's messages. If the reset stops half-way, run it again to the end, then run the clock-pin count of
   step 10: it must read `0`. **Never `pnpm db:reset` here.** It is for your local database and has no host guard.
2. **The book.** Hand it over by a channel you control. The new password ends the previous meeting's book.
3. **The meeting window.** In the Worker, arm the window for the meeting's hours, in UTC, at least 15 minutes ahead.
4. **Five minutes before,** open the site and sign in once. Neon sleeps after 5 idle minutes; the first page should not be
   the investor's.
5. **During the walk.** The book's step 5 ("Run every job now") does not exist on the live site. With the window armed, "Paid"
   follows delivery within a minute or two. Without it, as `staff-ops-admin@te-staff.example`: Admin › Health › Job runs →
   "Run now…" on `settlement_run` (the seller is paid), then `invoice_issue`, then `evidence_assembly` (the proof pack). One
   confirmation each.
6. **After,** disarm the window. A window left on spends Neon's compute-hours and Vercel's CPU-hours.

## 16. The first 24 hours

Vercel keeps runtime logs for one hour on Hobby. Read them while it matters; after that, the database and Sentry are the
record.

| You see | It means | You do |
|---|---|---|
| `/api/health` says `degraded` | An adapter switch is missing or invalid. Pages that do not use it still serve. | Fix the Vercel variable. Run the deploy again. |
| `/api/health` answers 503 | The database did not answer within three seconds. | Neon: is the compute suspended (compute-hours used up) or asleep? Check the `DATABASE_URL` role and password. |
| No new `ops.job_run` rows for more than 30 minutes | The clock is not firing, or every call is refused. | Cloudflare: the Worker's cron events. A 401 there: the two `CRON_SECRET` values differ. |
| `admin.jobs.cron_unauthorised` in Vercel's logs | `CRON_SECRET` is missing, shorter than 32, or was changed after the deploy. The routes fail closed. | Set it on Vercel and in the Worker, the same value. Re-run the last `deploy`: a changed variable reaches only new deployments. |
| A sign-in stops at two-step enrolment | `TWO_STEP_ON_ALL_MOCK` is missing or not exactly `off`, or an `ADAPTER_*` is not `mock`. | Fix the Vercel variable. Deploy again. |
| Visitors see `503 DEPLOYMENT_PAUSED` | One of two causes. **A Hobby cap was passed:** it lasts until 30 days have passed. **Or Vercel's team paused the deployment** under its commercial-use policy: Vercel emails the details, and waiting does not cure it. | Read Vercel's email first. A cap: upgrade the account to Pro in the dashboard, or wait; then lower the clock's cadence. A pause by Vercel: answer the email, or upgrade to Pro. |
| Vercel's usage view nears 4 Active CPU-hours or 1M invocations in a month | The clock or the meeting windows cost more than budgeted. | Shorten the windows. Tell Claude: the CPU per job was never measured. |
| Neon's usage nears 100 compute-hours | Something wakes the compute too often, or the compute is larger than 0.25 CU. | Check the compute's size (step 5, item 6), the uptime monitor's URL and the meeting windows. |
| Warnings `mail.outbox.unsealed` | Expected. A stored mail keeps its link masked; there is no key store in phase 1. | Nothing. |
| The outbox grows. Its rows are marked sent. Their provider id is empty. | By design. The mock mailer delivers nowhere. | Nothing. Phase 2 changes it. |
| One internal alert, "audit ship refused" | Expected. There is no audit bucket; the archive job reports `s3_unconfigured`. It returns after you acknowledge it. | Nothing (decision 10). |
| The count of given-up mails rises | A mail failed eight times. | Read `last_error`. |

Counts, from your terminal, as the migrator. They show no address:

```
psql "$DATABASE_MIGRATOR_URL" -c "select count(*) as queued, count(sent_at) as marked_sent, count(failed_at) as given_up from ops.outbox_message"
psql "$DATABASE_MIGRATOR_URL" -c "select kind, status, count(*) from ops.job_run group by 1, 2 order by 1, 2"
```

Row 43 of the CONNECT LIST closes after a week of the clock with no missed run.

## Rollback

Code rolls back. The database does not (`rollback.md`: every migration is an expand, so the previous code runs on the new
schema).

- **Dashboard:** the project → Deployments → the deployment that was Current before this one → ⋯ → Instant Rollback. On Hobby
  it reaches the **previous** deployment only.
- **Terminal:** `pnpm dlx vercel@63.1.2 rollback <deployment url>`. You are logged in from step 6. The same one-step limit
  applies.
- **Further back:** revert the bad commits on `staging` and push. The workflow deploys the result.

Then run the smoke from a checkout of the commit you rolled back to. Expect one difference: the migration head (the
database is ahead). Revert the bad commit on `staging` and push, so the next deploy does not bring it back. Record both
deployment ids and the reason.

What rollback does not cure: a pause. `503 DEPLOYMENT_PAUSED` has two causes (see the 24-hour table). A Hobby cap passed
lasts until 30 days have passed. A pause or shutdown by Vercel's team, under its commercial-use policy, is not cured by
waiting: Vercel emails the details, so read that first. In both, the code and the database are untouched. The way back is
Pro, or, if Vercel says no, the other host of decision 1.

---

# Phase 2 — after funding: the commercial build

Phase 2 starts when the round closes. It moves the public domain to `APP_ENV=production` with real adapters. Production
refuses a mock, so all fourteen switches leave `mock`. The vendors below are the plan's (ADR-0017 §3): each is built behind
its adapter, and several calls are still stubs. Where staying free remains possible, the free alternative is named with the
code it needs (`work/prod/FREE-STACK.md` §e). Each item names its CONNECT LIST rows.

## The platform

- [ ] **Hosting.** A paid Vercel plan and two projects: production takes the apex, the demo keeps its own address
  (`demo.` or `staging.`) with the `walkthrough` seed and indexing off. Rows 2 and 43. On Pro the crons may return to
  `vercel.json`, or the clock stays.
- [ ] **Database.** A second Neon project for production, on a paid plan: no 100-hour compute cap, a longer restore window.
  Row 1.
- [ ] **GitHub.** Environments back, which needs a paid plan for a private repository: `production` with you as the required
  reviewer, branch `main`, its own secrets and `BETTER_AUTH_URL`. P3 is reversed for production. ADR-0017's founder checklist,
  F11.
- [ ] **Observability.** `SENTRY_DSN` (production requires it), a status page on `status.<domain>` (row 36), a pager (row 10)
  and `OPS_ALERT_TO` (production requires it).

## The way a person completes sign-up

- [ ] **Keys and storage — AWS (stage C, F17).** KMS keys for secrets and documents, the documents bucket, the audit bucket
  with Object Lock, a role for Vercel to assume. Rows 3, 4, 5, 39. Switches `ADAPTER_SECRETS=real`, `ADAPTER_BLOBS=real`.
  Names `AWS_REGION`, `AWS_ROLE_ARN`, `KMS_KEY_ID_SECRETS`, `KMS_KEY_ID_DOCUMENTS`, `S3_BUCKET_DOCUMENTS`, `S3_BUCKET_AUDIT`,
  `S3_AUDIT_RETENTION_DAYS`. The KMS calls are not built (`adapters/real/aws/kms.ts`). Mail depends on it: a link is sealed
  before it is sent. To stay free instead: a key held in an environment variable (Q2), which ADR-0017 decision 9 refuses today
  and needs your line; documents on Backblaze B2 or Cloudflare R2 (Q7, also your line).
- [ ] **Mail — Postmark and mail DNS (stage D, F18).** Rows 6, 7, 9, 34. Switch `ADAPTER_MAILER=real`. Names
  `POSTMARK_SERVER_TOKEN`, `POSTMARK_STREAM_TRANSACTIONAL`, `POSTMARK_STREAM_BROADCAST`, `POSTMARK_WEBHOOK_USER`,
  `POSTMARK_WEBHOOK_PASSWORD`, `MAIL_FROM_ADDRESS`, `MAIL_REPLY_TO`. The DNS records are `mail-dns.md`. Postmark's `send` is
  not written yet (Q1); the account and the code arrive together. Postmark reviews a new account first, usually within a day.
  Its free plan sends 100 a month and refuses the 101st.
- [ ] **An approver seat at T&E (Q4).** New work. Today no code adds a second staff seat.
- [ ] **Proof of who a company is** — one of two. The domain-proof adapter by DNS over HTTPS (Q3, row 37,
  `ADAPTER_DOMAIN_PROOF`, not built), or the registry path through Sumsub (stage E, F21, rows 12 to 15: `ADAPTER_KYB`,
  `ADAPTER_LIVENESS`, `ADAPTER_SANCTIONS`, the `SUMSUB_*` names). Sumsub has no free plan; its sandbox is free, so stage E's
  contract proofs cost nothing. A manual-review basis (Q5) weakens SEC-040 and is counsel's and yours.

## Before production boots

Production refuses a mock, and the smoke fails while any adapter reads `refused`. So all fourteen switches leave `mock`.

- [ ] Payments (stage F, F22): rows 17 to 20, `ADAPTER_PAYMENTS`, the `STRIPE_*` and `IYZICO_*` names. Invoicing (stage G,
  F23): rows 21 and 22, `ADAPTER_INVOICING`, the `PARASUT_*` names.
- [ ] Connectors and attestation (stage H, F24): rows 25 to 33, `ADAPTER_PROVIDERS`, `ADAPTER_ATTESTATION`.
- [ ] Pager (F19, F20): rows 9 and 10, `ADAPTER_PAGER`, `PAGERDUTY_ROUTING_KEY`, and `OPS_ALERT_TO`.
- [ ] Two are one switch each: `ADAPTER_FX=real` (row 11, free) and `ADAPTER_ESIGN=first_party` (row 23).
- [ ] Sentry (row 35, F15), `SENTRY_DSN`. The status page (row 36, F16).
- [ ] Counsel's texts (F31): the legal pages (row 38), KVKK, İYS (row 8).
- [ ] `pnpm env:check --tier production` requires the audit-archive names (`AWS_REGION`, `AWS_ROLE_ARN`,
  `KMS_KEY_ID_DOCUMENTS`, `S3_BUCKET_AUDIT`, `S3_AUDIT_RETENTION_DAYS`) even while documents are a mock. Production without AWS
  needs L3 and your line.

## The switch

- [ ] The production Vercel project and Neon project (ADR-0017 §3 decision 13). The public domain moves to it.
- [ ] GitHub Environment `production`: you as the required reviewer, branch `main`, its own secrets and `BETTER_AUTH_URL`.
- [ ] `APP_ENV=production` and the real switches on the production project. `pnpm env:check --tier production` is all `ok`.
- [ ] `APP_ENV=production pnpm exec tsx scripts/db-bootstrap.ts --tier production`, then
  `SEED_SCENARIO=production CONFIRM_SEED_PRODUCTION=1 APP_ENV=production pnpm db:seed`: the reference rows only, no
  organisation, no person, no FX. Never the `walkthrough` seed here.
- [ ] The first operator. Sign up at `https://<host>/en/signup` with your own address, then, with the app's variables handed
  over by Vercel and not written to a file:

  ```
  export DOTENV_CONFIG_PATH=/dev/null
  pnpm dlx vercel@63.1.2 env run -e production -- pnpm te org create --type te_staff --name "<the operating company's name>" --first <your email> --country TR
  ```

  It prints `te: created te_staff organisation <id> (<slug>); <email> holds its first seat and was told by mail`. With real
  mail the welcome now arrives. `first_person_no_account`: you have not signed up, or the address differs.
  `staff_org_exists`: the organisation is already there; sign in.
- [ ] The repository variable `DEPLOY_PRODUCTION` set to `1`. Merge `staging` into `main`. Approve the production job.
- [ ] `SITE_INDEXING=on` on the production project.
- [ ] Every job runs a week with no missed run (row 43).
