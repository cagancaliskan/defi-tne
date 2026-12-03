/* The reads W6-C0 adds for Compliance › Members and Records › Decisions (lease L-reads;
   w6-staff-merges.md §5.3, §6.6, §6.7), against a clone of the migrated template, as the compliance
   seat the pages run as (`app_compliance`, through the belt):

     · memberList — customer organisations only, by name, 25 a page, filtered by part of a name,
       each with its standing (the most serious that holds) and its last check; no email;
     · memberFile — the summary, what waits in To do (by the To do sheet's own kind and id), the
       checks, the payout accounts with the LAST FOUR characters only, card use against its cap,
       and the member's decisions; null for a non-customer and for a pasted non-uuid;
     · decisions — the decided rows of the case tables, newest first, with who decided;
     · a seat without `compliance.case.read` is refused before any transaction;
     · tmTuningLog (W6-L2) reads back Was and Now as stored, for Records › Rule changes.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll). */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant, type TenantRow } from '../helpers/factories'

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => null,
}))

const db = testDatabase('compliance_members')

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  members: typeof import('@/lib/queries/compliance/members')
  records: typeof import('@/lib/queries/compliance/records')
  refused: typeof import('@/lib/queries/read-refused')
  tm: typeof import('@/lib/queries/compliance/tm')
  model: typeof import('@/components/compliance/records-model')
}
let m: Mod

let staffOrg: TenantRow
let staffUser: string
let north: TenantRow
let alpha: TenantRow
let halted: TenantRow
let provider: TenantRow
let owner: string
let pendingScreen: string
let disposedScreen: string
let fourEyes: string
const PROCESSOR_REF = 'ba_live_7Qx93kLm2204'

function seat(role: string): never {
  return {
    sessionId: 'members-session', userId: staffUser, name: 'Members Officer', email: 'officer@members.example', status: 'active', locale: 'en',
    organizationId: staffOrg.id, organizationName: 'Exchange of AI (staff)', role, orgType: 'te_staff', kybTier: 'T0',
    memberships: [], impersonatedBy: null, ip: null,
  } as never
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    members: await import('@/lib/queries/compliance/members'),
    records: await import('@/lib/queries/compliance/records'),
    refused: await import('@/lib/queries/read-refused'),
    tm: await import('@/lib/queries/compliance/tm'),
    model: await import('@/components/compliance/records-model'),
  }

  staffOrg = await singletonTenant(db, 'te_staff')
  staffUser = await makeUser(db, { name: 'Members Officer' })
  await addMember(db, staffOrg.id, staffUser, 'compliance')

  north = await makeTenant(db, { kybTier: 'T2', name: 'Northwind Members Co' })
  owner = await makeUser(db, { name: 'Nora Owner', email: 'nora@northwind-members.example' })
  await addMember(db, north.id, owner, 'owner')
  await addMember(db, north.id, await makeUser(db, { name: 'Finn Ops' }), 'finops')
  alpha = await makeTenant(db, { kybTier: 'T1', name: 'alpha Buyer Ltd' })
  halted = await makeTenant(db, { kybTier: 'T2', name: 'Zeta Suspended Inc' })
  provider = await makeTenant(db, { orgType: 'provider', name: 'Northwind Provider Cloud' })

  // Northwind: a business check waiting, a name match waiting, one disposed, and a payout change waiting.
  await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested) VALUES (${north.id}, 'T3'::core.kyb_tier)`
  await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, tier_granted, status, checked_at, created_at)
                    VALUES (${north.id}, 'T1'::core.kyb_tier, 'T1'::core.kyb_tier, 'cleared', '2026-09-01T10:00:00Z', '2026-08-30T10:00:00Z')`
  const screen = async (tenantId: string, result: string) =>
    (await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
      VALUES (${tenantId}, 'org', ${tenantId}, ARRAY['OFAC']::compliance.sanctions_list[], ${result}::compliance.screen_result) RETURNING id::text`)[0].id
  pendingScreen = await screen(north.id, 'near_miss')
  disposedScreen = await screen(north.id, 'hit')
  await db.migrator`UPDATE compliance.sanctions_screen
                       SET disposition = 'reviewed', disposition_outcome = 'false_positive', disposed_by = ${staffUser}, disposed_at = '2026-09-10T09:00:00Z'
                     WHERE id = ${disposedScreen}`
  const [account] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction)
    VALUES (${north.id}, ${PROCESSOR_REF}, 'Northwind Members Co', 'US') RETURNING id::text`
  const [fe] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, payload)
    VALUES ('payout_destination_change', ${`payout_account:${account.id}`}, ${owner},
            ${db.migrator.json({ processor_ref: 'ba_live_NEWREF00001', holder: 'Northwind Members Co', jurisdiction: 'US', from_ref: PROCESSOR_REF })})
    RETURNING id::text`
  fourEyes = fe.id

  // Zeta: a suspension in force.
  await db.migrator`INSERT INTO compliance.sanction_event (tenant_id, step, trigger, authority_user_id)
                    VALUES (${halted.id}, 'suspended', 'test: five red screens', ${staffUser})`

  // A declined sign-up that never became an organisation.
  await db.migrator`INSERT INTO core.waitlist_entry (email, company, rejected_at, rejected_reason)
                    VALUES ('someone@declined.example', 'Declined Startup', '2026-09-12T08:00:00Z', 'not_a_business')`
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('memberList', () => {
  it('lists the customer organisations by name, with kind, tier, standing and last check — never a provider or staff', async () => {
    const list = await m.members.memberList(seat('compliance'))
    expect(list.rows.map((r) => r.name)).toEqual(['alpha Buyer Ltd', 'Northwind Members Co', 'Zeta Suspended Inc'])
    expect(list.total).toBe(3)
    expect(list.page).toBe(1)
    expect(list.pageSize).toBe(25)
    const byName = new Map(list.rows.map((r) => [r.name, r]))
    expect(byName.get('Northwind Members Co')).toMatchObject({ tenantId: north.id, kind: 'company', tier: 'T2', standing: 'review' })
    expect(byName.get('Zeta Suspended Inc')?.standing).toBe('suspended')
    expect(byName.get('alpha Buyer Ltd')).toMatchObject({ tenantId: alpha.id, kind: 'company', tier: 'T1', standing: 'active', lastCheckAt: null })
    // The latest of the business check and the screens.
    expect(byName.get('Northwind Members Co')?.lastCheckAt).not.toBeNull()
    expect(list.rows.some((r) => r.tenantId === provider.id)).toBe(false)
    expect(JSON.stringify(list)).not.toMatch(/@/)
  })

  it('filters by part of a name, case-insensitively; a page past the end is empty', async () => {
    const found = await m.members.memberList(seat('head_compliance'), { nameContains: '  NORTH ' })
    expect(found.rows.map((r) => r.tenantId)).toEqual([north.id])
    expect(found.total).toBe(1)
    expect((await m.members.memberList(seat('compliance'), { nameContains: '%' })).total).toBe(0)
    const late = await m.members.memberList(seat('compliance'), { page: 2 })
    expect(late.rows).toEqual([])
    expect(late.total).toBe(3)
  })

  it('refuses a seat without the case read before any transaction', async () => {
    for (const role of ['desk', 'officer_ceo', 'ops_admin']) {
      await expect(m.members.memberList(seat(role))).rejects.toSatisfy((e: unknown) => m.refused.isReadRefused(e))
      await expect(m.members.memberFile(seat(role), north.id)).rejects.toSatisfy((e: unknown) => m.refused.isReadRefused(e))
      await expect(m.records.decisions(seat(role))).rejects.toSatisfy((e: unknown) => m.refused.isReadRefused(e))
    }
  })
})

describe('memberFile', () => {
  it('the summary, what waits in To do by its sheet kind and id, the checks, the payouts and the history', async () => {
    const file = await m.members.memberFile(seat('compliance'), north.id)
    expect(file).not.toBeNull()
    const f = file!
    expect(f.member).toMatchObject({ tenantId: north.id, name: 'Northwind Members Co', kind: 'company', tier: 'T2', standing: 'review', jurisdiction: 'US', people: 2 })
    expect(f.waiting.map((w) => `${w.kind}:${w.id}`).sort()).toEqual([`kyb:${north.id}`, `payouts:${fourEyes}`, `sanctions:${pendingScreen}`].sort())
    expect(f.checks.business.map((b) => b.status)).toEqual(['pending', 'cleared'])
    expect(f.checks.business[1]).toMatchObject({ tierRequested: 'T1', tierGranted: 'T1', eventTrigger: null })
    expect(f.checks.screening.map((s) => s.screenId).sort()).toEqual([pendingScreen, disposedScreen].sort())
    expect(f.checks.screening.find((s) => s.screenId === disposedScreen)).toMatchObject({ outcome: 'false_positive', disposedByName: 'Members Officer' })
    expect(f.checks.identity).toBeNull()
    expect(f.payouts).toHaveLength(1)
    expect(f.payouts[0]).toMatchObject({ holder: 'Northwind Members Co', bankCountry: 'US', endingIn: PROCESSOR_REF.slice(-4), active: true, pendingChange: true })
    expect(f.cardUse.usedUsd).toBe('0')
    expect(f.cardUse.capUsd.length).toBeGreaterThan(0)
    expect(f.history.map((h) => `${h.kind}:${h.id}`)).toEqual([`sanctions:${disposedScreen}`, expect.stringMatching(/^kyb:/)])
    // No person's email, and never the whole processor reference.
    const text = JSON.stringify(f)
    expect(text).not.toMatch(/@/)
    expect(text).not.toContain(PROCESSOR_REF)
  })

  it('null for an organisation that is not a customer, one that does not exist, and a pasted non-uuid', async () => {
    expect(await m.members.memberFile(seat('compliance'), provider.id)).toBeNull()
    expect(await m.members.memberFile(seat('compliance'), '00000000-0000-4000-8000-000000000000')).toBeNull()
    expect(await m.members.memberFile(seat('compliance'), 'not-a-uuid')).toBeNull()
  })
})

describe('decisions', () => {
  it('the decided rows of the case tables, newest first, with who decided and what it was about', async () => {
    const rows = await m.records.decisions(seat('compliance'))
    expect(rows.map((r) => r.kind)).toEqual(['waitlist', 'sanctions', 'kyb'])
    expect(rows[0]).toMatchObject({ kind: 'waitlist', tenantId: null, subject: 'Declined Startup', outcome: 'rejected', byName: null })
    expect(rows[1]).toMatchObject({ kind: 'sanctions', id: disposedScreen, tenantId: north.id, subject: 'Northwind Members Co', outcome: 'false_positive', byName: 'Members Officer' })
    expect(rows[2]).toMatchObject({ kind: 'kyb', tenantId: north.id, outcome: 'cleared', byName: null })
    expect(JSON.stringify(rows)).not.toMatch(/@/)
    expect(await m.records.decisions(seat('compliance'), { limit: 1 })).toHaveLength(1)
  })
})

describe('tmTuningLog (W6-L2: Records › Rule changes)', () => {
  it('reads back what the rule was and what it became, as stored, beside who changed it', async () => {
    await db.migrator`INSERT INTO compliance.tm_tuning_log (rule, before, after, rationale, changed_by)
                      VALUES ('TM1'::compliance.tm_rule, '{"listings": 4, "windowDays": 7}'::jsonb, '{"note": "three listings in seven days"}'::jsonb,
                              'Quarterly review', ${staffUser})`
    const log = await m.tm.tmTuningLog(seat('head_compliance'))
    const row = log.find((r) => r.rationale === 'Quarterly review')
    expect(row).toMatchObject({ rule: 'TM1', changedByName: 'Members Officer' })
    expect(m.model.tuningValue(row!.before)).toEqual({ text: '{"listings":4,"windowDays":7}', verbatim: true })
    expect(m.model.tuningValue(row!.after)).toEqual({ text: 'three listings in seven days', verbatim: false })
  })
})
