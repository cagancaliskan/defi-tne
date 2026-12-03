/* 0304_desk_integrity.sql — the database half of SECURITY-R1 lane L4 (the action half is
   tests/actions/desk/integrity.test.ts). Every runtime rule is asserted through the door the
   application uses (`db.as('app_staff', { userId })`, the GUCs lib/db/withSession.ts sets),
   and every migrator exemption is asserted too, because the seed writes history.

     §1 market.consent_authority  born unverified; created by the session's person; verified
                                  once, by another person, with the channel evidence; frozen
                                  afterwards; no switching back on.
     §2 desk.deal                 its forecast and commitment are its own organisation's (every
                                  role); born unsigned; a signed baseline and the fee terms
                                  never move; realised is written once.
     §3 desk.fee_invoice          one invoice per (deal, recovered amount).
     §4 desk.recovery_*           the recorder is the session; the confirmer is someone else;
                                  confirmations are insert-only and staff-only.
     §5 register reference rates  `entered_by` is the session's person and never changes.
     SEC-018                      the desk's alert read — the shipped query, on this clone — shows
                                  no index page but the intake return. */
import { afterAll, describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeDocument, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('desk_integrity')

async function staff<T>(userId: string | null, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return db.as('app_staff', { userId, roleSlug: 'desk' }, fn)
}

/** The message a 0304 trigger raised, or the SQLSTATE and constraint of any other refusal. */
async function refusal(p: Promise<unknown>): Promise<{ code?: string; message: string; constraint?: string }> {
  try {
    await p
  } catch (e) {
    const err = e as { code?: string; message?: string; constraint_name?: string }
    return { code: err.code, message: err.message ?? '', constraint: err.constraint_name }
  }
  throw new Error('expected a refusal, the statement succeeded')
}

async function forecast(tenantId: string, commitmentId?: string): Promise<string> {
  const c = commitmentId ?? (await makeCommitment(db, tenantId))
  const [f] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, stranded_p50, currency, quality)
    VALUES (${tenantId}, ${c}, '2026-09-01', 90, 120000, 'USD', 'high') RETURNING id`
  return f.id
}

/** A deal at baseline_frozen, countersigned, through the migrator (the seed's path). */
async function signedDeal(): Promise<{ dealId: string; tenantId: string; signer: string }> {
  const t = (await makeTenant(db)).id
  const signer = await makeUser(db)
  const doc = await makeDocument(db, t, 'desk_baseline')
  const f = await forecast(t)
  const [d] = await db.migrator<{ id: string }[]>`
    INSERT INTO desk.deal (tenant_id, stage, baseline_forecast_id, baseline_document_id, baseline_stranded, baseline_currency, baseline_signed_at, baseline_signed_by)
    VALUES (${t}, 'baseline_frozen', ${f}, ${doc}, 120000, 'USD', ops.now(), ${signer}) RETURNING id`
  return { dealId: d.id, tenantId: t, signer }
}

// ══ §1 ═══════════════════════════════════════════════════════════════════════════════════
describe('§1 · a consent authority takes two people (SEC-006)', () => {
  it('is registered by the session\'s person, whoever the statement names, and unverified', async () => {
    const a = await makeUser(db)
    const other = await makeUser(db)
    const [row] = await staff(a, (tx) => tx<{ created_by: string; verified_at: string | null }[]>`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently, created_by)
      VALUES ('openai', 'J. Doe', true, ${other}) RETURNING created_by::text, verified_at`)
    expect(row).toEqual({ created_by: a, verified_at: null })
  })

  it('refuses a runtime insert that arrives verified, and one with nobody in the session', async () => {
    const a = await makeUser(db)
    const born = await refusal(staff(a, (tx) => tx`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently, verified_at)
      VALUES ('openai', 'J. Doe', true, ops.now())`))
    expect(born.message).toMatch(/^authority_born_verified:/)
    expect(born.code).toBe('42501')
    const nobody = await refusal(staff(null, (tx) => tx`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently) VALUES ('openai', 'J. Doe', true)`))
    expect(nobody.message).toMatch(/^authority_creator_unknown:/)
  })

  it('is verified once, by another person, with the evidence — and then frozen', async () => {
    const creator = await makeUser(db)
    const verifier = await makeUser(db)
    const evidence = await makeDocument(db, null, 'consent_authority_channel_evidence')
    const [{ id }] = await staff(creator, (tx) => tx<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently) VALUES ('openai', 'J. Doe', true) RETURNING id`)

    const self = await refusal(staff(creator, (tx) => tx`
      UPDATE market.consent_authority SET verified_by = ${creator}, verified_at = ops.now(), channel_evidence_document_id = ${evidence} WHERE id = ${id}`))
    expect(self.message).toMatch(/^authority_second_person:/)

    const inTheirName = await refusal(staff(verifier, (tx) => tx`
      UPDATE market.consent_authority SET verified_by = ${creator}, verified_at = ops.now(), channel_evidence_document_id = ${evidence} WHERE id = ${id}`))
    expect(inTheirName.message).toMatch(/^authority_verifier_is_the_session:/)

    const noEvidence = await refusal(staff(verifier, (tx) => tx`
      UPDATE market.consent_authority SET verified_by = ${verifier}, verified_at = ops.now() WHERE id = ${id}`))
    expect(noEvidence.message).toMatch(/^authority_evidence_required:/)

    const [ok] = await staff(verifier, (tx) => tx<{ verified_by: string; verified: boolean }[]>`
      UPDATE market.consent_authority SET verified_by = ${verifier}, verified_at = '2020-01-01', channel_evidence_document_id = ${evidence}
       WHERE id = ${id} RETURNING verified_by::text, verified_at > '2020-01-02' AS verified`)
    // The database stamps the moment itself; a back-dated verification is not taken.
    expect(ok).toEqual({ verified_by: verifier, verified: true })

    const renamed = await refusal(staff(verifier, (tx) => tx`UPDATE market.consent_authority SET person_name = 'Somebody Else' WHERE id = ${id}`))
    expect(renamed.message).toMatch(/^authority_verified_frozen:/)
    await staff(creator, (tx) => tx`UPDATE market.consent_authority SET active = false WHERE id = ${id}`)
    const back = await refusal(staff(creator, (tx) => tx`UPDATE market.consent_authority SET active = true WHERE id = ${id}`))
    expect(back.message).toMatch(/^authority_reactivation:/)
  })

  it('an unverified entry can still be corrected, and never re-attributed', async () => {
    const creator = await makeUser(db)
    const other = await makeUser(db)
    const [{ id }] = await staff(creator, (tx) => tx<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently) VALUES ('openai', 'J Doe', false) RETURNING id`)
    await staff(creator, (tx) => tx`UPDATE market.consent_authority SET person_name = 'J. Doe' WHERE id = ${id}`)
    const moved = await refusal(staff(creator, (tx) => tx`UPDATE market.consent_authority SET created_by = ${other} WHERE id = ${id}`))
    expect(moved.message).toMatch(/^authority_creator_fixed:/)
  })

  it('fix round (verifier 2 #8): only the creator corrects an unverified entry; the verification cannot re-point it; an erasure scrubs a verified one and nothing else', async () => {
    const creator = await makeUser(db)
    const verifier = await makeUser(db)
    const accomplice = await makeUser(db)
    const evidence = await makeDocument(db, null, 'consent_authority_channel_evidence')
    const [{ id }] = await staff(creator, (tx) => tx<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, person_name, email, channel_established_independently) VALUES ('openai', 'J. Doe', 'j.doe@provider.example', true) RETURNING id`)

    // (b) somebody else's correction is refused; somebody else may still take it off the register.
    const edited = await refusal(staff(verifier, (tx) => tx`UPDATE market.consent_authority SET person_name = 'Accomplice' WHERE id = ${id}`))
    expect(edited.message).toMatch(/^authority_creator_corrects:/)

    // (a) the verifying UPDATE may not change who the entry names.
    const repointed = await refusal(staff(verifier, (tx) => tx`
      UPDATE market.consent_authority SET verified_by = ${verifier}, verified_at = ops.now(), channel_evidence_document_id = ${evidence},
             person_name = 'Accomplice', email = 'accomplice@elsewhere.example', provider_user_id = ${accomplice}
       WHERE id = ${id}`))
    expect(repointed.message).toMatch(/^authority_second_person:/)
    const [still] = await db.migrator<{ person_name: string; verified_at: string | null }[]>`SELECT person_name, verified_at FROM market.consent_authority WHERE id = ${id}`
    expect(still).toEqual({ person_name: 'J. Doe', verified_at: null })

    await staff(verifier, (tx) => tx`
      UPDATE market.consent_authority SET verified_by = ${verifier}, verified_at = ops.now(), channel_evidence_document_id = ${evidence} WHERE id = ${id}`)

    // SEC-037 carve-out: exactly the erased shape, and only while taking it off the register.
    const halfErased = await refusal(staff(verifier, (tx) => tx`
      UPDATE market.consent_authority SET person_name = 'Former member', email = 'erased+x@invalid' WHERE id = ${id}`))
    expect(halfErased.message).toMatch(/^authority_verified_frozen:/)
    const renamedWhileErasing = await refusal(staff(verifier, (tx) => tx`
      UPDATE market.consent_authority SET person_name = 'Somebody Else', email = 'erased+x@invalid', active = false WHERE id = ${id}`))
    expect(renamedWhileErasing.message).toMatch(/^authority_verified_frozen:/)
    await staff(verifier, (tx) => tx`
      UPDATE market.consent_authority SET person_name = 'Former member', email = 'erased+x@invalid', active = false WHERE id = ${id}`)
    const [erased] = await db.migrator<{ person_name: string; email: string; active: boolean }[]>`SELECT person_name, email, active FROM market.consent_authority WHERE id = ${id}`
    expect(erased).toEqual({ person_name: 'Former member', email: 'erased+x@invalid', active: false })

    // Taking another's unverified entry off the register stays open to any desk seat.
    const [{ id: second }] = await staff(creator, (tx) => tx<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently) VALUES ('openai', 'K. Roe', true) RETURNING id`)
    await staff(verifier, (tx) => tx`UPDATE market.consent_authority SET active = false WHERE id = ${second}`)
  })

  it('the seed (migrator) still writes a historical, verified authority; the two-person CHECK binds it too', async () => {
    const u = await makeUser(db)
    await expect(db.migrator`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently, verified_at) VALUES ('openai', 'Seeded', true, ops.now())`).resolves.toBeDefined()
    const same = await refusal(db.migrator`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently, created_by, verified_by, verified_at)
      VALUES ('openai', 'Seeded', true, ${u}, ${u}, ops.now())`)
    expect(same.constraint).toBe('consent_authority_second_person')
  })

  it('app_tenant still cannot read who created or verified an authority (0020 column grant)', async () => {
    const t = (await makeTenant(db)).id
    const r = await refusal(db.as('app_tenant', { tenantId: t }, (tx) => tx`SELECT created_by, verified_by FROM market.consent_authority LIMIT 1`))
    expect(r.code).toBe('42501')
  })
})

// ══ §2 ═══════════════════════════════════════════════════════════════════════════════════
describe('§2 · a deal is measured on its own organisation, and a signed baseline stays signed (SEC-009)', () => {
  it('refuses another organisation\'s forecast and commitment — for the migrator too', async () => {
    const mine = (await makeTenant(db)).id
    const theirs = (await makeTenant(db)).id
    const foreignForecast = await forecast(theirs)
    const r = await refusal(db.migrator`INSERT INTO desk.deal (tenant_id, baseline_forecast_id) VALUES (${mine}, ${foreignForecast})`)
    expect(r.message).toMatch(/^baseline_forecast_foreign:/)
    const foreignCommitment = await makeCommitment(db, theirs)
    const c = await refusal(db.migrator`INSERT INTO desk.deal (tenant_id, commitment_id) VALUES (${mine}, ${foreignCommitment})`)
    expect(c.message).toMatch(/^deal_commitment_foreign:/)

    const u = await makeUser(db)
    const [{ id }] = await staff(u, (tx) => tx<{ id: string }[]>`INSERT INTO desk.deal (tenant_id) VALUES (${mine}) RETURNING id`)
    const swap = await refusal(staff(u, (tx) => tx`UPDATE desk.deal SET baseline_forecast_id = ${foreignForecast} WHERE id = ${id}`))
    expect(swap.message).toMatch(/^baseline_forecast_foreign:/)
  })

  it('is opened unsigned at runtime', async () => {
    const t = (await makeTenant(db)).id
    const u = await makeUser(db)
    const r = await refusal(staff(u, (tx) => tx`INSERT INTO desk.deal (tenant_id, baseline_signed_at) VALUES (${t}, ops.now())`))
    expect(r.message).toMatch(/^deal_born_signed:/)
  })

  it('a countersigned baseline, its fee terms and its organisation never move at runtime', async () => {
    const { dealId } = await signedDeal()
    const u = await makeUser(db)
    const bigger = await refusal(staff(u, (tx) => tx`UPDATE desk.deal SET baseline_stranded = 420000 WHERE id = ${dealId}`))
    expect(bigger.message).toMatch(/^baseline_frozen:/)
    expect(bigger.code).toBe('42501')
    const rate = await refusal(staff(u, (tx) => tx`UPDATE desk.deal SET fee_rate = 0.25 WHERE id = ${dealId}`))
    expect(rate.message).toMatch(/^baseline_frozen:/)
    const unsign = await refusal(staff(u, (tx) => tx`UPDATE desk.deal SET baseline_signed_at = NULL WHERE id = ${dealId}`))
    expect(unsign.message).toMatch(/^baseline_frozen:/)
    // The deal still moves forward, and its realised stranding is measured — once.
    await staff(u, (tx) => tx`UPDATE desk.deal SET stage = 'engaged' WHERE id = ${dealId}`)
    await staff(null, (tx) => tx`UPDATE desk.deal SET realised_stranded = 30000, realised_model_version = 'strand-v0.1', measured_at = ops.now() WHERE id = ${dealId}`)
    const again = await refusal(staff(null, (tx) => tx`UPDATE desk.deal SET realised_stranded = 0 WHERE id = ${dealId}`))
    expect(again.message).toMatch(/^realised_frozen:/)
  })

  it('before the countersignature the baseline may still be regenerated', async () => {
    const t = (await makeTenant(db)).id
    const u = await makeUser(db)
    const f1 = await forecast(t)
    const f2 = await forecast(t)
    const [{ id }] = await staff(u, (tx) => tx<{ id: string }[]>`INSERT INTO desk.deal (tenant_id) VALUES (${t}) RETURNING id`)
    await staff(u, (tx) => tx`UPDATE desk.deal SET baseline_forecast_id = ${f1}, baseline_stranded = 100 WHERE id = ${id}`)
    await expect(staff(u, (tx) => tx`UPDATE desk.deal SET baseline_forecast_id = ${f2}, baseline_stranded = 200 WHERE id = ${id}`)).resolves.toBeDefined()
  })
})

// ══ §3 ═══════════════════════════════════════════════════════════════════════════════════
describe('§3 · one invoice per recovered amount (SEC-009)', () => {
  it('a second invoice for the same (deal, recovered) is refused by name', async () => {
    const { dealId, tenantId } = await signedDeal()
    const u = await makeUser(db)
    const insert = () => staff(u, (tx) => tx`
      INSERT INTO desk.fee_invoice (tenant_id, deal_id, recovered, fee, currency, recompute_fee, recompute_delta_pct, issued_at)
      VALUES (${tenantId}, ${dealId}, 60000, 9000, 'USD', 9000, 0, ops.now())`)
    await insert()
    const r = await refusal(insert())
    expect(r.code).toBe('23505')
    expect(r.constraint).toBe('fee_invoice_once_per_recovered')
    await expect(staff(u, (tx) => tx`
      INSERT INTO desk.fee_invoice (tenant_id, deal_id, recovered, fee, currency, recompute_fee, recompute_delta_pct, issued_at)
      VALUES (${tenantId}, ${dealId}, 80000, 3000, 'USD', 3000, 0, ops.now())`)).resolves.toBeDefined()
  })
})

// ══ §4 ═══════════════════════════════════════════════════════════════════════════════════
describe('§4 · a recovery counts once a second person confirms it (SEC-009)', () => {
  async function recovery(recorder: string, as: string | null = recorder): Promise<{ eventId: string; recordedBy: string }> {
    const { dealId, tenantId } = await signedDeal()
    const doc = await makeDocument(db, tenantId, 'desk_recovery_evidence')
    const [row] = await staff(as, (tx) => tx<{ id: string; recorded_by: string }[]>`
      INSERT INTO desk.recovery_event (tenant_id, deal_id, kind, amount, currency, evidence_document_id, evidence_uri, occurred_on, recorded_by)
      VALUES (${tenantId}, ${dealId}, 'reallocated', 5000, 'USD', ${doc}, 'https://blob.example/e.pdf', '2026-09-10', ${recorder})
      RETURNING id, recorded_by::text`)
    return { eventId: row.id, recordedBy: row.recorded_by }
  }

  it('the recorder is the session\'s person, whatever the statement names', async () => {
    const a = await makeUser(db)
    const b = await makeUser(db)
    const { recordedBy } = await recovery(b, a)
    expect(recordedBy).toBe(a)
  })

  it('the recorder cannot confirm; another person can, once, in their own name', async () => {
    const a = await makeUser(db)
    const b = await makeUser(db)
    const c = await makeUser(db)
    const { eventId } = await recovery(a)
    const self = await refusal(staff(a, (tx) => tx`INSERT INTO desk.recovery_confirmation (recovery_event_id, confirmed_by) VALUES (${eventId}, ${b})`))
    expect(self.message).toMatch(/^recovery_second_person:/)
    const [row] = await staff(b, (tx) => tx<{ confirmed_by: string }[]>`
      INSERT INTO desk.recovery_confirmation (recovery_event_id, confirmed_by) VALUES (${eventId}, ${c}) RETURNING confirmed_by::text`)
    expect(row.confirmed_by).toBe(b)
    const twice = await refusal(staff(c, (tx) => tx`INSERT INTO desk.recovery_confirmation (recovery_event_id, confirmed_by) VALUES (${eventId}, ${c})`))
    expect(twice.code).toBe('23505')
  })

  it('the migrator is bound by the second-person rule too', async () => {
    const a = await makeUser(db)
    const { eventId } = await recovery(a)
    const r = await refusal(db.migrator`INSERT INTO desk.recovery_confirmation (recovery_event_id, confirmed_by) VALUES (${eventId}, ${a})`)
    expect(r.message).toMatch(/^recovery_second_person:/)
  })

  it('confirmations are insert-only for staff and invisible to a tenant', async () => {
    const a = await makeUser(db)
    const b = await makeUser(db)
    const { eventId } = await recovery(a)
    await staff(b, (tx) => tx`INSERT INTO desk.recovery_confirmation (recovery_event_id, confirmed_by) VALUES (${eventId}, ${b})`)
    expect((await refusal(staff(b, (tx) => tx`UPDATE desk.recovery_confirmation SET confirmed_at = ops.now() WHERE recovery_event_id = ${eventId}`))).code).toBe('42501')
    expect((await refusal(staff(b, (tx) => tx`DELETE FROM desk.recovery_confirmation WHERE recovery_event_id = ${eventId}`))).code).toBe('42501')
    const t = (await makeTenant(db)).id
    expect((await refusal(db.as('app_tenant', { tenantId: t }, (tx) => tx`SELECT * FROM desk.recovery_confirmation`))).code).toBe('42501')
    const [reg] = await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM desk.recovery_confirmation`)
    expect(reg.n).toBeGreaterThan(0)
  })
})

// ══ §5 ═══════════════════════════════════════════════════════════════════════════════════
describe('§5 · every reference rate has an author (SEC-033)', () => {
  it('entered_by is the session\'s person on all three tables, and never changes', async () => {
    const a = await makeUser(db)
    const b = await makeUser(db)
    const [pp] = await staff(a, (tx) => tx<{ id: string; entered_by: string }[]>`
      INSERT INTO register.price_point (provider, model, class, unit, rate, currency, rate_basis, observed_at, effective_from, entered_by)
      VALUES ('anthropic', 'claude-test', 'input_uncached', 'per_million_tokens', 3, 'USD', 'list', ops.now(), '2031-01-01', ${b})
      RETURNING id, entered_by::text`)
    expect(pp.entered_by).toBe(a)
    const [lr] = await staff(a, (tx) => tx<{ entered_by: string }[]>`
      INSERT INTO register.instrument_list_rate (instrument, unit, rate, currency, rate_basis, observed_at, effective_from)
      VALUES ('azure_ptu', 'per_ptu_month', 260, 'USD', 'list', ops.now(), '2031-01-01') RETURNING entered_by::text`)
    expect(lr.entered_by).toBe(a)
    const [fx] = await staff(a, (tx) => tx<{ entered_by: string }[]>`
      INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2031-01-02', 41.5, 'test') RETURNING entered_by::text`)
    expect(fx.entered_by).toBe(a)
    const moved = await refusal(staff(b, (tx) => tx`UPDATE register.price_point SET entered_by = ${b} WHERE id = ${pp.id}`))
    expect(moved.message).toMatch(/^reference_author_fixed:/)
  })

  it('a runtime insert with nobody in the session is refused; the seed writes without one', async () => {
    const r = await refusal(staff(null, (tx) => tx`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2031-01-03', 41.5, 'test')`))
    expect(r.message).toMatch(/^reference_author_unknown:/)
    await expect(db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2031-01-04', 41.5, 'seed')`).resolves.toBeDefined()
  })
})

// ══ SEC-018 ═══════════════════════════════════════════════════════════════════════════════
// THE query — `internalAlerts` from lib/queries/desk/ops.ts, through the app's own `asDesk`
// (withStaff) — against this file's clone, not a copy of its text (the tests/db/desk.test.ts
// Wave 0 T1 door: DATABASE_URL points at the clone before the module is first imported).
describe('SEC-018 · the desk alert board, as shipped, against real rows', () => {
  let opened = false
  afterAll(async () => {
    if (opened) await (await import('@/lib/db/client')).closeDb()
  })

  it('shows the desk\'s own pages and intake returns; hides every other index page', async () => {
    const refs = ['tenant-ingest', null, 'index_quarterly_review:contributor:c1:2026Q3', 'index_recompute:p1', 'index_series:s1:suspended', 'index_audit:t1', 'indexXintake:x', 'index_intake:slice-1']
    for (const ref of refs) await db.migrator`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (2, 'probe', 'probe', ${ref})`

    const u = new URL(process.env.DATABASE_URL as string)
    u.pathname = `/${db.name}`
    process.env.DATABASE_URL = u.toString()
    const { internalAlerts } = await import('@/lib/queries/desk/ops')
    opened = true
    const userId = await makeUser(db)
    const seen = await internalAlerts({ userId, role: 'desk', orgType: 'te_staff', impersonatedBy: null } as never)
    const order = (x: string | null) => String(x)
    expect(seen.map((r) => r.subjectRef).sort((x, y) => order(x).localeCompare(order(y)))).toEqual(
      ['index_intake:slice-1', null, 'tenant-ingest'].sort((x, y) => order(x).localeCompare(order(y))),
    )
  })
})
