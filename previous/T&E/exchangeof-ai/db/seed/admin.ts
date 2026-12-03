/* The admin area's seed (P5I brief build item 5). Adds exactly what no other seed does:
   the feature-flag table's rows and one `ops.job_run` history row per known job kind, so
   `/admin/flags` and `/admin/jobs` are populated on first open rather than empty.

   `ops.clock_override` is already set to CLOCK_EPOCH by `db/seed/index.ts` before any seed
   file runs (its own header explains why: "the clock is set FIRST"); this file does not
   repeat that. The regulator org and its one seat (`reader`) are `db/seed/{tenants,auth}.
   ts`'s (P1/P2) — this file only needs them to exist, and reads nothing about them.
   The mock control-panel state rows (secrets, KYB cases, sanctions list, e-sign envelopes,
   payments, invoices) come from whichever area's own seed drives the adapter that produces
   them (P4a's fixtures, P2's onboarding seed, P5-B's desk seed, …) — coordinated by
   construction (every mock write already lands in `mock.*`/`ops.outbox_message`/
   `ops.internal_alert`, which `/admin/mocks` reads directly), not duplicated here. */
import { id } from './ids'
import { fromEpoch } from './scenario'
import type { SeedContext } from './index'

export const SEED_NAME = 'admin'

const FLAGS: { key: string; enabled: boolean; note: string }[] = [
  { key: 'mfa', enabled: false, note: 'Switches two-step sign-in outside production. Production always requires it (lib/auth/mfa.ts).' },
  { key: 'market_mode_3', enabled: false, note: 'posted-market mode trigger; domain/rfq.modeTrigger reads seed data directly, not this flag, in this wave' },
  { key: 'csv_only', enabled: false, note: 'would force every ingest through adapters/csv rather than a live connector — not read by register in this wave' },
  { key: 'demo_clock', enabled: true, note: 'advisory record of MOCK_CLOCK=1 — the env var is the real gate' },
]

/* Every kind `domain/enums.JOB_KIND` declares (P5I brief: "a job_run history for every
   kind"). Each row is a synthetic `done` run dated one day before the epoch — a real one
   is added on top of it the first time the runner or a `pnpm clock advance` actually
   fires that kind, so the seed row is never the only evidence a kind exists. */
const ALL_KINDS = [
  'nightly_refresh', 'alerts', 'digest', 'sanctions_delta', 'attestation_repoll', 'kyb_expiry',
  'quote_expiry', 'transfer_by_expiry', 'payout_holds', 'sla_breach', 'index_recompute',
  'three_flagged_days', 'delist_20bd', 'audit_verify', 'audit_ship', 'panel_aggregate', 'realise_at_expiry',
  'execution_window', 'recon', 'settlement_run',
  'monthly_full_screen', 'tm_rules', 'concentration', 'halt_notices', 'screen_review_sla',
]

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const before = fromEpoch(-1)

  let flagsWritten = 0
  for (const f of FLAGS) {
    const r = await sql`
      INSERT INTO ops.feature_flag (key, enabled, note, updated_at)
      VALUES (${f.key}, ${f.enabled}, ${f.note}, ${before})
      ON CONFLICT (key) DO NOTHING
      RETURNING key
    `
    if (r.length > 0) flagsWritten++
  }

  const known = await sql<{ v: string }[]>`SELECT unnest(enum_range(NULL::ops.job_kind))::text AS v`
  const knownKinds = new Set(known.map((k) => k.v))

  let runsWritten = 0
  for (const kind of ALL_KINDS) {
    if (!knownKinds.has(kind)) continue // an enum member some other package's migration has not landed yet
    const runId = id(`job_run:seed:${kind}`)
    const r = await sql`
      INSERT INTO ops.job_run (id, kind, started_at, finished_at, status, detail)
      VALUES (${runId}, ${kind}, ${before}, ${before}, 'done', ${JSON.stringify({ seeded: true })}::jsonb)
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    `
    if (r.length > 0) runsWritten++
  }

  log(`  admin: ${flagsWritten} feature flag(s), ${runsWritten} seeded job_run row(s)`)
}
