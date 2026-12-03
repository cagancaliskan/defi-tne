/* One company, one tenant — and a name is never why an approval fails (SECURITY-R2, SEC2-L1).

   Over the migrated template:
     · SEC2-010 (0050): `core.note_registration_collision(tenant)` answers, to a member of that
       organisation only, which other CUSTOMER organisation in the same country holds the same
       normalised registration number, and pages compliance once (`registration_collision`). A
       stranger's question is refused 42501; another country, another org type or no number is
       no collision.
     · SEC2-034 (lib/actions/auth/create-tenant.ts, run against this clone): two approvals whose
       names slugify the same — "Ömer Yazılım" and "Omer Yazilim" — both succeed, the second on a
       suffixed slug; a personal account's slug is `p-<8 hex>`, never the person's name.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (the tests/db/compliance-jobs.test.ts pattern). */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'admission_dedupe'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? ''} ${err.message ?? ''}`.trim()
  }
}

let createTenant: typeof import('@/lib/actions/auth/create-tenant').createTenant
let slugify: typeof import('@/lib/actions/auth/create-tenant').slugify

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  ;({ createTenant, slugify } = await import('@/lib/actions/auth/create-tenant'))
})

const numbered = async (jurisdiction: string, number: string | null, orgType: 'customer' | 'provider' = 'customer') => {
  const t = await makeTenant(db, { jurisdiction, taxResidency: jurisdiction, orgType })
  await db.migrator`UPDATE core.tenant SET registration_number = ${number} WHERE id = ${t.id}`
  return t.id
}
const ask = (userId: string, tenantId: string) =>
  db.as('app_staff', { userId }, async (tx) => (await tx<{ other: string | null }[]>`SELECT core.note_registration_collision(${tenantId}::uuid)::text AS other`)[0].other)
const alerts = async (tenantId: string) =>
  (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE title = 'registration_collision' AND subject_ref = ${`tenant:${tenantId}`}`)[0].n

describe('SEC2-010: a registration collision reaches compliance, and only compliance', () => {
  it('the normalised number, same country: the other organisation, and one page however often it is asked', async () => {
    const holder = await numbered('TR', '0123-4567')
    const filer = await numbered('TR', '01234567')
    const owner = await makeUser(db)
    await addMember(db, filer, owner, 'owner')
    expect(await ask(owner, filer)).toBe(holder)
    expect(await ask(owner, filer)).toBe(holder)
    expect(await alerts(filer)).toBe(1)
    const [a] = await db.migrator<{ body: string }[]>`SELECT body FROM ops.internal_alert WHERE subject_ref = ${`tenant:${filer}`}`
    expect(a.body).not.toContain('0123')
  })

  it('a stranger may not ask about somebody else\'s organisation', async () => {
    const filer = await numbered('TR', '7777-0001')
    const stranger = await makeUser(db)
    expect(await failure(ask(stranger, filer))).toMatch(/registration_collision_own_only/)
  })

  it('another country, a provider, or no number is no collision', async () => {
    await numbered('TR', '5555-0001')
    await numbered('GB', '5555-0002', 'customer')
    const provider = await numbered('TR', '5555-0002', 'provider')
    expect(provider).toBeTruthy()
    const inGb = await numbered('GB', '5555-0001')
    const trFiler = await numbered('TR', '5555-0002')
    const none = await numbered('TR', null)
    const owner = await makeUser(db)
    for (const t of [inGb, trFiler, none]) await addMember(db, t, owner, 'owner')
    expect(await ask(owner, inGb)).toBeNull()
    expect(await ask(owner, trFiler)).toBeNull()
    expect(await ask(owner, none)).toBeNull()
  })
})

describe('SEC2-034: a name is never why an approval fails', () => {
  const approve = async (displayName: string, accountKind: 'company' | 'personal' = 'company') => {
    const owner = await makeUser(db, { name: displayName })
    return createTenant({
      displayName,
      slug: slugify(displayName),
      orgType: 'customer',
      jurisdiction: 'TR',
      taxResidency: 'TR',
      registeredAddress: { country: 'TR' },
      ownerUserId: owner,
      ownerRole: 'owner',
      kybTier: 'T0',
      decidedBy: null,
      reason: 'waitlist_approval',
      accountKind,
      admissionBasis: accountKind === 'personal' ? 'personal_email' : 'domain_proof',
    })
  }

  it('"Ömer Yazılım" and "Omer Yazilim" are both approved; the second takes a suffixed slug', async () => {
    expect(slugify('Ömer Yazılım')).toBe(slugify('Omer Yazilim'))
    const first = await approve('Ömer Yazılım')
    const second = await approve('Omer Yazilim')
    expect(first.slug).toBe(slugify('Ömer Yazılım'))
    expect(second.slug).not.toBe(first.slug)
    expect(second.slug.startsWith(`${first.slug}-`)).toBe(true)
    const rows = await db.migrator<{ slug: string }[]>`SELECT slug FROM auth.organization WHERE id IN (${first.organizationId}, ${second.organizationId})`
    expect(rows.map((r) => r.slug).sort()).toEqual([first.slug, second.slug].sort())
  })

  it('a personal account\'s slug is p- and eight hex digits, never the person\'s name', async () => {
    const a = await approve('Deniz Kaya', 'personal')
    const b = await approve('Deniz Kaya', 'personal')
    expect(a.slug).toMatch(/^p-[0-9a-f]{8}$/)
    expect(b.slug).toMatch(/^p-[0-9a-f]{8}$/)
    expect(a.slug).not.toBe(b.slug)
    const [t] = await db.migrator<{ slug: string }[]>`SELECT slug FROM core.tenant WHERE id = ${a.organizationId}`
    expect(t.slug).toBe(a.slug)
  })
})
