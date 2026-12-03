/* Erasing a person (SECURITY-R1 SEC-037) — /admin/users' `anonymiseUserAction`, end to end through
   the real Better Auth on a clone of the migrated template (the tests/actions/admin/users.test.ts
   harness).

     · it needs a step-up (SEC-011), never erases the operator, never the last owner of an
       organisation, and never twice;
     · the name and address are gone from `auth."user"`, every session, credential and seat is
       deleted, nobody can sign in as the person, their waitlist application is scrubbed and the
       mail addressed to them is deleted;
     · the audit chain is untouched and still verifies — on the organisation's chain and on the
       platform chain — and the customer's audit view shows no name for the rows they wrote;
     · the erasure's own row names `user:<id>` and carries no name or address (SEC-033);
     · that row, written before the transaction, is the ATTEMPT, and the guard's row after it says
       how it ended (SECURITY-R2 SEC2-053);
     · an owner who still holds signing or buying authority IS erased (debt #50, 0109): the grants
       are taken away first, by the operator, with the reason `member_erased`, each on the
       organisation's chain; the other owners are told; then the seat goes. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../../helpers/db'
import { addMember, makeTenant, singletonTenant } from '../../helpers/factories'
import { form, harness, pointAtClone } from '../auth/ba-harness'

const h = vi.hoisted(() => ({ cookie: '' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ ...(h.cookie ? { cookie: h.cookie } : {}), 'x-forwarded-for': '198.51.100.61' }),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const db = testDatabase('sec_l7_erasure')
const IDLE = { status: 'idle' } as const
const PW = 'erasure-test-password-001'

type Mods = {
  server: typeof import('@/lib/auth/server')
  erasure: typeof import('@/lib/actions/admin/erasure')
  audit: typeof import('@/lib/queries/admin/audit')
  writer: typeof import('@/lib/queries/auth/audit')
  client: typeof import('@/lib/db/client')
}
let m: Mods
let H: ReturnType<typeof harness>
let staffOrg: string
let customer: string
let opsAdmin: string
let opsCookie = ''

async function stepUp(cookie: string): Promise<void> {
  const row = await H.sessionRowOf(cookie)
  await db.migrator`UPDATE auth.session SET step_up_at = now() WHERE id = ${row!.id}`
}

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    server: await import('@/lib/auth/server'),
    erasure: await import('@/lib/actions/admin/erasure'),
    audit: await import('@/lib/queries/admin/audit'),
    writer: await import('@/lib/queries/auth/audit'),
    client: await import('@/lib/db/client'),
  }
  H = harness(db, m.server, 'erasure.example')
  staffOrg = (await singletonTenant(db, 'te_staff')).id
  customer = (await makeTenant(db, { name: 'Erasable Ltd', kybTier: 'T2' })).id
  // The organisation keeps an owner whatever happens to the people erased below.
  await H.person('Standing Owner', customer, 'owner', PW)
  opsAdmin = await H.person('Ops Admin', staffOrg, 'ops_admin', PW)
  await db.migrator`UPDATE auth."user" SET role = 'ops_admin' WHERE id = ${opsAdmin}`
  await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${opsAdmin}, ${staffOrg}, ops.now())`
  opsCookie = (await H.signIn(opsAdmin, PW)).cookie
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

const reader = () => ({ userId: opsAdmin, role: 'ops_admin', organizationId: staffOrg, orgType: 'te_staff' }) as never

describe('anonymiseUserAction (SEC-037)', () => {
  it('needs a step-up, and never erases the operator', async () => {
    const target = await H.person('Not Yet', customer, 'viewer', PW)
    h.cookie = opsCookie
    await db.migrator`UPDATE auth.session SET step_up_at = NULL WHERE user_id = ${opsAdmin}`
    expect(await m.erasure.anonymiseUserAction(IDLE, form({ userId: target }))).toMatchObject({ status: 'refused', code: 'step_up_required' })
    await stepUp(opsCookie)
    expect(await m.erasure.anonymiseUserAction(IDLE, form({ userId: opsAdmin }))).toMatchObject({ status: 'refused', code: 'cannot_anonymise_self' })
    const [u] = await db.migrator<{ name: string }[]>`SELECT name FROM auth."user" WHERE id = ${target}`
    expect(u.name).toBe('Not Yet')
  })

  it('never erases the last owner of an organisation', async () => {
    const lonely = (await makeTenant(db, { name: 'One Owner Ltd' })).id
    const sole = await H.person('Sole Owner', lonely, 'owner', PW)
    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.erasure.anonymiseUserAction(IDLE, form({ userId: sole }))).toMatchObject({ status: 'refused', code: 'anonymise_last_owner' })
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${sole}`).toHaveLength(1)
  })

  it('erases the identity everywhere it lives, keeps the chain valid, and shows no name for what they did', async () => {
    const target = await H.person('Erase Me', customer, 'viewer', PW)
    const oldEmail = await H.emailOf(target)
    // A real sign-in (a session holding the exact address), and work of theirs on the
    // organisation's chain and the platform chain, the way `writeAudit` records any act.
    const signedIn = await H.signIn(target, PW)
    expect(signedIn.status).toBe(200)
    for (const tenantId of [customer, null]) {
      await m.writer.writeAudit({ tenantId, actorUserId: target, actorRole: 'viewer', action: 'register.export', resource: `tenant:${customer}`, ip: '198.51.100.61', meta: { outcome: 'ok' } })
    }
    await db.migrator`INSERT INTO core.waitlist_entry (email, company, note) VALUES (${oldEmail}, 'Erasable Ltd', 'please let me in')`
    await db.migrator`INSERT INTO ops.outbox_message (channel, to_address, subject, body) VALUES ('email', ${oldEmail}, 's', 'Hello Erase Me')`
    // Fix round (verifier 3 #8): the three other places the name or address lived — a VERIFIED
    // consent authority naming them, a desk provider contact under their address, and an alert
    // delivered to it.
    const [authority] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
      VALUES ('openai', 'Erase Me', ${oldEmail}, true, ops.now(), ${target}::uuid, true) RETURNING id`
    const [contact] = await db.migrator<{ id: string }[]>`
      INSERT INTO desk.provider_contact (provider, person_name, email, note) VALUES ('openai', 'Erase Me', ${oldEmail}, 'met at a conference') RETURNING id`
    const [alert] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.alert (tenant_id, alert_type, bucket) VALUES (${customer}, 'ingest_stale', 'erasure-test') RETURNING id`
    await db.migrator`INSERT INTO register.alert_delivery (alert_id, channel, recipient) VALUES (${alert.id}, 'email', ${oldEmail})`
    // Round 4 · Part 3 (lane L5, 0053): an e-signature envelope naming them, by name.
    const envelope = '0000ee11-0000-4000-8000-000000000001'
    await db.migrator`INSERT INTO core.esign_envelope (id, title, kind, document_sha256) VALUES (${envelope}, 'seller_slice_schedule · erasure', 'seller_slice_schedule', ${'f'.repeat(64)})`
    await db.migrator`INSERT INTO core.esign_signer (envelope_id, user_id, role, name, position) VALUES (${envelope}, ${target}::uuid, 'signer', 'Erase Me', 0)`
    const nameOnChain = async () =>
      db.as('app_tenant', { tenantId: customer }, (tx) =>
        tx<{ name: string | null }[]>`SELECT register.member_name(e.actor_user_id) AS name FROM ops.audit_event e
                                       WHERE e.tenant_id = core.current_tenant() AND e.actor_user_id = ${target}::uuid`,
      )
    const before = await nameOnChain()
    expect(before.length).toBeGreaterThan(0)
    expect(before.every((r) => r.name === 'Erase Me')).toBe(true)

    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.erasure.anonymiseUserAction(IDLE, form({ userId: target }))).toMatchObject({ status: 'ok', code: 'anonymised', ref: `user:${target}` })

    const [u] = await db.migrator<{ name: string; email: string; status: string; banned: boolean; ban_reason: string | null; role: string | null; email_verified: boolean }[]>`
      SELECT name, email, status, banned, ban_reason, role, email_verified FROM auth."user" WHERE id = ${target}`
    expect(u).toMatchObject({ name: 'Former member', status: 'suspended', banned: true, ban_reason: 'erased', role: null, email_verified: false })
    expect(u.email).toMatch(/^erased\+[0-9a-f-]{36}@invalid$/)
    for (const table of ['session', 'account', 'member', 'two_factor'] as const) {
      expect(await db.migrator.unsafe(`SELECT 1 FROM auth.${table} WHERE user_id = $1`, [target]), table).toHaveLength(0)
    }
    expect(await db.migrator`SELECT 1 FROM core.waitlist_entry WHERE lower(email) = lower(${oldEmail})`).toHaveLength(0)
    const [scrubbed] = await db.migrator<{ company: string | null; note: string | null }[]>`SELECT company, note FROM core.waitlist_entry WHERE email = ${u.email}`
    expect(scrubbed).toEqual({ company: null, note: null })
    expect(await db.migrator`SELECT 1 FROM ops.outbox_message WHERE lower(to_address) = lower(${oldEmail})`).toHaveLength(0)
    const [auth] = await db.migrator<{ person_name: string; email: string; active: boolean; verified: boolean }[]>`
      SELECT person_name, email, active, verified_at IS NOT NULL AS verified FROM market.consent_authority WHERE id = ${authority.id}`
    expect(auth).toEqual({ person_name: 'Former member', email: u.email, active: false, verified: true })
    const [pc] = await db.migrator<{ person_name: string; email: string; note: string | null }[]>`SELECT person_name, email, note FROM desk.provider_contact WHERE id = ${contact.id}`
    expect(pc).toEqual({ person_name: 'Former member', email: u.email, note: null })
    expect(await db.migrator`SELECT 1 FROM register.alert_delivery WHERE lower(recipient) = lower(${oldEmail})`).toHaveLength(0)
    const [signer] = await db.migrator<{ name: string }[]>`SELECT name FROM core.esign_signer WHERE envelope_id = ${envelope} AND user_id = ${target}::uuid`
    expect(signer).toEqual({ name: 'Former member' })
    // The staff role may write only the erased shape into an alert delivery (1002 §4).
    await expect(
      db.as('app_staff', { userId: opsAdmin, roleSlug: 'ops_admin' }, (tx) => tx`UPDATE register.alert_delivery SET recipient = 'attacker@evil.example' WHERE alert_id = ${alert.id}`),
    ).rejects.toMatchObject({ code: '42501' })

    // Nobody signs in as them: not with the old address, not with the new one.
    expect((await H.http('/api/auth/sign-in/email', { body: { email: oldEmail, password: PW } })).status).not.toBe(200)
    expect((await H.http('/api/auth/sign-in/email', { body: { email: u.email, password: PW } })).status).not.toBe(200)

    // The chain is untouched and verifies; the customer's view names nobody for their rows.
    for (const chain of [customer, m.audit.PLATFORM_CHAIN_KEY]) {
      const v = await m.audit.verifyOneChain(reader(), chain)
      expect(v, chain).toMatchObject({ ok: true, breaks: [] })
    }
    const after = await nameOnChain()
    expect(after.length).toBe(before.length)
    expect(after.every((r) => r.name === null)).toBe(true)

    // The erasure's own row: the person by id, and not a byte of who they were. Written first, it
    // is the attempt (SEC2-053); the guard's row after the effect is the outcome.
    const staffRows = await db.migrator<{ id: string; resource_type: string; resource_id: string; detail: Record<string, unknown> }[]>`
      SELECT id::text, resource_type, resource_id, detail FROM ops.audit_event
       WHERE tenant_id = ${staffOrg}::uuid AND action = 'admin.users.anonymise' AND resource_id = ${target} ORDER BY id`
    expect(staffRows.map((r) => r.detail.outcome)).toEqual(['attempt', 'ok'])
    const [row] = staffRows
    expect(row).toMatchObject({ resource_type: 'user', resource_id: target, detail: { outcome: 'attempt', seats: 1 } })
    expect(row.detail).not.toHaveProperty('sessionsEnded')
    for (const r of staffRows) {
      expect(JSON.stringify(r.detail)).not.toContain(oldEmail)
      expect(JSON.stringify(r.detail)).not.toContain('Erase Me')
    }
    // The organisation reads it on its own chain, with the operator's id and no address.
    const onOrg = await db.migrator<{ actor_user_id: string; ip: string | null }[]>`
      SELECT actor_user_id::text, host(ip) AS ip FROM ops.audit_event
       WHERE tenant_id = ${customer}::uuid AND action = 'admin.users.anonymise' AND resource_id = ${target}`
    expect(onOrg).toEqual([{ actor_user_id: opsAdmin, ip: null }])

    // And never twice.
    await stepUp(opsCookie)
    expect(await m.erasure.anonymiseUserAction(IDLE, form({ userId: target }))).toMatchObject({ status: 'refused', code: 'already_anonymised' })
  })

  /* Debt #50 (0109; ADR-0017): erasure is a legal right, so it does not wait on another owner. The
     operator takes the person's grants away first (`member_erased`), each recorded on the
     organisation's chain, the other owners told; then the seat goes. No refusal on the way. */
  it("takes an owner's authority away first, records it, tells the other owners, and erases them", async () => {
    const pair = (await makeTenant(db, { name: 'Two Owners Ltd', kybTier: 'T2' })).id
    const keeper = await H.person('Keeping Owner', pair, 'owner', PW)
    const holder = await H.person('Signing Owner', pair, 'owner', PW)
    const keeperEmail = await H.emailOf(keeper)
    const holderEmail = await H.emailOf(holder)
    const grants = await db.migrator<{ id: string }[]>`
      INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by)
      VALUES (${pair}, ${holder}, 'sign', ${keeper}), (${pair}, ${holder}, 'buy', ${keeper}) RETURNING id::text`

    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.erasure.anonymiseUserAction(IDLE, form({ userId: holder }))).toMatchObject({ status: 'ok', code: 'anonymised' })

    // The grants: taken away by the operator, for the erasure, and the seat gone after them.
    const after = await db.migrator<{ id: string; revoked_by: string | null; revoke_reason: string | null; revoked: boolean }[]>`
      SELECT id::text, revoked_by::text, revoke_reason, revoked_at IS NOT NULL AS revoked FROM core.member_grant WHERE user_id = ${holder} ORDER BY id`
    expect(after.map((g) => g.id).sort()).toEqual(grants.map((g) => g.id).sort())
    for (const g of after) expect(g).toMatchObject({ revoked_by: opsAdmin, revoke_reason: 'member_erased', revoked: true })
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${holder}`).toHaveLength(0)

    // The operator's own chain: the attempt (with the count of grants) and the outcome — no refusal.
    const staffRows = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event
       WHERE tenant_id = ${staffOrg}::uuid AND action = 'admin.users.anonymise' AND resource_id = ${holder} ORDER BY id`
    expect(staffRows.map((r) => r.detail.outcome)).toEqual(['attempt', 'ok'])
    expect(staffRows[0]!.detail).toMatchObject({ outcome: 'attempt', seats: 1, grants: 2 })

    // The organisation's chain: each grant taken away, by the operator's id, for the erasure.
    const onOrg = await db.migrator<{ resource_id: string; actor_user_id: string; ip: string | null; detail: Record<string, unknown> }[]>`
      SELECT resource_id, actor_user_id::text, host(ip) AS ip, detail FROM ops.audit_event
       WHERE tenant_id = ${pair}::uuid AND action = 'auth.member.revoke_authority' ORDER BY id`
    expect(onOrg.map((r) => r.resource_id).sort()).toEqual(grants.map((g) => g.id).sort())
    for (const r of onOrg) {
      expect(r).toMatchObject({ actor_user_id: opsAdmin, ip: null, detail: { member: holder, reason: 'member_erased' } })
      expect(JSON.stringify(r.detail)).not.toContain(holderEmail)
    }
    const v = await m.audit.verifyOneChain(reader(), pair)
    expect(v).toMatchObject({ ok: true, breaks: [] })

    // The other owner is told; the copy to the person themselves went with the rest of their mail.
    const told = await db.migrator<{ template: string }[]>`SELECT template FROM ops.outbox_message WHERE lower(to_address) = lower(${keeperEmail})`
    expect(told.map((r) => r.template)).toContain('authority.revoked')
    expect(await db.migrator`SELECT 1 FROM ops.outbox_message WHERE lower(to_address) = lower(${holderEmail})`).toHaveLength(0)
  })

  /* Round 4 · Part 3 (0048/0105/0116): a personal account is the person. Its one owner seat is not a last-owner
     refusal, and the invoice details that held the person's own TCKN (0114) go with them; a company's VKN stays. */
  it("erases a personal account's owner, and the TCKN with them; a company's VKN stays", async () => {
    const own = (await makeTenant(db, { name: 'Own Account', kybTier: 'T1', taxResidency: 'TR' })).id
    // The kind is fixed at creation and the migrator alone may set it (0048 §3).
    await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${own}`
    const person = await H.person('Own Account Person', own, 'owner', PW)
    await addMember(db, customer, person, 'viewer')
    await db.migrator`INSERT INTO core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id) VALUES (${own}, 'tckn', '10000000146')`
    await db.migrator`INSERT INTO core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id, tax_office) VALUES (${customer}, 'vkn', '1234567890', 'Kadıköy') ON CONFLICT (tenant_id) DO NOTHING`

    // The staff role may delete a personal account's TCKN row and no other row (0116's policy): the company's VKN
    // is invisible to its DELETE, and a tenant's own row still never admits a DELETE at all.
    expect((await db.as('app_staff', { userId: opsAdmin, roleSlug: 'ops_admin' }, (tx) => tx`DELETE FROM core.tenant_tax_identity WHERE tenant_id = ${customer}`)).count).toBe(0)
    expect(await db.migrator`SELECT 1 FROM core.tenant_tax_identity WHERE tenant_id = ${customer}`).toHaveLength(1)

    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.erasure.anonymiseUserAction(IDLE, form({ userId: person }))).toMatchObject({ status: 'ok', code: 'anonymised', ref: `user:${person}` })

    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${person}`).toHaveLength(0)
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE organization_id = ${own}`).toHaveLength(0)
    expect(await db.migrator`SELECT 1 FROM core.tenant_tax_identity WHERE tenant_id = ${own}`).toHaveLength(0)
    const [vkn] = await db.migrator<{ tax_id: string }[]>`SELECT tax_id FROM core.tenant_tax_identity WHERE tenant_id = ${customer}`
    expect(vkn).toEqual({ tax_id: '1234567890' })
    const staffRows = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event
       WHERE tenant_id = ${staffOrg}::uuid AND action = 'admin.users.anonymise' AND resource_id = ${person} ORDER BY id`
    expect(staffRows.map((r) => r.detail.outcome)).toEqual(['attempt', 'ok'])
    expect(staffRows[0]!.detail).toMatchObject({ seats: 2 })
    for (const r of staffRows) expect(JSON.stringify(r.detail)).not.toContain('10000000146')
  })
})
