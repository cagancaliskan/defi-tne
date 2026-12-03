/* 0911 §1 — compliance's pager is compliance's (SECURITY-R2 SEC2-014; lens LP2-02), on a clone
   of the migrated template.

     · as app_staff (a desk seat, an ops_admin, a job with no seat) a compliance-titled alert
       is invisible — SELECT answers nothing, an acknowledge UPDATE touches nothing — while every
       other alert stays visible;
     · as app_compliance (a compliance seat, and the compliance jobs) it is visible;
     · any staff writer may still page compliance: an INSERT without RETURNING is untouched;
     · the shipped reads, run on this clone: the desk's `internalAlerts` shows no compliance title,
       and `complianceAlerts` (a compliance seat) shows exactly them. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase } from '../helpers/db'
import { addMember, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('internal_alert_barrier')

let ops: typeof import('@/lib/queries/desk/ops')
let alerts: typeof import('@/lib/queries/compliance/alerts')
let client: typeof import('@/lib/db/client')
let deskUser: string
let complianceUser: string
let staffOrg: string

const TAG = 'iab-0911'

beforeAll(async () => {
  await pointAtClone(db)
  ops = await import('@/lib/queries/desk/ops')
  alerts = await import('@/lib/queries/compliance/alerts')
  client = await import('@/lib/db/client')
  staffOrg = (await singletonTenant(db, 'te_staff')).id
  deskUser = await makeUser(db, { name: 'Desk Reader', email: 'iab-desk@te-staff.example' })
  complianceUser = await makeUser(db, { name: 'Compliance Reader', email: 'iab-compliance@te-staff.example' })
  await addMember(db, staffOrg, deskUser, 'desk')
  await addMember(db, staffOrg, complianceUser, 'compliance')
  for (const title of alerts.COMPLIANCE_ALERT_TITLES) {
    await db.migrator`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (2, ${title}, 'b', ${`${TAG}:${title}`})`
  }
  await db.migrator`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (2, 'ingest_stale', 'b', ${`${TAG}:ingest_stale`})`
}, 120_000)

afterAll(async () => {
  await client?.closeDb()
})

const titlesAs = async (role: 'app_staff' | 'app_compliance', slug: string) =>
  (await db.as(role, { userId: role === 'app_staff' ? deskUser : complianceUser, roleSlug: slug }, (tx) =>
    tx<{ title: string }[]>`SELECT title FROM ops.internal_alert WHERE subject_ref LIKE ${`${TAG}:%`} ORDER BY title`,
  )).map((r) => r.title)

describe('0911 · a compliance title is visible to app_compliance only', () => {
  it('app_staff (the desk, IT, a job) reads the other alerts and none of compliance\'s', async () => {
    for (const slug of ['desk', 'ops_admin', '']) expect(await titlesAs('app_staff', slug), slug || 'job').toEqual(['ingest_stale'])
  })

  it('app_compliance reads them all', async () => {
    expect(await titlesAs('app_compliance', 'compliance')).toEqual([...alerts.COMPLIANCE_ALERT_TITLES, 'ingest_stale'].sort())
  })

  it('app_staff cannot acknowledge what it cannot see', async () => {
    const touched = await db.as('app_staff', { userId: deskUser, roleSlug: 'desk' }, (tx) =>
      tx`UPDATE ops.internal_alert SET acknowledged_at = ops.now() WHERE subject_ref = ${`${TAG}:sanctions_hit`}`)
    expect(touched.count).toBe(0)
    const [row] = await db.migrator<{ acknowledged_at: string | null }[]>`SELECT acknowledged_at FROM ops.internal_alert WHERE subject_ref = ${`${TAG}:sanctions_hit`}`
    expect(row.acknowledged_at).toBeNull()
  })

  it('any staff writer may still page compliance (an INSERT without RETURNING), and cannot read it back', async () => {
    const ref = `${TAG}:insert:reveal_burst`
    await db.as('app_staff', { userId: deskUser, roleSlug: 'ops_admin' }, (tx) =>
      tx`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (2, 'reveal_burst', 'b', ${ref})`)
    const seen = await db.as('app_staff', { userId: deskUser, roleSlug: 'ops_admin' }, (tx) => tx`SELECT 1 FROM ops.internal_alert WHERE subject_ref = ${ref}`)
    expect(seen).toHaveLength(0)
    const [n] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE subject_ref = ${ref}`
    expect(n.n).toBe(1)
  })

  it('the index barrier still stands beside it (0705)', async () => {
    await db.migrator`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (3, 't', 'b', 'index_quarterly_review:contributor:iab')`
    const seen = await db.as('app_compliance', { userId: complianceUser, roleSlug: 'compliance' }, (tx) =>
      tx`SELECT 1 FROM ops.internal_alert WHERE subject_ref = 'index_quarterly_review:contributor:iab'`)
    expect(seen).toHaveLength(0)
  })
})

describe('the shipped reads on this clone', () => {
  const seat = (userId: string, role: string) =>
    ({ sessionId: 's', userId, role, orgType: 'te_staff', organizationId: staffOrg, impersonatedBy: null, ip: null }) as never

  it('the desk\'s internalAlerts shows no compliance title', async () => {
    const rows = await ops.internalAlerts(seat(deskUser, 'desk'))
    const mine = rows.filter((r) => r.subjectRef?.startsWith(`${TAG}:`))
    expect(mine.map((r) => r.title)).toEqual(['ingest_stale'])
    expect(rows.some((r) => alerts.isComplianceAlertTitle(r.title))).toBe(false)
  })

  it('complianceAlerts, for a compliance seat, shows exactly compliance\'s titles', async () => {
    const rows = await alerts.complianceAlerts(seat(complianceUser, 'compliance'))
    const mine = rows.filter((r) => r.subjectRef?.startsWith(`${TAG}:`) && !r.subjectRef.includes(':insert:'))
    expect(mine.map((r) => r.title).sort()).toEqual([...alerts.COMPLIANCE_ALERT_TITLES].sort())
    expect(rows.every((r) => alerts.isComplianceAlertTitle(r.title))).toBe(true)
  })

  it('complianceAlerts refuses the desk before any transaction', async () => {
    await expect(alerts.complianceAlerts(seat(deskUser, 'desk'))).rejects.toMatchObject({ code: 'read_refused' })
  })
})
