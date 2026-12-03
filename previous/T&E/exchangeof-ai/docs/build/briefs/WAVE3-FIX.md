# Wave 3 — fixers (read after COMMON.md and WAVE2-COMMON.md)

Waves 0–2 are committed (`89c4b60`). Every area exists; the reviewers found where the seams are broken. Wave 3 has three phases: **fix** (you, if you are reading this as a fixer), **integrate** (P6: the walkthrough scenario, the journeys, the perimeter), **gate loop** (a gate runner re-runs everything and routes failures back).

## What to read
1. `docs/build/briefs/COMMON.md`, `docs/build/briefs/WAVE2-COMMON.md`, and the area brief(s) your prompt names.
2. The approved plan `/Users/cagancaliskan/.claude/plans/build-the-whole-system-silly-seahorse.md` for every rule you touch (ADRs, invariants, page map, seed, walkthrough).
3. **Your items.** They are ids into two files:
   - `docs/build/reports/wave2-reviews.json` — `P5-X#n` is the n-th entry (1-based) of `findings` for the object whose `package_id` is `P5-X`; `P5-X-DEn` is the n-th entry of `dead_ends_in_demo_path`. Read the full `problem`, `fix` and `corpus_ref` there — the prompt only carries a short label.
   - `docs/build/reports/wave2-orchestrator-followups.md` — items quoted verbatim in your prompt.
4. The wave-2 reports of the packages whose files you touch: `docs/build/reports/wave2-reports.md` (sections `REPORT P5-X`).

## Rules for this wave
- **Paths.** Your prompt lists the paths you may edit for this wave; that list overrides `docs/ownership.json` for you. Another fixer may be editing other paths right now. If a fix needs a file outside your list, do not edit it — write the exact change you need in your report under "Needs <fixer>".
- **Never loosen** a gate, CHECK, trigger, policy, grant, test or copy rule to make something pass. If a finding is wrong, say so with the corpus line and leave the code.
- **Every transition, match, consent, funding, execution, settlement, fee, evidence pack and print goes through `lib/actions/transfers/core/*` and `lib/actions/lifecycle/transition.ts`.** No other file inserts `market.slice`/`market.match` or writes a `state` column.
- **Money is Decimal or a decimal string**: zod `z.string().regex(...)` → `dec()`, never `z.coerce.number()`. Every number a human sees goes through `<Figure>`/`<FigureCell>`/`<Money>`/`<Rate>`, every timestamp through `<Stamp>`, every href through `lib/routes.ts`.
- **Shared DB (5432) and the dev preview (3000) are live for the founder.** You may run `pnpm db:migrate` and the full `pnpm db:seed` (idempotent — if your seed change is not idempotent, fix that first). Never `pnpm db:reset`, `pnpm db:nuke`, `docker compose down`. Never `rm -rf .next` or any part of it. Never start `pnpm dev`, `next start` or Playwright — the gate runner runs `pnpm build` and the journeys serially after the fixers finish. Never kill a process you did not start.
- **Verification you run:** `pnpm typecheck`, `pnpm lint`, `pnpm lint:copy`, `pnpm lint:fmt`, `pnpm lint:enums`, `pnpm lint:tokens`, `pnpm lint:schema`, `pnpm exec vitest run <your test paths>`, and `pnpm exec vitest run --config vitest.db.config.ts <your db test files>` when you touch SQL, migrations, grants or queries. A failure in a file another fixer owns is theirs — name it, don't fix it. Curling a page on :3000 as a check is fine (GET only, as a seeded user through the sign-in API if needed).
- **Tests are part of the fix.** A blocker or major fixed without a test that would have caught it is not fixed.
- No `pnpm add`, no lockfile change, no git commit.

## Report (your final message is data)
1. Per item id: `fixed` (files, test that proves it) · `rejected` (why, corpus line) · `needs <fixer>` (exact change).
2. Verification output per command (pass/fail + counts).
3. Anything new you found that nobody listed (file:line, severity).
4. `git status --short` of the paths you touched; servers started/stopped (should be none).
