# Delivery notes

## Running the demo (Round 3, ADR-0016)

The demo runs on the REAL date. Nothing is pinned, so a seed is "this morning" (the Friday morning, on a weekend) and ages with the wall clock; the
people and the route are in the credentials book, which `pnpm exec tsx scripts/credentials-book.ts --out <a folder outside the repository>` writes (since 19 Oct 2026 nothing is written under `docs/`; on this machine one local password serves every seat unless `SEED_PASSWORD` and `SEED_STAFF_PASSWORD` name others; the book carries the demo route card).

1. **Docker and the database.** `docker desktop start`, then `pnpm db:up` (compose starts Postgres 17 in the
   `exchangeof-ai-db` container on 127.0.0.1:5432 and waits until it is healthy).
2. **The clock.** `.env` carries `MOCK_CLOCK=0`. The demo clock (`MOCK_CLOCK=1`, with `CLOCK_EPOCH`) is a dev tool and is
   not part of a demo. If the database was last used under the demo clock it holds a clock override row, and the app
   refuses to start on the real date until it is gone: `pnpm clock reset`, or reseed (step 3).
3. **A fresh demo database.** `CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough` truncates every table in the
   nine schemas, re-applies the migrations and reseeds (about two minutes). It is the only supported way to re-date the
   data to today; the seed's "today" is the most recent weekday 09:00 UTC (a Saturday, a Sunday or a Monday before 09:00 rolls back to the Friday, so a seed is dated up to three days before the wall clock; debt #83). The reset never drops the volume (`pnpm db:nuke`
   does, and so does `pnpm db:down`).
4. **Re-pin the parked timers.** `pnpm walkthrough --repark` re-pins from now the one timer the demo set parks (the
   Northwind report link, thirteen days), then prints the credentials, the clocks and the page order. The seeded clocks
   age from the moment of the seed, so a demo the next day opens on an expired link until this is run. Reseed plus
   `--repark` is the standing "fresh demo" procedure. The desk lead's standing broker statement is signed at the seed
   and holds ninety days; after that the desk lead signs a new one from Desk › Today.
5. **The server.** Check the port first (`lsof -nP -iTCP:3000 -sTCP:LISTEN`, or `pnpm ports`), reuse a server that
   is this project's, otherwise `pnpm dev`. Sign in as the seat; nothing switches seats.
6. **The route.** A seller puts capacity on offer in one screen, a buyer presses Buy in one sheet, the provider consents
   and records delivery, and the operations admin presses **Run every job now** (Admin › Test tools; it asks to
   "Confirm it's you" first, and the run needs one more press afterwards; `pnpm jobs run all` does the same from a
   terminal). The transfer then reads "Paid" and "Complete", and the index administrator accepts and prints the trade
   and publishes. On the real date nothing else runs the jobs on a development machine, and an attestation goes stale
   after a day, so run the jobs again if a demo starts a day after the seed.
7. **Afterwards.** Stop the server you started. `docker compose stop db` stops the database and keeps its data;
   `pnpm db:down` drops the volume. Check what is still listening before you leave (CLAUDE.md rule 15).

Known "not enough data" states, by design: market activity (fewer than five sellers), the provider briefing and the
digest decile (fewer than five organisations). A payout account added live waits the real twenty-four hours before its
first payout (debt register #86).

## The end-to-end run has its own database

`pnpm test:e2e` and `pnpm test:a11y` reset and seed `exchangeof_ai_e2e`, a second database in the same
`exchangeof-ai-db` container, and never the database `.env` names (the founder's preview). `playwright.config.ts`
points `DATABASE_URL`, `DATABASE_MIGRATOR_URL`, `DATABASE_SUPERUSER_URL` and `DATABASE_AUTH_URL` at it for the
run, so the production server it starts, the fixtures and the `pnpm db:reset` / `clock` / `jobs` subprocesses all
use it; `E2E_DATABASE_URL` (and the `_MIGRATOR_`, `_SUPERUSER_`, `_AUTH_` variants) override the default, which is
each `.env` URL with the database name replaced. A name that does not end in `_e2e` is refused. `pnpm db:e2e:create`
makes the database (and migrates it) if it is missing; the gate's global setup does the same, so the command is
optional. `pnpm db:reset --e2e` aims a manual reset at it. The run also pins `MOCK_CLOCK=1` and
`CLOCK_EPOCH=2026-09-14T09:00:00Z` whatever `.env` says; the app itself runs on the real date unless `MOCK_CLOCK=1`.

## The first operating organisation on an empty database

Every organisation other than a customer is made from Admin › Organisations › **Create organisation** (a provider,
the regulator, the index administrator) by an ops admin — who has to exist first. On a database with no
organisation at all, have the person sign up at `/signup` (that makes the account and a waitlist entry), then run
`pnpm te org create --type te_staff --name "Exchange of AI" --first <their email>` (`--country` defaults to `TR`).
The command applies the same rules as the page (one operating organisation per database; the person must already
have an account and hold no seat), makes them the organisation's ops admin, activates the account, closes their
waitlist entry, mails them a sign-in link and writes one `admin.orgs.create` row as the operator CLI. From there
they sign in, turn on two-step sign-in, sign the yearly trading prohibition (Account › Security), and create
everything else from the page.
