/* The identity vendor's verdict, on a clone of the migrated template (Round 4 · Part 3 · Stage A, lane L4; migrations
   0916 and 0115; lib/identity/{applicant,record,screen}.ts, lib/jobs/kyb-poll.ts, lib/webhooks/handlers/sumsub.ts;
   ADR-0017 §3 decision 6; CONNECT LIST rows 12–15). The vendor is the MOCK (adapters/mock/*, its hosted pages acted
   through adapters/mock/hosted.ts), except where a stand-in plays Sumsub.

     1  0916 · 0115 — the columns and their CHECKs; app_staff reads where the applicant stands (vendor_status,
        liveness_status) and not what the vendor answered; compliance.screen_request is staff-only (RLS forced, no
        tenant privilege); a screen row says which screen produced it.
     2  THE CASE — the check is the intent row; the vendor's case is opened for it (`vendor_ref = mock:<id>`,
        `vendor_status = init`); nothing is recorded until the person finishes the vendor's page; then the GREEN review
        clears a T1 check by the founder's F6 default (decided_by_policy, the tenant's tier, one staff-chain audit row),
        and a second run is a no-op.
     3  F6 SENDS EVERYTHING ELSE TO THE QUEUE — T2, RED, a hit on file, a screen still running, a PEP owner: the vendor's
        answer is recorded and the check stays pending.
     4  THE VIDEO CHECK — started, then "Checking…" once the person is back, then passed (video_liveness_at stamped).
     5  SCREENS THAT WAITED — a pending screen is a request naming the owner row; completing it writes the screen row,
        links the owner, and a reconciliation hit pages the analyst once.
     6  THE REGISTRY PATH (0115) — pending until the vendor answers both; then the stamps; identity without the video is
        not verified.
     7  kyb_poll — refreshes every open case; a case another vendor holds is never sent; a vendor that answers none of the
        open cases makes the run THROW.
     8  THE WEBHOOK — a Sumsub event re-fetches the applicant and records its verdict; the payload is nulled.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before they are imported. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeTenant, type TenantRow } from '../helpers/factories'

const db = testDatabase('kyb_vendor_verdict')

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

async function sqlstate(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

type Mods = {
  mockDb: typeof import('@/adapters/mock/db')
  hosted: typeof import('@/adapters/mock/hosted')
  kyb: typeof import('@/adapters/mock/kyb')
  identity: typeof import('@/adapters/mock/identity')
  sanctions: typeof import('@/adapters/mock/sanctions')
  applicant: typeof import('@/lib/identity/applicant')
  record: typeof import('@/lib/identity/record')
  screen: typeof import('@/lib/identity/screen')
  poll: typeof import('@/lib/jobs/kyb-poll')
  inbox: typeof import('@/lib/webhooks/inbox')
  sumsub: typeof import('@/lib/webhooks/handlers/sumsub')
  real: typeof import('@/adapters/real/identity/sumsub')
}
let m: Mods
type Identity = Parameters<Mods['record']['recordVendorVerdict']>[1]
let mock: NonNullable<Identity>
const MOCK_ENV = { APP_ENV: 'dev', ADAPTER_KYB: 'mock', ADAPTER_LIVENESS: 'mock', ADAPTER_SANCTIONS: 'mock' }
const NO_SESSION = {} as Parameters<Mods['applicant']['openApplicant']>[0]

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL)
  process.env.APP_ENV = 'dev'
  for (const k of ['ADAPTER_KYB', 'ADAPTER_LIVENESS', 'ADAPTER_SANCTIONS']) process.env[k] = 'mock'
  m = {
    mockDb: await import('@/adapters/mock/db'),
    hosted: await import('@/adapters/mock/hosted'),
    kyb: await import('@/adapters/mock/kyb'),
    identity: await import('@/adapters/mock/identity'),
    sanctions: await import('@/adapters/mock/sanctions'),
    applicant: await import('@/lib/identity/applicant'),
    record: await import('@/lib/identity/record'),
    screen: await import('@/lib/identity/screen'),
    poll: await import('@/lib/jobs/kyb-poll'),
    inbox: await import('@/lib/webhooks/inbox'),
    sumsub: await import('@/lib/webhooks/handlers/sumsub'),
    real: await import('@/adapters/real/identity/sumsub'),
  }
  m.mockDb.setMockSql(db.login as never)
  const bundle = { kyb: m.kyb.createMockKyb(), liveness: m.identity.createMockLiveness(), sanctions: m.sanctions.createMockSanctions() }
  mock = { adapters: async () => bundle as never, env: MOCK_ENV }
})

/** A pending check of a tenant, written as the submit writes it (the intent row). */
async function check(tenant: TenantRow, tier: 'T1' | 'T2' | 'T3' = 'T1'): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status) VALUES (${tenant.id}, ${tier}::core.kyb_tier, 'pending') RETURNING id::text AS id`
  return row!.id
}
const checkRow = async (id: string) =>
  (
    await db.migrator<
      { status: string; tier_granted: string | null; vendor_ref: string | null; vendor_status: string | null; vendor_answer: string | null; vendor_labels: string[]; decided_by_policy: string | null; identity_checked_at: Date | null; liveness_status: string | null; video_liveness_at: Date | null }[]
    >`SELECT status::text AS status, tier_granted::text AS tier_granted, vendor_ref, vendor_status, vendor_answer, vendor_labels, decided_by_policy,
             identity_checked_at, liveness_status, video_liveness_at
        FROM compliance.kyb_check WHERE id = ${id}`
  )[0]!

/** Open the vendor's case and finish the mock's hosted page, as the person would. */
async function opened(tenant: TenantRow, id: string, finish = true): Promise<string> {
  const o = await m.applicant.openApplicant(NO_SESSION, tenant.id, id, mock)
  if (!('caseId' in o)) throw new Error(`no case: ${JSON.stringify(o)}`)
  if (finish) await m.hosted.completeHosted('verify', o.caseId, { outcome: 'complete' })
  return o.caseId
}

describe('1 · 0916 and 0115', () => {
  it('the CHECKs hold', async () => {
    const t = await makeTenant(db)
    const id = await check(t)
    expect(await sqlstate(db.migrator`UPDATE compliance.kyb_check SET vendor_status = 'approved' WHERE id = ${id}`)).toBe('23514')
    expect(await sqlstate(db.migrator`UPDATE compliance.kyb_check SET vendor_answer = 'green' WHERE id = ${id}`)).toBe('23514')
    expect(await sqlstate(db.migrator`UPDATE compliance.kyb_check SET liveness_status = 'maybe' WHERE id = ${id}`)).toBe('23514')
    expect(await sqlstate(db.migrator`UPDATE compliance.kyb_check SET decided_by_policy = 'f6_t1_green' WHERE id = ${id}`)).toBe('23514')
    expect(await sqlstate(db.migrator`INSERT INTO core.waitlist_entry (email, representative_review_state) VALUES (${`chk-${t.slug}@example.com`}, 'later')`)).toBe('23514')
    const [screen] = await db.migrator<{ source: string }[]>`
      INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
      VALUES (${t.id}, 'org', ${t.id}, ARRAY['OFAC']::compliance.sanctions_list[], 'clear') RETURNING source`
    expect(screen!.source).toBe('legacy')
  })

  it('app_staff reads where the applicant stands, never what the vendor answered', async () => {
    const t = await makeTenant(db)
    const id = await check(t)
    const ok = await db.as('app_staff', { roleSlug: null }, (tx) => tx`SELECT vendor_status, liveness_status FROM compliance.kyb_check WHERE id = ${id}`)
    expect(ok).toHaveLength(1)
    for (const col of ['vendor_answer', 'vendor_labels', 'vendor_reject_type', 'vendor_reviewed_at', 'decided_by_policy', 'liveness_checked_at']) {
      expect(await sqlstate(db.as('app_staff', { roleSlug: null }, (tx) => tx.unsafe(`SELECT ${col} FROM compliance.kyb_check LIMIT 1`))), col).toBe('42501')
      expect(await sqlstate(db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx.unsafe(`SELECT ${col} FROM compliance.kyb_check LIMIT 1`))), col).toBeNull()
    }
  })

  it('compliance.screen_request: RLS forced, staff reads and writes, the regulator reads, no tenant privilege', async () => {
    const [t] = await db.admin<{ rls: boolean; forced: boolean; policies: string[]; tenant: boolean; staff: boolean; reg: boolean; regw: boolean }[]>`
      SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
             (SELECT array_agg(p.polname::text ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid = c.oid) AS policies,
             has_table_privilege('app_tenant', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS tenant,
             has_table_privilege('app_staff', c.oid, 'INSERT') AND has_table_privilege('app_staff', c.oid, 'UPDATE') AS staff,
             has_table_privilege('app_regulator', c.oid, 'SELECT') AS reg,
             has_table_privilege('app_regulator', c.oid, 'INSERT, UPDATE, DELETE') AS regw
        FROM pg_class c WHERE c.oid = 'compliance.screen_request'::regclass`
    expect(t).toEqual({ rls: true, forced: true, policies: ['migrator_all', 'reg_r', 'staff_i', 'staff_r', 'staff_u', 'tenant_rw'], tenant: false, staff: true, reg: true, regw: false })
    const tenant = await makeTenant(db)
    expect(await sqlstate(db.as('app_tenant', { tenantId: tenant.id, roleSlug: 'owner' }, (tx) => tx`SELECT * FROM compliance.screen_request`))).toBe('42501')
  })
})

describe('2 · the case: opened for the check, recorded when the vendor answers, and F6 clears a clean T1', () => {
  it('end to end', async () => {
    const t = await makeTenant(db)
    const id = await check(t)
    const caseId = await opened(t, id, false)
    expect(await checkRow(id)).toMatchObject({ vendor_ref: `mock:${caseId}`, vendor_status: 'init', status: 'pending' })

    // Before the person finishes the vendor's page: nothing to record.
    const before = await m.record.recordVendorVerdict(id, mock)
    expect(before).toMatchObject({ outcome: 'recorded', changed: false, autoCleared: false })
    expect((await checkRow(id)).vendor_status).toBe('init')

    await m.hosted.completeHosted('verify', caseId, { outcome: 'complete' })
    const after = await m.record.recordVendorVerdict(id, mock)
    expect(after).toMatchObject({ outcome: 'recorded', changed: true, autoCleared: true, decision: { clear: true } })
    const row = await checkRow(id)
    expect(row).toMatchObject({ status: 'cleared', tier_granted: 'T1', vendor_status: 'completed', vendor_answer: 'green', decided_by_policy: 'f6_t1_green' })
    expect(row.identity_checked_at).not.toBeNull()
    const [tenant] = await db.migrator<{ kyb_tier: string }[]>`SELECT kyb_tier::text FROM core.tenant WHERE id = ${t.id}`
    expect(tenant!.kyb_tier).toBe('T1')

    const audits = await db.migrator<{ tenant_id: string | null; detail: Record<string, unknown> }[]>`
      SELECT tenant_id::text, detail FROM ops.audit_event WHERE action = 'compliance.kyb.vendor_verdict' AND resource_type = 'kyb_check' AND resource_id = ${id}`
    expect(audits).toHaveLength(1)
    expect(audits[0]!.tenant_id).toBeNull()
    expect(audits[0]!.detail).toMatchObject({ tenantId: t.id, kind: 'case', answer: 'green', autoCleared: true, policy: 'f6_t1_green' })

    // Idempotent: a decided check is not touched again.
    expect(await m.record.recordVendorVerdict(id, mock)).toEqual({ outcome: 'decided' })
    // Opening again answers nothing new (the case is decided).
    expect(await m.applicant.openApplicant(NO_SESSION, t.id, id, mock)).toEqual({ refused: 'decided' })
  })

  it('an applicant is opened once: a second open reads the stamped reference', async () => {
    const t = await makeTenant(db)
    const id = await check(t)
    const a = await m.applicant.openApplicant(NO_SESSION, t.id, id, mock)
    const b = await m.applicant.openApplicant(NO_SESSION, t.id, id, mock)
    expect(b).toEqual(a)
    expect(await m.applicant.openApplicant(NO_SESSION, (await makeTenant(db)).id, id, mock)).toEqual({ refused: 'not_found' })
  })
})

describe('3 · F6 sends everything else to the compliance queue', () => {
  const queued = async (id: string, why: string) => {
    const r = await m.record.recordVendorVerdict(id, mock)
    expect(r).toMatchObject({ outcome: 'recorded', autoCleared: false, decision: { clear: false, why } })
    const row = await checkRow(id)
    expect(row.status).toBe('pending')
    expect(row.vendor_status).toBe('completed')
    expect(row.decided_by_policy).toBeNull()
    return row
  }

  it('T2 on GREEN', async () => {
    const t = await makeTenant(db)
    const id = await check(t, 'T2')
    await opened(t, id)
    expect((await queued(id, 'not_t1')).vendor_answer).toBe('green')
  })

  it('RED: the answer and the labels are recorded for the analyst', async () => {
    const t = await makeTenant(db, { name: `FAIL-KYB ${Math.random().toString(36).slice(2)}` })
    const id = await check(t)
    await opened(t, id)
    const row = await queued(id, 'red')
    expect(row.vendor_answer).toBe('red')
    expect(row.vendor_labels.length).toBeGreaterThan(0)
  })

  it('a hit on file, a screen still running, a PEP owner', async () => {
    const hit = await makeTenant(db)
    const a = await check(hit)
    await db.migrator`INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result) VALUES (${hit.id}, 'org', ${hit.id}, ARRAY['OFAC']::compliance.sanctions_list[], 'hit')`
    await opened(hit, a)
    await queued(a, 'screen_finding')

    const waiting = await makeTenant(db)
    const b = await check(waiting)
    await db.migrator`INSERT INTO compliance.screen_request (tenant_id, subject_type, subject_ref, source, vendor_ref, reason) VALUES (${waiting.id}, 'org', ${waiting.id}, 'mock', 'scr_waiting', 'onboarding')`
    await opened(waiting, b)
    await queued(b, 'screen_pending')

    const pep = await makeTenant(db)
    const c = await check(pep)
    await db.migrator`INSERT INTO compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct, pep) VALUES (${pep.id}, ${c}, ${'p'.repeat(64)}, 30, true)`
    await opened(pep, c)
    await queued(c, 'pep')
  })
})

describe('4 · the video check', () => {
  it('started, then "Checking…" once the person is back, then passed', async () => {
    const t = await makeTenant(db)
    const id = await check(t, 'T2')
    const { sessionId } = await m.identity.createMockLiveness().start({ userId: 'u1', name: 'Dana Whitfield', referenceCaseId: id }, { hosted: true, locale: 'en' })
    await db.migrator`UPDATE compliance.kyb_check SET liveness_status = 'started', video_liveness_ref = ${`mock:${sessionId}`} WHERE id = ${id}`

    expect(await m.record.recordLivenessVerdict(id, mock)).toMatchObject({ outcome: 'recorded', status: 'pending', changed: false })
    expect(await m.record.recordLivenessVerdict(id, { ...mock, finished: true })).toMatchObject({ status: 'pending', changed: true })
    expect((await checkRow(id)).liveness_status).toBe('pending')

    await m.hosted.completeHosted('liveness', sessionId, { outcome: 'complete' })
    expect(await m.record.recordLivenessVerdict(id, mock)).toMatchObject({ status: 'passed', changed: true })
    const row = await checkRow(id)
    expect(row.liveness_status).toBe('passed')
    expect(row.video_liveness_at).not.toBeNull()
    expect(await m.record.recordLivenessVerdict(id, mock)).toEqual({ outcome: 'nothing_open' })
  })
})

describe('5 · screens that waited', () => {
  it('a pending owner screen is a request naming the owner; completing it writes the screen and links the owner', async () => {
    const t = await makeTenant(db)
    const id = await check(t, 'T2')
    const outcome = await m.sanctions.createMockSanctions().screen([{ name: 'Ada SCREEN-PENDING Lovelace', country: 'GB' }])
    expect(outcome.status).toBe('pending')
    const hash = 'h'.repeat(64)
    const [ubo] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct, pep) VALUES (${t.id}, ${id}, ${hash}, 30, false) RETURNING id::text AS id`
    // As the onboarding action does (app_staff, one transaction).
    await db.as('app_staff', { roleSlug: null }, async (tx) => {
      await tx`INSERT INTO compliance.screen_request (tenant_id, subject_type, subject_ref, kyb_check_id, kyb_ubo_id, source, vendor_ref, reason)
               VALUES (${t.id}, 'ubo', ${hash}, ${id}, ${ubo!.id}, 'mock', ${(outcome as { caseRef: string }).caseRef}, 'onboarding')`
    })
    const done = await m.record.completeScreenRequests({ vendorRef: (outcome as { caseRef: string }).caseRef }, mock)
    expect(done).toMatchObject({ examined: 1, completed: 1, stillPending: 0 })
    const [linked] = await db.migrator<{ result: string; source: string }[]>`
      SELECT s.result::text AS result, s.source FROM compliance.kyb_ubo u JOIN compliance.sanctions_screen s ON s.id = u.sanctions_screen_id WHERE u.id = ${ubo!.id}`
    expect(linked).toEqual({ result: 'clear', source: 'mock' })
    const [req] = await db.migrator<{ open: boolean }[]>`SELECT completed_at IS NULL AS open FROM compliance.screen_request WHERE kyb_ubo_id = ${ubo!.id}`
    expect(req!.open).toBe(false)
  })

  it('a reconciliation hit pages the analyst once, naming no organisation', async () => {
    const t = await makeTenant(db, { name: `SANCTIONED SCREEN-PENDING ${Math.random().toString(36).slice(2)}` })
    const outcome = await m.sanctions.createMockSanctions().screen([{ name: 'SANCTIONED SCREEN-PENDING HOLDINGS LLC', country: 'RU' }])
    const caseRef = (outcome as { caseRef: string }).caseRef
    await db.migrator`INSERT INTO compliance.screen_request (tenant_id, subject_type, subject_ref, source, vendor_ref, reason) VALUES (${t.id}, 'org', ${t.id}, 'mock', ${caseRef}, 'delta')`
    const done = await m.record.completeScreenRequests({ vendorRef: caseRef }, mock)
    expect(done.hits).toBeGreaterThanOrEqual(1)
    const alerts = await db.migrator<{ body: string }[]>`
      SELECT a.body FROM ops.internal_alert a JOIN compliance.sanctions_screen s ON a.subject_ref = 'sanctions_screen:' || s.id::text
       WHERE s.tenant_id = ${t.id} AND a.title = 'sanctions_hit'`
    expect(alerts).toHaveLength(1)
    expect(alerts[0]!.body).not.toContain('SANCTIONED')
  })
})

describe('6 · the registry path (0115)', () => {
  async function entry(person: string): Promise<string> {
    const company = { legalName: `Demir ${Math.random().toString(36).slice(2)}`, registrationNumber: `R-${Math.random().toString(36).slice(2)}`, jurisdiction: 'TR', registeredAddress: {}, officers: [] }
    const k = m.kyb.createMockKyb()
    const { caseId } = await k.representative({ company, person: { name: person, dateOfBirth: '1980-05-17', idDocument: { kind: 'national_id', country: 'TR' } } })
    const { sessionId } = await m.identity.createMockLiveness().start({ userId: 'u1', name: person, referenceCaseId: caseId })
    const [e] = await db.migrator<{ id: string }[]>`
      INSERT INTO core.waitlist_entry (email, company, jurisdiction, account_kind, admission_basis, registration_number,
                                       representative_case_ref, representative_liveness_ref, representative_review_state)
      VALUES (${`rep-${Math.random().toString(36).slice(2)}@example.com`}, ${company.legalName}, 'TR', 'company', 'representative_check', ${company.registrationNumber},
              ${`mock:${caseId}`}, ${`mock:${sessionId}`}, 'pending')
      RETURNING id::text AS id`
    return e!.id
  }
  const stamps = async (id: string) =>
    (await db.migrator<{ state: string; verified: boolean; matched: boolean; registry: string | null }[]>`
      SELECT representative_review_state AS state, representative_verified_at IS NOT NULL AS verified,
             representative_identity_matched_at IS NOT NULL AS matched, registry_legal_name AS registry
        FROM core.waitlist_entry WHERE id = ${id}`)[0]!

  it('the vendor answered both: completed, verified, the registry\'s name kept', async () => {
    const id = await entry('Ayşe Demir')
    expect(await m.record.settleRepresentative(id, mock)).toEqual({ outcome: 'recorded', completed: true, verified: true })
    expect(await stamps(id)).toMatchObject({ state: 'completed', verified: true, matched: true })
    expect((await stamps(id)).registry).not.toBeNull()
    expect(await m.record.settleRepresentative(id, mock)).toEqual({ outcome: 'nothing_open' })
  })

  it('the identity matched but the video failed: the identity stamp only', async () => {
    const id = await entry('Ayşe FAIL-LIVENESS Demir')
    expect(await m.record.settleRepresentative(id, mock)).toEqual({ outcome: 'recorded', completed: true, verified: false })
    expect(await stamps(id)).toMatchObject({ state: 'completed', verified: false, matched: true })
  })
})

describe('7 · kyb_poll', () => {
  it('records the open cases, and never sends a case another vendor holds', async () => {
    const t = await makeTenant(db)
    const id = await check(t)
    await opened(t, id)
    const s = await m.poll.kybPoll(mock)
    expect(s.kind).toBe('kyb_poll')
    expect(Number(s.detail.autoCleared)).toBeGreaterThanOrEqual(1)
    expect((await checkRow(id)).status).toBe('cleared')

    // Sumsub chosen: a mock reference is not sent to Sumsub.
    const t2 = await makeTenant(db)
    const id2 = await check(t2)
    await opened(t2, id2, false)
    const sumsubEnv = { ...MOCK_ENV, ADAPTER_KYB: 'real', ADAPTER_LIVENESS: 'real', ADAPTER_SANCTIONS: 'real' }
    let asked = 0
    const counting = { adapters: async () => ({ kyb: { poll: async () => (asked++, ({}) as never) } }) as never, env: sumsubEnv }
    const s2 = await m.poll.kybPoll(counting)
    expect(asked).toBe(0)
    expect(Number(s2.detail.otherVendor)).toBeGreaterThanOrEqual(1)
  })

  it('a vendor that answers none of the open cases makes the run throw (stage A: AdapterNotBuiltError)', async () => {
    const t = await makeTenant(db)
    const id = await check(t)
    await db.migrator`UPDATE compliance.kyb_check SET vendor_ref = 'sumsub:64deadbeef', vendor_status = 'init' WHERE id = ${id}`
    // Every other open case on the clone is a mock one, so under Sumsub this is the only case it tries.
    await db.migrator`UPDATE compliance.kyb_check SET vendor_status = 'completed' WHERE vendor_ref LIKE 'mock:%' AND status = 'pending'`
    await db.migrator`UPDATE compliance.kyb_check SET liveness_status = NULL WHERE liveness_status IN ('started', 'pending')`
    await db.migrator`UPDATE core.waitlist_entry SET representative_review_state = 'completed' WHERE representative_review_state = 'pending'`
    await db.migrator`UPDATE compliance.screen_request SET completed_at = ops.now(), sanctions_screen_id = (SELECT id FROM compliance.sanctions_screen LIMIT 1) WHERE completed_at IS NULL`
    const env = { ...MOCK_ENV, ADAPTER_KYB: 'real', ADAPTER_LIVENESS: 'real', ADAPTER_SANCTIONS: 'real' }
    const real = { adapters: async () => ({ kyb: m.real.createSumsubKyb({ env }), liveness: m.real.createSumsubLiveness({ env }), sanctions: m.real.createSumsubSanctions({ env }) }) as never, env }
    await expect(m.poll.kybPoll(real)).rejects.toMatchObject({ code: 'adapter_not_built' })
  })
})

describe('8 · the Sumsub webhook', () => {
  it('re-fetches the applicant, records the verdict, and the payload is nulled', async () => {
    const t = await makeTenant(db)
    const id = await check(t)
    await db.migrator`UPDATE compliance.kyb_check SET vendor_ref = 'sumsub:64feed', vendor_status = 'pending' WHERE id = ${id}`
    const env = { ...MOCK_ENV, ADAPTER_KYB: 'real' }
    const asked: string[] = []
    const vendor = {
      env,
      adapters: async () =>
        ({
          kyb: {
            poll: async (caseId: string) => {
              asked.push(caseId)
              return { status: 'cleared', ubos: [], bankAccountInOwnName: true, incorporatedOn: null, findings: [], review: { state: 'completed', answer: 'green', labels: [] } }
            },
          },
        }) as never,
    }
    const payload = { type: 'applicantReviewed', applicantId: '64feed', externalUserId: id, createdAtMs: '1760000000000', reviewResult: { reviewAnswer: 'GREEN' } }
    const stored = await m.inbox.storeWebhookEvent('sumsub', { ok: true, eventId: 'applicantReviewed:64feed:1760000000000', eventType: 'applicantReviewed', scope: null, payload }, 'a'.repeat(64))
    await m.inbox.processWebhookEvents({ ids: [stored.id] }, { handlers: [m.sumsub.sumsubApplicantHandler(vendor)] })
    expect(asked).toEqual(['64feed'])
    expect(await checkRow(id)).toMatchObject({ status: 'cleared', vendor_answer: 'green', decided_by_policy: 'f6_t1_green' })
    const [ev] = await db.migrator<{ outcome: string | null; payload: unknown }[]>`SELECT outcome, payload FROM ops.webhook_event WHERE id = ${stored.id}`
    expect(ev!.payload).toBeNull()
    expect(ev!.outcome).not.toBe('ignored')
  })
})
