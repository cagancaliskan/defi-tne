/* Admin › Organisations › "Create organisation" and `pnpm te org create`, against a real database
   (Round 3 · Stage 6; plan "make it real" Part 4d).

   The SAME action the page calls, with a mocked request session, on a template clone — and the
   operator CLI's `orgCreate`, which shares the service (lib/actions/admin/org-create.ts):
     · a provider is made for a waitlisted person: the organisation and its tenant row share an id,
       its type and the operating organisation's country; the person holds `account_owner`, their
       account is active and their waitlist entry is decided with the organisation it became, all
       in one commit; `waitlist.approved` is in the outbox; the chain has `tenant.create`
       (`reason: staff_created`) and `admin.orgs.create`;
     · the index administrator is made once, then `index_org_exists`; the operating organisation
       is `staff_org_exists`; a person with a seat, or without an account, is refused by name and
       nothing is written;
     · the CLI makes a regulator as the operator (`operator_cli`) and refuses a second operating
       organisation with exit code 1.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as tests/db/admin-instruments.test.ts. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const sessionState = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }))
vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {
    constructor() {
      super('not_signed_in')
      this.name = 'NotSignedIn'
    }
  }
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.name = 'NotPermitted'
      this.code = code
    }
  }
  return {
    NotSignedIn,
    NotPermitted,
    getSession: async () => sessionState.current,
    requireSession: async () => {
      if (!sessionState.current) throw new NotSignedIn()
      return sessionState.current
    },
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'adminorgs'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  orgs: typeof import('@/lib/actions/admin/orgs')
  state: typeof import('@/components/admin/action-state')
  clock: typeof import('@/lib/clock')
  te: typeof import('@/scripts/te')
}
let m: Mod
let staff: TenantRow
let opsAdmin: string
let n = 0

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries({ idempotencyKey: `admin-orgs-${++n}-key`, ...fields })) f.set(k, v)
  return f
}

const create = (fields: Record<string, string>) => m.orgs.createOrgAction(m.state.IDLE, form(fields))

async function auditRows(action: string, resourceId: string) {
  return db.migrator<{ actor_role: string | null; detail: Record<string, unknown> }[]>`
    SELECT actor_role, detail FROM ops.audit_event WHERE action = ${action} AND resource_id = ${resourceId}`
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    orgs: await import('@/lib/actions/admin/orgs'),
    state: await import('@/components/admin/action-state'),
    clock: await import('@/lib/clock'),
    te: await import('@/scripts/te'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  staff = await makeTenant(db, { orgType: 'te_staff', jurisdiction: 'TR', taxResidency: 'TR' })
  opsAdmin = await makeUser(db)
  await addMember(db, staff.id, opsAdmin, 'ops_admin')
  sessionState.current = {
    userId: opsAdmin,
    sessionId: `s-${opsAdmin}`,
    organizationId: staff.id,
    orgType: 'te_staff',
    role: 'ops_admin',
    ip: null,
    kybTier: 'T0',
    impersonatedBy: null,
    // SEC-011: confirmed a moment ago, by the wall clock the check reads.
    stepUpAt: new m.clock.SystemClock().now().toISOString(),
  }
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('createOrgAction — Admin › Organisations › Create organisation', () => {
  it('makes a provider for a waitlisted person: one commit, the seat, the account, the entry, the mail, the chain', async () => {
    const email = `pinar-${Date.now().toString(36)}@azure-provider.example`
    const person = await makeUser(db, { email, name: 'Pınar Provider', status: 'waitlisted' })
    await db.migrator`INSERT INTO core.waitlist_entry (email, company) VALUES (${email}, 'Azure')`

    const s = await create({ orgType: 'provider', name: 'Microsoft Azure Provider', firstEmail: email.toUpperCase() })
    expect(s.status, JSON.stringify(s)).toBe('ok')
    const orgId = (s as { ref: string }).ref.replace('tenant:', '')

    const [tenant] = await db.migrator<{ org_type: string; jurisdiction: string; display_name: string; kyb_tier: string }[]>`
      SELECT org_type::text, jurisdiction::text, display_name, kyb_tier::text FROM core.tenant WHERE id = ${orgId}`
    expect(tenant).toMatchObject({ org_type: 'provider', jurisdiction: 'TR', display_name: 'Microsoft Azure Provider', kyb_tier: 'T0' })
    expect((await db.migrator`SELECT 1 FROM auth.organization WHERE id = ${orgId}`).length).toBe(1)
    const seats = await db.migrator<{ role: string }[]>`SELECT role FROM auth.member WHERE organization_id = ${orgId} AND user_id = ${person}`
    expect(seats.map((r) => r.role)).toEqual(['account_owner'])
    const [user] = await db.migrator<{ status: string }[]>`SELECT status FROM auth."user" WHERE id = ${person}`
    expect(user!.status).toBe('active')
    const [entry] = await db.migrator<{ approved_at: Date | null; approved_by: string | null; created_org_id: string | null }[]>`
      SELECT approved_at, approved_by::text, created_org_id::text FROM core.waitlist_entry WHERE email = ${email}`
    expect(entry!.approved_at).not.toBeNull()
    expect(entry!.approved_by).toBe(opsAdmin)
    expect(entry!.created_org_id).toBe(orgId)

    const mail = await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'waitlist.approved' AND to_address = ${email}`
    expect(mail.length).toBe(1)
    const made = await auditRows('tenant.create', orgId)
    expect(made[0]?.detail).toMatchObject({ reason: 'staff_created', orgType: 'provider', ownerRole: 'account_owner' })
    const created = await auditRows('admin.orgs.create', orgId)
    expect(created.some((r) => r.detail.orgType === 'provider' && r.detail.activated === true && r.detail.waitlistClosed === true)).toBe(true)
  })

  it('makes the index administrator once; a second is index_org_exists, the operating organisation is staff_org_exists', async () => {
    const already = await db.migrator`SELECT 1 FROM core.tenant WHERE org_type = 'benchmark_admin'`
    if (already.length === 0) {
      const email = `index-${Date.now().toString(36)}@index.example`
      const person = await makeUser(db, { email })
      const s = await create({ orgType: 'benchmark_admin', name: 'Index Administration', firstEmail: email })
      expect(s.status, JSON.stringify(s)).toBe('ok')
      const seats = await db.migrator<{ role: string }[]>`SELECT role FROM auth.member WHERE user_id = ${person}`
      expect(seats.map((r) => r.role)).toEqual(['index_admin'])
    }
    const second = await makeUser(db)
    const [{ email: secondEmail }] = await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${second}`
    expect(await create({ orgType: 'benchmark_admin', name: 'Second Index', firstEmail: secondEmail })).toMatchObject({ status: 'refused', code: 'index_org_exists' })
    expect(await create({ orgType: 'te_staff', name: 'Second Operator', firstEmail: secondEmail })).toMatchObject({ status: 'refused', code: 'staff_org_exists' })
    expect((await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${second}`).length).toBe(0)
  })

  it('refuses a person with no account, and a person who already holds a seat — nothing is written', async () => {
    const before = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM core.tenant`
    expect(await create({ orgType: 'provider', name: 'Nobody Ltd', firstEmail: 'nobody-here@example.com' })).toMatchObject({ status: 'refused', code: 'first_person_no_account' })

    const customer = await makeTenant(db)
    const seated = await makeUser(db)
    await addMember(db, customer.id, seated, 'owner')
    const [{ email }] = await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${seated}`
    expect(await create({ orgType: 'regulator_readonly', name: 'Seated Regulator', firstEmail: email })).toMatchObject({ status: 'refused', code: 'first_person_has_seat' })

    const after = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM core.tenant`
    expect(after[0]!.n).toBe(before[0]!.n + 1) // the customer this test made, and nothing else
  })

  it('without a fresh confirmation nothing is made', async () => {
    const email = `late-${Date.now().toString(36)}@example.com`
    await makeUser(db, { email })
    const saved = sessionState.current
    sessionState.current = { ...saved, stepUpAt: null }
    try {
      expect(await create({ orgType: 'provider', name: 'Late Provider', firstEmail: email })).toMatchObject({ status: 'refused', code: 'step_up_required' })
    } finally {
      sessionState.current = saved
    }
    expect((await db.migrator`SELECT 1 FROM core.tenant WHERE display_name = 'Late Provider'`).length).toBe(0)
  })
})

describe('pnpm te org create — the operator CLI', () => {
  it('makes a regulator as the operator, and refuses a second operating organisation', async () => {
    const email = `reader-${Date.now().toString(36)}@regulator.example`
    const person = await makeUser(db, { email })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await m.te.orgCreate(['--type', 'regulator_readonly', '--name', 'The Regulator', '--first', email])).toBe(0)
      const [seat] = await db.migrator<{ role: string; organization_id: string }[]>`SELECT role, organization_id::text FROM auth.member WHERE user_id = ${person}`
      expect(seat!.role).toBe('reader')
      const rows = await auditRows('admin.orgs.create', seat!.organization_id)
      expect(rows.some((r) => r.actor_role === 'operator_cli' && r.detail.via === 'te_org_create')).toBe(true)

      const other = await makeUser(db)
      const [{ email: otherEmail }] = await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${other}`
      expect(await m.te.orgCreate(['--type', 'te_staff', '--name', 'Another Operator', '--first', otherEmail])).toBe(1)
      expect(err.mock.calls.flat().join(' ')).toContain('staff_org_exists')
      expect(await m.te.orgCreate(['--type', 'customer', '--name', 'A Customer', '--first', otherEmail])).toBe(2)
    } finally {
      log.mockRestore()
      err.mockRestore()
    }
  })
})
