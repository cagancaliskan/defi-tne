export const meta = {
  name: 'exchangeof-ai-wave-3',
  description: 'Wave 3 of the Exchange of AI build: fix the wave-2 review findings (dependency-ordered fixers), integrate (P6 scenario, journeys, perimeter), then a gate loop and a completeness critic',
  phases: [
    { title: 'Fix', detail: 'shared + transfers-integration first; compliance, admin, report, register, seller alongside; provider after shared; buyer after transfers; desk after both' },
    { title: 'Integrate', detail: 'P6: scenario seed, e2e/routes, smoke, full-lifecycle en+tr, perimeter 1–23, a11y, walkthrough doc' },
    { title: 'Gate loop', detail: 'gate runner → owners fix → gate runner, up to 3 rounds' },
    { title: 'Critic', detail: 'plan-coverage critic; one more fix + gate round if it finds blockers' },
  ],
}

const REPO = '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai'
const B = `${REPO}/docs/build/briefs`
const R = `${REPO}/docs/build/reports`
const PLAN = '/Users/cagancaliskan/.claude/plans/build-the-whole-system-silly-seahorse.md'
const cut = (s, n) => String(s || '').slice(0, n)

// ── Phase 1: fixers. Paths are exclusive per concurrent fixer; dependencies serialise overlaps. ──
const FIX = {
  S: {
    title: 'shared files (catalogues, mirrors, routes, ownership, schema-level policies, job registry, adapters, clock, scripts)',
    model: 'opus', briefs: ['P1-schema.md', 'P3e-alerts-audit-clock.md', 'P4a-mocks.md'],
    owns: ['domain/audit/**', 'domain/enums.ts', 'domain/clock/**', 'domain/fees/**', 'domain/desk-fee/**', 'tests/unit/domain/{audit,clock,fees,desk-fee}/**', 'lib/routes.ts', 'lib/db/schema/*.ts', 'lib/db/client.ts', 'db/migrations/00[1-9][0-9]_*.sql (new files 0016+ only; never edit an applied migration)', 'db/roles.sql', 'tests/db/{schema-drift,grants-rls-coverage,provider-read-path,roles-grants,rls-core,enums}.test.ts', 'docs/ownership.json', 'docs/debt-register.md', 'docs/adr/**', 'docs/build/briefs/{COMMON,WAVE2-COMMON}.md', 'lib/jobs/registry.ts', 'lib/jobs/runner.ts', 'tests/unit/jobs/**', 'next.config.ts', 'package.json (scripts block only)', 'scripts/seed.ts', 'scripts/gen-barrels.ts', 'db/seed/index.ts', 'db/seed/registry.ts', 'adapters/mock/**', 'adapters/index.ts', 'tests/db/mock-adapters.test.ts', 'lib/nav/index-area.ts → rename to lib/nav/index_area.ts (and its importers)', 'e2e/journeys/auth.spec.ts', 'lib/auth/**', 'lib/actions/auth/**', 'content/facts.ts'],
    items: [
      'Audit catalogue (P5-I#4, P5-J#3, and the requests in every wave-2 report): every action name any code passes to writeAudit / the audit writers must be in domain/audit/actions.ts (template enumerable families such as slice transitions from SLICE_STATE). Add tests/unit/domain/audit/catalogue-coverage.test.ts that scans lib/** and app/** for audit action literals and fails on an uncatalogued one.',
      'Drizzle mirrors (P5-I#3 and followups for A, B, F, H, I, P4a): mirror every column and table the 02xx–12xx migrations added (register.commitment new columns + register.commitment_reference, index.intake_decision, core.tenant.admin_suspended_*, desk, compliance, mock schema with explicit snake_case names). tests/db/schema-drift.test.ts must pass and cover the mock schema too.',
      'lib/routes.ts: add desk.providers (/desk/providers) and index.seriesList (/index/series). (B fixer replaces its literal after you.)',
      'docs/ownership.json: add every carve-out the wave-2 reports and reviews request (components/<area>/** for every area, lib/jobs/<area>.ts, tests/db/<area>.test.ts, C-market-seller paths, E-transfers paths incl. market-happy spec, F lib/index/** and components/index/**, I scripts/clock.ts + components/admin/** + lib/queries/dashboard/** + lib/jobs/{audit,registry}.ts, J lib/documents/** + components/report/** + tests/unit/report/** + messages/*/alerts.json, P6 files). Rename lib/nav/index-area.ts to lib/nav/index_area.ts (gen-barrels turns the filename into an identifier) and regenerate barrels.',
      'P5-G#1 BLOCKER, schema half: provider read path. A provider org (the consent authority org, ADR-10 provider_r) must read exactly the market listing/slice/consent_request/execution/instrument rows addressed to it — today the inbox INNER JOINs market.listing whose only policy is tenant_rw (the seller). Add policies or a SECURITY DEFINER view in a new migration; tests/db/provider-read-path.test.ts proves provider A sees its rows, provider B and any customer see none, and no write is granted. In your report state exactly which relation/view and columns the provider fixer (G) must query.',
      'Late-table grants and RLS: every table created after 0012/0013 must carry its schema runtime grants and, when it has tenant_id, ENABLE + FORCE RLS and its policies (P5-H created compliance.appeal without them). One idempotent migration + tests/db/grants-rls-coverage.test.ts over all nine schemas.',
      'desk.deal baseline_before_engagement vs closed_lost (P5-B report request 5): decide from PRD §3 / 05 §3 whether a deal lost before engagement needs a baseline; make the CHECK (new migration) and domain/desk-fee canAdvance agree, with tests.',
      'Job registry: register lib/jobs/compliance.ts (7 jobs), J alerts + digest, and quarterly_review (add the job kind to domain/enums.ts and ops.job_kind in a migration) so pnpm clock advance runs every due job in the ADR-17 order. Unit test: every JOB_KIND is registered or listed as deferred with a reason.',
      'Rate limiting uses the wall clock, not the business clock (a pinned demo clock never refills a bucket, which exhausted the walkthrough report link — P5-J#1 root cause): fix adapters/mock/reference.ts RateLimiter (refilled_at arrives as text; normaliseZ rejects it) and refill on now(). Also call installMailBundles() in adapters/index.ts so every package mail renders its real body (P5-J report request 2). Tests.',
      'domain/clock Timezone: add America/Chicago and America/Los_Angeles with US DST rules, with tests (P5-J report request 5).',
      'scripts/seed.ts: implement --only <name[,name]> (documented in WAVE2-COMMON, never built — P5-G request 2) and keep the --scenario flag P6 needs.',
      'next.config.ts: X-Robots-Tag noindex header for /r/:path*. package.json test:golden: include tests/golden/report/*.test.ts, still run twice (second under LC_ALL=tr_TR.UTF-8).',
      'domain/fees feeDesk duplicates domain/desk-fee deskFee: keep one implementation, re-export the other, tests stay green.',
      'e2e/journeys/auth.spec.ts:32: the password locator no longer matches the label with the required marker (P5-C report request 4).',
      'docs/debt-register.md: record TM4/TM5/TM6/TM8/TM9 not implemented (needs mock fields), the Newsreader static font for the PDF display face, the corpus citation inconsistency (20 cites 19 §5 for the consent authority register), and the founder copy question (16 §6.3 "List-price benchmark, not a market index" vs deny group G) as FOUNDER INPUT.',
      'docs/build/briefs COMMON.md + WAVE2-COMMON.md: run one journey with "pnpm exec playwright test e2e/journeys/<file> --project=en --project=tr" (pnpm test:e2e -- <file> ignores the filter); document seed --only.',
    ],
  },
  T: {
    title: 'transfers integration (every match / consent / funding / execution / settlement path goes through transfers core; the missing market pages)',
    model: 'opus', briefs: ['P5E-transfers.md', 'P5B-desk.md', 'P5D-market-buyer-rfq.md'],
    owns: ['lib/actions/transfers/**', 'lib/queries/transfers/**', 'lib/actions/lifecycle/**', 'components/transfers/**', 'lib/ledger/**', 'lib/jobs/transfers.ts', 'db/migrations/06[0-9][0-9]_*.sql (new only)', 'db/seed/transfers.ts', 'messages/*/transfers.json', 'tests/actions/transfers/**', 'tests/db/transfers.test.ts', 'e2e/journeys/{market-happy,exits}.spec.ts', 'lib/actions/desk/{matching,consents,executions}.ts', 'lib/queries/desk/{matching,consents,executions}.ts', 'app/[locale]/(staff)/desk/{matching,consents,executions,reconciliation}/**', 'lib/actions/market-buyer/{rfq,browse}.ts', 'lib/jobs/rfq.ts', 'db/seed/market-buyer.ts', 'app/[locale]/(customer)/market/{settlements,invoices,evidence,matches}/**', 'app/[locale]/(customer)/market/listings/[id]/page.tsx (embedding the transfer widgets only)', 'lib/nav/market.ts (nav entries for settlements/invoices only)', 'messages/*/market-common.json (nav keys only)'],
    items: [
      'P5-B#1 + P5-B#2 + P5-B#3 + P5-B-DE1 (BLOCKERS): lib/actions/desk/matching.ts must call transfers core createMatch (fee assessment, ADR-04 eligibility, 20% buyer cap, server-side UBO overlap, attestation re-poll). Delete the desk re-implementation; a slice matched from /desk/matching must reach settled and printed. Tests.',
      'P5-B#4 (matching.ts part): money and rates as decimal strings, never z.coerce.number.',
      'P5-B#6: the matching page USD reference of the corridor is an FX-converted value (domain/fx usdRef with the fx_rate row), not the settlement-currency number relabelled.',
      'P5-D#1 (BLOCKER): acceptQuote in lib/actions/market-buyer/rfq.ts and bidLift in browse.ts call transfers core createMatch; delete their own slice/match inserts. Tests.',
      'P5-E#4 + P5-E-DE3: lib/actions/desk/consents.ts and executions.ts call sendConsentRequest / recordProviderResponse (which runs fundOnConsent) / recordExecution; a slice consented from /desk/consents collects funds. Tests.',
      'P5-E#1 + P5-E-DE1 + P5-E-DE2 (BLOCKERS): build /market/settlements, /market/invoices (the T&E fee invoice separately from the transfer, in the right currency with usd_ref for TRY), /market/evidence/[packId], EN+TR, every state (E0/L/ERR/REF/SUPPRESSED), nav entries, figures through Figure/Money, stamps through Stamp.',
      'P5-E#2 (BLOCKER): /desk/reconciliation renders break amount and count through Money/FigureCell with unit, precision, observedAt, quality (use ReconciliationTable / reconciliationRuns).',
      'P5-E#3: embed ConsentStatus / ExecutionChecklist / SettlementSummary / EvidencePackView on /market/matches/[id], /market/listings/[id] (slice section), /desk/consents/[id], /desk/executions/[sliceId]. (Provider pages are the provider fixer’s.)',
      'P5-E#5: the unused _actor parameter warning in core/consent.ts.',
      'Followup (P5-F report): lib/jobs/rfq.ts writes index.market_reference directly and is refused by the barrier — call insertMarketReference() from lib/index/reference.ts through the index role path it provides.',
      'Followup (NDA, three representations): market.listing.buyer_nda_accepted_at (0007), market.buyer_nda_acceptance (0501) and core.document kind=buyer_nda (read by transfers core). Decide the single source per ADR-04/ADR-15, implement it in the createMatch guard and seed, and write the decision (table, columns, who writes it) in your report for the buyer fixer (D), who changes /market/nda and the browse gate after you.',
    ],
  },
  H: {
    title: 'compliance', model: 'sonnet', briefs: ['P5H-compliance.md'],
    owns: ['app/[locale]/(staff)/compliance/**', 'components/compliance/**', 'lib/actions/compliance/**', 'lib/queries/compliance/**', 'lib/jobs/compliance.ts', 'db/migrations/09[0-9][0-9]_*.sql (new only)', 'db/seed/compliance.ts', 'messages/*/compliance.json', 'tests/actions/compliance/**', 'tests/db/compliance.test.ts', 'e2e/journeys/compliance.spec.ts'],
    items: [
      'P5-H#1 + P5-H-DE1 (BLOCKER): overturning an appeal lifts the sanction only through an approved four_eyes_action (requester ≠ approver, never the revenue owner) that sets lift_four_eyes_id; the seeded open appeal can be overturned end to end. Tests (action + DB).',
      'P5-H#3: refusal codes that no action throws are either wired to the rule they name or removed; each remaining code has its corpus rule in both locales.',
      'Followup: tests/db/compliance.test.ts covering what 0900/0901 added (appeal grants/RLS, job kinds, CHECKs).',
    ],
  },
  I: {
    title: 'admin and regulator', model: 'sonnet', briefs: ['P5I-admin-dashboards.md'],
    owns: ['app/[locale]/(staff)/{admin,regulator}/**', 'components/admin/**', 'lib/actions/admin/**', 'lib/queries/{admin,dashboard}/**', 'db/seed/admin.ts', 'messages/*/admin.json', 'tests/actions/admin/**', 'e2e/journeys/admin.spec.ts'],
    items: [
      'P5-I#1: every count on /regulator (market five tiles, weekly table slicesExecuted/prints) through Figure/FigureCell.',
      'P5-I#2: changeMode selects price_mode and audits from_price_mode / to_price_mode correctly (and from/to market_form and integration_depth under their own names). Test.',
      'Followup (P5-I self-report): sweep every admin/regulator page for a bare number, a raw timestamp or a raw href, and every mutating admin action for a missing revalidatePath; fix what you find.',
      'Followup: the eslint error in db/seed/admin.ts.',
    ],
  },
  J: {
    title: 'report, alerts, digest, mail, /method', model: 'opus', briefs: ['P5J-report-alerts.md'],
    owns: ['app/r/**', 'app/api/r/**', 'lib/report/**', 'lib/documents/**', 'components/report/**', 'lib/jobs/{alerts,digest}.ts', 'app/[locale]/method/**', 'app/[locale]/(customer)/register/alerts/**', 'messages/*/{report,mail,method,alerts}.json', 'db/seed/report.ts', 'tests/{actions,unit,golden}/report/**', 'e2e/journeys/report.spec.ts'],
    items: [
      'P5-J#1 + P5-J-DE1: the walkthrough opens Northwind’s seeded report link at minute 0 — its rate limit must never be exhausted by the demo’s own use: lib/report/link.ts’s SQL fallback refills on the wall clock (now()), not ops.now(); test that a pinned business clock still refills. (The shared fixer fixes the adapter itself.)',
      'P5-J#4: MAIL_TEMPLATES has 32 entries while the brief/report says 33 — reconcile against the template catalogue the plan and P4a named; every id has EN and TR bodies; golden mail test covers all.',
      'Followup: any remaining lint:fmt finding in lib/report/model.ts.',
    ],
  },
  A: {
    title: 'register', model: 'sonnet', briefs: ['P5A-register.md'],
    owns: ['app/[locale]/(customer)/register/** (except alerts/**)', 'app/[locale]/(customer)/settings/{billing,payout}/**', 'components/register/**', 'lib/actions/register/**', 'lib/queries/register/**', 'lib/jobs/register.ts', 'db/migrations/02[0-9][0-9]_*.sql (new only)', 'db/seed/register.ts', 'messages/*/register.json', 'scripts/te.ts', 'tests/actions/register/**', 'tests/db/register.test.ts', 'e2e/journeys/register.spec.ts'],
    items: [
      'P5-A#1: pnpm te commitment load with a commitment_id that does not resolve for the target tenant is refused, never silently inserted. Test.',
      'Followup (P5-J request): lib/actions/register/reports.ts and db/seed/register.ts generate reports through J’s generateReport() and lib/report/token.ts, so a freshly generated report renders all ten blocks, not the headline-only legacy note.',
      'Followup (P5-A self-report): seeded commitments lacking an ends_on clause quote (e.g. Northwind Azure pay-as-you-go) carry the quote or an explicit unknown, so editing them in the demo is not refused clause_ref_required.',
      'Followup (P5-F report): one observed_bilateral Azure PTU reference at 6450.0 against ~145 for the rest — a total entered as a per-unit rate. Fix the seed row and validate unit/rate in record_observed_bilateral. Test.',
    ],
  },
  C: {
    title: 'market seller', model: 'sonnet', briefs: ['P5C-market-seller.md'],
    owns: ['lib/actions/market-seller/**', 'lib/queries/market-seller/**', 'tests/actions/market-seller/**'],
    items: [
      'P5-C#2: submitQuoteAction must not write valid_until from the RFQ deadline; let the ADR-12 trigger (or domain/rfq quoteValidUntil) set deadline + 48h, and assert it in a test.',
    ],
  },
  G: {
    title: 'provider portal', model: 'opus', briefs: ['P5G-provider.md'], after: ['S', 'T'],
    owns: ['app/[locale]/(provider)/**', 'components/provider/**', 'lib/actions/provider/**', 'lib/queries/provider/**', 'db/migrations/08[0-9][0-9]_*.sql (new only)', 'db/seed/provider.ts', 'messages/*/provider.json', 'tests/actions/provider/**', 'tests/db/provider.test.ts', 'e2e/journeys/provider.spec.ts'],
    items: [
      'P5-G#1 + P5-G-DE1 + P5-G-DE2 (BLOCKER, query half): switch inbox/consents/executions queries to the provider read path the shared fixer built (its report is attached); the seeded Azure and Nebius authorities see their consent requests and slices. Tests.',
      'P5-G#2 (BLOCKER): the briefing sums stranded_p50 only in one currency (convert through domain/fx with the dated fx_rate, or filter and say so), k-anonymity ≥5 tenants, ≤30% share.',
      'P5-G#3: the offer-ladder ceiling through Money.',
      'P5-G#4: carve-out propose/sign are idempotent through the transfers withIdempotency path (24h replay). Test.',
      'P5-G#5: ProviderFrame calls requireProviderAccess instead of duplicating it.',
      'P5-G-DE3: /provider/briefing renders the anonymised Azure PTU curve on the seeded data (≥5 customer tenants with Azure PTU forecasts — add them to db/seed/provider.ts if the register seed does not carry them).',
      'Followup (P5-A report): provider.nav.{inbox,carveOuts,record,briefing} messages are missing (errors on every shell render).',
      'Followup: embed the transfers widgets (ConsentStatus, ExecutionChecklist) on /provider/consents/[id] and /provider/executions/[sliceId]; run the full seed and confirm the later exhibits (seller02-consented, signed carve-out, forecast rows) land.',
    ],
  },
  D: {
    title: 'market buyer + RFQ', model: 'sonnet', briefs: ['P5D-market-buyer-rfq.md'], after: ['T'],
    owns: ['app/[locale]/(customer)/market/{browse,rfq,payment-method,nda}/**', 'components/market/{sealed-quotes,rfq,browse,nda,payment}*', 'lib/queries/market-buyer/**', 'lib/actions/market-buyer/** (rfq.ts and browse.ts now call transfers core — keep that)', 'db/migrations/05[0-9][0-9]_*.sql (new only)', 'messages/*/market-buyer.json', 'tests/actions/market-buyer/**', 'e2e/journeys/rfq.spec.ts'],
    items: [
      'P5-D#2 + P5-D-DE3: /market/browse shows provider_billing_to_buyer only to a buyer with an accepted NDA (the single source the transfers fixer chose — its report is attached), suppressed with a reason otherwise.',
      'P5-D#3: the action tests the brief requires — buyer eligibility gate, the NDA gate on the rate column, RFQ sealed until deadline / reveal / accept within 48h through createMatch, future-delivery refusal logged.',
      'P5-D#4 + P5-D#5: validUntil and transferBy through Stamp (dateOnly for transfer_by).',
      'P5-D#6: quoteCount through FigureCell.',
      'P5-D#7: routes.market.match(id) instead of the template string.',
    ],
  },
  B: {
    title: 'desk', model: 'sonnet', briefs: ['P5B-desk.md'], after: ['S', 'T'],
    owns: ['app/[locale]/(staff)/desk/** (except matching, consents, executions, reconciliation)', 'components/desk/**', 'lib/actions/desk/** (except matching.ts, consents.ts, executions.ts)', 'lib/queries/desk/** (except matching, consents, executions)', 'lib/nav/desk.ts', 'lib/jobs/desk.ts', 'db/migrations/03[0-9][0-9]_*.sql (new only)', 'db/seed/desk.ts', 'messages/*/desk.json', 'tests/actions/desk/**', 'tests/db/desk.test.ts', 'e2e/journeys/desk.spec.ts'],
    items: [
      'P5-B#4 (the rest): deals.ts recovery amount, providers.ts ceilingUsd, the reference-data actions — decimal strings, never z.coerce.number. Tests.',
      'Followup: replace the literal /desk/providers in lib/nav/desk.ts and revalidatePath with routes.desk.providers (added by the shared fixer).',
      'Followup (P5-G request): a signed carve-out is applied by the desk — an audited desk action sets market.carve_out_proposal.applied_at and market.instrument_rule consent_status = standing; the provider page shows it applied.',
      'Followup (P5-E report): the seeded inactive consent_authority:anthropic versus the transfers seed’s active one for the refused exhibit — reconcile with the "Anthropic consent unknown" instrument exhibit so both exhibits are true.',
      'Followup: tests/db/desk.test.ts covering 0300/0301/0303; keep desk actions and seed consistent with the shared fixer’s closed_lost decision (its report is attached).',
    ],
  },
}

const fixPrompt = (id, extra) => {
  const f = FIX[id]
  return `You are wave-3 FIXER "${id}" — ${f.title} — for the Exchange of AI build in ${REPO}.\n\nRead in order and in full: ${B}/COMMON.md, ${B}/WAVE2-COMMON.md, ${B}/WAVE3-FIX.md, ${f.briefs.map((b) => `${B}/${b}`).join(', ')}; consult the plan ${PLAN} for every rule you touch. Item ids resolve in ${R}/wave2-reviews.json and ${R}/wave2-orchestrator-followups.md (see WAVE3-FIX.md). The wave-2 package reports are in ${R}/wave2-reports.md.\n\nPaths you may edit in this wave (overrides docs/ownership.json for you):\n${f.owns.map((p) => `- ${p}`).join('\n')}\n\nYour items:\n${f.items.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n${extra ? `\n${extra}\n` : ''}\nReturn the report WAVE3-FIX.md specifies.`
}
const fixer = (id, extra) => agent(fixPrompt(id, extra), { label: `fix:${id}`, phase: 'Fix', effort: 'high', model: FIX[id].model })

phase('Fix')
const out = {}
const sP = fixer('S').then((r) => (out.S = r))
const tP = fixer('T').then((r) => (out.T = r))
const side = ['H', 'I', 'J', 'A', 'C'].map((id) => fixer(id).then((r) => (out[id] = r)))
const gP = Promise.all([sP, tP]).then(() => fixer('G', `Report of fixer S (shared — the provider read path is in it):\n${cut(out.S, 12000)}\n\nReport of fixer T (transfers):\n${cut(out.T, 6000)}`)).then((r) => (out.G = r))
const dP = tP.then(() => fixer('D', `Report of fixer T (transfers — the NDA decision is in it):\n${cut(out.T, 12000)}`)).then((r) => (out.D = r))
const bP = Promise.all([sP, tP]).then(() => fixer('B', `Report of fixer S (shared — routes and the closed_lost decision):\n${cut(out.S, 8000)}\n\nReport of fixer T (transfers — desk matching/consents/executions now call core):\n${cut(out.T, 8000)}`)).then((r) => (out.B = r))
await Promise.all([sP, tP, gP, dP, bP, ...side])
log(`fix phase done: ${Object.keys(out).filter((k) => out[k]).length}/10 fixer reports`)

// Security perimeter (added at the 15 Sep resume): a fixer found app_tenant could read ~40 RLS-off
// tables. A dedicated agent wrote and applied 0020_tenant_read_perimeter.sql before a halt; this step
// verifies it, writes the perimeter test and closes any gap in 0021+ — before P6 builds on it.
out.SEC = await agent(
  `You are the wave-3 SECURITY FIXER for the Exchange of AI build in ${REPO}. Read ${B}/COMMON.md, ${B}/WAVE3-FIX.md (its rules bind you), CLAUDE.md, docs/adr/0003-panel-decisions.md (ADR-09, ADR-10), the plan ${PLAN} (Invariants 14 and 15, the DB roles section), db/roles.sql, db/migrations/0012_grants.sql, 0013_rls.sql, 0015–0019, and ${R}/wave2-orchestrator-followups.md (section "Cross-tenant read perimeter").\n\nContext: app_tenant (customer and provider sessions) held SELECT, and on five schemas INSERT/UPDATE/DELETE, on every table in its schemas, while 0013 only put RLS on tables with a tenant_id — so a customer session could read other organisations' fee invoices, payment events, ledger lines, halts, four-eyes actions, waitlist emails, and even rewrite the lifecycle matrix and consent_authority. A previous security agent wrote db/migrations/0020_tenant_read_perimeter.sql (read its header: the classification table and rules — reference / party / tenant-view / staff-only) and it IS APPLIED to the shared database with a matching checksum. That agent was stopped before it wrote the test and before it verified the application still works. Never edit 0020 — put any correction in 0021+.\n\nDo:\n1. Re-run the classification against pg_catalog yourself: every relation app_tenant, app_index or app_regulator can read or write, with relrowsecurity/relforcerowsecurity and its policies. Confirm 0020's decisions hold for every relation, including views owned by app_migrator (0020 found register.usage_line_current returned every tenant's usage) and anything created after 0020 by other fixers (0801 provider, 0603 transfers, 03xx desk, 05xx buyer, 09xx compliance, 10xx admin).\n2. Write tests/db/tenant-read-perimeter.test.ts (vitest.db.config.ts, tests/helpers/db.ts style): enumerate every relation from pg_catalog; as a tenant of org A zero rows of org B in every party-scoped table and tenant view; permission denied (42501) or zero rows in staff-only tables; reference tables readable and not writable; app_index outside the index schema only what the barrier grants; fail on any relation with no decision (explicit reference allowlist with a one-line reason each).\n3. Find every code path that reads or writes these relations while running as app_tenant (grep lib/queries, lib/actions, lib/report, lib/jobs, app, adapters for the relation names; check the session helper — withSession as tenant vs withStaff/withIndex/withRegulator/migrator). Each legitimate tenant read or write must keep working under 0020; where it breaks, fix it with a corrective migration (a policy that admits exactly its rows, or a SECURITY DEFINER function) — never by re-granting table-wide. Triggers that write audit/state-event rows as the invoker must keep working; ops.now() must keep working for every role.\n4. Verify: pnpm typecheck; pnpm lint:schema; pnpm exec vitest run --config vitest.db.config.ts tests/db (the whole DB suite, run once, alone — if the template database is being recreated by someone else you will see "database does not exist"/CONNECTION_CLOSED: wait and re-run); pnpm exec vitest run; pnpm db:migrate; the full pnpm db:seed; then GET-check as seeded users on http://localhost:3000 (sign in via POST /api/auth/sign-in/email with credentials from db/seed/auth.ts — never type a password into a browser) that /en/register, /en/register/price, /en/register/attribution, /en/register/alerts, /en/market/listings, /en/market/invoices, /en/market/settlements, /en/market/matches, /en/provider, /en/provider/record, /en/signatures, /en/settings/payout, /en/desk, /en/desk/reconciliation, /en/compliance, /en/index and /en/regulator render 200 with their data.\n\nPaths you may edit: db/migrations/002[1-9]_*.sql (new only), tests/db/tenant-read-perimeter.test.ts, and — only where a legitimate tenant path cannot be expressed as a policy — the single query file that must call a SECURITY DEFINER function (name it in your report). Never loosen a policy, grant, CHECK or test beyond restoring a legitimate path. Never pnpm db:reset/db:nuke, rm -rf .next, pnpm dev, next start, Playwright; no git commit; no pnpm add.\n\nReturn the WAVE3-FIX.md report plus the final classification table (relation · class · decision · reason) and every tenant code path you checked with its outcome.`,
  { label: 'fix:SEC', phase: 'Fix', effort: 'high', model: 'opus' })

// ── Phase 2: integration ──
phase('Integrate')
const fixerDigest = Object.entries(out).map(([k, v]) => `\n\n===== fixer ${k} report =====\n${cut(v, 5000)}`).join('')
const p6 = await agent(
  `You are executing work package P6 (integration) of the Exchange of AI build in ${REPO}. Read, in order and in full: ${B}/COMMON.md, ${B}/WAVE2-COMMON.md, ${B}/P6-integration.md, the plan ${PLAN}, ${R}/wave2-reports.md, ${R}/wave2-orchestrator-followups.md. Wave-3 fixers have just finished; their reports are below — build on what they changed.\n\nFacts the fixers and reviewers established that the walkthrough depends on:\n- Series A reaches 5/5 only if the Northwind→Lakeshore Azure PTU print is westeurope / D2, its listing expires_on is 180–365 days after settlement (inTenorBucket), and it lands within 30 days of the four seeded Series A prints (epoch −20…−5 d).\n- The report link the demo opens first must not be rate-limited by earlier runs (the reset clears ops.rate_limit_bucket; confirm).\n- Provider authorities read their inbox through the provider read path (fixer S/G).\n- Every match/consent/execution/settlement goes through lib/actions/transfers/core/*.\n- Run one journey with: pnpm exec playwright test e2e/journeys/<file> --project=en --project=tr (pnpm test:e2e -- <file> ignores the filter). You are the only agent using port 3100 in this phase; the founder's next dev on 3000 and Postgres on 5432 stay up; never rm -rf .next.\n- pnpm db:reset (CONFIRM_DB_RESET=1, never db:nuke) is allowed for you: the reset IS the walkthrough scenario. Run it at the start and at the end and report both row counts. The founder's preview on 3000 reads the same database — leave it in the walkthrough state at the end.\n${fixerDigest}\n\nWhen finished, return the report COMMON.md specifies plus the dead-end list and the per-invariant table your brief asks for.`,
  { label: 'P6', phase: 'Integrate', effort: 'high', model: 'opus' })

// ── Phase 3: gate loop ──
const OWNER_TO_FIXER = {
  'P0-scaffold': 'S', 'P1-schema': 'S', 'P2-auth': 'S', 'P3a-domain': 'S', 'P3b-domain': 'S', 'P3c-domain': 'S', 'P3d-domain': 'S', 'P3e-domain': 'S', 'P3f-domain': 'S', 'P4a-mocks': 'S', 'P4b-csv': 'S', generated: 'S',
  'A-register': 'A', 'B-desk': 'B', 'C-market-seller': 'C', 'D-market-buyer': 'D', 'E-transfers': 'T', 'F-index': 'F', 'G-provider': 'G', 'H-compliance': 'H', 'I-admin': 'I', 'J-report': 'J', 'P6-integration': 'P6',
}
const ROUND_BRIEF = { S: 'P1-schema.md', A: 'P5A-register.md', B: 'P5B-desk.md', C: 'P5C-market-seller.md', D: 'P5D-market-buyer-rfq.md', T: 'P5E-transfers.md', F: 'P5F-index.md', G: 'P5G-provider.md', H: 'P5H-compliance.md', I: 'P5I-admin-dashboards.md', J: 'P5J-report-alerts.md', P6: 'P6-integration.md' }
const GATE_SCHEMA = {
  type: 'object',
  properties: {
    green: { type: 'boolean' },
    commands: { type: 'array', items: { type: 'object', properties: { command: { type: 'string' }, pass: { type: 'boolean' }, summary: { type: 'string' } }, required: ['command', 'pass', 'summary'] } },
    failing: { type: 'array', items: { type: 'object', properties: { command: { type: 'string' }, owner_package: { type: 'string' }, file: { type: 'string' }, excerpt: { type: 'string' } }, required: ['command', 'owner_package', 'excerpt'] } },
    walkthrough_dead_ends: { type: 'array', items: { type: 'object', properties: { step: { type: 'string' }, url: { type: 'string' }, locale: { type: 'string' }, reason: { type: 'string' }, owner_package: { type: 'string' } }, required: ['step', 'reason', 'owner_package'] } },
    servers_left_running: { type: 'array', items: { type: 'string' } },
  },
  required: ['green', 'commands', 'failing', 'walkthrough_dead_ends', 'servers_left_running'],
}
const gateRun = (label, ph) => agent(
  `You are the GATE RUNNER for the Exchange of AI build in ${REPO}. Do not modify source files. Read ${B}/COMMON.md rules 11 and 13 and ${B}/P6-integration.md. Run, in order, recording pass/fail and the first 30 lines of any failure: pnpm typecheck · pnpm lint · pnpm lint:copy · pnpm lint:fmt · pnpm lint:enums · pnpm lint:tokens · pnpm lint:schema · pnpm test · pnpm test:db · pnpm test:golden · pnpm test:perimeter (if the script exists; otherwise pnpm exec vitest run tests/perimeter) · pnpm build · pnpm test:e2e (every journey, projects en and tr, port 3100 — the founder's next dev on 3000 and Postgres on 5432 stay up; never rm -rf .next; stop anything you start). Name the owning package for every failure from docs/ownership.json (use its exact key, e.g. "E-transfers", "P1-schema", "P6-integration"). Then run pnpm walkthrough and, from the full-lifecycle journey results plus a GET crawl of each walkthrough URL on http://localhost:3000 in /en and /tr as the step's seeded user, list every step that cannot be completed (step, URL, locale, reason, owning package). If the database is not in the walkthrough state, run CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough first and say so. Finish with lsof -nP -iTCP -sTCP:LISTEN and list anything you left running (expected: 3000, 5432, and the founder's unrelated :4321). green = every command passes and there are no dead ends.`,
  { label, phase: ph, schema: GATE_SCHEMA, agentType: 'general-purpose', effort: 'high', model: 'sonnet' })

const fixRound = async (gate, round, ph) => {
  const groups = {}
  const add = (owner, item) => { const k = OWNER_TO_FIXER[owner] || 'S'; (groups[k] = groups[k] || []).push(item) }
  for (const f of gate.failing || []) add(f.owner_package, `${f.command} fails${f.file ? ` in ${f.file}` : ''}: ${cut(f.excerpt, 1500)}`)
  for (const d of gate.walkthrough_dead_ends || []) add(d.owner_package, `walkthrough dead end — ${d.step} (${d.locale || '?'} ${d.url || ''}): ${d.reason}`)
  const ids = Object.keys(groups)
  log(`gate round ${round}: ${ids.length} owners with work (${ids.join(', ')})`)
  // S (shared files) runs first and alone when present; the area owners then run in parallel.
  const res = {}
  const roundPrompt = (k) => `You are the gate-loop FIXER for ${k === 'P6' ? 'P6-integration' : `owner ${k}`} (round ${round}) of the Exchange of AI build in ${REPO}. Read ${B}/COMMON.md, ${B}/WAVE3-FIX.md and ${B}/${ROUND_BRIEF[k] || 'COMMON.md'}; consult the plan ${PLAN}. Edit only the paths docs/ownership.json gives ${k === 'S' ? 'the P0/P1/P2/P3/P4 packages and the generated barrels' : k === 'T' ? 'E-transfers' : k === 'P6' ? 'P6-integration' : `the ${k} area`} (WAVE3-FIX.md rules apply; P6 may run Playwright on 3100 and pnpm db:reset with CONFIRM_DB_RESET=1 — nobody else may). Make every item below pass without loosening any gate, CHECK, policy or test; if an item is wrong, say so with evidence.\n\nItems:\n${groups[k].map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nReturn the report WAVE3-FIX.md specifies.`
  if (groups.S) res.S = await agent(roundPrompt('S'), { label: `gate-fix:S:r${round}`, phase: ph, effort: 'high', model: 'opus' })
  const rest = ids.filter((k) => k !== 'S' && k !== 'P6')
  await parallel(rest.map((k) => () => agent(roundPrompt(k), { label: `gate-fix:${k}:r${round}`, phase: ph, effort: 'high', model: k === 'T' || k === 'G' || k === 'J' ? 'opus' : 'sonnet' }).then((r) => (res[k] = r))))
  if (groups.P6) res.P6 = await agent(roundPrompt('P6'), { label: `gate-fix:P6:r${round}`, phase: ph, effort: 'high', model: 'opus' })
  return res
}

phase('Gate loop')
let gate = await gateRun('gate:r0', 'Gate loop')
const rounds = []
for (let round = 1; round <= 3 && gate && !gate.green; round++) {
  rounds.push(await fixRound(gate, round, 'Gate loop'))
  gate = await gateRun(`gate:r${round}`, 'Gate loop')
  log(`gate after round ${round}: ${gate && gate.green ? 'GREEN' : `${(gate && gate.failing.length) || '?'} failing, ${(gate && gate.walkthrough_dead_ends.length) || '?'} dead ends`}`)
}

// ── Phase 4: completeness critic ──
phase('Critic')
const CRITIC_SCHEMA = {
  type: 'object',
  properties: {
    missing: { type: 'array', items: { type: 'object', properties: { severity: { type: 'string', enum: ['blocker', 'major', 'minor'] }, plan_ref: { type: 'string' }, what: { type: 'string' }, owner_package: { type: 'string' } }, required: ['severity', 'plan_ref', 'what', 'owner_package'] } },
    founder_inputs: { type: 'array', items: { type: 'string' } },
  },
  required: ['missing', 'founder_inputs'],
}
const critic = await agent(
  `You are the COMPLETENESS CRITIC for the Exchange of AI build in ${REPO}. Read-only. Read the approved plan ${PLAN} end to end and check it against the tree: every route in the Page map exists and renders its states (E0/L/ERR/REF/SUPPRESSED) in /en and /tr; every one of the 23 invariants has a named test in tests/perimeter that asserts it (not a placeholder); every Seed exhibit named in the plan exists in the walkthrough database; every ADR-01…20 decision is implemented where the plan says; every job kind in ADR-17 runs; the Deferred list is recorded in docs/debt-register.md with triggers; the three founder inputs are shown in-app as [FOUNDER INPUT]. Report only what is missing or wrong, with the plan line and the owning package key from docs/ownership.json. Do not repeat anything the last gate run already lists:\n${cut(JSON.stringify(gate), 6000)}`,
  { label: 'critic', phase: 'Critic', schema: CRITIC_SCHEMA, agentType: 'general-purpose', effort: 'high', model: 'sonnet' })

const serious = ((critic && critic.missing) || []).filter((m) => m.severity !== 'minor')
if (serious.length) {
  const asGate = { failing: serious.map((m) => ({ command: `plan coverage (${m.plan_ref})`, owner_package: m.owner_package, excerpt: m.what })), walkthrough_dead_ends: [] }
  rounds.push(await fixRound(asGate, 'critic', 'Critic'))
  gate = await gateRun('gate:final', 'Critic')
}

return { fixers: out, p6, gate, rounds, critic }
