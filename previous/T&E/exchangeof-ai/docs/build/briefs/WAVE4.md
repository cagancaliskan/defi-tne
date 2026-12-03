# Wave 4 — close the build (read after COMMON.md and WAVE3-FIX.md)

Waves 0–3 are committed (`1bbac86`). At the end of wave 3 every gate passed except the Playwright journeys, and the 20-minute walkthrough had **zero dead ends** in `en` and `tr`. Wave 4 closes what is left:

1. **Security, write side.** Read access is closed (0020/0021, `tests/db/tenant-read-perimeter.test.ts`). Writes are not: `tenant_id` tables give `app_tenant` INSERT/UPDATE/DELETE under all-command policies, so a customer session can write fields only staff or the broker may (its own KYB tier, payout accounts, subscription, match/settlement/evidence rows).
2. **The e2e items** the last wave-3 gate run left (`docs/build/reports/wave3-gates-and-critic.json`, the last object with `green`; ids E1–E12 in your prompt).
3. **The loading state** (`product.md` §0 "L") on every route that lacks one.
4. **The signed-in landing**: `app/[locale]/page.tsx` is still P0's placeholder; staff seats land on it after sign-in instead of their area.
5. **Open follow-ups** still valid in `docs/build/reports/wave2-orchestrator-followups.md` (a triage agent classifies them; you get only the ones routed to you).

Every rule in `WAVE3-FIX.md` binds you: your prompt's path list overrides `docs/ownership.json`; never loosen a gate, CHECK, policy, grant, test or copy rule; no `pnpm db:reset`/`db:nuke`, no `rm -rf .next`, no `pnpm dev`/`next start`/Playwright (the gate runner owns port 3100) unless your prompt says you may; no commits; no `pnpm add`.

## Conventions that wave 3 settled (do not re-litigate)
- **Refusals go through the shared gate**: `components/auth/customer-gate.tsx` (`areaGate`, `customerOnlyGate`) writes the `audit_event` row and renders `<Refusal>` **before** any area query runs. A frame that renders its own refusal, or a page that queries before gating, is a defect.
- **Staff verbs are not seller verbs** (Invariant 10): staff act through `desk.*`/`compliance.*` verbs; `listing.transition.*` stays with the seller's `signing_officer`.
- **Every broker operation** goes through `lib/actions/transfers/core/*` and `lib/actions/lifecycle/transition.ts`.
- **Numbers** through `<Figure>`/`<FigureCell>`/`<Money>`/`<Rate>`; **dates** through `<Stamp>`; the smoke journey fails on any bare digit outside `data-figure`.
- **Loading state**: a static ghost frame, no figure, no zero, no shimmer (see `app/[locale]/(customer)/market/invoices/loading.tsx` and `components/app/page-skeleton.tsx`). Its shape follows the page (table rows, tiles, a form).
- **Journeys** sign in through the helper that waits for the action to finish (`e2e/journeys/auth.spec.ts` `signIn()` — reuse the fixture in `e2e/fixtures`), scope locators (Next injects `#__next-route-announcer__` with `role="alert"` on every page), and never leave the business clock moved (reset in `afterAll`).

## Report
As in `WAVE3-FIX.md`: per item id `fixed` (files + the test that proves it) · `rejected` (why, corpus line) · `needs <owner>` (exact change); verification output per command; anything new you found; `git status --short` of the paths you touched; servers started/stopped.
