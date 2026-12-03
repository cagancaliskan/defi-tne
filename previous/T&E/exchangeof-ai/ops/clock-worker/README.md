# The clock

Vercel Hobby runs a cron once a day at most. The app's jobs need more than that, so this small Cloudflare Worker keeps
time for them. It lives outside the Next app: the app's typecheck, ESLint and tests do not read this folder (one unit
test imports `src/schedule.js`, which has no Worker code in it).

## What it does

One cron trigger, every minute, UTC (`wrangler.toml`):

- **Every 30 minutes** (minutes 0 and 30) it calls `POST /api/jobs/due`. That route runs every job whose time has come
  since it last ran, once, however many of its times were missed (`lib/jobs/schedule.ts`).
- **Inside a meeting window**, every minute, it also calls `/api/jobs/settlement_run`, `/api/jobs/invoice_issue`,
  `/api/jobs/evidence_assembly` and `/api/jobs/outbox_dispatch`, in that order: the four jobs a walked transfer needs.
  "Paid" then follows delivery in a minute or two. On minutes 0 and 30 it calls these first and `/api/jobs/due`
  after them.
- Every call sends `Authorization: Bearer <CRON_SECRET>`. The secret is a Worker secret, never in a file.
- It logs the path and the status code of each call, and nothing else.
- In every other minute it calls nothing, so the database can sleep.

Vercel's one remaining cron also calls `/api/jobs/due`, at 05:00 UTC: the safety net if this Worker stops.

## The three commands

From this folder (`ops/clock-worker`), in your terminal:

```
npx wrangler login
npx wrangler secret put CRON_SECRET
npx wrangler deploy
```

1. `login` opens Cloudflare in your browser. Use a free account.
2. `secret put` asks for the value. Paste the same `CRON_SECRET` the Vercel project holds. If wrangler offers to create
   the Worker first, say yes.
3. `deploy` uploads the Worker with its trigger and the two variables below.

Before the first deploy, check `APP_URL` in `wrangler.toml`: the site's `https://` origin, exactly as it serves, with
no path and no trailing slash. A redirect drops the bearer, so the Worker does not follow one. A `308` in its log
means `APP_URL` names the address that redirects (`www`, say).

## A meeting window

Open `wrangler.toml` and set `MEETING_WINDOWS` to the meeting's start and end, in UTC, then deploy again:

```
MEETING_WINDOWS = "2026-10-21T09:00Z/2026-10-21T11:00Z"
```

```
npx wrangler deploy
```

- Each window is `start/end`, both in UTC, ending in `Z`. Several are separated by commas.
- A window runs from its start up to its end. The trigger never changes, only this variable, so arm it before the
  meeting, not during it.
- Afterwards set it back to `""` and deploy again. A past window does nothing, but an empty list is easier to read.
- An entry the Worker cannot read is ignored, and the log says `MEETING_WINDOWS: 1 entry not understood, ignored`.

## Checking it

`npx wrangler tail` shows the log lines live. Within half an hour of the deploy you should see
`/api/jobs/due 200`. A `401` means the two `CRON_SECRET` values differ. A `500` means a job failed: Admin › Health ›
Job runs names it.

## What it costs

Cloudflare's free plan gives 5 cron triggers per account and 100,000 requests a day. This Worker uses one trigger and
1,440 runs a day. Waiting for the app's answer does not count against its CPU time.
