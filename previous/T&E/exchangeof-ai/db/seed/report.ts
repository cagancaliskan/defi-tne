/* The report area's seed (P5-J brief §5). SEED = PRODUCT PATH: report runs are produced by
   `generateReport()`, alerts by the `alerts` job over the seeded tenants at CLOCK_EPOCH, the
   weekly digest by the `digest` job — nothing below hand-types a figure.

   1. REPORT LINKS. P5-A's seed wrote Northwind's three runs (latest valid +13 days, one
      revoked, one expired) through its interim generator, with random tokens nobody can
      open and the interim results shape. This file re-freezes those three rows through
      `collectResultsIn()` (so they render all ten blocks) and gives each a DETERMINISTIC
      token (`seedReportToken`, an HMAC under REPORT_TOKEN_PEPPER; random in production) so
      the walkthrough and the e2e journey can open them. It adds one run through
      `generateReport()`: Anadolu Enerji in Turkish (TRY commitments, the TR walkthrough). The
      suppressed-headline exhibit was seller-03's, which the demo set dropped (Stage 3).
      Access-log rows: two matched opens and one wrong-token attempt on the latest link.
   2. ALERTS. The `alerts` job runs over every customer tenant. The fixture data at the
      epoch does not meet every trigger (nothing is ≤ 90 days from expiry with p_strand >
      0.80, no Azure reservation is inside 90 days of the policy cliff, no source is 48h
      stale …), so for each alert type still absent afterwards ONE exhibit decision is
      produced by the same domain trigger function on a real Northwind commitment or
      account with the one input that differs named in `payload.seed_exhibit`, and written
      through the job's own `recordDecision()` — rows, deliveries, outbox, audit.
   3. DIGEST. The `digest` job at the epoch writes and sends each tenant's digest for the
      week its most recent Monday 08:00 (tenant-local) closed.

   Links printed at the end; ids are uuid v5 names:
     report_run:northwind:{latest,revoked,expired}  (P5-A)
     report_run:anadolu-enerji:latest-tr  (this file) */
import type { AlertCandidate, AlertDecision } from '@/domain/alerts'

import { id } from './ids'
import type { SeedContext } from './index'
import { fromEpoch } from './scenario'

export const SEED_NAME = 'report'

const NORTHWIND_RUNS = ['latest', 'revoked', 'expired'] as const

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  // Imported lazily: these pull the adapter bundle, the DB client and the React renderer.
  const { adapters } = await import('@/adapters')
  const { collectResultsIn, generateReport, inputHashOf } = await import('@/lib/report/generate')
  const { hashReportToken, newReportToken, seedReportToken } = await import('@/lib/report/token')
  const { isProductionEnv } = await import('@/lib/env/secret')
  /* SECURITY-R1 SEC-048. The reproducible link (`seedReportToken`, an HMAC under the report
     pepper) exists so the walkthrough and the e2e journeys can open a seeded report. A seed run
     against a production database (db/seed/index.ts refuses one unless CONFIRM_SEED_PRODUCTION=1)
     gets random tokens nobody holds: a seeded link there opens nothing. */
  const linkToken = (runId: string): string => (isProductionEnv() ? newReportToken() : seedReportToken(runId))
  const { reconGateIn } = await import('@/lib/queries/register/reports')
  const { positionView, priceView } = await import('@/lib/queries/register/views')
  const { withSession } = await import('@/lib/db/withSession')
  const { runAlerts, recordDecision, alertRules, membersOf, loadTenantSnapshotIn } = await import('@/lib/jobs/alerts')
  const { runDigest } = await import('@/lib/jobs/digest')
  const alertsDomain = await import('@/domain/alerts')
  const { dec } = await import('@/domain/decimal')

  await adapters()
  const links: { name: string; id: string; token: string; state: string }[] = []

  // ── 1 · report runs ────────────────────────────────────────────────────────────────
  const northwind = id('tenant:northwind')
  const nwCtx = { tenantId: northwind, userId: id('user:northwind-owner'), orgType: 'customer' as const, role: 'owner' }
  for (const key of NORTHWIND_RUNS) {
    const runId = id(`report_run:northwind:${key}`)
    const existing = await sql<{ id: string; params: { as_of?: string }; generated_at: Date; results: { schema?: string } }[]>`
      SELECT id, params, generated_at, results FROM register.report_run WHERE id = ${runId}`
    if (existing.length === 0) {
      log(`  report: ${key} run for Northwind is missing (P5-A seed not run) — skipped`)
      continue
    }
    const token = linkToken(runId)
    const row = existing[0]
    if (row.results?.schema !== 'report-results-v1') {
      const asOf = row.params?.as_of ?? row.generated_at.toISOString().slice(0, 10)
      const [price, position] = await Promise.all([priceView(nwCtx as never, asOf), positionView(nwCtx as never, asOf)])
      const results = await withSession(nwCtx, async (tx) => collectResultsIn(tx, { asOf, observedAt: row.generated_at.toISOString(), gate: await reconGateIn(tx, asOf), price, position }))
      // As app_migrator: the runtime roles cannot UPDATE a report run (Invariant 15). This is
      // the seed completing a row an interim generator wrote, not an application path.
      await sql`UPDATE register.report_run SET results = ${sql.json(JSON.parse(JSON.stringify(results)))}, input_hash = ${inputHashOf(results)},
                  params = params || ${sql.json({ results_schema: 'report-results-v1' })} WHERE id = ${runId}`
    }
    await sql`UPDATE register.report_run SET url_token_sha256 = ${hashReportToken(token)} WHERE id = ${runId}`
    links.push({ name: `northwind:${key}`, id: runId, token, state: key === 'latest' ? 'valid' : key })
  }

  const extra: { key: string; tenant: string; seat: string; role: string; lang: 'en' | 'tr' }[] = [
    { key: 'anadolu-enerji:latest-tr', tenant: 'anadolu-enerji', seat: 'anadolu-enerji-owner', role: 'owner', lang: 'tr' },
  ]
  for (const e of extra) {
    const runId = id(`report_run:${e.key}`)
    const token = linkToken(runId)
    const seat = await sql<{ id: string }[]>`SELECT id FROM auth."user" WHERE id = ${id(`user:${e.seat}`)}`
    const out = await generateReport(
      { tenantId: id(`tenant:${e.tenant}`), userId: seat[0]?.id ?? null, orgType: 'customer', role: e.role },
      { kind: 'monthly', lang: e.lang, generatedBy: seat[0]?.id ?? null, id: runId, token, generatedAt: fromEpoch(-1).toISOString(), expiresAt: fromEpoch(13).toISOString(), asOf: fromEpoch(-1).toISOString().slice(0, 10) },
    )
    if (out.status === 'blocked') log(`  report: ${e.key} generation refused (recon ${out.gate.worstDeltaPct?.toString() ?? 'n/a'}%)`)
    else {
      await sql`UPDATE register.report_run SET url_token_sha256 = ${hashReportToken(token)} WHERE id = ${runId}`
      links.push({ name: e.key, id: runId, token, state: 'valid' })
    }
  }

  const latest = id('report_run:northwind:latest')
  const accessRows: [string, number, boolean][] = [
    ['report_access:northwind:latest:1', -1, true],
    ['report_access:northwind:latest:2', -0.5, true],
    ['report_access:northwind:latest:wrong', -0.25, false],
  ]
  for (const [name, days, matched] of accessRows) {
    await sql`INSERT INTO register.report_access (id, report_run_id, at, ip_hash, ua_hash, token_matched)
              SELECT ${id(name)}, ${latest}, ${fromEpoch(0, days * 24)}, NULL, NULL, ${matched}
               WHERE EXISTS (SELECT 1 FROM register.report_run WHERE id = ${latest})
              ON CONFLICT (id) DO NOTHING`
  }

  // ── 2 · alerts ─────────────────────────────────────────────────────────────────────
  const job = await runAlerts()
  log(`  report: alerts job — ${job.tenants} tenants, ${job.inserted} new alerts (${job.suppressed} suppressed), ${job.deliveries} deliveries, ${job.errors} errors`)

  const present = new Set((await sql<{ t: string }[]>`SELECT DISTINCT alert_type::text AS t FROM register.alert`).map((r) => r.t))
  const cliffPresent = (await sql<{ n: string }[]>`SELECT count(*)::text AS n FROM register.alert WHERE bucket LIKE 'cliff-%'`)[0].n !== '0'
  const nowIso = ctx.epoch.toISOString()
  const today = nowIso.slice(0, 10)
  const loaded = await withSession({ tenantId: northwind, userId: null, orgType: 'customer', role: null }, (tx) => loadTenantSnapshotIn(tx, northwind, today, nowIso))
  const rules = await alertRules()
  const members = await membersOf(northwind)
  const tenant = { id: northwind, slug: 'northwind' }
  const byLabel = (needle: string) => loaded.snapshot.commitments.find((c) => loaded.commitments.get(c.commitmentId)?.label.includes(needle))
  const toDecision = (cand: AlertCandidate | null, note: string): { d: AlertDecision; note: string } | null =>
    cand ? { d: { ...cand, tenantId: northwind, dedupeKey: alertsDomain.dedupeKey(northwind, cand.commitmentId, cand.alertType, cand.bucket), firedAt: nowIso, suppressed: null }, note } : null

  const exhibits: ({ d: AlertDecision; note: string } | null)[] = []
  const credits = byLabel('OpenAI prepaid credits')
  const ptu = byLabel('Azure OpenAI PTU')
  if (!present.has('strand_risk_critical') && credits) {
    exhibits.push(toDecision(alertsDomain.strandRiskCritical({ ...credits, daysToExpiry: 90 }, alertsDomain.dayPeriodBucket(today, 7)), 'days_to_expiry evaluated at 90 (the fixture term ends later)'))
  }
  if (!cliffPresent && ptu) {
    for (const cand of alertsDomain.commitmentExpiringCliff({ ...ptu, exchangeable: true, finalExchangeUsed: false }, '2026-11-03').filter((c) => c.bucket === 'cliff-90')) {
      exhibits.push(toDecision(cand, 'evaluated on 2026-11-03, 90 days before the 2027-02-01 policy date'))
    }
  }
  if (!present.has('commitment_expiring') && credits) {
    const cand = alertsDomain.commitmentExpiring({ ...credits, daysToExpiry: 90 }).find((c) => c.bucket === 'T-90')
    if (cand) exhibits.push(toDecision(cand, 'days_to_expiry evaluated at 90'))
  }
  /* GATE ONLY (SEED_SCENARIO=gate; the e2e database). `byLabel` finds the first PTU by end date,
     which since Round 3 is Northwind's second-order reservation: no forecast, so no sigma, and
     the run-rate exhibit was skipped. Under `gate` it is evaluated on the PTU that has a
     forecast band (West Europe), so Invariant 21's perimeter file finds all eight types. The
     walkthrough and default keep `ptu` exactly as before: the founder's demo does not change. */
  const rrPtu = ctx.scenario === 'gate' ? (loaded.snapshot.commitments.find((c) => c.forecastSigmaUsd && loaded.commitments.get(c.commitmentId)?.label.includes('Azure OpenAI PTU')) ?? ptu) : ptu
  if (!present.has('run_rate_break') && rrPtu && rrPtu.forecastSigmaUsd) {
    const high = rrPtu.forecastBandHighUsd ?? dec(0)
    exhibits.push(toDecision(alertsDomain.runRateBreak({ ...rrPtu, runRateUsd7d: high.plus(rrPtu.forecastSigmaUsd.times(4)) }, alertsDomain.dayPeriodBucket(today, 3)), '7-day run rate set four sigma above the band edge'))
  }
  const account = loaded.snapshot.providerAccounts[0]
  if (!present.has('ingest_stale') && account) {
    exhibits.push(toDecision(alertsDomain.ingestStale({ ...account, shareOfSpendPct: dec('0.30'), hoursSinceLastSuccessfulRun: 49 }, alertsDomain.hourPeriodBucket(nowIso, 24)), 'last successful run evaluated 49 hours ago'))
  }
  if (!present.has('substitution_signal')) {
    exhibits.push(toDecision(alertsDomain.substitutionSignal({ model: 'claude-sonnet-4-5', provider: 'anthropic', tokenizerDeltaPct: dec('0.041'), servedProviderDiverges: false }, alertsDomain.dayPeriodBucket(today, 7)), 'tokenizer drift evaluated at 4.1% over 7 days'))
  }
  if (!present.has('price_change_detected')) {
    const pp = await sql<{ id: string }[]>`SELECT id FROM register.price_point WHERE tenant_id IS NULL AND effective_from = '2026-09-01' AND class = 'input_uncached' LIMIT 1`
    if (pp[0]) exhibits.push(toDecision(alertsDomain.priceChangeDetected({ priceEventId: pp[0].id, commitmentId: null, shareOfTrailing30dSpendPct: dec('0.10'), changePct: dec('0.50'), blastRadiusUsdPerMonth: dec('0'), observedAt: nowIso }), 'share of trailing 30-day spend evaluated at 10%'))
  }
  if (!present.has('strand_risk_opened') && credits) {
    exhibits.push(toDecision(alertsDomain.strandRiskOpened({ ...credits, previousPStrand: dec('0.40') }, alertsDomain.dayPeriodBucket(today, 14)), 'previous p_strand evaluated at 0.40'))
  }
  if (!present.has('strand_lock_imminent') && ptu) {
    exhibits.push(toDecision(alertsDomain.strandLockImminent({ ...ptu, lockDate: today }, today, alertsDomain.ONCE_BUCKET), 'lock date evaluated at the epoch'))
  }
  let exhibitRows = 0
  for (const e of exhibits) {
    if (!e) continue
    const r = await recordDecision(tenant, e.d, { members, rules, loaded, exhibit: e.note })
    if (r.inserted) exhibitRows++
  }
  const types = await sql<{ t: string; n: string }[]>`SELECT alert_type::text AS t, count(*)::text AS n FROM register.alert GROUP BY 1 ORDER BY 1`
  log(`  report: ${exhibitRows} exhibit alerts · by type: ${types.map((x) => `${x.t}=${x.n}`).join(' ')}`)

  // ── 3 · the weekly digest ────────────────────────────────────────────────────────────
  const dg = await runDigest()
  log(`  report: digest job — ${dg.written} written, ${dg.sent} sent, ${dg.notDue} not due, ${dg.errors} errors`)

  // ── the links ───────────────────────────────────────────────────────────────────────
  log('  report: signed links (dev seed tokens)')
  for (const l of links) log(`    ${l.state.padEnd(8)} ${l.name.padEnd(26)} /r/${l.id}?t=${l.token}`)
}
