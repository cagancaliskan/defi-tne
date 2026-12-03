/* What the commitment page reads beside the row (lib/queries/register/record.ts; W3-L2, 26 Sep 2026;
   w3-register.md §4.2–§4.3). Proven on a clone of the migrated template, through the page's own
   door (`asRegisterTenant`, the organisation's tenant session):

     PENDING  the terms still "Not entered yet" come back as stored (0206), and none for a
              commitment entered in full;
     NAMES    the people who changed its terms, by id — members of this organisation only: a
              staff actor (our terms check) resolves to no name, so the page never shows one;
     REF      the reference a verification filed, when there is one;
     RLS      another organisation's commitment is no row at all. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeDocument, makeTenant, makeUser, singletonTenant, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'commitment_record'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

let record: typeof import('@/lib/queries/register/record')
let customer: TenantRow
let other: TenantRow
let finops: string
let officer: string

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  record = await import('@/lib/queries/register/record')
  customer = await makeTenant(db, { kybTier: 'T2', name: 'Northwind Systems' })
  other = await makeTenant(db, { kybTier: 'T2', name: 'Lakeshore Analytics' })
  finops = await makeUser(db, { name: 'Sam Lee' })
  officer = await makeUser(db, { name: 'Compliance Officer' })
  await addMember(db, customer.id, finops, 'finops')
  await addMember(db, (await singletonTenant(db, 'te_staff')).id, officer, 'compliance')
})

const ctx = (tenantId: string) =>
  ({ tenantId, userId: finops, orgType: 'customer', role: 'finops', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 1, kybTier: 'T2' }) as never

async function commitment(tenantId: string, pending: readonly string[], by: string): Promise<string> {
  const doc = await makeDocument(db, tenantId, 'order_form')
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, source_document_id, terms_pending)
    VALUES (${tenantId}, 'openai', 'prepaid_credit', 'OpenAI prepaid credits 2026', 90000, 'USD', '2026-03-01', '2027-01-10', ${doc},
            ${pending as string[]}::text[])
    RETURNING id::text AS id`
  await db.migrator`UPDATE register.commitment_revision SET changed_by = ${by} WHERE commitment_id = ${row.id} AND version = 0`
  return row.id
}

describe('recordFacts: what the commitment page reads beside the row', () => {
  it('returns the terms not entered yet, as stored, and none for a record entered in full', async () => {
    const pending = await commitment(customer.id, ['committed_rate', 'region'], finops)
    const full = await commitment(customer.id, [], finops)
    expect((await record.recordFacts(ctx(customer.id), pending))?.termsPending.sort()).toEqual(['committed_rate', 'region'])
    expect((await record.recordFacts(ctx(customer.id), full))?.termsPending).toEqual([])
  })

  it('names the members who changed its terms, and never a staff actor', async () => {
    const ours = await record.recordFacts(ctx(customer.id), await commitment(customer.id, [], finops))
    expect(ours?.names.get(finops)).toBe('Sam Lee')
    const staff = await record.recordFacts(ctx(customer.id), await commitment(customer.id, [], officer))
    expect(staff?.names.has(officer)).toBe(false)
    expect(staff?.names.size).toBe(0)
  })

  it('carries the reference a verification filed, when there is one', async () => {
    const id = await commitment(customer.id, [], finops)
    expect((await record.recordFacts(ctx(customer.id), id))?.marketReferenceId).toBeNull()
    const [ref] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.commitment_reference (tenant_id, commitment_id, commitment_version, market_reference_id)
      VALUES (${customer.id}, ${id}, 1, gen_random_uuid()) RETURNING market_reference_id::text AS id`
    expect((await record.recordFacts(ctx(customer.id), id))?.marketReferenceId).toBe(ref?.id)
  })

  it("answers another organisation's commitment, and a malformed id, as nothing", async () => {
    const theirs = await commitment(other.id, ['region'], finops)
    expect(await record.recordFacts(ctx(customer.id), theirs)).toBeNull()
    expect(await record.recordFacts(ctx(customer.id), 'not-a-uuid')).toBeNull()
  })
})
