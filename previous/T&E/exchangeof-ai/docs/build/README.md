# Build orchestration kit (resume point)

Copied from the orchestrator's session scratchpad on 14 Sep 2026 so the build can resume in a new session.

- `briefs/` — COMMON.md (rules for every package), WAVE2-COMMON.md, P1…P6 package briefs.
- `scripts/` — the Workflow scripts: `wave1.js` (done), `wave2.js` (ten area packages + reviewers; takes `args.priorFile`), `wave3.js` (P6 integration + fix loop; takes `args.priorReports`, `args.reviews`), `extract-reports.py` (journal → markdown).
- `reports/wave1-reports.md` — every wave-1 package report; `reports/wave2-orchestrator-note.md` — the follow-ups applied after wave 1 (read first).

**State when stopped:** wave 0–1 committed and green (typecheck/lint/copy/fmt/enums/tokens/schema, 644 unit + 286 DB tests). Wave 2 was launched and stopped within minutes (usage limit); the handful of files it had started are committed as WIP and may be incomplete — wave 2 should be re-run from scratch: rebuild `wave2-prior.md` as `reports/wave2-orchestrator-note.md` + `reports/wave1-reports.md`, then `Workflow({scriptPath: docs/build/scripts/wave2.js, args: {priorFile: <that file>}})` with the brief paths in the script repointed to `docs/build/briefs/` (the `B` constant) if the scratchpad is gone.

Servers: `pnpm db:up` (Postgres, volume kept — it was stopped with `docker compose stop db`, not `db:down`), `pnpm dev` on :3000.


## Halt of 15 Sep 2026 (founder disconnecting the network) — resume here

Wave 2 run `wf_363365fe-0a9` was stopped with **3 of 10 packages complete: P5-E (Transfers), P5-D (Market buyer + RFQ), P5-B (Desk)**. Their reports: `reports/wave2-partial-reports.md`; the run journal: `reports/wave2-run-wf_363365fe-0a9.journal.jsonl`; orchestrator follow-ups collected so far: `reports/wave2-orchestrator-followups.md`. The seven unfinished packages (A, C, F, G, H, I, J) left partial files in their owned paths (committed as WIP) — a re-run reads and finishes them.

**Resume, same Claude session (preferred — completed agents replay from cache):**
`Workflow({scriptPath: "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/build/scripts/wave2.js", resumeFromRunId: "wf_363365fe-0a9", args: {priorFile: "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/build/reports/wave2-prior.md"}})`

**Resume, new session (resumeFromRunId is same-session only):**
`Workflow({scriptPath: ".../docs/build/scripts/wave2.js", args: {priorFile: ".../docs/build/reports/wave2-prior.md", done: ["P5-E","P5-D","P5-B"], doneReportsFile: ".../docs/build/reports/wave2-partial-reports.md"}})`

Before relaunching: `pnpm db:up` (if Postgres is down), start the dev preview on :3000, and tell the re-run packages (append to `reports/wave2-prior.md`) that P5-E's `lib/actions/transfers/core/*` now exists — call it, don't duplicate it.


## Wave 2 complete (15 Sep 2026) → wave 3

Wave 2 committed in `89c4b60` (reports `reports/wave2-reports.md`, structured reviews `reports/wave2-reviews.json`, gates `reports/wave2-gates.txt`, follow-ups `reports/wave2-orchestrator-followups.md`).

Wave 3 = `scripts/wave3.js` (no args): **Fix** (10 fixers, dependency-ordered: S shared + T transfers-integration first; H, I, J, A, C alongside; G after S+T; D after T; B after S+T; brief `briefs/WAVE3-FIX.md`) → **Integrate** (P6, `briefs/P6-integration.md`) → **Gate loop** (Sonnet gate runner, owners fix, ≤3 rounds) → **Critic** (plan coverage; one more fix + gate if it finds blockers/majors).
Launch: `Workflow({scriptPath: "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/build/scripts/wave3.js"})`. Resume in the same session with `resumeFromRunId`.

## Halt of 15 Sep 2026 evening (founder shutting the network) — resume here

Wave 3 run `wf_b03d7ac8-ef9` was stopped **after all 10 fixers completed** (reports: `reports/wave3-fixer-reports.md`, journal `reports/wave3-run-wf_b03d7ac8-ef9.journal.jsonl`) and **just as P6 (integration) started** — P6's partial files, if any, are in the WIP commit. The separate **security agent** (cross-tenant read perimeter: migration `0020_tenant_read_perimeter.sql` + `tests/db/tenant-read-perimeter.test.ts`) was also stopped mid-work — see `reports/wave2-orchestrator-followups.md` "Cross-tenant read perimeter" for its full brief; re-run it (or give it to the gate loop) before P6's perimeter tests are trusted. Check whether a partial 0020 was applied (`select filename from ops.schema_migration where filename like '0020%'`) before relaunching.

**Resume, same Claude session** (fixers replay from cache, P6 starts fresh):
`Workflow({scriptPath: "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/build/scripts/wave3.js", resumeFromRunId: "wf_b03d7ac8-ef9"})`

**Resume, new session:** `resumeFromRunId` is same-session only. Edit `scripts/wave3.js` to skip the Fix phase (the ten fixer reports are in `reports/wave3-fixer-reports.md` — feed them to P6 as `fixerDigest`) and launch it.

Before relaunching: `open -a Docker`, `pnpm db:up`, start the dev preview (`.claude/launch.json` → `dev`).

## Halt of 16 Sep 2026 (founder disconnecting) — resume here

Wave 3 run `wf_b03d7ac8-ef9` stopped **during P6 (integration)**. Complete and cached: the 10 fixers and `fix:SEC` (security read perimeter: 0020 + 0021 applied, `tests/db/tenant-read-perimeter.test.ts` 32/32). P6 had written 27 perimeter test files, `e2e/routes.ts`, `e2e/global-setup.ts`, fixtures, and the smoke / full-lifecycle / a11y / try-book journeys — all partial, committed as WIP; it was running journeys on :3100 when stopped. **The shared DB may be mid-reset/mid-seed:** before anything else run `CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough`.

**Resume, same session:** `Workflow({scriptPath: ".../docs/build/scripts/wave3.js", resumeFromRunId: "wf_b03d7ac8-ef9"})` — fixers + SEC replay from cache; P6 restarts and reads its own partial files.
**Resume, new session:** edit `wave3.js` to skip Fix and SEC (reports in `reports/wave3-fixer-reports.md`) and start at P6.

**Open security work to schedule after wave 3 (not in the gate loop's reach):** the write side of the tenant perimeter and two fee-visibility read paths — `reports/wave2-orchestrator-followups.md`, section "Wave 3 — security fixer (SEC) results".

## Wave 3 stopped 16 Sep 2026 (after the critic's fix round) — what is done and what wave 4 must do

Run `wf_b03d7ac8-ef9` was stopped during its last gate run. Complete: the 10 fixers, the security read perimeter (`fix:SEC`), P6 integration, three gate rounds and the completeness critic — all 37 agent reports in `reports/wave3-all-reports.md`, the structured gate/critic results in `reports/wave3-gates-and-critic.json`, the journal in `reports/wave3-run-wf_b03d7ac8-ef9.journal.jsonl`.

**Green on the last complete gate run (gate:r3):** typecheck · lint · lint:copy/fmt/enums/tokens/schema · test · test:db · test:golden · test:perimeter · build · walkthrough crawl — and **zero walkthrough dead ends** (the 20-minute demo walks in en and tr).

**Wave 4 backlog (in priority order):**
1. **Security, write side** (`reports/wave2-orchestrator-followups.md` → "Wave 3 — security fixer (SEC)"): tenant_id tables still grant app_tenant INSERT/UPDATE/DELETE under all-command policies (self-approved KYB tier, payout accounts, subscription, match/settlement/evidence rows). Per-table audit of tenant write paths → per-command policies + column-level grants + a write-side perimeter test. Also the two fee-visibility reads (`lib/queries/market-buyer/matches.ts:215`, `lib/queries/transfers/slice.ts:258`).
2. **The 12 e2e items from gate:r3** (`wave3-gates-and-critic.json`, last gate object): bare numbers outside `<Figure>` on `/desk/register-ops`, public `/series/[id]`, `/admin/mocks`; staff sign-in landing on `/en` instead of the area; two frames refusing without an audit row; the provider consent screen not showing "funds collected"; two transfers views reading a slice without the area check; plus locator/strict-mode fixes in admin, auth (Next's route announcer), compliance, desk, provider, rfq specs.
3. **The critic's loading-state major:** `loading.tsx` exists for 4 of ~131 routes (product.md §0 L state). The critic named nine owners in one finding, so the gate loop routed it all to the shared fixer, which could only do its own two items — give each area owner its own item in wave 4.
4. Smaller follow-ups still open in `reports/wave2-orchestrator-followups.md`.

**Resume:** everything is committed; start a fresh wave-4 workflow from this backlog (the wave-3 script's fix/integrate/gate/critic shape is a good template — copy `scripts/wave3.js`). Before running: `open -a Docker`, `pnpm db:up`, `CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough`, start the preview.


## Wave 4 + 4b complete (17 Sep 2026) — the gate is green

Wave 4 (`8f449c6`) and wave 4b (`wf_5920dcfb-41f`) closed the build's open work. The wave-4b gate run passed **every** command: the reset into the walkthrough scenario, typecheck, lint, the five copy/fmt/enums/tokens/schema gates, `pnpm test`, `test:db`, `test:golden`, `test:perimeter`, `pnpm build`, **every Playwright journey in en and tr**, `pnpm walkthrough` and a GET crawl of all 18 walkthrough steps in both locales, then a clean reset — with no dead ends and nothing left listening.

Reports: `reports/wave4-all-reports.md` (37 agents), `reports/wave4b-reports.md` (5 agents), `reports/wave4b-gate.json`, journals beside them.

**What waves 4 + 4b added:** the tenant WRITE perimeter (0023 + 0031: no FOR ALL policy for app_tenant, per-command policies with WITH CHECK, no tenant DELETE, column-level grants, decisions re-applied by a trigger so a later migration cannot re-grant); the attestation is the broker's row, never the seller's; second-person verification enforced in the database; per-party fee visibility; loading states on every data route (the sign-in pages, the catch-all and `/r/[id]` are documented exemptions); one shared area gate that audits and refuses before any query; the signed-in landing; onboarding's provider account and the seeded `registered_address` shape; and the 12 journey failures (five compliance decisions that silently no-opped on an untouched optional field, one provider execution confirmation).

**Still open (nothing blocking the demo):** the minor items in `reports/wave2-orchestrator-followups.md` that triage left, the three founder inputs (fee rates 10/8/8+2, the first-three waiver, the TR denylist — CI stays red on the denylist by design), and the deferred list in `docs/debt-register.md`.
