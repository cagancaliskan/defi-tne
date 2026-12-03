# Round 4 · Part 1 · Waves 3–4 — R2 (final numbers), Y (type-role codemod + .pnl, ALONE), Z (docs), V (verification)

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. READ: the plan file "# Round 4 → PART 1", `/Users/cagancaliskan/Desktop/T&E/work/round4/PART1-PLAN.md`,
and the Wave 2 checker's report `/Users/cagancaliskan/Desktop/T&E/work/round4/WAVE2-REMAINING.md`. Rules (house, MACHINE
LIMIT 8 GB, the Playwright slot `work/round4/e2e-slot.lock`, reset `work/round3-gate/reset-e2e.ts`) as in the Wave 2 spec.

## PLAYWRIGHT PROOFS ARE THE ORCHESTRATOR'S (binding)
Subagents are DENIED the e2e database (`pnpm db:e2e:create`, the reset script, any `playwright test`) by the permission
classifier. Do NOT try them, do NOT take the slot lock. Instead: finish your code, run your unit/perimeter/db-clone tests,
prove page-level work on a dev server you start on :3000 (port checked free; stopped before you report), and end your
report with a block `PLAYWRIGHT_FOR_ORCHESTRATOR:` listing the exact `BUDGETS_ONLY=` row ids and the journey files you want
run in EN and TR. The orchestrator runs them in one slot and returns the findings. A strict budgets failure found that way
comes back to the lane that owns the row as a Fix-phase item.

## R2 (sonnet, first, short) — `e2e/budgets.ts` final numbers
P09t override `controls.max` = lane D's measured count (why: X4 + D8); P14 `set.controls.max: 12` only if lane E reported
> 9; TOTALS: apply the ratchet hints from the latest strict run (lower only), set `measuredOn`/`measured`; `BUDGET_DEBT`
empty; the 6 overrides stand; `registryProblems()` returns []. Proof: page-census + sheets-swept; `--list` budgets.spec.

## Y (sonnet, ALONE after R2, the last code lane) — the type-role codemod and `.pnl`
A scripted codemod (`scripts/codemods/type-roles.ts`, run once, kept) over SCREEN code (`app/**`, `components/**` except
`components/ui/**`, `components/report/**`, `app/r/**`, `app/[locale]/dev/**`): `text-[12px]` → `text-caption`,
`text-[13px]` → `text-footnote`, `text-[14px]`/`text-sm` → `text-body`, `text-[15px]`/`text-[16px]`/`text-base` →
`text-callout`, `text-[17px]`/`text-lg` → `text-headline`, `text-[20px]`/`text-[22px]`/`text-xl` → `text-title`,
`text-[24px]`/`text-[28px]`/`text-2xl` → `text-display`, `text-xs` → `text-caption`; delete a `leading-*` equal to the
role's default; overrides only in `components/landing/**` and `/method` as `text-callout/6`. Retire the `.pnl`/`.pnl-h`/
`.dt`/`.kv*` shim in all 15 files (Card or an unboxed section per §1.3) and delete it from globals.css. Audit `size="sm"`:
PageHeader actions and sheet footers → default. house-style gains rule 9 (no `text-[Npx]`/named size in screen code;
report/print exempt; negative controls). Goldens: `UPDATE_GOLDEN=1 pnpm test:golden` with the REVERSE-MAP PROOF (apply the
reverse token map to the new golden HTML, diff to the old: byte-identical — paste the proof); sha256 pins re-pinned the same
way. Proof: tsc, eslint, `pnpm lint:copy`, `pnpm lint:tokens`, `pnpm lint:fmt`, the perimeter suite, `tests/unit/components`,
`tests/golden`; in the slot the STRICT budgets journey for every row in EN (no regression: the codemod changes no layout).

## Z (sonnet) — docs
`docs/ui-rules.md`: §4 (D1), §5 (C3 amendment), §9 (D2, D5), new §11 "The polish system"; `docs/debt-register.md` rows
72, 77, 89, 90 closed with citations; `CLAUDE.md` checklist lines (type roles, radius tiers, the bottom-bar sentence, "the
shell header is outside <main>"); `docs/adr/0017-round4.md` section 1 (Part 1: D1–D8, the polish system, the C3 amendment;
headed placeholders for sections 2 and 3). Living-docs, build-notes and ownership tests pass.

## V (orchestrator) — verification + the founder's contact sheet
Repeat the Wave 0 sweep to `sweep-out/r4-after` (`work/round4/wave0.sh` with `--out sweep-out/r4-after`), build the
before/after contact sheet (`work/round4/contact-sheet.py`) into a zip on the Desktop; the strict budgets journey green in
EN and TR; a11y; the perimeter suite; goldens; listeners clean.
