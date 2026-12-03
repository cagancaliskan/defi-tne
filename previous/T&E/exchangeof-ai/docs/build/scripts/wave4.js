export const meta = {
  name: 'exchangeof-ai-wave-4',
  description: 'Wave 4 of the Exchange of AI build: security write side, loading states and follow-up triage in parallel; then the area gates, signed-in landing and the wave-3 e2e items per owner; then a gate loop and a completeness critic',
  phases: [
    { title: 'Secure + fill', detail: 'write-side perimeter (Opus) · loading states per area (Sonnet ×9) · follow-up triage (read-only)' },
    { title: 'Fix', detail: 'area gates + signed-in landing · per-owner e2e items and triaged follow-ups · journey harness' },
    { title: 'Gate loop', detail: 'gate runner → owners fix → gate runner, up to 3 rounds' },
    { title: 'Critic', detail: 'plan-coverage critic; one more fix + gate round if it finds blockers or majors' },
  ],
}

const REPO = '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai'
const B = `${REPO}/docs/build/briefs`
const R = `${REPO}/docs/build/reports`
const PLAN = '/Users/cagancaliskan/.claude/plans/build-the-whole-system-silly-seahorse.md'
const cut = (s, n) => String(s || '').slice(0, n)
const READ = `Read in order and in full: ${B}/COMMON.md, ${B}/WAVE2-COMMON.md, ${B}/WAVE3-FIX.md, ${B}/WAVE4.md; consult the plan ${PLAN} for every rule you touch.`
const OWNER_KEYS = ['P0-scaffold', 'P1-schema', 'P2-auth', 'P3a-domain', 'P3b-domain', 'P3c-domain', 'P3d-domain', 'P3e-domain', 'P3f-domain', 'P4a-mocks', 'P4b-csv', 'A-register', 'B-desk', 'C-market-seller', 'D-market-buyer', 'E-transfers', 'F-index', 'G-provider', 'H-compliance', 'I-admin', 'J-report', 'P6-integration', 'generated']
const AREA_BRIEF = { 'A-register': 'P5A-register.md', 'B-desk': 'P5B-desk.md', 'C-market-seller': 'P5C-market-seller.md', 'D-market-buyer': 'P5D-market-buyer-rfq.md', 'E-transfers': 'P5E-transfers.md', 'F-index': 'P5F-index.md', 'G-provider': 'P5G-provider.md', 'H-compliance': 'P5H-compliance.md', 'I-admin': 'P5I-admin-dashboards.md', 'J-report': 'P5J-report-alerts.md', 'P6-integration': 'P6-integration.md', 'P2-auth': 'P2-auth.md' }
const SHARED = ['P0-scaffold', 'P1-schema', 'P3a-domain', 'P3b-domain', 'P3c-domain', 'P3d-domain', 'P3e-domain', 'P3f-domain', 'P4a-mocks', 'P4b-csv', 'generated']
const ownerOf = (k) => (SHARED.includes(k) ? 'SHARED' : k)
/** Every owner key a free-text owner field names; a finding naming several owners goes to each. */
const ownersIn = (text) => {
  const found = OWNER_KEYS.filter((k) => String(text || '').includes(k)).map(ownerOf)
  return found.length ? [...new Set(found)] : ['SHARED']
}
const heavy = (k) => ['SHARED', 'P2-auth', 'E-transfers', 'G-provider', 'J-report', 'P6-integration'].includes(k)

// ── Phase 1: security write side + loading states + triage (disjoint paths) ─────────────────
phase('Secure + fill')

const secW = agent(
  `You are the wave-4 SECURITY WRITE-SIDE FIXER for the Exchange of AI build in ${REPO}. ${READ} Also read CLAUDE.md, docs/adr/0003-panel-decisions.md (ADR-04, ADR-09, ADR-10, ADR-15), db/roles.sql, db/migrations/0012_grants.sql, 0013_rls.sql, 0016–0022, tests/db/tenant-read-perimeter.test.ts (the read-side test you mirror), and ${R}/wave2-orchestrator-followups.md section "Wave 3 — security fixer (SEC) results".

The defect: tables with tenant_id carry all-command policies (tenant_rw / party_rw FOR ALL) and 0012 granted app_tenant INSERT/UPDATE/DELETE on core, register, desk, market and compliance. So a customer or provider session can write fields only staff or the broker may: compliance.kyb_check (its apply_kyb_tier trigger runs as the invoker — a self-approved KYB tier), compliance.trusted_payout_account, compliance.screen_review, core.subscription, core.staff_tag, core.acknowledgement, desk.deal, desk.lead, and the two-sided market.settlement, match, fee_assessment, evidence_pack, slice. Enumerate the full set yourself from pg_catalog.

Do:
1. For every relation app_tenant can write (INSERT/UPDATE/DELETE, table- or column-level), find every code path that writes it while running as app_tenant (grep lib/actions, lib/queries, lib/report, lib/jobs, app, adapters, db/seed is migrator-only; check the session helper each path uses). Classify each relation: tenant-authored (the tenant legitimately creates/edits it — e.g. its own commitments, usage loads, listings in intake, acknowledgements it signs, alert prefs) · broker/staff-authored (only app_staff or a SECURITY DEFINER function may write) · mixed (the tenant writes some columns only).
2. One new idempotent migration db/migrations/0023_tenant_write_perimeter.sql (0024+ for any correction): split every all-command policy into per-command policies; REVOKE tenant writes on broker/staff-authored relations; column-level UPDATE grants for mixed relations; WITH CHECK that pins tenant_id to core.current_tenant() on every tenant INSERT/UPDATE; make sure no trigger that raises a privilege (apply_kyb_tier, state transitions, fee finalisation) can be reached by a tenant write. Classification table in the migration header (relation · class · decision · corpus reason).
3. Where a legitimate tenant write breaks, route it through the broker path that already exists (lib/actions/transfers/core/* as app_staff, lib/actions/compliance/* as app_staff) or a narrowly scoped SECURITY DEFINER function — never by re-granting table-wide. You may edit the specific action/query files that need it; list every one.
4. The two fee-visibility reads: lib/queries/market-buyer/matches.ts:215-221 getMatch (runs as app_staff via asMarketReader) returns both parties' fee invoices on /market/matches/[id]; lib/queries/transfers/slice.ts:258-263 settlementView shows the seller's and the buyer's fee to either party. Each party must see only its own fee (20 §6: the fee is invoiced separately to the party it is charged to). Action/unit tests for both.
5. tests/db/tenant-write-perimeter.test.ts: enumerate every relation from pg_catalog; as a tenant of org A attempt INSERT/UPDATE/DELETE on each (inside a transaction that always rolls back) and assert: broker/staff-authored → 42501 or zero rows affected; tenant-authored → allowed only with tenant_id = A, refused for B; mixed → only the granted columns; and that the escalation paths (kyb tier, payout account, subscription tier, slice state, fee finalised_at, settlement payout) are refused. Fail on any writable relation with no decision.
6. Verify: pnpm typecheck; pnpm lint; pnpm lint:schema; pnpm db:migrate; pnpm exec vitest run --config vitest.db.config.ts tests/db (whole suite, once, alone — if the template DB is being recreated you'll see "database does not exist": wait and re-run); pnpm exec vitest run; the full pnpm db:seed; then GET/POST-check on http://localhost:3000 as seeded users (sign in via POST /api/auth/sign-in/email, credentials from db/seed/auth.ts) that the tenant write paths still work: the listing wizard steps, commitment save, CSV load, acknowledgement signing, payout destination request, alert preferences, signatures, onboarding KYB submit, provider consent/refuse, RFQ create and quote accept.

Paths you may edit: db/migrations/002[3-9]_*.sql (new only), tests/db/tenant-write-perimeter.test.ts, lib/queries/market-buyer/matches.ts, lib/queries/transfers/slice.ts, tests for those two, and the specific lib/actions/** and lib/queries/** files a legitimate tenant write needs rerouted (name each). Loading-state agents are creating loading.tsx files at the same time — do not touch those. Never loosen a read-side decision from 0020/0021.

Return the WAVE4.md report plus the final classification table and every tenant write path you checked with its outcome.`,
  { label: 'secure:write-side', phase: 'Secure + fill', effort: 'high', model: 'opus' })

const LOADING = [
  { key: 'register', owner: 'A-register', glob: 'app/[locale]/(customer)/register/** and app/[locale]/(customer)/settings/{billing,payout}/**' },
  { key: 'market', owner: 'C-market-seller', glob: 'app/[locale]/(customer)/market/** (skip settlements, invoices, evidence — they have one) and app/[locale]/(customer)/signatures/**' },
  { key: 'desk', owner: 'B-desk', glob: 'app/[locale]/(staff)/desk/**' },
  { key: 'compliance', owner: 'H-compliance', glob: 'app/[locale]/(staff)/compliance/**' },
  { key: 'index', owner: 'F-index', glob: 'app/[locale]/(index)/index/** and app/[locale]/series/**' },
  { key: 'admin', owner: 'I-admin', glob: 'app/[locale]/(staff)/admin/** and app/[locale]/(staff)/regulator/**' },
  { key: 'provider', owner: 'G-provider', glob: 'app/[locale]/(provider)/provider/**' },
  { key: 'auth', owner: 'P2-auth', glob: 'app/[locale]/onboarding/** and app/[locale]/(customer)/settings/{org,members,roles,security}/** (the (auth) sign-in pages need none — they render no data)' },
  { key: 'report', owner: 'J-report', glob: 'app/[locale]/method/** and app/[locale]/(customer)/register/alerts/** and app/r/[id]/**' },
]
const loaders = LOADING.map((g) => agent(
  `You add the L (loading) state to the ${g.key} routes of the Exchange of AI build in ${REPO} (owner ${g.owner}). ${READ} Then read docs/design/panel/product.md §0 (the five page states) and the page tables for your area, components/app/page-skeleton.tsx, and app/[locale]/(customer)/market/invoices/loading.tsx.\n\nFor every page.tsx under ${g.glob} that has no loading.tsx in the same directory, create one: a Server Component rendering <PageSkeleton> (or a composition of it) whose shape follows the page — the number of rows its main table shows by default, tiles for a figure grid, a form outline for a form page. No figure, no zero, no copy, no animation, no new colour. If a page renders nothing server-side that could be slow (a static form), still add the ghost frame so every route has an L state.\n\nPaths you may edit: only new loading.tsx files under ${g.glob}. Other agents are editing SQL and queries right now — touch nothing else.\n\nVerify: pnpm typecheck; pnpm lint; pnpm lint:tokens; pnpm lint:copy. Return: the list of loading.tsx files created (route → skeleton shape), the verification output, and any page you skipped with the reason.`,
  { label: `loading:${g.key}`, phase: 'Secure + fill', effort: 'medium', model: 'sonnet' }))

const TRIAGE_SCHEMA = {
  type: 'object',
  properties: {
    open: { type: 'array', items: { type: 'object', properties: { owner_package: { type: 'string' }, source: { type: 'string' }, what: { type: 'string' }, fix: { type: 'string' }, severity: { type: 'string', enum: ['major', 'minor'] } }, required: ['owner_package', 'source', 'what', 'fix', 'severity'] } },
    closed_or_obsolete: { type: 'array', items: { type: 'string' } },
    founder_inputs: { type: 'array', items: { type: 'string' } },
  },
  required: ['open', 'closed_or_obsolete', 'founder_inputs'],
}
const triage = agent(
  `You are the READ-ONLY TRIAGE agent for wave 4 of the Exchange of AI build in ${REPO}. Do not modify files. ${READ}\n\nInputs: every unchecked "- [ ]" item in ${R}/wave2-orchestrator-followups.md, and every "new findings" / "needs <owner>" section in ${R}/wave3-all-reports.md. For each, check the CURRENT tree (read the file and line it names; run a query or a grep if needed) and decide: already fixed (put a one-line reason in closed_or_obsolete), obsolete (same), a founder decision (founder_inputs), or still open (open, with the exact owner key from docs/ownership.json, the source item, what is wrong, the concrete fix, severity major|minor).\n\nExclude — these have their own agents in wave 4: the security write side and the two fee-visibility reads; the loading states; the area-gate/refusal-audit findings and the signed-in landing page; and the twelve e2e items from the last wave-3 gate run (bare numbers on /desk/register-ops, /series/[id], /admin/mocks; staff sign-in landing; frames refusing without audit; provider consent/refuse UI; admin/auth/compliance/desk/rfq locators). Merge duplicates. Owner key must be one of: ${OWNER_KEYS.join(', ')}.`,
  { label: 'triage', phase: 'Secure + fill', schema: TRIAGE_SCHEMA, agentType: 'general-purpose', effort: 'high', model: 'sonnet' })

const [secReport, loadReports, tri] = await Promise.all([secW, Promise.all(loaders), triage])
log(`phase 1: write-side ${secReport ? 'reported' : 'MISSING'} · loading ${loadReports.filter(Boolean).length}/${LOADING.length} · triage open ${(tri && tri.open.length) || 0}, closed ${(tri && tri.closed_or_obsolete.length) || 0}`)

// ── Phase 2: fixers ─────────────────────────────────────────────────────────────────────────
phase('Fix')
const E = {
  E1: 'components/register/frame.tsx renders its own <Refusal> for a non-customer org and never writes the audit row — smoke.spec.ts:164 finds 0 audit_event rows on every /register/* and /settings/{billing,payout} refusal.',
  E2: 'app/[locale]/(customer)/market/_components/market-frame.tsx audits only its own org-type branch, not through areaGate — /market/* and /signatures refusals land with no REF markup or no audit row (e.g. /signatures/:documentId refused to finance).',
  E3: 'lib/queries/transfers/slice.ts consentView/executionView run before any area gate; for index_admin (app_index has no market grant) the desk detail pages answer HTTP 500 instead of REF — gate the pages before the query.',
  E4: '/desk/register-ops renders 76 bare strings outside data-figure (dates like 2026-09-14, percentages like 9.09%) — through <Figure>/<FigureCell>/<Stamp>.',
  E5: 'public /series/[id] (and the admin series page if it shares the component) renders the admission thresholds as bare text: 4, ≥ 5, 4, ≥ 3, 25%, ≤ 40%, 25%, ≤ 30% — through <Figure>/<ThresholdCard>.',
  E6: '/admin/mocks renders 14 bare strings (a date 2026-09-01 ten times, counts 3 and 2) outside <Figure>/<Stamp>; admin.spec.ts:122 getByText("Outbox") matches 2 elements — scope to the heading.',
  E7: 'admin.spec.ts: (75) getByText("Feature flags", {exact:true}) never visible on the admin landing; (146) /admin/demo Switch button for northwind-owner never found; (155) heading "Regulator" matches page h1 and sidebar h2 — check the page and fix product or locator.',
  E8: 'auth.spec.ts: getByRole("alert") matches Next\'s #__next-route-announcer__ too (strict mode) at :114, :211, :239×2; getByText("25%") matches 2 paragraphs at :178 — scope the locators.',
  E9: 'compliance.spec.ts: a compliance seat lands on /en after sign-in instead of /en/compliance (the landing item fixes it); the five later tests (waitlist meridian-exhibit, KYB Open link, holds openai_gc card, payouts Northwind card, halt/restore) may be knock-ons of admin.spec.ts:108 moving the business clock without resetting it — re-check each against a walkthrough-state DB and fix product or locator.',
  E10: 'desk.spec.ts: staff-desk lands on /en instead of /en/desk after sign-in (landing item); :115 the Northwind deal detail never shows a date matching /2026-09-1\\d/ — check the baseline panel renders its countersigned date through <Stamp> and the test reads it.',
  E11: 'provider.spec.ts: (95) after the Azure account_owner clicks Consent, "Funds collected. The execution window is open." never appears; (139) after the Nebius account_owner clicks Refuse, "refused" never appears — find whether the action fails or the UI feedback is missing (test-results/**/trace.zip if present; POST the action as the seeded user; read the logs) and fix it.',
  E12: 'rfq.spec.ts: getByText(/not yet requested|henüz talep edilmedi/i) matches two correct <p> elements (Consent and Funding sections) — scope the locator to one section.',
}
const triaged = (owner) => ((tri && tri.open) || []).filter((i) => ownersIn(i.owner_package).includes(owner)).map((i) => `[triage ${i.severity}] ${i.what} — fix: ${i.fix} (source: ${i.source})`)

const OWNS = {
  GATES: ['components/auth/**', 'lib/auth/**', 'lib/actions/auth/**', 'lib/queries/auth/**', 'app/[locale]/page.tsx', 'app/[locale]/layout.tsx (only if the landing needs it)', 'every area frame/layout that renders a refusal: components/register/frame.tsx, app/[locale]/(customer)/market/_components/market-frame.tsx, components/desk/desk-frame.tsx, components/compliance/*frame*, components/index/*frame* and app/[locale]/(index)/layout.tsx, components/admin/*frame*, components/provider/provider-frame.tsx, components/auth/settings-frame.tsx, the signatures frame — find each with a grep for <Refusal', 'the gate lines only (not the content) of app/[locale]/(staff)/desk/consents/[id]/page.tsx and app/[locale]/(staff)/desk/executions/[sliceId]/page.tsx', 'tests/perimeter/area-gates.test.ts', 'messages/*/{common,auth}.json'],
  'P2-auth': ['e2e/journeys/auth.spec.ts'],
  'B-desk': ['app/[locale]/(staff)/desk/** (not the gate lines GATES owns in consents/[id] and executions/[sliceId])', 'components/desk/** (not desk-frame.tsx)', 'lib/actions/desk/**', 'lib/queries/desk/**', 'lib/jobs/desk.ts', 'db/seed/desk.ts', 'db/migrations/03[0-9][0-9]_*.sql (new only)', 'messages/*/desk.json', 'tests/actions/desk/**', 'tests/db/desk.test.ts', 'e2e/journeys/desk.spec.ts'],
  'F-index': ['app/[locale]/(index)/index/**', 'app/[locale]/series/**', 'components/index/** (not frames)', 'lib/actions/index/**', 'lib/queries/index/**', 'lib/index/**', 'lib/jobs/index.ts', 'db/seed/index-area.ts', 'db/migrations/07[0-9][0-9]_*.sql (new only)', 'messages/*/index.json', 'tests/actions/index/**', 'e2e/journeys/index.spec.ts'],
  'I-admin': ['app/[locale]/(staff)/{admin,regulator}/**', 'components/admin/** (not frames)', 'lib/actions/admin/**', 'lib/queries/{admin,dashboard}/**', 'db/seed/admin.ts', 'messages/*/admin.json', 'tests/actions/admin/**', 'e2e/journeys/admin.spec.ts'],
  'H-compliance': ['app/[locale]/(staff)/compliance/**', 'components/compliance/** (not frames)', 'lib/actions/compliance/**', 'lib/queries/compliance/**', 'lib/jobs/compliance.ts', 'db/seed/compliance.ts', 'db/migrations/09[0-9][0-9]_*.sql (new only)', 'messages/*/compliance.json', 'tests/actions/compliance/**', 'tests/db/compliance.test.ts', 'e2e/journeys/compliance.spec.ts'],
  'G-provider': ['app/[locale]/(provider)/**', 'components/provider/** (not provider-frame.tsx)', 'lib/actions/provider/**', 'lib/queries/provider/**', 'db/seed/provider.ts', 'db/migrations/08[0-9][0-9]_*.sql (new only)', 'messages/*/provider.json', 'tests/actions/provider/**', 'tests/db/provider.test.ts', 'e2e/journeys/provider.spec.ts', 'lib/actions/transfers/core/consent.ts (only if the consent/refuse outcome itself is wrong — say so)'],
  'D-market-buyer': ['app/[locale]/(customer)/market/{browse,rfq,payment-method,nda}/**', 'lib/actions/market-buyer/**', 'lib/queries/market-buyer/** (not matches.ts — the write-side fixer changed it)', 'messages/*/market-buyer.json', 'tests/actions/market-buyer/**', 'e2e/journeys/rfq.spec.ts'],
  'A-register': ['app/[locale]/(customer)/register/** (except alerts/**)', 'app/[locale]/(customer)/settings/{billing,payout}/**', 'components/register/** (not frame.tsx)', 'lib/actions/register/**', 'lib/queries/register/**', 'lib/jobs/register.ts', 'db/seed/register.ts', 'db/migrations/02[0-9][0-9]_*.sql (new only)', 'messages/*/register.json', 'scripts/te.ts', 'tests/actions/register/**', 'tests/db/register.test.ts', 'e2e/journeys/register.spec.ts'],
  'C-market-seller': ['app/[locale]/(customer)/market/{listings,quotes}/**', 'app/[locale]/(customer)/market/page.tsx', 'app/[locale]/(customer)/signatures/** (not the frame)', 'components/market/** (not market-frame)', 'lib/actions/market-seller/**', 'lib/queries/market-seller/**', 'db/seed/market-seller.ts', 'messages/*/{market-seller,market-common}.json', 'tests/actions/market-seller/**', 'e2e/journeys/market-seller.spec.ts'],
  'E-transfers': ['lib/actions/transfers/**', 'lib/queries/transfers/** (not slice.ts settlementView — the write-side fixer changed it)', 'lib/actions/lifecycle/**', 'components/transfers/**', 'lib/ledger/**', 'lib/jobs/{transfers,recon,rfq}.ts', 'app/[locale]/(customer)/market/{settlements,invoices,evidence,matches}/**', 'db/seed/{transfers,market-buyer}.ts', 'db/migrations/06[0-9][0-9]_*.sql (new only)', 'messages/*/transfers.json', 'tests/actions/transfers/**', 'tests/db/transfers.test.ts', 'e2e/journeys/{market-happy,exits,try-book}.spec.ts'],
  'J-report': ['app/r/**', 'app/api/r/**', 'lib/report/**', 'lib/documents/**', 'components/report/**', 'lib/jobs/{alerts,digest}.ts', 'app/[locale]/method/**', 'app/[locale]/(customer)/register/alerts/**', 'messages/*/{report,mail,method,alerts}.json', 'db/seed/report.ts', 'tests/{actions,unit,golden}/report/**', 'e2e/journeys/report.spec.ts'],
  'P6-integration': ['e2e/fixtures/**', 'e2e/global-setup.ts', 'e2e/routes.ts', 'e2e/journeys/{smoke,full-lifecycle,a11y}.spec.ts', 'playwright.config.ts', 'tests/perimeter/** (not area-gates.test.ts)', 'tests/helpers/**', 'db/seed/walkthrough.ts', 'scripts/walkthrough.ts', 'docs/walkthrough.md'],
  SHARED: ['domain/**', 'content/facts.ts', 'lib/routes.ts', 'lib/fmt/**', 'components/{figure,app,ui}/**', 'lib/db/**', 'db/migrations/00[0-9][0-9]_*.sql (new only; 0023+ belong to the write-side fixer in phase 1 — use 0030+)', 'db/roles.sql', 'tests/db/** (shared files)', 'docs/{ownership.json,debt-register.md,adr/**}', 'lib/jobs/{registry,runner,audit}.ts', 'next.config.ts', 'package.json (scripts)', 'scripts/** (gates, seed, reset)', 'db/seed/{index,registry,scenario,ids,reference,tenants,auth}.ts', 'adapters/**', 'lib/log.ts', 'lib/clock.ts'],
}
const fixPrompt = (owner, items, extra) => `You are the wave-4 FIXER for ${owner === 'GATES' ? 'the area gates and the signed-in landing' : owner === 'SHARED' ? 'the shared files (P0, P1, P3, P4)' : owner} of the Exchange of AI build in ${REPO}. ${READ}${AREA_BRIEF[owner] ? ` Your area brief: ${B}/${AREA_BRIEF[owner]}.` : ''}\n\nPaths you may edit in this wave (overrides docs/ownership.json for you; other fixers are editing other paths right now):\n${OWNS[owner].map((p) => `- ${p}`).join('\n')}\n\nYour items:\n${items.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n${extra ? `\n${extra}\n` : ''}${owner === 'P6-integration' ? '\nYou are the only fixer in this phase allowed to run Playwright (port 3100) and CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough — run them after the other fixers\' files have settled (check git status churn first) and leave the database in the walkthrough state.\n' : ''}\nReturn the report WAVE4.md specifies.`
const fix = (owner, items, extra, ph = 'Fix') => agent(fixPrompt(owner, items, extra), { label: `fix:${owner}`, phase: ph, effort: 'high', model: heavy(owner) || owner === 'GATES' ? 'opus' : 'sonnet' })

const secDigest = `Report of the phase-1 write-side security fixer (what changed in the database and which query/action files it rerouted — build on it, do not undo it):\n${cut(secReport, 6000)}`
const work = {
  GATES: [
    `E1 — ${E.E1}`, `E2 — ${E.E2}`, `E3 — ${E.E3}`,
    'Every area frame and area layout that renders a refusal goes through components/auth/customer-gate.tsx (areaGate / customerOnlyGate): the audit row is written, <Refusal code corpusRule> is rendered, and no area query runs before the gate. Grep for <Refusal and for pages that query before gating; fix each. tests/perimeter/area-gates.test.ts: every frame/layout under app/[locale]/(customer|staff|index|provider) calls the shared gate before rendering children (static scan) and the gate writes exactly one audit row per refusal (action test).',
    'The signed-in landing (app/[locale]/page.tsx is still P0\'s placeholder): signed out → the sign-in page; signed in → the seat\'s default area (areasFor(session.role)[0] from lib/auth/access.ts: customer owner/finops → /register, buyer seats → /market, desk seats → /desk, compliance seats → /compliance, ops_admin → /admin, index seats → /index, provider seats → /provider, regulator → /regulator); a seat with several areas lands on its first and the shell\'s area switcher shows the rest. The login form\'s post-sign-in redirect uses the same resolver, so a staff seat lands on /desk or /compliance, not /en (E9/E10 first half). Action test for the resolver per role; keep the demo switcher consistent.',
    ...triaged('P2-auth'),
  ],
  'P2-auth': [`E8 — ${E.E8}`],
  'B-desk': [`E4 — ${E.E4}`, `E10 (second half) — ${E.E10}`, ...triaged('B-desk')],
  'F-index': [`E5 — ${E.E5}`, ...triaged('F-index')],
  'I-admin': [`E6 — ${E.E6}`, `E7 — ${E.E7}`, 'admin.spec.ts:108 moves the business clock through /admin/clock and never resets it — reset it in afterAll so later journeys see the walkthrough clock.', ...triaged('I-admin')],
  'H-compliance': [`E9 (second half) — ${E.E9}`, ...triaged('H-compliance')],
  'G-provider': [`E11 — ${E.E11}`, ...triaged('G-provider')],
  'D-market-buyer': [`E12 — ${E.E12}`, ...triaged('D-market-buyer')],
  'P6-integration': [
    'Journey isolation: every journey file starts from the walkthrough business clock and parked clocks and leaves them as it found them (a fixture that resets ops.clock_override and the parked clocks in beforeAll/afterAll, used by every spec), so one spec moving the clock (admin.spec.ts:108) cannot break a later one. Keep the single-worker order deterministic.',
    'tests/perimeter/loading-states.test.ts: every app/**/page.tsx that renders data has a loading.tsx in the same directory (static scan; the (auth) sign-in pages and app/[locale]/[...rest] are the only exemptions, listed with a reason).',
    'After the other fixers finish: CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough, then run the full journey suite once (pnpm exec playwright test --project=en --project=tr) and report every failure with its owner key — do not fix other owners\' files.',
    ...triaged('P6-integration'),
  ],
}
for (const owner of ['A-register', 'C-market-seller', 'E-transfers', 'J-report', 'SHARED']) {
  const t = triaged(owner)
  if (t.length) work[owner] = t
}
log(`phase 2 fixers: ${Object.keys(work).join(', ')}`)

// SHARED first (it may change components/app, lib/fmt, domain), then everyone except P6 in parallel, then P6 (it runs the journeys).
const fixOut = {}
if (work.SHARED) fixOut.SHARED = await fix('SHARED', work.SHARED, secDigest)
const areaOwners = Object.keys(work).filter((k) => k !== 'SHARED' && k !== 'P6-integration')
await parallel(areaOwners.map((o) => () => fix(o, work[o], o === 'GATES' || o === 'D-market-buyer' || o === 'E-transfers' ? secDigest : '').then((r) => (fixOut[o] = r))))
const digest = Object.entries(fixOut).map(([k, v]) => `\n===== ${k} =====\n${cut(v, 3000)}`).join('')
fixOut['P6-integration'] = await fix('P6-integration', work['P6-integration'], `Reports of the other wave-4 fixers:${digest}`)
log(`phase 2 done: ${Object.values(fixOut).filter(Boolean).length}/${Object.keys(work).length} fixer reports`)

// ── Phase 3: gate loop ──────────────────────────────────────────────────────────────────────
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
  `You are the GATE RUNNER for the Exchange of AI build in ${REPO}. Do not modify source files. Read ${B}/COMMON.md rules 11 and 13, ${B}/WAVE4.md and ${B}/P6-integration.md. First run CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough (the walkthrough preconditions table must be all ok — a failed precondition is a finding owned by P6-integration). Then run, in order, recording pass/fail and the first 30 lines of any failure: pnpm typecheck · pnpm lint · pnpm lint:copy · pnpm lint:fmt · pnpm lint:enums · pnpm lint:tokens · pnpm lint:schema · pnpm test · pnpm test:db · pnpm test:golden · pnpm test:perimeter · pnpm build · pnpm exec playwright test --project=en --project=tr (every journey; port 3100; the founder's next dev on 3000 and Postgres on 5432 stay up; never rm -rf .next; stop anything you start). For every failure name the owning package with its exact key from docs/ownership.json (A-register … P6-integration, P0-scaffold, P1-schema, P2-auth; when a failure is a test locator in a spec, the spec file's owner). One failure per distinct root cause: merge the same cause across tests and locales into one item listing every test. Then run pnpm walkthrough and GET-crawl each walkthrough URL on http://localhost:3000 in /en and /tr as the step's seeded user; list every step that cannot be completed (step, URL, locale, reason, owner). Finish with CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough (leave the founder's preview in the walkthrough state) and lsof -nP -iTCP -sTCP:LISTEN; list anything you left running (expected: 3000, 5432, the founder's unrelated :4321). green = every command passes and there are no dead ends.`,
  { label, phase: ph, schema: GATE_SCHEMA, agentType: 'general-purpose', effort: 'high', model: 'sonnet' })

const fixRound = async (gate, round, ph) => {
  const groups = {}
  const add = (ownerText, item) => { for (const o of ownersIn(ownerText)) (groups[o] = groups[o] || []).push(ownersIn(ownerText).length > 1 ? `${item} (shared finding — fix only the part in your paths)` : item) }
  for (const f of gate.failing || []) add(`${f.owner_package} ${f.file || ''}`, `${f.command} fails${f.file ? ` in ${f.file}` : ''}: ${cut(f.excerpt, 1800)}`)
  for (const d of gate.walkthrough_dead_ends || []) add(d.owner_package, `walkthrough dead end — ${d.step} (${d.locale || '?'} ${d.url || ''}): ${d.reason}`)
  const ids = Object.keys(groups)
  log(`gate round ${round}: ${ids.length} owners with work (${ids.join(', ')})`)
  const roundOwns = (o) => OWNS[o] || OWNS.SHARED
  const prompt = (o) => `You are the gate-loop FIXER for owner ${o} (round ${round}) of the Exchange of AI build in ${REPO}. ${READ}${AREA_BRIEF[o] ? ` Your area brief: ${B}/${AREA_BRIEF[o]}.` : ''} Edit only these paths (other owners are fixing theirs now):\n${roundOwns(o).map((p) => `- ${p}`).join('\n')}${o === 'P2-auth' ? `\n${OWNS.GATES.map((p) => `- ${p}`).join('\n')}` : ''}\nMake every item pass without loosening any gate, CHECK, policy or test; if an item is wrong or belongs to another owner, say so with evidence and the exact change they need.${o === 'P6-integration' ? ' You may run Playwright on 3100 and CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough; nobody else may.' : ' Do not run Playwright; verify with typecheck, lint, the unit/action/DB tests for your paths, and GET checks on http://localhost:3000.'}\n\nItems:\n${groups[o].map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nReturn the report WAVE4.md specifies.`
  const res = {}
  if (groups.SHARED) res.SHARED = await agent(prompt('SHARED'), { label: `gate-fix:SHARED:r${round}`, phase: ph, effort: 'high', model: 'opus' })
  const rest = ids.filter((o) => o !== 'SHARED' && o !== 'P6-integration')
  await parallel(rest.map((o) => () => agent(prompt(o), { label: `gate-fix:${o}:r${round}`, phase: ph, effort: 'high', model: heavy(o) ? 'opus' : 'sonnet' }).then((r) => (res[o] = r))))
  if (groups['P6-integration']) res['P6-integration'] = await agent(prompt('P6-integration'), { label: `gate-fix:P6:r${round}`, phase: ph, effort: 'high', model: 'opus' })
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

// ── Phase 4: critic ─────────────────────────────────────────────────────────────────────────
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
  `You are the COMPLETENESS CRITIC for the Exchange of AI build in ${REPO}. Read-only. Read the approved plan ${PLAN} end to end and check it against the tree: every route in the Page map exists and renders its states (E0/L/ERR/REF/SUPPRESSED) in /en and /tr; every one of the 23 invariants has a named, non-placeholder test in tests/perimeter or tests/db that asserts it — including the tenant write side (tests/db/tenant-write-perimeter.test.ts) and read side; every Seed exhibit named in the plan exists in the walkthrough database; every ADR-01…20 decision is implemented where the plan says; every ADR-17 job kind runs; the Deferred list is in docs/debt-register.md with triggers; the three founder inputs render in-app as [FOUNDER INPUT]. Report only what is missing or wrong — one item per owner (if a gap spans several owners, emit one item per owner with that owner's part), with the plan line and the owning package key from docs/ownership.json. Do not repeat what the last gate run lists:\n${cut(JSON.stringify(gate), 6000)}`,
  { label: 'critic', phase: 'Critic', schema: CRITIC_SCHEMA, agentType: 'general-purpose', effort: 'high', model: 'sonnet' })

const serious = ((critic && critic.missing) || []).filter((m) => m.severity !== 'minor')
if (serious.length) {
  const asGate = { failing: serious.map((m) => ({ command: `plan coverage (${m.plan_ref})`, owner_package: m.owner_package, excerpt: m.what })), walkthrough_dead_ends: [] }
  rounds.push(await fixRound(asGate, 'critic', 'Critic'))
  gate = await gateRun('gate:final', 'Critic')
}

return { secReport, loadReports, triage: tri, fixers: fixOut, gate, rounds, critic }
