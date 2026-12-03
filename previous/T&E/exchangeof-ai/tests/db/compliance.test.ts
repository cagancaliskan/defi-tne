/* What `db/migrations/0900_compliance_appeals.sql` and `0901_compliance_appeal_grants.sql`
   added (P5-H, wave-3 followup) — behavioural, not just the by-name introspection
   `tests/db/invariants.test.ts` already does for the constraints it lists:

     0900  `compliance.appeal` (08 §3.5) and the provenance-declaration decision columns
           0009 left out (08 §2.3); five `ops.job_kind` values this package's jobs need.
     0901  the grant/RLS loop 0012/0013 had already run before `compliance.appeal` existed
           — caught live as `permission denied for table appeal` under app_staff — plus the
           end-to-end proof behind P5-H#1/P5-H-DE1: overturning an appeal lifts the sanction
           ONLY through an approved, distinct, non-revenue-owning `ops.four_eyes_action`
           that sets `lift_four_eyes_id` (0009's `sanction_lift_needs_four_eyes`), never as
           a bare side effect of the decision. */
import { describe, expect, it } from 'vitest'
import { clock } from '@/lib/clock'
import { display } from '@/lib/fmt/fmt-v0'
import { waitlistSlaFigure } from '@/lib/queries/compliance/waitlist'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('compliance')

async function makeSanctionEvent(tenantId: string, authorityUserId: string | null = null, over: { step?: string } = {}) {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.sanction_event (tenant_id, step, trigger, authority_user_id)
    VALUES (${tenantId}, ${over.step ?? 'warning'}::compliance.sanction_step, 'exhibit', ${authorityUserId})
    RETURNING id
  `
  return row.id
}

async function makeAppeal(tenantId: string, sanctionEventId: string, filedBy: string | null = null) {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.appeal (tenant_id, sanction_event_id, filed_by)
    VALUES (${tenantId}, ${sanctionEventId}, ${filedBy})
    RETURNING id
  `
  return row.id
}

async function makeFourEyesAction(kind: string, subjectRef: string, requestedBy: string, approvedBy: string | null = null) {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_by, approved_at)
    VALUES (${kind}::ops.four_eyes_kind, ${subjectRef}, ${requestedBy}, ${approvedBy}, ${approvedBy ? new Date().toISOString() : null})
    RETURNING id
  `
  return row.id
}

async function makeHalt(scope: string, haltedBy: string, over: { scopeRef?: string | null } = {}) {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger)
    VALUES (${scope}::ops.halt_scope, ${over.scopeRef ?? null}, ${haltedBy}, 'exhibit')
    RETURNING id
  `
  return row.id
}

/** The exact read `lib/queries/compliance/halts.ts#halts()` runs for one halt's restore
 *  state — a lateral join to the OUTSTANDING `halt_restore` four-eyes action keyed by
 *  `subject_ref = 'halt:<id>'`, not via `ops.halt.restore_four_eyes_id` (see below). */
async function readHaltRestoreState(haltId: string) {
  const [row] = await db.as('app_staff', {}, (tx) =>
    tx<{ restore_four_eyes_action_id: string | null; requested_by: string | null; approved_by: string | null; restored_at: string | null }[]>`
      SELECT h.restored_at, f.id AS restore_four_eyes_action_id, f.requested_by, f.approved_by
        FROM ops.halt h
        LEFT JOIN LATERAL (
          SELECT id, requested_by, approved_by FROM ops.four_eyes_action
           WHERE kind = 'halt_restore'::ops.four_eyes_kind AND subject_ref = 'halt:' || h.id::text AND executed_at IS NULL
           ORDER BY requested_at DESC LIMIT 1
        ) f ON true
       WHERE h.id = ${haltId}
    `,
  )
  return row
}

/** What the query looked like before the WAVE4 E9 fix — joining on
 *  `ops.halt.restore_four_eyes_id` directly, which the restore only ever sets at APPLY time
 *  (four-eyes.ts `applyHaltRestore`, behind `approveAndApplyHaltRestoreAction`). Kept here so the regression this test
 *  guards against stays visible even after the fix, rather than only living in a diff. */
async function readHaltRestoreStateViaOldBrokenJoin(haltId: string) {
  const [row] = await db.as('app_staff', {}, (tx) =>
    tx<{ restore_four_eyes_action_id: string | null }[]>`
      SELECT f.id AS restore_four_eyes_action_id
        FROM ops.halt h
        LEFT JOIN ops.four_eyes_action f ON f.id = h.restore_four_eyes_id
       WHERE h.id = ${haltId}
    `,
  )
  return row
}

// ── 0900: five ops.job_kind values ──────────────────────────────────────────────────────

describe('ops.job_kind widened for lib/jobs/compliance.ts (0900)', () => {
  it.each(['monthly_full_screen', 'tm_rules', 'concentration', 'halt_notices', 'screen_review_sla'])('accepts %s as a job kind', async (kind) => {
    const rows = await db.migrator<{ v: string }[]>`SELECT ${kind}::ops.job_kind AS v`
    expect(rows[0].v).toBe(kind)
  })

  it('rejects a value that is not one of the closed set', async () => {
    await expect(db.migrator`SELECT 'not_a_job_kind'::ops.job_kind`).rejects.toThrow(/invalid input value for enum/)
  })
})

// ── 0900: compliance.appeal CHECKs ──────────────────────────────────────────────────────

describe('compliance.appeal CHECKs (0900, 08 §3.5)', () => {
  it('accepts an undecided appeal (decision and decided_at both null)', async () => {
    const t = await makeTenant(db)
    const se = await makeSanctionEvent(t.id)
    await expect(makeAppeal(t.id, se)).resolves.toBeDefined()
  })

  it('appeal_decision_pairs: refuses a decision without decided_at', async () => {
    const t = await makeTenant(db)
    const se = await makeSanctionEvent(t.id)
    await expect(
      db.migrator`
        INSERT INTO compliance.appeal (tenant_id, sanction_event_id, decision)
        VALUES (${t.id}, ${se}, 'upheld')
      `,
    ).rejects.toMatchObject({ constraint_name: 'appeal_decision_pairs' })
  })

  it('appeal_decision_pairs: refuses decided_at without a decision', async () => {
    const t = await makeTenant(db)
    const se = await makeSanctionEvent(t.id)
    await expect(
      db.migrator`
        INSERT INTO compliance.appeal (tenant_id, sanction_event_id, decided_at)
        VALUES (${t.id}, ${se}, ops.now())
      `,
    ).rejects.toMatchObject({ constraint_name: 'appeal_decision_pairs' })
  })

  it('accepts upheld with decided_at and no restoration', async () => {
    const t = await makeTenant(db)
    const se = await makeSanctionEvent(t.id)
    await expect(
      db.migrator`
        INSERT INTO compliance.appeal (tenant_id, sanction_event_id, decision, decided_at)
        VALUES (${t.id}, ${se}, 'upheld', ops.now())
      `,
    ).resolves.toBeDefined()
  })

  it('appeal_overturn_restoration: refuses overturned without restored_at', async () => {
    const t = await makeTenant(db)
    const se = await makeSanctionEvent(t.id)
    await expect(
      db.migrator`
        INSERT INTO compliance.appeal (tenant_id, sanction_event_id, decision, decided_at)
        VALUES (${t.id}, ${se}, 'overturned', ops.now())
      `,
    ).rejects.toMatchObject({ constraint_name: 'appeal_overturn_restoration' })
  })

  it('accepts overturned with restored_at and a fee credit', async () => {
    const t = await makeTenant(db)
    const se = await makeSanctionEvent(t.id)
    await expect(
      db.migrator`
        INSERT INTO compliance.appeal (tenant_id, sanction_event_id, decision, decided_at, restored_at, fee_credit_amount, fee_credit_currency)
        VALUES (${t.id}, ${se}, 'overturned', ops.now(), ops.now(), '250.000000', 'USD')
      `,
    ).resolves.toBeDefined()
  })
})

// ── 0900: compliance.provenance_declaration decision columns (08 §2.3) ─────────────────

describe('compliance.provenance_declaration decision CHECKs (0900)', () => {
  async function declaration(over: { decision?: string | null; reviewedAt?: string | null } = {}) {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const signedBy = await makeUser(db)
    const commitmentId = await makeCommitment(db, t.id)
    const ruleId = await makeInstrumentRule(db)
    const listingId = await makeListing(db, t.id, commitmentId, ruleId)
    return db.migrator`
      INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, decision, reviewed_at, retain_until)
      VALUES (${t.id}, ${listingId}, ${signedBy}, ${over.decision ?? null}, ${over.reviewedAt ?? null}, CURRENT_DATE + interval '8 years')
    `
  }

  it('accepts no decision yet', async () => {
    await expect(declaration()).resolves.toBeDefined()
  })

  it('provenance_declaration_decision_check: refuses a decision outside cleared/rejected', async () => {
    await expect(declaration({ decision: 'maybe', reviewedAt: new Date().toISOString() })).rejects.toMatchObject({
      constraint_name: 'provenance_declaration_decision_check',
    })
  })

  it('provenance_declaration_decision_pairs: refuses a decision without reviewed_at', async () => {
    await expect(declaration({ decision: 'cleared' })).rejects.toMatchObject({ constraint_name: 'provenance_declaration_decision_pairs' })
  })

  it('accepts a cleared decision with reviewed_at', async () => {
    await expect(declaration({ decision: 'cleared', reviewedAt: new Date().toISOString() })).resolves.toBeDefined()
  })
})

// ── 0901: grants + RLS on compliance.appeal ─────────────────────────────────────────────

describe('compliance.appeal grants (0901, narrowed by 0023)', () => {
  // 0901 itself grants app_tenant full read/write (the same shape 0012/0013 gave every
  // other tenant_id compliance table). But 0023_tenant_write_perimeter.sql (P1, wave-4)
  // classifies `compliance.appeal` class 'S' — staff-only, tenant write revoked — because
  // no application path writes it as the tenant: `compliance/appeals.ts` decides appeals
  // `asCompliance` (08 §3.5), and 0023's own classification table names
  // `compliance.appeal` explicitly. `ops.apply_tenant_write_perimeter()` re-runs via the
  // `tenant_write_perimeter` trigger on `ops.schema_migration` after 0900/0901 apply (and
  // after every later migration), so on a fresh database app_tenant ends with SELECT only
  // on this table — the FOR ALL `tenant_rw` policy 0901 creates is itself rewritten to
  // FOR SELECT by 0023's step 1. This asserts the design the system actually runs, not
  // 0901's grant in isolation.
  // LP-6 (0907): the appeal is a compliance case — app_compliance files, reads and decides it;
  // app_staff (the desk, officers, ops) holds nothing on it.
  it('grants app_compliance read, file and decide; app_staff nothing; app_tenant is read-only (0023 revokes tenant write); app_regulator read-only', async () => {
    const rows = await db.admin<{ grantee: string; priv: string }[]>`
      SELECT grantee, privilege_type AS priv FROM information_schema.role_table_grants
       WHERE table_schema = 'compliance' AND table_name = 'appeal'
         AND grantee IN ('app_tenant', 'app_staff', 'app_compliance', 'app_regulator')
    `
    const by = (role: string) => rows.filter((r) => r.grantee === role).map((r) => r.priv).sort()
    expect(by('app_tenant')).toEqual(['SELECT'])
    expect(by('app_staff')).toEqual([])
    expect(by('app_compliance')).toEqual(['INSERT', 'SELECT', 'UPDATE'])
    expect(by('app_regulator')).toEqual(['SELECT'])
  })

  it('enables and forces row-level security', async () => {
    const [row] = await db.migrator<{ enabled: boolean; forced: boolean }[]>`
      SELECT relrowsecurity AS enabled, relforcerowsecurity AS forced
        FROM pg_class WHERE oid = 'compliance.appeal'::regclass
    `
    expect(row).toEqual({ enabled: true, forced: true })
  })

  it('a tenant session sees only its own appeals', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    const seA = await makeSanctionEvent(a.id)
    const seB = await makeSanctionEvent(b.id)
    const seB2 = await makeSanctionEvent(b.id) // 0906 (SEC-053): one appeal per sanction event
    await makeAppeal(a.id, seA)
    await makeAppeal(b.id, seB)
    await makeAppeal(b.id, seB2)

    const seen = await db.as('app_tenant', { tenantId: a.id }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.appeal`)
    expect(seen[0].n).toBe(1)
  })

  it('compliance sees every tenant\'s appeals; the rest of staff sees none (LP-6)', async () => {
    const a = await makeTenant(db)
    const se = await makeSanctionEvent(a.id)
    await makeAppeal(a.id, se)
    const seen = await db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.appeal WHERE tenant_id = ${a.id}`)
    expect(seen[0].n).toBeGreaterThanOrEqual(1)
    await expect(db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx`SELECT count(*) FROM compliance.appeal`)).rejects.toMatchObject({ code: '42501' })
  })

  it('the regulator reads but cannot decide an appeal', async () => {
    const a = await makeTenant(db)
    const se = await makeSanctionEvent(a.id)
    const appealId = await makeAppeal(a.id, se)
    await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.appeal WHERE id = ${appealId}`)
    await expect(
      db.as('app_regulator', {}, (tx) => tx`UPDATE compliance.appeal SET decision = 'upheld', decided_at = ops.now() WHERE id = ${appealId}`),
    ).rejects.toMatchObject({ code: '42501' })
  })
})

// ── P5-H#1 / P5-H-DE1: overturning an appeal lifts the sanction only through an approved,
//    distinct, non-revenue-owning four-eyes action — the exact end-to-end sequence
//    `decideAppealAction` (lib/actions/compliance/appeals.ts) now runs. ─────────────────

describe('overturning an appeal lifts the sanction only through a real four-eyes action (P5-H#1, 08 §3.5/§6)', () => {
  it('reproduces the original defect: lifting `lifted_at` directly, with no lift_four_eyes_id, is refused', async () => {
    const t = await makeTenant(db)
    const se = await makeSanctionEvent(t.id)
    await makeAppeal(t.id, se)
    await expect(
      db.migrator`UPDATE compliance.sanction_event SET lifted_at = ops.now() WHERE id = ${se}`,
    ).rejects.toMatchObject({ constraint_name: 'sanction_lift_needs_four_eyes' })
  })

  it('the seeded open appeal can be overturned end to end: request → a distinct, non-revenue-owning approver → decide overturned', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const requester = await makeUser(db, { email: `requester-${Date.now()}@te.example` })
    const approver = await makeUser(db, { email: `approver-${Date.now()}@te.example` })
    // The approver must NOT carry the revenue-owner tag for the line this kind touches
    // (lib/auth/access.ts#revenueLineOf: 'lift_suspension' → 'desk'). Confirmed absent by
    // simply never inserting it — the same seed shape as db/seed/auth.ts's staff-compliance
    // / staff-head-compliance pair, neither of which carries `revenue_owner:desk`.

    const member = await makeTenant(db, { orgType: 'customer' })
    const sanctionEventId = await makeSanctionEvent(member.id, requester, { step: 'warning' })
    const appealId = await makeAppeal(member.id, sanctionEventId, requester)
    const subjectRef = `sanction_event:${sanctionEventId}`

    // 1. REQUEST — opened by one compliance officer.
    const fourEyesId = await makeFourEyesAction('lift_suspension', subjectRef, requester)

    // A same-person approval is refused at the database, before the application ever asks —
    // `four_eyes_two_people` (0011), the CHECK `requireFourEyes`'s TS-level `same_person`
    // branch exists precisely because the DB-level guarantee is unconditional.
    await expect(
      db.migrator`UPDATE ops.four_eyes_action SET approved_by = ${requester}, approved_at = ops.now() WHERE id = ${fourEyesId}`,
    ).rejects.toMatchObject({ constraint_name: 'four_eyes_two_people' })

    // 2. APPROVE — a DIFFERENT officer, staff role, staff schema.
    await db.as('app_staff', { userId: approver }, (tx) =>
      tx`UPDATE ops.four_eyes_action SET approved_by = ${approver}, approved_at = ops.now() WHERE id = ${fourEyesId} AND approved_at IS NULL`,
    )
    const [approved] = await db.migrator<{ requested_by: string; approved_by: string; approved_at: string | null }[]>`
      SELECT requested_by, approved_by, approved_at FROM ops.four_eyes_action WHERE id = ${fourEyesId}
    `
    expect(approved.approved_by).toBe(approver)
    expect(approved.approved_by).not.toBe(approved.requested_by)
    expect(approved.approved_at).not.toBeNull()

    // No `revenue_owner:desk` tag on the approver (lib/auth/access.ts's non-DB half of the
    // verdict) — asserted directly against core.staff_tag rather than through the TS
    // function, which this file cannot import (it opens a real pool at module load).
    const tags = await db.migrator<{ tag: string }[]>`SELECT tag FROM core.staff_tag WHERE user_id = ${approver}`
    expect(tags.some((r) => r.tag === `revenue_owner:desk`)).toBe(false)
    void staff // the singleton tenant exists; no row is written against it in this test

    // 3. DECIDE OVERTURNED — the appeal publishes its restoration and, in the SAME
    //    transaction shape `decideAppealAction` uses, the sanction is lifted with
    //    `lift_four_eyes_id` set to the just-approved action — never bare. A compliance
    //    officer decides, so the transaction is app_compliance's (LP-6, 0907).
    await db.as('app_compliance', { userId: approver, roleSlug: 'compliance' }, async (tx) => {
      await tx`
        UPDATE compliance.appeal
           SET decision = 'overturned', decided_by = ${approver}, decided_at = ops.now(), published_at = ops.now(),
               restored_at = ops.now(), fee_credit_amount = '150.000000', fee_credit_currency = 'USD'
         WHERE id = ${appealId}
      `
      await tx`
        UPDATE compliance.sanction_event SET lifted_at = ops.now(), lift_four_eyes_id = ${fourEyesId}
         WHERE id = ${sanctionEventId} AND lifted_at IS NULL
      `
      await tx`UPDATE ops.four_eyes_action SET executed_at = ops.now() WHERE id = ${fourEyesId}`
    })

    const [appeal] = await db.migrator<{ decision: string | null; restored_at: string | null }[]>`
      SELECT decision, restored_at FROM compliance.appeal WHERE id = ${appealId}
    `
    expect(appeal).toMatchObject({ decision: 'overturned' })
    expect(appeal.restored_at).not.toBeNull()

    const [sanction] = await db.migrator<{ lifted_at: string | null; lift_four_eyes_id: string | null }[]>`
      SELECT lifted_at, lift_four_eyes_id FROM compliance.sanction_event WHERE id = ${sanctionEventId}
    `
    expect(sanction.lifted_at).not.toBeNull()
    expect(sanction.lift_four_eyes_id).toBe(fourEyesId)
  })

  it('the revenue-owner check is a real tag lookup, not a DB CHECK: a desk-revenue-owning approver has no CHECK to catch it', async () => {
    // 08 §6's "not the revenue owner" half is expressible only in TypeScript (the tag lives
    // in core.staff_tag, not on ops.four_eyes_action) — lib/auth/access.ts's own comment
    // says so. This asserts the negative space: the database happily accepts the same
    // sequence above even when the approver DOES carry revenue_owner:desk, which is exactly
    // why `requireFourEyes`'s TS-level check exists and why `decideAppealAction` calls it
    // before writing anything, rather than trusting the CHECK alone.
    const staffTenant = await singletonTenant(db, 'te_staff')
    const requester = await makeUser(db, { email: `requester2-${Date.now()}@te.example` })
    const deskLead = await makeUser(db, { email: `desklead-${Date.now()}@te.example` })
    await db.migrator`INSERT INTO core.staff_tag (tenant_id, user_id, tag) VALUES (${staffTenant.id}, ${deskLead}, 'revenue_owner:desk')`

    const member = await makeTenant(db, { orgType: 'customer' })
    const se = await makeSanctionEvent(member.id, requester)
    const fourEyesId = await makeFourEyesAction('lift_suspension', `sanction_event:${se}`, requester)

    await expect(
      db.migrator`UPDATE ops.four_eyes_action SET approved_by = ${deskLead}, approved_at = ops.now() WHERE id = ${fourEyesId}`,
    ).resolves.toBeDefined()
    // The CHECK layer alone does not refuse this — proving the point above and why the
    // action-level test suite (tests/actions/compliance/appeals.test.ts) exercises
    // `requireFourEyes`'s `revenue_owner` branch explicitly.
    const tags = await db.migrator<{ tag: string }[]>`SELECT tag FROM core.staff_tag WHERE user_id = ${deskLead}`
    expect(tags.map((r) => r.tag)).toContain('revenue_owner:desk')
  })
})

// ── WAVE3-FIX item 5/6: /compliance/waitlist's SLA <Figure> ────────────────────────────
// [DecimalError] Invalid argument: 2026-10-02 — waitlistSlaFigure() passed the raw 15-bd
// deadline DATE as the value of a unit:'count' observation; display() runs value through
// dec(), which cannot parse a date string, and the page threw a 500 for every viewer
// (reproduced live via GET /en and /tr /compliance/waitlist as staff-compliance). This
// asserts the actual bug directly — no HTTP round trip needed, waitlistSlaFigure is pure —
// so a future regression here fails a unit test instead of a page.
describe('waitlistSlaFigure (WAVE3-FIX item 5/6)', () => {
  it('is a real count, not a date: display() does not throw for a request made today', () => {
    const requestedAt = new Date().toISOString()
    expect(() => display(waitlistSlaFigure(requestedAt))).not.toThrow()
  })

  it('renders a plain integer with no unit suffix (unit: count)', () => {
    const requestedAt = new Date().toISOString()
    expect(display(waitlistSlaFigure(requestedAt))).toMatch(/^[−-]?\d[\d,]*$/)
  })

  it('goes negative (rendered with U+2212, fmt-v0 MINUS) rather than throwing once the 15-business-day SLA is missed', () => {
    // ~60 days before the clock waitlistSlaFigure reads (the test pin), never the wall clock: measured from Date.now() the
    // request drifted forward a day each real day against the pinned 14 Sep 2026, and on 20 Oct 2026 its deadline landed
    // on the pin itself (0, not negative).
    const longAgo = new Date(clock().now().getTime() - 60 * 24 * 3_600_000).toISOString()
    const figure = waitlistSlaFigure(longAgo)
    expect(() => display(figure)).not.toThrow()
    expect(display(figure)).toMatch(/^−\d/)
  })
})

// ── WAVE4 E9: /compliance/halts' restore state was read off the wrong column ───────────
// `lib/queries/compliance/halts.ts#halts()` used to join
// `ops.four_eyes_action f ON f.id = h.restore_four_eyes_id` to decide which of "Request
// restore" / "Approve as second signer" / "Restore" to show. `h.restore_four_eyes_id` is
// only ever written at APPLY time (four-eyes.ts `applyHaltRestore`; 0011's
// `halt_restore_needs_four_eyes` CHECK requires it to be non-null exactly when
// `restored_at` is), so that join was always null for an OPEN halt — a restore request (and
// even its approval) never advanced the page past "Request restore", because the row it
// needed to see did not exist yet under that key. `payouts.ts` (`payout_destination_change`)
// and `appeals.ts` (`lift_suspension`) already read the OUTSTANDING four-eyes action by
// `subject_ref`/`kind`/`executed_at IS NULL` — `halts.ts` now does the same for
// `halt_restore`, keyed `subject_ref = 'halt:<id>'`. This is the root cause of the
// compliance.spec.ts "halt, then two distinct approvers restore it" e2e failure
// (docs/build/reports/wave3-gates-and-critic.json, compliance.spec.ts:106) — not a knock-on
// of admin.spec.ts's clock advance (WAVE4.md item E9): none of this file's queries filter
// rows by `clock()`/`ops.now()`, and the fix here is unconditional on wall-clock position.
describe('/compliance/halts restore state (WAVE4 E9, 08 §11/§6)', () => {
  it('reproduces the original defect: the old join sees nothing, before OR after a restore is requested and approved', async () => {
    const halter = await makeUser(db, { email: `halter-old-${Date.now()}@te-staff.example` })
    const requester = await makeUser(db, { email: `requester-old-${Date.now()}@te-staff.example` })
    const approver = await makeUser(db, { email: `approver-old-${Date.now()}@te-staff.example` })
    const haltId = await makeHalt('provider_listings', halter)

    expect((await readHaltRestoreStateViaOldBrokenJoin(haltId)).restore_four_eyes_action_id).toBeNull()

    const fourEyesId = await makeFourEyesAction('halt_restore', `halt:${haltId}`, requester)
    await db.migrator`UPDATE ops.four_eyes_action SET approved_by = ${approver}, approved_at = ops.now() WHERE id = ${fourEyesId}`

    // Still null: `ops.halt.restore_four_eyes_id` itself was never written by request/approve.
    expect((await readHaltRestoreStateViaOldBrokenJoin(haltId)).restore_four_eyes_action_id).toBeNull()
  })

  it('the fixed join tracks request -> approve -> apply for one open halt (CB4-shaped)', async () => {
    const halter = await makeUser(db, { email: `halter-${Date.now()}@te-staff.example` })
    const requester = await makeUser(db, { email: `requester-${Date.now()}@te-staff.example` })
    const approver = await makeUser(db, { email: `approver-${Date.now()}@te-staff.example` })
    const haltId = await makeHalt('provider_listings', halter)

    // 0. freshly halted, nothing requested yet — "Request restore" is what the page shows.
    let state = await readHaltRestoreState(haltId)
    expect(state.restore_four_eyes_action_id).toBeNull()
    expect(state.restored_at).toBeNull()

    // 1. REQUEST — one compliance officer.
    const fourEyesId = await makeFourEyesAction('halt_restore', `halt:${haltId}`, requester)
    state = await readHaltRestoreState(haltId)
    expect(state.restore_four_eyes_action_id).toBe(fourEyesId)
    expect(state.requested_by).toBe(requester)
    expect(state.approved_by).toBeNull() // "Approve as second signer" is what the page shows now

    // 2. APPROVE — a distinct, second officer (the signature `approveAndApplyHaltRestoreAction` writes).
    await db.as('app_staff', { userId: approver }, (tx) =>
      tx`UPDATE ops.four_eyes_action SET approved_by = ${approver}, approved_at = ops.now() WHERE id = ${fourEyesId} AND approved_at IS NULL`,
    )
    state = await readHaltRestoreState(haltId)
    expect(state.restore_four_eyes_action_id).toBe(fourEyesId) // same row — "Restore" is what the page shows now
    expect(state.approved_by).toBe(approver)
    expect(state.restored_at).toBeNull()

    // 3. APPLY — mirrors applyRestoreHandler exactly (lib/actions/compliance/halts.ts):
    //    restored_at + restore_four_eyes_id on the halt, executed_at on the action.
    await db.as('app_staff', { userId: approver }, async (tx) => {
      await tx`UPDATE ops.halt SET restored_at = ops.now(), restore_four_eyes_id = ${fourEyesId} WHERE id = ${haltId} AND restored_at IS NULL`
      await tx`UPDATE ops.four_eyes_action SET executed_at = ops.now() WHERE id = ${fourEyesId}`
    })

    const [halted] = await db.migrator<{ restored_at: string | null; restore_four_eyes_id: string | null }[]>`
      SELECT restored_at, restore_four_eyes_id FROM ops.halt WHERE id = ${haltId}
    `
    expect(halted.restored_at).not.toBeNull()
    expect(halted.restore_four_eyes_id).toBe(fourEyesId)

    // Once executed, the OPEN-halt query's `executed_at IS NULL` filter correctly stops
    // matching it — the halt has left the open list for the restored one.
    state = await readHaltRestoreState(haltId)
    expect(state.restore_four_eyes_action_id).toBeNull()
  })
})
