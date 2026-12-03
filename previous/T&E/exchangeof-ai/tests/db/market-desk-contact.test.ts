/* The Market's desk contact (W2-L3, BUILD-SPEC §3.3 "Desk contact";
   lib/queries/market/desk-contact.ts), against a clone of the migrated template.

   "Arranged by the T&E desk. Your desk contact is {name}." names the owner of THIS organisation's newest
   open desk lead, else of its newest open deal — and nothing else: no other organisation's
   lead, no closed lead or deal, no email, no role. The read is staff-shaped with the tenant
   filter first (a customer session reads neither `desk.*` nor its colleagues' user rows), and
   read-only.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as in tests/db/c0-reads. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'market_desk_contact'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

let m: typeof import('@/lib/queries/market/desk-contact')

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = await import('@/lib/queries/market/desk-contact')
})

async function lead(tenantId: string, owner: string | null, at: string, status = 'open'): Promise<void> {
  await db.migrator`INSERT INTO desk.lead (tenant_id, side, status, owner_user_id, created_at)
                    VALUES (${tenantId}::uuid, 'buyer', ${status}, ${owner}::uuid, ${at}::timestamptz)`
}

async function deal(tenantId: string, owner: string | null, at: string, closedAt: string | null = null): Promise<void> {
  await db.migrator`INSERT INTO desk.deal (tenant_id, owner_user_id, opened_at, closed_at)
                    VALUES (${tenantId}::uuid, ${owner}::uuid, ${at}::timestamptz, ${closedAt}::timestamptz)`
}

describe('deskContactFor — the desk person on this organisation, by name', () => {
  it('nobody on the desk is null, never a made-up name', async () => {
    const t = await makeTenant(db, { name: 'Quiet Ltd' })
    expect(await m.deskContactFor(t.id)).toBeNull()
  })

  it("the owner of the NEWEST OPEN lead; a closed lead, an unowned one and another organisation's never", async () => {
    const t = await makeTenant(db, { name: 'Lakeshore Test' })
    const other = await makeTenant(db, { name: 'Elsewhere Test' })
    const ruth = await makeUser(db, { name: 'Ruth Adeyemi' })
    const old = await makeUser(db, { name: 'Old Owner' })
    const gone = await makeUser(db, { name: 'Closed Owner' })
    const stranger = await makeUser(db, { name: 'Stranger Owner' })
    await lead(t.id, old, '2026-09-01T09:00:00Z')
    await lead(t.id, ruth, '2026-09-10T09:00:00Z')
    await lead(t.id, gone, '2026-09-12T09:00:00Z', 'converted')
    await lead(t.id, null, '2026-09-13T09:00:00Z')
    await lead(other.id, stranger, '2026-09-14T09:00:00Z')
    expect(await m.deskContactFor(t.id)).toBe('Ruth Adeyemi')
    expect(await m.deskContactFor(other.id)).toBe('Stranger Owner')
  })

  it('an open lead wins over any deal; without one, the owner of the newest open deal', async () => {
    const t = await makeTenant(db, { name: 'Deals Only' })
    const dealer = await makeUser(db, { name: 'Deal Owner' })
    const newer = await makeUser(db, { name: 'Newer Deal Owner' })
    const closed = await makeUser(db, { name: 'Closed Deal Owner' })
    await deal(t.id, dealer, '2026-09-01T09:00:00Z')
    await deal(t.id, newer, '2026-09-05T09:00:00Z')
    await deal(t.id, closed, '2026-09-09T09:00:00Z', '2026-09-10T09:00:00Z')
    expect(await m.deskContactFor(t.id)).toBe('Newer Deal Owner')

    const leadOwner = await makeUser(db, { name: 'Lead Owner' })
    await lead(t.id, leadOwner, '2026-08-01T09:00:00Z')
    expect(await m.deskContactFor(t.id)).toBe('Lead Owner')
  })

  it('returns the name and nothing else, and names only this organisation first in its statement', async () => {
    const t = await makeTenant(db, { name: 'Shape Ltd' })
    const u = await makeUser(db, { name: 'Shape Owner', email: 'shape.owner@example.com' })
    await lead(t.id, u, '2026-09-10T09:00:00Z')
    const name = await m.deskContactFor(t.id)
    expect(name).toBe('Shape Owner')
    expect(typeof name).toBe('string')
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('lib/queries/market/desk-contact.ts', 'utf8')
    // Both halves filter on the tenant as their first predicate; the statement selects the name alone.
    expect(src.match(/where [ld]\.tenant_id = \$\{tenantId\}::uuid/g)).toHaveLength(2)
    expect(src).toMatch(/raw`select u\.name\s/)
  })
})
