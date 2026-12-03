/* "Not entered yet" in the database (0206_commitment_terms_pending.sql; B1-S N-1; plan F5;
   w3-register.md §5.1, §9.1; BUILD-SPEC-W3-7 V5). Proven against a real clone of the migrated
   template, through the doors the application uses (`db.as(role, …)` = lib/db/withSession.ts, and
   lib/actions/register/commitment-core.ts's own save functions on the clone):

     LIST     the CHECK is domain/register/terms.ts `PENDING_TERMS`, key for key — the 18 keys;
              an unknown key is refused (whoever writes it);
     VERIFY   nothing is verified by a colleague in the customer's own session with a term pending
              (0206 §2); compliance's terms check is refused only for a pending SELL term (0209 §1 —
              the exception path without paperwork; tests/db/terms-check-sell-terms.test.ts) — the
              migrator (the seed) aside;
     ASK      no terms check is asked while a SELL term is pending (0206 §3, narrowed by 0209 §2);
     SAVE     the first save marks every key pending and derives the instrument; each one-term save
              writes its column and its clause and removes its key, against the version read; the
              tenant writes the column itself, and the revision records it. */
import { beforeAll, describe, expect, it } from 'vitest'

import { PENDING_TERMS } from '@/domain/register/terms'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeDocument, makeTenant, makeUser, singletonTenant, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'commitment_terms_pending'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  core: typeof import('@/lib/actions/register/commitment-core')
  sql: typeof import('@/lib/queries/register/sql')
}
let m: Mod

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? '?'} ${(err.message ?? '').split(':')[0]}`
  }
}

let customer: TenantRow
let finops: string
let signer: string
let officer: string

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = { core: await import('@/lib/actions/register/commitment-core'), sql: await import('@/lib/queries/register/sql') }
  customer = await makeTenant(db, { kybTier: 'T2', name: 'Northwind Systems' })
  finops = await makeUser(db, { name: 'Sam Lee' })
  signer = await makeUser(db, { name: 'Helen Vasquez' })
  officer = await makeUser(db, { name: 'Compliance Officer' })
  await addMember(db, customer.id, finops, 'finops')
  await addMember(db, customer.id, signer, 'signing_officer')
  await addMember(db, (await singletonTenant(db, 'te_staff')).id, officer, 'compliance')
})

const ctx = (userId: string) =>
  ({ tenantId: customer.id, userId, orgType: 'customer', role: 'finops', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 3, kybTier: 'T2' }) as never

const asTenant = <T>(userId: string, fn: (tx: Sql) => Promise<T>) => db.as('app_tenant', { tenantId: customer.id, userId, roleSlug: 'finops' }, fn)

/** A commitment of the customer entered by finops, with an Order Form, and `pending` terms. */
async function commitment(pending: readonly string[] = []): Promise<string> {
  const doc = await makeDocument(db, customer.id, 'order_form')
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, source_document_id, terms_pending)
    VALUES (${customer.id}, 'openai', 'prepaid_credit', 'OpenAI prepaid credits 2026', 90000, 'USD', '2026-03-01', '2027-01-10', ${doc},
            ${pending as string[]}::text[])
    RETURNING id::text AS id`
  await db.migrator`UPDATE register.commitment_revision SET changed_by = ${finops} WHERE commitment_id = ${row.id} AND version = 0`
  return row.id
}

const pendingOf = async (c: string) => (await db.migrator<{ p: string[] }[]>`SELECT terms_pending AS p FROM register.commitment WHERE id = ${c}`)[0].p

describe('LIST — the CHECK is PENDING_TERMS', () => {
  it('names exactly the eighteen keys of domain/register/terms.ts', async () => {
    const [d] = await db.migrator<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'commitment_terms_pending_known'`
    const keys = [...d.def.matchAll(/'([a-z_]+)'::text/g)].map((x) => x[1])
    expect([...keys].sort()).toEqual([...PENDING_TERMS].sort())
    expect(keys).toHaveLength(18)
  })

  it('refuses a key that is not a term, from the migrator too', async () => {
    expect(await failure(commitment(['model_lock']))).toMatch(/^23514 /)
    expect(await failure(commitment(['amount']))).toMatch(/^23514 /)
  })
})

describe('VERIFY — nothing is verified with a term pending', () => {
  it('a colleague in the customer’s own session: `terms_not_entered`', async () => {
    const c = await commitment(['rollover'])
    expect(await failure(asTenant(signer, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${signer}, verified_at = ops.now() WHERE id = ${c}`))).toBe('23514 terms_not_entered')
    // Entered, it verifies.
    await asTenant(finops, (tx) => tx`UPDATE register.commitment SET terms_pending = array_remove(terms_pending, 'rollover') WHERE id = ${c}`)
    expect(await failure(asTenant(signer, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${signer}, verified_at = ops.now() WHERE id = ${c}`))).toBeNull()
  })

  it('compliance’s terms check, with a SELL term pending: `terms_not_entered` (0209)', async () => {
    const c = await commitment()
    const [r] = await asTenant(finops, (tx) => tx<{ id: string }[]>`
      INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by)
      VALUES (${customer.id}, ${c}, 1, ${finops}) RETURNING id::text AS id`)
    // A term reopened under an open request (only the migrator can leave the request open across it).
    await db.migrator`ALTER TABLE register.commitment DISABLE TRIGGER commitment_supersedes_terms_check`
    try {
      await db.migrator`UPDATE register.commitment SET terms_pending = ARRAY['portable', 'model_locked']::text[] WHERE id = ${c}`
    } finally {
      await db.migrator`ALTER TABLE register.commitment ENABLE TRIGGER commitment_supersedes_terms_check`
    }
    await db.migrator`UPDATE register.verification_request SET commitment_version = 2 WHERE id = ${r.id}`
    expect(
      await failure(db.as('app_compliance', { userId: officer, roleSlug: 'compliance' }, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${c}`)),
    ).toBe('23514 terms_not_entered')
  })

  it('the migrator (the seed) is not a session with a second human, and is exempt', async () => {
    const c = await commitment(['rollover'])
    expect(await failure(db.migrator`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${signer}, verified_at = ops.now() WHERE id = ${c}`)).toBeNull()
  })
})

describe('ASK — no terms check while a SELL term is pending (0209)', () => {
  it('`terms_not_entered`, after `already_verified`', async () => {
    const c = await commitment(['termination_fee', 'committed_rate'])
    expect(await failure(asTenant(finops, (tx) => tx`
      INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by)
      VALUES (${customer.id}, ${c}, 1, ${finops})`))).toBe('23514 terms_not_entered')
  })
})

describe('SAVE — the seven basics, then one term at a time', () => {
  it('the first save marks every term pending, derives the instrument, and names its person as revision 0', async () => {
    const doc = await makeDocument(db, customer.id, 'order_form')
    const basics = m.core.CommitmentBasicsSchema.parse({
      label: 'OpenAI prepaid credits 2026', provider: 'openai', kind: 'prepaid_credit', amount: '90000.00', currency: 'USD',
      startsOn: '2026-03-01', endsOn: '2027-01-10', documentId: doc,
      clauseRefs: { amount: { page: 2, quote: 'USD 90,000 payable in advance', unknown: false }, ends_on: { page: null, quote: null, unknown: true } },
    })
    const saved = await m.sql.asRegisterTenant(ctx(finops), (tx) => m.core.saveBasicsIn(tx, customer.id, basics))
    expect(saved).toMatchObject({ created: true, version: 1 })
    expect([...saved.pending].sort()).toEqual([...PENDING_TERMS].sort())
    const [row] = await db.migrator<{ instrument: string | null; source_document_id: string; clause_refs: Record<string, unknown> }[]>`
      SELECT instrument::text AS instrument, source_document_id::text AS source_document_id, clause_refs FROM register.commitment WHERE id = ${saved.id}`
    expect(row).toMatchObject({ instrument: 'openai_gc', source_document_id: doc })
    expect(row.clause_refs).toEqual({ amount: { document_id: doc, page: 2, quote: 'USD 90,000 payable in advance' }, ends_on: { unknown: true } })
    const [rev0] = await db.migrator<{ changed_by: string }[]>`SELECT changed_by::text AS changed_by FROM register.commitment_revision WHERE commitment_id = ${saved.id} AND version = 0`
    expect(rev0.changed_by).toBe(finops)
  })

  it('another organisation’s document is not this commitment’s Order Form', async () => {
    const elsewhere = await makeTenant(db, { kybTier: 'T2' })
    const doc = await makeDocument(db, elsewhere.id, 'order_form')
    const basics = m.core.CommitmentBasicsSchema.parse({
      label: 'Borrowed Order Form', provider: 'openai', kind: 'prepaid_credit', amount: '1000.00', currency: 'USD',
      startsOn: '2026-03-01', endsOn: '2027-01-10', documentId: doc, clauseRefs: { amount: { page: 1, quote: 'x', unknown: false }, ends_on: { page: 1, quote: 'y', unknown: false } },
    })
    await expect(m.sql.asRegisterTenant(ctx(finops), (tx) => m.core.saveBasicsIn(tx, customer.id, basics))).rejects.toThrow('document_not_found')
  })

  it('one term: its column, its clause, its key removed — against the version read; a revision records it', async () => {
    const c = await commitment([...PENDING_TERMS])
    const read = m.core.termValueFrom('rollover', { value: 'forfeit' })
    if (!read.ok) throw new Error('rollover reads')
    const saved = await m.sql.asRegisterTenant(ctx(finops), async (tx) => {
      const locked = await m.core.lockForTermIn(tx, c, 1)
      return m.core.saveTermIn(tx, c, 'rollover', read.value, { page: 2, quote: 'Unused Committed Spend shall not carry forward', unknown: false }, locked)
    })
    expect(saved).toMatchObject({ version: 2, reopened: false })
    expect(saved.pending).not.toContain('rollover')
    expect(saved.pending).toHaveLength(17)
    const [row] = await db.migrator<{ rollover: string; clause: Record<string, unknown> }[]>`
      SELECT rollover::text AS rollover, clause_refs -> 'rollover' AS clause FROM register.commitment WHERE id = ${c}`
    expect(row.rollover).toBe('forfeit')
    expect(row.clause).toMatchObject({ page: 2, quote: 'Unused Committed Spend shall not carry forward' })
    const [rev] = await db.migrator<{ before: string[]; after: string[]; changed_by: string }[]>`
      SELECT before -> 'terms_pending' AS before, after -> 'terms_pending' AS after, changed_by::text AS changed_by
        FROM register.commitment_revision WHERE commitment_id = ${c} AND version = 1`
    expect(rev.changed_by).toBe(finops)
    expect(rev.before).toContain('rollover')
    expect(rev.after).not.toContain('rollover')
    // The screen that still says version 1 is stale now.
    await expect(m.sql.asRegisterTenant(ctx(finops), (tx) => m.core.lockForTermIn(tx, c, 1))).rejects.toThrow('commitment_changed')
  })

  it('every pending term saves through its own column (the whole flow, then nothing is pending)', async () => {
    const c = await commitment([...PENDING_TERMS])
    const POSTS: Record<string, { value?: string; unit?: string; currency?: string; models?: string }> = {
      committed_rate: { value: '0.0240', unit: 'per_million_dtok', currency: 'USD' },
      min_draw_per_period: { value: '5000.00' },
      overage_rate_basis: { value: 'contracted' },
      termination_fee: { value: '25000.00' },
      rollover: { value: 'forfeit' },
      true_up_right: { value: 'unknown' },
      early_cancel_terms: { value: 'No termination for convenience.' },
      model_locked: { value: 'yes', models: 'gpt-5.6, gpt-5.6-mini' },
      exchangeable: { value: 'no' },
      final_exchange_used: { value: 'no' },
      exchange_policy_cliff: { value: '2027-02-01' },
      economic_structure: { value: 'prepaid' },
      dedicated_hardware: { value: 'no' },
      region: { value: 'us-east' },
      data_class: { value: 'D2' },
      scope_changeable: { value: 'no' },
      portable: { value: 'yes' },
      promotional: { value: 'no' },
    }
    let version = 1
    for (const field of PENDING_TERMS) {
      const read = m.core.termValueFrom(field, POSTS[field])
      expect(read.ok, field).toBe(true)
      if (!read.ok) continue
      const saved = await m.sql.asRegisterTenant(ctx(finops), async (tx) => m.core.saveTermIn(tx, c, field, read.value, undefined, await m.core.lockForTermIn(tx, c, version)))
      version = saved.version
    }
    expect(await pendingOf(c)).toEqual([])
    const [row] = await db.migrator<Record<string, unknown>[]>`
      SELECT committed_rate::text AS committed_rate, termination_fee_currency::text AS fee_currency, locked_models, model_locked, portable, true_up_right
        FROM register.commitment WHERE id = ${c}`
    expect(row).toMatchObject({ committed_rate: '0.0240000000', fee_currency: 'USD', locked_models: ['gpt-5.6', 'gpt-5.6-mini'], model_locked: true, portable: true, true_up_right: null })
  })
})
