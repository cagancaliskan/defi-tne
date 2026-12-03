/* domain/enums.ts is the single source; 0003_enums.sql is generated from it. This test
   reads pg_enum back and fails on any drift in name, membership or ORDER — the order is
   load-bearing, because several CHECKs compare enum values with `<` and `>=`
   (`deal.stage < 'engaged'`, `listing.seller_kyb_tier >= 'T2'`). */
import { describe, expect, it } from 'vitest'
import { ENUMS } from '../../domain/enums'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeDocument, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('enums')

describe('database enums match domain/enums.ts', () => {
  it('has every declared type, with the same labels in the same order', async () => {
    const rows = await db.migrator<{ qualified: string; labels: string[] }[]>`
      SELECT n.nspname || '.' || t.typname AS qualified,
             array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        JOIN pg_enum e ON e.enumtypid = t.oid
       WHERE n.nspname IN ('core','register','desk','market','index','compliance','ledger','ops')
       GROUP BY 1
    `
    const actual = new Map(rows.map((r) => [r.qualified, r.labels]))
    for (const [name, values] of Object.entries(ENUMS)) {
      expect(actual.get(name), `missing enum type ${name}`).toBeDefined()
      expect(actual.get(name), `labels differ for ${name}`).toEqual([...values])
    }
  })

  it('declares no enum type the TypeScript source does not know about', async () => {
    const rows = await db.migrator<{ qualified: string }[]>`
      SELECT DISTINCT n.nspname || '.' || t.typname AS qualified
        FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
        JOIN pg_enum e ON e.enumtypid = t.oid
       WHERE n.nspname IN ('core','register','desk','market','index','compliance','ledger','ops')
    `
    const known = new Set(Object.keys(ENUMS))
    const unknown = rows.map((r) => r.qualified).filter((q) => !known.has(q))
    expect(unknown).toEqual([])
  })

  it('keeps kyb_tier and deal_stage in the order their CHECKs rely on', async () => {
    const [tier] = await db.migrator<{ ok: boolean }[]>`SELECT ('T2'::core.kyb_tier > 'T1'::core.kyb_tier) AS ok`
    expect(tier.ok).toBe(true)
    const [stage] = await db.migrator<{ ok: boolean }[]>`SELECT ('qualified'::desk.deal_stage < 'engaged'::desk.deal_stage) AS ok`
    expect(stage.ok).toBe(true)
  })
})

/* The CHECK that leans hardest on deal_stage's order: `baseline_before_engagement`
   (Invariant 19; 05 §3 rule 1 "frozen and countersigned before engagement"). `closed_lost`
   is declared last, so 0006's `stage < 'engaged'` required a baseline on every lost deal,
   including one lost at `qualified` — which domain/desk-fee `canAdvance` allows. 0018 makes
   the database agree with the corpus and the domain: a deal lost before engagement needs no
   baseline; a deal lost after engagement keeps the baseline that let it engage. */
describe('desk.deal baseline_before_engagement and closed_lost (0018)', () => {
  const baselineFor = async (tenantId: string) => {
    const userId = await makeUser(db)
    const documentId = await makeDocument(db, tenantId, 'baseline')
    const commitmentId = await makeCommitment(db, tenantId)
    const [f] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, quality)
      VALUES (${tenantId}, ${commitmentId}, '2026-09-01', 90, 'high') RETURNING id`
    return { userId, documentId, forecastId: f.id }
  }

  it('lets a deal lost before engagement close without a baseline (qualified → closed_lost)', async () => {
    const t = (await makeTenant(db)).id
    const [deal] = await db.migrator<{ id: string }[]>`INSERT INTO desk.deal (tenant_id, stage) VALUES (${t}, 'qualified') RETURNING id`
    await expect(db.migrator`UPDATE desk.deal SET stage = 'closed_lost' WHERE id = ${deal.id}`).resolves.toBeDefined()
    await expect(db.migrator`INSERT INTO desk.deal (tenant_id, stage) VALUES (${t}, 'closed_lost')`).resolves.toBeDefined()
  })

  it('still refuses engaged (and every later ladder stage) without the full baseline', async () => {
    const t = (await makeTenant(db)).id
    for (const stage of ['engaged', 'provider_submitted', 'provider_approved', 'realised']) {
      await expect(db.migrator.unsafe(`INSERT INTO desk.deal (tenant_id, stage) VALUES ('${t}', '${stage}')`), stage).rejects.toMatchObject({
        constraint_name: 'baseline_before_engagement',
      })
    }
  })

  it('refuses to lose an engaged deal without its baseline, or to strip the baseline from a lost one', async () => {
    const t = (await makeTenant(db)).id
    const b = await baselineFor(t)
    const [deal] = await db.migrator<{ id: string }[]>`
      INSERT INTO desk.deal (tenant_id, stage, baseline_forecast_id, baseline_document_id, baseline_signed_at, baseline_signed_by)
      VALUES (${t}, 'engaged', ${b.forecastId}, ${b.documentId}, ops.now(), ${b.userId}) RETURNING id`

    await expect(
      db.migrator`UPDATE desk.deal SET stage = 'closed_lost', baseline_signed_at = NULL WHERE id = ${deal.id}`,
    ).rejects.toMatchObject({ constraint_name: 'baseline_before_engagement' })

    await expect(db.migrator`UPDATE desk.deal SET stage = 'closed_lost' WHERE id = ${deal.id}`).resolves.toBeDefined()
    await expect(
      db.migrator`UPDATE desk.deal SET baseline_document_id = NULL WHERE id = ${deal.id}`,
    ).rejects.toMatchObject({ constraint_name: 'baseline_before_engagement' })
  })
})
