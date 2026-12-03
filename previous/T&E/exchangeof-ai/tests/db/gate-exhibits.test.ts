/* The gate's exhibits (db/seed/gate-exhibits.ts; Round 4 · Part 2, W2b, lane L-GATE; debt register
   #73): on a clone seeded `gate` exactly as the e2e reset seeds it (the demo clock at CLOCK_EPOCH, a
   child process like tests/db/gate-quarter-buy.test.ts — lib/db/client caches its pools per process):

     · the penalised seller, its warning, its appeal and the lift waiting for a second person, and the
       terms check on Northwind's GPU cluster — each once, each in the state its sheet reads;
     · the carve-out exhibit's slice is the ONLY TRY azure_ptu slice its standing carve-out covers (the
       seed header's claim, pinned: market.carve_out_gap never reads the class);
     · last week's eleven saved figures (desk.weekly_figure) under the Monday before the epoch's week;
     · the file again (`--only gate-exhibits`) adds nothing, and under `walkthrough` it writes nothing:
       the founder's demo never carries a gate exhibit;
     · EVERY parameter e2e/routes.ts names resolves on the gate seed — what the smoke sweep asserts at
       e2e time (e2e/journeys/smoke.spec.ts), asked here at database speed — and the record sheets of
       the 23 kinds `SHEET_DEBT` held open the gate's own rows where the gate seeds one. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { ROUTES } from '@/e2e/routes'
import { GATE_EXHIBIT_NAMES as N } from '../../db/seed/gate-exhibits'
import { id } from '../../db/seed/ids'
import { epoch } from '../../db/seed/scenario'
import { superuserUrl, withDatabase } from '../../lib/db/migrate'
import { testDatabase } from '../helpers/db'

const db = testDatabase('gate_exhibits')

let clone: Record<string, string>

function seed(scenario: 'gate' | 'walkthrough', only?: string): string {
  return execFileSync('pnpm', ['exec', 'tsx', join('scripts', 'seed.ts'), `--scenario=${scenario}`, ...(only ? ['--only', only] : [])], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 600_000,
    env: { ...process.env, ...clone, SEED_SCENARIO: scenario, MOCK_CLOCK: '1', CLOCK_EPOCH: epoch().toISOString() },
  })
}

/** The rows this file is about, counted. */
async function exhibitCounts(): Promise<Record<string, number>> {
  const [c] = await db.admin<Record<string, number>[]>`
    SELECT (SELECT count(*)::int FROM core.tenant WHERE id = ${id(N.tenant)}::uuid) AS tenant,
           (SELECT count(*)::int FROM auth.member WHERE organization_id = ${id(N.tenant)}::uuid) AS members,
           (SELECT count(*)::int FROM compliance.sanction_event WHERE tenant_id = ${id(N.tenant)}::uuid) AS events,
           (SELECT count(*)::int FROM compliance.appeal WHERE tenant_id = ${id(N.tenant)}::uuid) AS appeals,
           (SELECT count(*)::int FROM ops.four_eyes_action WHERE subject_ref = ${`sanction_event:${id(N.warning)}`}) AS lifts,
           (SELECT count(*)::int FROM register.verification_request WHERE commitment_id = ${id(N.termsCommitment)}::uuid) AS terms,
           (SELECT count(*)::int FROM market.carve_out_proposal WHERE id = ${id(N.carveOut)}::uuid) AS carve_outs,
           (SELECT count(*)::int FROM market.slice WHERE listing_id = ${id(N.carveOutListing)}::uuid) AS carve_out_slices,
           (SELECT count(*)::int FROM market.consent_request WHERE listing_id = ${id(N.carveOutListing)}::uuid) AS carve_out_requests,
           (SELECT count(*)::int FROM market.consent_instrument WHERE carve_out_proposal_id = ${id(N.carveOut)}::uuid) AS carve_out_consents,
           (SELECT count(*)::int FROM market.slice WHERE listing_id = ${id(N.refundListing)}::uuid) AS refund_slices,
           (SELECT count(*)::int FROM desk.weekly_figure) AS weekly_figures`
  return c!
}

/** `{tenant:northwind}` inside a query → that seed name's uuid (e2e/fixtures/params.ts). */
const expand = (sql: string) => sql.replace(/\{([a-z_]+:[^}]+)\}/g, (_, name: string) => id(name))

async function resolve(source: { seed: string } | { query: string } | { literal: string }): Promise<string | null> {
  if ('seed' in source) return id(source.seed)
  if ('literal' in source) return source.literal
  const found = (await db.admin.unsafe(expand(source.query))) as unknown as { v: string | null }[]
  return found[0]?.v ?? null
}

beforeAll(async () => {
  const on = (name: string) => (process.env[name] ? { [name]: withDatabase(process.env[name] as string, db.name) } : {})
  clone = {
    ...on('DATABASE_URL'),
    ...on('DATABASE_MIGRATOR_URL'),
    ...on('DATABASE_AUTH_URL'),
    DATABASE_SUPERUSER_URL: withDatabase(superuserUrl(), db.name),
  }
  seed('gate')
}, 900_000)

describe('the gate exhibits (db/seed/gate-exhibits.ts)', () => {
  it('seeds each exhibit once, in the state its sheet reads', async () => {
    expect(await exhibitCounts()).toEqual({
      tenant: 1, members: 1, events: 1, appeals: 1, lifts: 1, terms: 1,
      carve_outs: 1, carve_out_slices: 1, carve_out_requests: 1, carve_out_consents: 1, refund_slices: 1, weekly_figures: 11,
    })
    const [x] = await db.admin<{ org: string; tier: string; role: string; step: string; lifted: boolean; appeal: string | null; lift: string; approved: boolean; asked: string; terms: string; version_ok: boolean; party: string | null }[]>`
      SELECT t.org_type::text AS org, t.kyb_tier::text AS tier,
             (SELECT m.role FROM auth.member m WHERE m.organization_id = t.id) AS role,
             e.step::text AS step, e.lifted_at IS NOT NULL AS lifted,
             (SELECT a.decision FROM compliance.appeal a WHERE a.sanction_event_id = e.id) AS appeal,
             f.kind::text AS lift, f.approved_at IS NOT NULL AS approved, f.requested_by::text AS asked,
             v.state AS terms, v.commitment_version = c.version AS version_ok, v.party_name AS party
        FROM core.tenant t
        JOIN compliance.sanction_event e ON e.id = ${id(N.warning)}::uuid
        JOIN ops.four_eyes_action f ON f.id = ${id(N.lift)}::uuid
        JOIN register.verification_request v ON v.id = ${id(N.termsCheck)}::uuid
        JOIN register.commitment c ON c.id = v.commitment_id
       WHERE t.id = ${id(N.tenant)}::uuid`
    expect(x).toEqual({
      org: 'customer', tier: 'T2', role: 'owner', step: 'warning', lifted: false, appeal: null,
      lift: 'lift_suspension', approved: false, asked: id('user:staff-compliance'),
      terms: 'open', version_ok: true, party: 'Northwind Systems Inc',
    })
  })

  it('a second run adds nothing, and the walkthrough scenario writes none of it', async () => {
    const before = await exhibitCounts()
    seed('gate', 'gate-exhibits')
    expect(await exhibitCounts()).toEqual(before)
    seed('walkthrough', 'gate-exhibits')
    expect(await exhibitCounts()).toEqual(before)
  }, 300_000)

  it('every parameter e2e/routes.ts names resolves on the gate seed (what smoke.spec asserts)', async () => {
    const unresolved: string[] = []
    for (const spec of ROUTES) {
      if (spec.skip || !spec.params) continue
      for (const [name, source] of Object.entries(spec.params)) {
        if (!(await resolve(source))) unresolved.push(`${spec.key} :${name}`)
      }
    }
    expect(unresolved).toEqual([])
  })

  it('the 23 kinds SHEET_DEBT held open the gate\'s own rows where the gate seeds one', async () => {
    const opened = async (key: string) => {
      const spec = ROUTES.find((s) => s.key === key)
      expect(spec, key).toBeTruthy()
      return resolve(spec!.params!.id!)
    }
    expect(await opened('compliance.root#sheet:appeals')).toBe(id(N.appeal))
    expect(await opened('compliance.root#sheet:lift')).toBe(id(N.lift))
    expect(await opened('compliance.root#sheet:terms')).toBe(id(N.termsCheck))
    expect(await opened('compliance.root#sheet:ladder')).toBe(id(N.tenant))
    // The demo set's own rows, named first by each query.
    expect(await opened('compliance.root#sheet:waitlist')).toBe(id('waitlist:cartwright'))
    expect(await opened('compliance.root#sheet:sanctions')).toBe(id('sanctions:near-miss-exhibit'))
    expect(await opened('compliance.root#sheet:tm')).toBe(id('tm_alert:northwind:request_path_key'))
    const [decl] = await db.admin<{ listing: string }[]>`SELECT listing_id::text AS listing FROM compliance.provenance_declaration WHERE id = ${await opened('compliance.root#sheet:provenance')}::uuid`
    expect(decl?.listing).toBe(id('listing:anadolu-enerji:azure-ptu-try'))
    // The lift sheet's own read (lib/queries/compliance/ladder.ts ladderEvents) pairs the lift with its unlifted step.
    const [pair] = await db.admin<{ lift: string | null }[]>`
      SELECT (SELECT f.id::text FROM ops.four_eyes_action f
               WHERE f.kind = 'lift_suspension' AND f.subject_ref = 'sanction_event:' || e.id::text
                 AND f.executed_at IS NULL AND f.returned_at IS NULL ORDER BY f.requested_at DESC LIMIT 1) AS lift
        FROM compliance.sanction_event e WHERE e.id = ${id(N.warning)}::uuid AND e.lifted_at IS NULL`
    expect(pair?.lift).toBe(id(N.lift))
  })

  it('the carve-out exhibit: azure_ptu in effect, and one slice consented under the carve-out (S31c)', async () => {
    const [x] = await db.admin<{
      applied: boolean; signed: boolean; cap: string; currency: string; rule: string
      slice_state: string; request_state: string; basis: string; per_transaction: boolean; proposal: string | null
      recorded_by: string | null; quarter_before: boolean; settled: boolean
    }[]>`
      SELECT p.applied_at IS NOT NULL AS applied, p.signed_at IS NOT NULL AS signed,
             p.cap_per_quarter::text AS cap, btrim(p.cap_currency) AS currency,
             (SELECT r.consent_status::text FROM market.instrument_rule r WHERE r.id = l.instrument_rule_id) AS rule,
             s.state::text AS slice_state, cr.state::text AS request_state,
             ci.basis, ci.per_transaction, ci.carve_out_proposal_id::text AS proposal, ci.recorded_by::text AS recorded_by,
             date_trunc('quarter', ci.received_at AT TIME ZONE 'UTC') < date_trunc('quarter', ${epoch()}::timestamptz AT TIME ZONE 'UTC') AS quarter_before,
             EXISTS (SELECT 1 FROM market.settlement st WHERE st.slice_id = s.id) AS settled
        FROM market.carve_out_proposal p
        JOIN market.listing l ON l.id = ${id(N.carveOutListing)}::uuid
        JOIN market.slice s ON s.listing_id = l.id
        JOIN market.consent_request cr ON cr.slice_id = s.id
        JOIN market.consent_instrument ci ON ci.slice_id = s.id
       WHERE p.id = ${id(N.carveOut)}::uuid`
    expect(x).toMatchObject({
      applied: true, signed: true, cap: '4150.000000', currency: 'TRY', rule: 'standing',
      slice_state: 'settled', request_state: 'consented', basis: 'standing_carve_out', per_transaction: false,
      proposal: id(N.carveOut), recorded_by: id('user:provider-azure-authority'), quarter_before: true, settled: true,
    })
    // The sheet's variant opens exactly this request (e2e/routes.ts), and the demo's own carve-out is
    // still pending for desk.spec to put into effect.
    const spec = ROUTES.find((s) => s.key === 'provider.root#sheet:request:carve-out')
    expect(spec).toBeTruthy()
    const [cr] = await db.admin<{ id: string }[]>`SELECT id::text AS id FROM market.consent_request WHERE listing_id = ${id(N.carveOutListing)}::uuid`
    expect(await resolve(spec!.params!.id!)).toBe(cr!.id)
    const [demo] = await db.admin<{ pending: boolean }[]>`
      SELECT signed_at IS NOT NULL AND applied_at IS NULL AS pending FROM market.carve_out_proposal
       WHERE id = ${id('carve_out_proposal:provider-azure:intra_group')}::uuid`
    expect(demo?.pending).toBe(true)
  })

  it('the refund-now exhibit: an executed collection at the clock\'s day 28, never paid out, and the one its sheet opens', async () => {
    const [x] = await db.admin<{ slice_state: string; stage: string | null; paid: boolean; refunded: boolean; open_refunds: number; before_quarter: boolean; old_enough: boolean }[]>`
      SELECT s.state::text AS slice_state, st.refund_clock_stage AS stage, st.payout_at IS NOT NULL AS paid, st.refunded_at IS NOT NULL AS refunded,
             (SELECT count(*)::int FROM market.processor_operation o WHERE o.settlement_id = st.id AND o.kind = 'refund' AND o.completed_at IS NULL) AS open_refunds,
             date_trunc('quarter', s.matched_at AT TIME ZONE 'UTC') < date_trunc('quarter', ${epoch()}::timestamptz AT TIME ZONE 'UTC') AS before_quarter,
             st.funds_collected_at + interval '28 days' <= ${epoch()}::timestamptz AS old_enough
        FROM market.slice s JOIN market.settlement st ON st.slice_id = s.id
       WHERE s.listing_id = ${id(N.refundListing)}::uuid`
    expect(x).toEqual({ slice_state: 'executed', stage: 'day28', paid: false, refunded: false, open_refunds: 0, before_quarter: true, old_enough: true })
    // The sheet's variant opens exactly this slice (e2e/routes.ts), the row lib/queries/compliance/refund-now.ts lists.
    const spec = ROUTES.find((s) => s.key === 'compliance.root#sheet:refund')
    expect(spec).toBeTruthy()
    const [sl] = await db.admin<{ id: string }[]>`SELECT id::text AS id FROM market.slice WHERE listing_id = ${id(N.refundListing)}::uuid`
    expect(await resolve(spec!.params!.id!)).toBe(sl!.id)
  })

  it('no other TRY azure_ptu slice on the gate is covered by the exhibit\'s carve-out (the header\'s claim)', async () => {
    // market.carve_out_gap (0609) checks the currency and the quarter's headroom, never the class: the
    // exhibit's consent is in the quarter BEFORE the epoch's, so the whole cap is free this quarter.
    // What keeps the other TRY azure slices out is their size (100 units → cap_exceeded). A journey that
    // adds a small one would be consented at once with no letter, and this fails first.
    const others = await db.admin<{ slice: string; gap: string | null }[]>`
      SELECT sl.id::text AS slice, market.carve_out_gap(sl.id, ${id(N.carveOut)}::uuid) AS gap
        FROM market.slice sl
        JOIN market.listing l ON l.id = sl.listing_id
        JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
       WHERE r.instrument = 'azure_ptu'::market.instrument_kind AND btrim(l.settlement_currency) = 'TRY'
         AND sl.listing_id <> ${id(N.carveOutListing)}::uuid`
    expect(others.filter((o) => o.gap === null).map((o) => o.slice)).toEqual([])
    // The check bites: the seeded TRY slices are refused for their size, not for something else.
    expect(others.some((o) => o.gap === 'cap_exceeded')).toBe(true)
    const [own] = await db.admin<{ gap: string | null }[]>`
      SELECT market.carve_out_gap(sl.id, ${id(N.carveOut)}::uuid) AS gap FROM market.slice sl WHERE sl.listing_id = ${id(N.carveOutListing)}::uuid`
    expect(own?.gap).toBeNull()
  })

  it('last week\'s eleven figures are saved under the Monday before the epoch\'s week (Weekly review\'s "Last week")', async () => {
    const [w] = await db.admin<{ n: number; weeks: number; monday: boolean; expected: boolean }[]>`
      SELECT count(*)::int AS n, count(DISTINCT week_start)::int AS weeks,
             bool_and(EXTRACT(ISODOW FROM week_start) = 1) AS monday,
             bool_and(week_start = date_trunc('week', ${epoch().toISOString()}::timestamptz AT TIME ZONE 'UTC')::date - 7) AS expected
        FROM desk.weekly_figure`
    expect(w).toEqual({ n: 11, weeks: 1, monday: true, expected: true })
  })
})
