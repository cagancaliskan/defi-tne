/* What P5-B's own migrations added — `db/migrations/03[0-9][0-9]_*.sql` (docs/ownership.json
   B-desk's carve-out), never tested at the database level before wave 3 (flagged in the
   wave-2 followups: "B added DDL (0300/0301/0303) but has no tests/db/** carve-out").

     0300  desk.provider_record + desk.offer_ladder_entry (19 §3-§5: phase-exit evidence,
           the offer ladder, the never-list) — provider-level, no tenant_id, a plain GRANT
           to app_staff (the same footing as market.instrument_rule).
     0301  desk.manual_metric (14 §1 — the roadmap five's four hand-entered figures).
     0303  desk.deal.baseline_envelope_id (09 §6(c) step 2 — the in-flight e-sign envelope).

   Also covers WAVE3-FIX items this package (P5-B) owns:
     - item 1 (P5-B#4, the rest): decimal-string money on desk.recovery_event.amount,
       desk.offer_ladder_entry.ceiling_usd, register.price_point/instrument_list_rate.rate
       and register.fx_rate.rate round-trip exactly — the DB half of "never z.coerce.number()".
     - item 3 (P5-G followup): applying a SIGNED carve-out proposal flips
       market.instrument_rule.consent_status to 'standing' and stamps
       market.carve_out_proposal.applied_at, exactly as lib/actions/desk/providers.ts's
       applyCarveOutAction does in one transaction.
     - item 4 (P5-E followup): the desk's own inactive, general `consent_authority:anthropic`
       row (db/seed/desk.ts) and a provider-specific active one (Transfers' seed) can coexist
       for the same provider without a schema conflict — there is no UNIQUE on
       (provider, instrument).
     - item 5 (this file): desk-owned schema stays compatible with wave-3 fixer S's
       `baseline_before_engagement` / `closed_lost` decision (0018, db/migrations) —
       cross-checked against `domain/desk-fee`'s `baselineRequired`, the same predicate
       lib/actions/desk/deals.ts's closeLostHandler relies on via `canAdvance`. */
import { afterAll, describe, expect, it } from 'vitest'
import { DEAL_STAGE, type DealStage } from '../../domain/enums'
import { baselineRequired, canAdvance, stageOrder } from '../../domain/desk-fee'
import { fillRatePct } from '../../domain/desk/friday'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeDocument, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('desk')

// ── 0300: desk.provider_record ────────────────────────────────────────────────────────────

describe('0300 — desk.provider_record', () => {
  it('creates a row on first write, one per provider_kind (the PRIMARY KEY)', async () => {
    await db.migrator`INSERT INTO desk.provider_record (provider) VALUES ('azure_foundry') ON CONFLICT (provider) DO NOTHING`
    const first = await db.migrator<{ never_listed: boolean }[]>`SELECT never_listed FROM desk.provider_record WHERE provider = 'azure_foundry'`
    expect(first[0].never_listed).toBe(false)
    // The action's own upsert shape (ensureRecord in lib/actions/desk/providers.ts): a
    // second write for the same provider does not duplicate or clobber.
    await db.migrator`INSERT INTO desk.provider_record (provider) VALUES ('azure_foundry') ON CONFLICT (provider) DO NOTHING`
    const rows = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM desk.provider_record WHERE provider = 'azure_foundry'`
    expect(rows[0].n).toBe(1)
  })

  it('provider_record_never_listed_reason: refuses never_listed=true with no reason', async () => {
    await expect(
      db.migrator`INSERT INTO desk.provider_record (provider, never_listed) VALUES ('mistral', true)`,
    ).rejects.toMatchObject({ constraint_name: 'provider_record_never_listed_reason' })
  })

  it('provider_record_never_listed_reason: accepts never_listed=true with a reason', async () => {
    await expect(
      db.migrator`INSERT INTO desk.provider_record (provider, never_listed, never_listed_reason) VALUES ('groq', true, 'no consent process exists')`,
    ).resolves.toBeDefined()
  })

  it('accepts never_listed=false with no reason (the default row)', async () => {
    await expect(db.migrator`INSERT INTO desk.provider_record (provider) VALUES ('together')`).resolves.toBeDefined()
  })

  it('grants SELECT/INSERT/UPDATE/DELETE to app_staff, SELECT only to app_regulator (0017), and nothing to app_tenant or app_index', async () => {
    const rows = await db.admin<{ grantee: string; priv: string }[]>`
      SELECT grantee, privilege_type AS priv FROM information_schema.role_table_grants
       WHERE table_schema = 'desk' AND table_name = 'provider_record' AND grantee <> 'app_migrator'
    `
    const byRole = new Map<string, Set<string>>()
    for (const r of rows) byRole.set(r.grantee, (byRole.get(r.grantee) ?? new Set()).add(r.priv))
    expect([...(byRole.get('app_staff') ?? [])].sort()).toEqual(['DELETE', 'INSERT', 'SELECT', 'UPDATE'])
    // app_regulator's SELECT here is 0017's ALTER DEFAULT PRIVILEGES (wave-3 fixer S), not
    // 0300's own GRANT — the regulator can read every app schema outside index.
    expect([...(byRole.get('app_regulator') ?? [])]).toEqual(['SELECT'])
    for (const role of ['app_tenant', 'app_index']) expect(byRole.get(role) ?? new Set()).toEqual(new Set())
  })

  it('refuses an app_tenant session reading desk.provider_record (no grant, not RLS)', async () => {
    await expect(
      db.as('app_tenant', {}, async (tx) => {
        await tx`SELECT count(*) FROM desk.provider_record`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('lets an app_staff session read and write desk.provider_record', async () => {
    await db.as('app_staff', {}, async (tx) => {
      await tx`INSERT INTO desk.provider_record (provider) VALUES ('deepseek') ON CONFLICT (provider) DO NOTHING`
      const rows = await tx<{ provider: string }[]>`SELECT provider FROM desk.provider_record WHERE provider = 'deepseek'`
      expect(rows).toHaveLength(1)
    })
  })
})

// ── 0300: desk.offer_ladder_entry ─────────────────────────────────────────────────────────

describe('0300 — desk.offer_ladder_entry', () => {
  it('offer_ladder_rung_range: accepts rungs 1 through 5', async () => {
    for (const rung of [1, 2, 3, 4, 5]) {
      await expect(db.migrator`INSERT INTO desk.offer_ladder_entry (provider, rung) VALUES ('azure_foundry', ${rung})`, `rung ${rung}`).resolves.toBeDefined()
    }
  })

  it('offer_ladder_rung_range: refuses rung 0 and rung 6', async () => {
    for (const rung of [0, 6]) {
      await expect(
        db.migrator`INSERT INTO desk.offer_ladder_entry (provider, rung) VALUES ('azure_foundry', ${rung})`,
        `rung ${rung}`,
      ).rejects.toMatchObject({ constraint_name: 'offer_ladder_rung_range' })
    }
  })

  it('carries a nullable ceiling_usd (declined rungs need none)', async () => {
    const [row] = await db.migrator<{ ceiling_usd: string | null }[]>`
      INSERT INTO desk.offer_ladder_entry (provider, rung, declined_at) VALUES ('groq', 2, ops.now()) RETURNING ceiling_usd::text
    `
    expect(row.ceiling_usd).toBeNull()
  })

  it('grants app_staff (full) and app_regulator (SELECT, 0017) — the same shape as provider_record', async () => {
    const rows = await db.admin<{ grantee: string; priv: string }[]>`
      SELECT grantee, privilege_type AS priv FROM information_schema.role_table_grants
       WHERE table_schema = 'desk' AND table_name = 'offer_ladder_entry' AND grantee <> 'app_migrator'
    `
    expect(new Set(rows.map((r) => r.grantee))).toEqual(new Set(['app_staff', 'app_regulator']))
  })
})

// ── P5-B#4 (the rest): decimal strings round-trip exactly, never a float ──────────────────
// The wave-2 review's blocker: `z.coerce.number()` on money floats a price. numeric(20,6)/
// numeric(20,10) round-trips a decimal STRING exactly; this proves the columns the fixed
// actions (deals.ts, providers.ts, reference.ts) write to actually hold that promise.

describe('P5-B#4 — reference and recovery money is numeric, not float-lossy', () => {
  it('desk.recovery_event.amount (numeric(20,6)) keeps a six-place decimal exactly', async () => {
    const t = await makeTenant(db)
    const doc = await makeDocument(db, t.id, 'desk_recovery_evidence')
    const [deal] = await db.migrator<{ id: string }[]>`INSERT INTO desk.deal (tenant_id) VALUES (${t.id}) RETURNING id`
    const amount = '123456789012.345678'
    const [row] = await db.migrator<{ amount: string }[]>`
      INSERT INTO desk.recovery_event (tenant_id, deal_id, kind, amount, currency, evidence_document_id, evidence_uri, occurred_on)
      VALUES (${t.id}, ${deal.id}, 'reallocated', ${amount}, 'USD', ${doc}, 'https://example.test/evidence', '2026-09-01')
      RETURNING amount::text
    `
    expect(row.amount).toBe(amount)
  })

  it('desk.offer_ladder_entry.ceiling_usd (numeric(20,6)) keeps a six-place decimal exactly', async () => {
    const ceiling = '9999999.123456'
    const [row] = await db.migrator<{ ceiling_usd: string }[]>`
      INSERT INTO desk.offer_ladder_entry (provider, rung, ceiling_usd) VALUES ('openai', 3, ${ceiling}) RETURNING ceiling_usd::text
    `
    expect(row.ceiling_usd).toBe(ceiling)
  })

  it('register.price_point.rate and register.instrument_list_rate.rate (numeric(20,10)) keep ten places exactly', async () => {
    const rate = '0.1234567890'
    const [pp] = await db.migrator<{ rate: string }[]>`
      INSERT INTO register.price_point (provider, model, class, unit, rate, currency, rate_basis, observed_at, effective_from)
      VALUES ('openai', 'gpt-5', 'input_uncached', 'per_million_tokens', ${rate}, 'USD', 'list', ops.now(), ops.now())
      RETURNING rate::text
    `
    expect(pp.rate).toBe(rate)
    const [ir] = await db.migrator<{ rate: string }[]>`
      INSERT INTO register.instrument_list_rate (instrument, unit, rate, currency, rate_basis, observed_at, effective_from)
      VALUES ('openai_gc', 'PTU-month', ${rate}, 'USD', 'list', ops.now(), ops.now())
      RETURNING rate::text
    `
    expect(ir.rate).toBe(rate)
  })

  it('register.fx_rate.rate (numeric(20,10)) keeps ten places exactly and refuses zero/negative', async () => {
    const rate = '34.1234567890'
    const [row] = await db.migrator<{ rate: string }[]>`
      INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-09-02', ${rate}, 'test')
      RETURNING rate::text
    `
    expect(row.rate).toBe(rate)
    await expect(
      db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-09-03', 0, 'test')`,
    ).rejects.toMatchObject({ constraint_name: 'fx_rate_positive' })
  })
})

// ── 0301: desk.manual_metric ──────────────────────────────────────────────────────────────

describe('0301 — desk.manual_metric', () => {
  it('UNIQUE(metric_code, week_start): a second insert for the same week conflicts', async () => {
    await db.migrator`INSERT INTO desk.manual_metric (metric_code, week_start, reading) VALUES ('roadmap.emails_sent', '2026-09-07', 12)`
    await expect(
      db.migrator`INSERT INTO desk.manual_metric (metric_code, week_start, reading) VALUES ('roadmap.emails_sent', '2026-09-07', 14)`,
    ).rejects.toMatchObject({ code: '23505' })
  })

  it('the action-shaped upsert (ON CONFLICT DO UPDATE) replaces the reading in place', async () => {
    await db.migrator`
      INSERT INTO desk.manual_metric (metric_code, week_start, reading) VALUES ('roadmap.calls_held', '2026-09-14', 5)
      ON CONFLICT (metric_code, week_start) DO UPDATE SET reading = excluded.reading, updated_at = ops.now()
    `
    await db.migrator`
      INSERT INTO desk.manual_metric (metric_code, week_start, reading) VALUES ('roadmap.calls_held', '2026-09-14', 9)
      ON CONFLICT (metric_code, week_start) DO UPDATE SET reading = excluded.reading, updated_at = ops.now()
    `
    const rows = await db.migrator<{ n: number; reading: string }[]>`
      SELECT count(*)::int AS n, max(reading)::text AS reading FROM desk.manual_metric WHERE metric_code = 'roadmap.calls_held' AND week_start = '2026-09-14'
    `
    expect(rows[0].n).toBe(1)
    expect(rows[0].reading).toBe('9.000000')
  })

  it('grants app_staff (full) and app_regulator (SELECT, 0017)', async () => {
    const rows = await db.admin<{ grantee: string }[]>`
      SELECT DISTINCT grantee FROM information_schema.role_table_grants
       WHERE table_schema = 'desk' AND table_name = 'manual_metric' AND grantee <> 'app_migrator'
    `
    expect(new Set(rows.map((r) => r.grantee))).toEqual(new Set(['app_staff', 'app_regulator']))
  })
})

// ── 0303: desk.deal.baseline_envelope_id ──────────────────────────────────────────────────

describe('0303 — desk.deal.baseline_envelope_id', () => {
  it('is a nullable text column carrying the in-flight e-sign envelope id', async () => {
    const t = await makeTenant(db)
    const [deal] = await db.migrator<{ id: string; envelope: string | null }[]>`
      INSERT INTO desk.deal (tenant_id) VALUES (${t.id}) RETURNING id, baseline_envelope_id AS envelope
    `
    expect(deal.envelope).toBeNull()
    const [updated] = await db.migrator<{ envelope: string }[]>`
      UPDATE desk.deal SET baseline_envelope_id = 'env_test_123' WHERE id = ${deal.id} RETURNING baseline_envelope_id AS envelope
    `
    expect(updated.envelope).toBe('env_test_123')
  })
})

// ── item 5: desk-owned code stays consistent with fixer S's closed_lost decision (0018) ───
// tests/db/enums.test.ts (P1/shared) already proves the CHECK and trigger by name; this
// cross-checks the OTHER half — that domain/desk-fee's baselineRequired (what
// lib/actions/desk/deals.ts's closeLostHandler and advanceHandler reason from before ever
// reaching SQL) predicts the same accept/refuse outcome as the database, for every stage a
// fresh deal could be created at directly. A drift here is exactly last wave's defect:
// domain/desk-fee allowed a move the CHECK refused.

describe('item 5 — domain/desk-fee.baselineRequired agrees with baseline_before_engagement (0018)', () => {
  it.each(DEAL_STAGE)('a fresh deal created at %s needs a baseline iff baselineRequired(null, stage) says so', async (stage: DealStage) => {
    const t = await makeTenant(db)
    const needsBaseline = baselineRequired(null, stage)
    const attempt = db.migrator`INSERT INTO desk.deal (tenant_id, stage) VALUES (${t.id}, ${stage}::desk.deal_stage)`
    if (needsBaseline) {
      await expect(attempt, stage).rejects.toMatchObject({ constraint_name: 'baseline_before_engagement' })
    } else {
      await expect(attempt, stage).resolves.toBeDefined()
    }
  })

  it('canAdvance and baselineRequired agree on every forward-only move off the ladder (no surprise DB refusal)', async () => {
    for (const from of stageOrder) {
      for (const to of DEAL_STAGE) {
        if (!canAdvance(from, to)) continue
        const t = await makeTenant(db)
        // The row must exist at `from` first — which itself needs a baseline whenever
        // `from` is at or past `engaged` (baselineRequired(null, from), the same rule the
        // first test in this describe checks), independent of what `to` is about to be.
        const b = baselineRequired(null, from) ? await fullBaseline(t.id) : null
        const [deal] = await db.migrator<{ id: string }[]>`
          INSERT INTO desk.deal (tenant_id, stage, baseline_forecast_id, baseline_document_id, baseline_signed_at, baseline_signed_by)
          VALUES (${t.id}, ${from}::desk.deal_stage, ${b?.forecastId ?? null}, ${b?.documentId ?? null}, ${b ? new Date().toISOString() : null}::timestamptz, ${b?.userId ?? null})
          RETURNING id
        `
        const move = db.migrator`UPDATE desk.deal SET stage = ${to}::desk.deal_stage WHERE id = ${deal.id}`
        if (baselineRequired(from, to) && !b) {
          await expect(move, `${from} -> ${to}`).rejects.toMatchObject({ constraint_name: 'baseline_before_engagement' })
        } else {
          await expect(move, `${from} -> ${to}`).resolves.toBeDefined()
        }
      }
    }
  })
})

async function fullBaseline(tenantId: string) {
  const userId = await makeUser(db)
  const documentId = await makeDocument(db, tenantId, 'desk_baseline')
  const commitmentId = await makeCommitment(db, tenantId)
  const [f] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, quality)
    VALUES (${tenantId}, ${commitmentId}, '2026-09-01', 90, 'high') RETURNING id
  `
  return { userId, documentId, forecastId: f.id }
}

// ── item 3 (P5-G followup): applying a signed carve-out (the same SQL shape as
//    lib/actions/desk/providers.ts's applyCarveOutAction) ─────────────────────────────────

describe('item 3 — applying a signed carve-out flips consent_status and stamps applied_at', () => {
  async function ruleFor(provider: string, instrument: string | null) {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.instrument_rule (provider, instrument, region, data_class, unit, consent_status, effective_from)
      VALUES (${provider}::register.provider_kind, ${instrument}::market.instrument_kind, 'global', 'D2', 'unit', 'unknown', ops.now())
      RETURNING id
    `
    return row.id
  }

  async function signedProposal(provider: string, instrument: string | null) {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.carve_out_proposal (provider, instrument, class, signed_at, signed_document_id)
      VALUES (${provider}::register.provider_kind, ${instrument}::market.instrument_kind, 'intra_group', ops.now(), ${await makeDocument(db, null, 'carve_out_signature')})
      RETURNING id
    `
    return row.id
  }

  /** The exact WHERE shape lib/actions/desk/providers.ts's applyCarveOutAction runs — an
   *  instrument-specific proposal touches only its own instrument_rule row; a blanket one
   *  (instrument IS NULL) touches every currently-effective row for the provider. */
  async function applyTo(provider: string, proposalInstrument: string | null): Promise<string[]> {
    const rows = await db.migrator<{ id: string }[]>`
      UPDATE market.instrument_rule SET consent_status = 'standing'
       WHERE provider = ${provider}::register.provider_kind
         AND (${proposalInstrument}::market.instrument_kind IS NULL OR instrument = ${proposalInstrument}::market.instrument_kind)
         AND (effective_to IS NULL OR effective_to > ops.now())
      RETURNING id
    `
    return rows.map((r) => r.id)
  }

  it('an instrument-specific proposal flips only its own instrument_rule row, not a sibling instrument or another provider', async () => {
    // register.provider_kind has no 'nebius' member — the seed's Nebius provider tenant is
    // modelled under provider_kind 'together' (db/seed/tenants.ts / transfers.ts's RULE map).
    const provider = 'together'
    const ownRule = await ruleFor(provider, 'neocloud_top')
    const siblingRule = await ruleFor(provider, 'vertex_gsu')
    const otherProviderRule = await ruleFor('groq', 'neocloud_top')
    const proposalId = await signedProposal(provider, 'neocloud_top')
    const staffUser = await makeUser(db)

    const applied = await applyTo(provider, 'neocloud_top')
    expect(applied).toEqual([ownRule])

    await db.migrator`UPDATE market.carve_out_proposal SET applied_at = ops.now(), applied_by_user_id = ${staffUser} WHERE id = ${proposalId}`
    const rows = await db.migrator<{ id: string; consent_status: string }[]>`
      SELECT id, consent_status::text FROM market.instrument_rule WHERE id IN (${ownRule}, ${siblingRule}, ${otherProviderRule}) ORDER BY id
    `
    expect(rows.find((r) => r.id === ownRule)?.consent_status).toBe('standing')
    expect(rows.find((r) => r.id === siblingRule)?.consent_status).toBe('unknown')
    expect(rows.find((r) => r.id === otherProviderRule)?.consent_status).toBe('unknown')
    const [proposal] = await db.migrator<{ applied_at: unknown }[]>`SELECT applied_at FROM market.carve_out_proposal WHERE id = ${proposalId}`
    expect(proposal.applied_at).not.toBeNull()
  })

  it('a blanket proposal (instrument IS NULL) flips every currently-effective instrument_rule row for the provider', async () => {
    const provider = 'mistral'
    const ruleA = await ruleFor(provider, 'azure_ptu')
    const ruleB = await ruleFor(provider, 'openai_gc')

    const applied = await applyTo(provider, null)
    expect(new Set(applied)).toEqual(new Set([ruleA, ruleB]))
  })

  it('carve_out_proposal_applied_after_signed: refuses applied_at before signed_at', async () => {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.carve_out_proposal (provider, class, signed_at, signed_document_id)
      VALUES ('groq', 'intra_group', ops.now(), ${await makeDocument(db, null, 'carve_out_signature')})
      RETURNING id
    `
    await expect(
      db.migrator`UPDATE market.carve_out_proposal SET applied_at = ops.now() - interval '1 day' WHERE id = ${row.id}`,
    ).rejects.toMatchObject({ constraint_name: 'carve_out_proposal_applied_after_signed' })
  })

  it('carve_out_proposal_signed_pair: refuses applied_at (or signed_at) with no signed_document_id', async () => {
    await expect(
      db.migrator`INSERT INTO market.carve_out_proposal (provider, class, signed_at) VALUES ('groq', 'intra_group', ops.now())`,
    ).rejects.toMatchObject({ constraint_name: 'carve_out_proposal_signed_pair' })
  })
})

// ── item 4 (P5-E followup): two consent_authority rows for the same provider can coexist ──
// (desk's own general, inactive row and Transfers' provider-specific, active one) — there is
// no UNIQUE(provider, instrument) constraint, so this is a genuine schema property, not an
// accident of insertion order.

describe('item 4 — an inactive general authority and an active instrument-specific one coexist', () => {
  it('accepts a second consent_authority row for the same provider with a different instrument/active shape', async () => {
    await db.migrator`
      INSERT INTO market.consent_authority (provider, instrument, person_name, role, channel_established_independently, active)
      VALUES ('anthropic', NULL, 'general channel — no named authority', 'n/a', false, false)
    `
    await expect(
      db.migrator`
        INSERT INTO market.consent_authority (provider, instrument, person_name, role, channel_established_independently, verified_at, active)
        VALUES ('anthropic', 'anthropic_pt', 'Commercial Counsel', 'Priority Tier agreements', true, ops.now(), true)
      `,
    ).resolves.toBeDefined()
    const rows = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.consent_authority WHERE provider = 'anthropic'`
    expect(rows[0].n).toBe(2)
  })
})

// ── Wave 0 T1 (24 Sep 2026): the Friday sheet's fill rate ─────────────────────────────────
// It read 157.1% on the seed: every listing, over the listings in `listed` state right now.
// The SQL now counts one population (listings that ever reached `listed`) and the subset of it
// that carries a live slice. This runs THE query — `fillCounts` from lib/queries/desk/friday.ts,
// through the app's own `withStaff` — against this file's clone, not a copy of its text.

describe('Wave 0 T1 — the Friday fill rate is matched ÷ ever listed, never above 100', () => {
  async function onClone<T>(fn: (m: { fillCounts: typeof import('@/lib/queries/desk/friday').fillCounts; withStaff: typeof import('@/lib/db/withSession').withStaff }) => Promise<T>): Promise<T> {
    // The application modules read DATABASE_URL when they are first imported; point it at this
    // file's clone before that happens (same door as tests/db/compliance-jobs.test.ts).
    const u = new URL(process.env.DATABASE_URL as string)
    u.pathname = `/${db.name}`
    process.env.DATABASE_URL = u.toString()
    const friday = await import('@/lib/queries/desk/friday')
    const session = await import('@/lib/db/withSession')
    opened = true
    return fn({ fillCounts: friday.fillCounts, withStaff: session.withStaff })
  }

  let opened = false
  afterAll(async () => {
    if (opened) await (await import('@/lib/db/client')).closeDb()
  })

  const counts = () => onClone(({ fillCounts, withStaff }) => withStaff({ userId: null, role: null }, (tx) => fillCounts(tx)))

  async function listing(seller: string, rule: string, state: string, everListed: boolean, over: { divisible?: boolean } = {}) {
    const commitment = await makeCommitment(db, seller)
    const id = await makeListing(db, seller, commitment, rule, { state, ...over })
    // The transition trigger stamps `listed_at` on an UPDATE to `listed`; a factory INSERT
    // does not pass through it, so the stamp is written by hand for the rows that got there.
    if (everListed) await db.migrator`UPDATE market.listing SET listed_at = ops.now() WHERE id = ${id}`
    return id
  }

  it('counts one population and its subset, so the rate stays inside 0–100', async () => {
    const before = await counts()
    expect(before).not.toBeNull()

    const seller = (await makeTenant(db)).id
    const buyer = (await makeTenant(db)).id
    const rule = await makeInstrumentRule(db)
    const divisibleRule = await makeInstrumentRule(db, { priceMode: 'rfq' })

    // matched: listed, one live slice
    const matched = await listing(seller, rule, 'listed', true)
    await makeSlice(db, matched, seller, buyer)
    // listed, nobody bought it
    await listing(seller, rule, 'listed', true)
    // listed, its only slice was withdrawn — not a fill
    const withdrawnSlice = await listing(seller, rule, 'listed', true)
    await makeSlice(db, withdrawnSlice, seller, buyer, { state: 'withdrawn' })
    // never listed: stays out of both counts
    await listing(seller, rule, 'intake', false)
    // listed once, withdrawn since — still in the population the rate is about
    await listing(seller, rule, 'withdrawn', true)
    // divisible with two live slices — one fill, not two
    const twoSlices = await listing(seller, divisibleRule, 'listed', true, { divisible: true })
    await makeSlice(db, twoSlices, seller, buyer, { units: '40.000000' })
    await makeSlice(db, twoSlices, seller, buyer, { units: '40.000000' })

    const after = await counts()
    expect(after).not.toBeNull()
    expect(after!.everListed - before!.everListed).toBe(5)
    expect(after!.matched - before!.matched).toBe(2)

    const rate = fillRatePct(after!.everListed, after!.matched)
    expect(rate).not.toBeNull()
    expect(rate!.lte(100) && rate!.gte(0)).toBe(true)

    // The old formula on the same rows: all six listings, over a "listed" count the LEFT JOIN
    // had already multiplied (four listed listings, one of them with two slices, is five
    // joined rows) — 120%, and the seed's 157.1% by the same arithmetic.
    const old = await db.migrator<{ listed: number; matched: number }[]>`
      SELECT count(*) FILTER (WHERE l.state = 'listed')::int AS listed, count(DISTINCT l.id)::int AS matched
        FROM market.listing l LEFT JOIN market.slice s ON s.listing_id = l.id AND s.state <> 'withdrawn'
       WHERE l.tenant_id = ${seller}
    `
    expect(old[0]).toEqual({ listed: 5, matched: 6 })
  })
})
