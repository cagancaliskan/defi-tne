# Round 4 · Part 3 · Stage A — the seams, without a single vendor key (draft 12 Oct 2026; run after Part 2's stop 2)

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. READ FIRST: the plan file
`/Users/cagancaliskan/.claude/plans/now-we-must-turn-abundant-lollipop.md` "# Round 4 → PART 3" (approved by the founder on
11 Oct 2026: deviations 1–7 accepted; design by area; migrations pre-assigned; env var NAMES; tests; stages; lanes; the
founder's F1–F31; the CONNECT LIST; the ADR-0017 outline). Your lane's paragraph under "### Lanes" IS your file list.
Rules: house rules; the DB-test wrapper (`"/Users/cagancaliskan/Desktop/T&E/work/round4/dbtest.sh" <files>` — one
invocation, never `pnpm test:db` directly); no Playwright and no e2e reset (end with PLAYWRIGHT_FOR_ORCHESTRATOR); MACHINE
LIMIT 8 GB (NODE_OPTIONS=--max-old-space-size=3072, one heavy command at a time); no `pnpm install` except where your
section says ONE; EN+TR together + `pnpm merge-messages`; `docs/ownership.json` rows for new paths; no git commits; stop
what you start (MinIO/compose profiles down before you report). Never create a vendor or hosting account; never write a
key anywhere; `pnpm env:check` verifies NAMES only. If a decision the plan does not cover comes up: take the safer
default, record it under `contracts` as "orchestrator decision, pending the founder's line", continue.

## Order
1. **L0 governance (sonnet) — ALONE, FIRST.** Renumber Part 3's migrations from the next free number per range after Part 2
   (the plan's list, in its stated order; Q-platform 13xx is new — add the package to `docs/ownership.json`); create EVERY
   job-kind migration file (1011+… one value each: outbox_dispatch, webhook_process, fx_ingest, processor_sync, refund_due,
   kyb_poll, invoice_issue; sanctions_ingest reserved, not created) + JOB_KIND + Drizzle enum + `lib/jobs/registry.ts`
   stubs returning a zero summary + `vercel.json` crons (`maxDuration` 300 jobs / 30 webhooks / 60 uploads) so no lane races
   on enum order; `docs/adr/0017-round4.md` §3 draft (the rule-8 replacement + decisions 1–15 as outlined, marked DRAFT
   until the gate); `docs/connect-list.md` rows 1–38 with Part 3's columns (Part 2's L-DOCS already created the file
   with rows 39–46 — keep theirs, fill 1–38); `.env.example` sections with every NAME from the plan (values empty);
   `scripts/env-check.ts` + `pnpm env:check`; `tests/perimeter/connect-list.test.ts` (the table and the adapter list in
   step). Contracts: the final migration numbers, the job-kind names, the CONNECT LIST row ids.
2. **L1 adapter core (opus) — ALONE, SECOND.** `adapters/{types,index,select,errors}.ts` (`ADAPTER_<NAME>=mock|real`,
   `MOCK_*=1` as the dev-only alias, lazy real imports), `adapters/shared/**` (providers, free-mail, rate-limit moved
   unchanged, halt gate, key-mode, `http.ts` = the only network path with the per-vendor allowlist, Idempotency-Key,
   timeouts, retries, no body logging), `lib/env/app-env.ts` (`APP_ENV`, `isHardened`, `isLive`; the 10 "is production"
   call sites re-pointed; `withSession` sets `app.env` to the tier; the "Staging" chip in the shell), mock imports out of
   product code, mock hosted pages `app/[locale]/dev/mock-hosted/[kind]`, `/go/[purpose]` + `/back/[purpose]` GET
   handlers (303), payments v2 + identity v2 interfaces with the mocks upgraded (migrations 1204, 1205), the contract
   harness (`vitest.contract.config.ts`, `pnpm test:contract`, `scripts/record-vendor.ts`, undici MockAgent replay),
   perimeter tests `no-mock-imports`, `egress`, `no-third-party-browser`, `csp-exact`, `webhook-verifiers`. Contracts:
   every interface signature the other lanes call, the error classes, the allowlist shape, the go/back purposes.
3. **Then, two at a time, in this pairing:** L7 storage+secrets (opus; `lib/crypto/envelope.ts` FIRST, local-key mode, so L2
   can seal) + L6 FX (sonnet) · L2 webhooks/mail/chat/pager (opus) + L11 legal pages (sonnet; +4 pages → census/ceiling
   47→51 citing the founder's 11 Oct line; budget rows + route rows) · L3a transfers money path (opus) + L4 identity
   (opus) · L3b onboarding + payment method (opus) + L5 e-sign + probe receipt (opus) · L8 platform (opus) + L9 invoicing
   + tax (opus adapters / sonnet UI — one lane, opus) · L10 connectors/attestation/third leg (opus) ALONE LAST (it edits
   `execution.ts`/`recon.ts` after L3a).
   L3c (Stripe/iyzico real adapters + contract tests) is stage F — NOT stage A.
4. One light checker per batch is the runner's; the orchestrator runs the Playwright slot (mock hosted pages exercise
   go/back; the staging specs `e2e/staging/<vendor>.spec.ts` are written but skipped without `STAGING_URL`).

## Shared-file order (binding)
`domain/fees/tax.ts` interface agreed day 1 (L9 writes it; L3a reads it for pending invoice rows). L3a owns every e-sign
call site in `lib/actions/transfers/**`; L5 owns `adapters/real/esign.ts`, `lib/auth/signing-act.ts`, the SQL
`core.esign_sign`. `components/app/shell-data.ts` = L1 (the Staging chip) — L8 touches `instrumentation.ts`, `lib/db/**`,
`db/roles.sql`, `scripts/db-bootstrap.ts`, `.github/workflows/deploy.yml`, runbooks. `next.config.ts` = L7 (the body limit
back to 2 MB) — nobody else. `e2e/{routes,budgets}.ts` = L11 (the four legal pages) — nobody else in stage A.

## What stage A must NOT do
Call any vendor; read any key; change CSP except `form-action`; embed a vendor page; run a job against a real endpoint;
drop the mock schema outside the production bootstrap path; touch the demo database.

## Stop 3 (orchestrator writes it): ADR-0017 §3 final, the CONNECT LIST (every row `mock`, 11/23/37 `live-ready`),
the F1–F31 checklist with what each unblocks, the env NAMES list, the staging-proof plan per vendor.
