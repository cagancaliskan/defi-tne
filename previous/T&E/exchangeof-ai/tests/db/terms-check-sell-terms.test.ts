/* The exception path without paperwork, in the database (0209_terms_check_sell_terms_only.sql;
   founder 9 Oct 2026; Round 3 · Stage 5 lane D). Proven against a real clone of the migrated
   template, through the doors the application uses (`db.as(role, …)` = lib/db/withSession.ts):

     LIST     the two functions name exactly domain/register/terms.ts `SELL_TERMS`;
     ASK      a terms check is asked once the committed rate and the model lock are entered — the
              other sixteen terms may still be "Not entered yet"; a pending sell term is refused
              (`terms_not_entered`), and so is a missing Order Form (the database's
              `commitment_unevidenced`, the customer's `order_form_required`) — the one place the
              Order Form is required;
     VERIFY   compliance's confirm verifies with other terms pending, files the one reference and
              closes the request; with a sell term pending it is refused; a colleague in the
              customer's own session still waits for EVERY term (0206, unchanged);
     EDIT     entering a pending term later is an edit: it re-opens the record (0205);
     READ     `termsCheckView`, `colleagueVerifiers` and the ask's refusal order
              (lib/queries/register/terms-check.ts) point the seller at us, never at a colleague
              who would be refused. */
import { beforeAll, describe, expect, it } from 'vitest'

import { PENDING_TERMS, SELL_TERMS } from '@/domain/register/terms'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeDocument, makeTenant, makeUser, singletonTenant, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'terms_check_sell_terms'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = { view: typeof import('@/lib/queries/register/terms-check'); sql: typeof import('@/lib/queries/register/sql') }
let m: Mod

/** The message a statement fails with (its head, before the colon) and its SQLSTATE; null when it commits. */
async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? '?'} ${(err.message ?? '').split(':')[0]}`
  }
}

/** Every term but the two sell terms: what a seller with the basics and the sell terms leaves pending. */
const DETAILS = PENDING_TERMS.filter((k) => !(SELL_TERMS as readonly string[]).includes(k))

let customer: TenantRow
let staffOrg: TenantRow
let owner: string // entered the terms
let colleague: string // a confirmed signer who authored nothing
let officer: string // compliance

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = { view: await import('@/lib/queries/register/terms-check'), sql: await import('@/lib/queries/register/sql') }
  customer = await makeTenant(db, { kybTier: 'T2', name: 'Demir Yazılım' })
  staffOrg = await singletonTenant(db, 'te_staff')
  owner = await makeUser(db, { name: 'Ayşe Demir' })
  colleague = await makeUser(db, { name: 'Can Öz' })
  officer = await makeUser(db, { name: 'Compliance Officer' })
  await addMember(db, customer.id, owner, 'owner')
  await addMember(db, customer.id, colleague, 'signing_officer')
  await addMember(db, staffOrg.id, officer, 'compliance')
})

/** An unverified commitment of the customer entered by the owner, version 1, with `pending`
 *  terms still "Not entered yet" and (unless `evidenced: false`) an Order Form. */
async function commitment(pending: readonly string[], o: { evidenced?: boolean } = {}): Promise<string> {
  const doc = o.evidenced === false ? null : await makeDocument(db, customer.id, 'order_form')
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, source_document_id,
                                     committed_rate, committed_rate_unit, committed_rate_currency, instrument, model_locked, terms_pending)
    VALUES (${customer.id}, 'anthropic'::register.provider_kind, 'spend_minimum', 'Anthropic minimum 2026–27', 250000, 'USD',
            '2026-01-01', '2027-12-31', ${doc}, '12.5000000000', 'per_mtok', 'USD', 'anthropic_pt'::market.instrument_kind, false,
            ${pending as string[]}::text[])
    RETURNING id::text AS id`
  await db.migrator`UPDATE register.commitment_revision SET changed_by = ${owner} WHERE commitment_id = ${row.id} AND version = 0`
  return row.id
}

const asTenant = <T>(userId: string, fn: (tx: Sql) => Promise<T>, roleSlug = 'owner') => db.as('app_tenant', { tenantId: customer.id, userId, roleSlug }, fn)
const asCompliance = <T>(fn: (tx: Sql) => Promise<T>) => db.as('app_compliance', { userId: officer, roleSlug: 'compliance' }, fn)

const ask = (c: string, version = 1) =>
  asTenant(owner, async (tx) => (await tx<{ id: string }[]>`
    INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by)
    VALUES (${customer.id}, ${c}, ${version}, ${owner}) RETURNING id::text AS id`)[0].id)

/** The whole compliance confirm, as lib/actions/compliance/terms-check.ts runs it. */
const confirm = (c: string, r: string) =>
  asCompliance(async (tx) => {
    await tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${c}`
    await tx`UPDATE register.verification_request SET state = 'verified', decided_by = ${officer}, decided_at = ops.now() WHERE id = ${r}`
    return (await tx<{ ref: string | null }[]>`SELECT register.record_observed_bilateral_assisted(${r})::text AS ref`)[0].ref
  })

const row = async (c: string) =>
  (await db.migrator<{ q: string; by: string | null; v: number; pending: string[] }[]>`
    SELECT data_quality::text AS q, verified_by::text AS by, version AS v, terms_pending AS pending FROM register.commitment WHERE id = ${c}`)[0]

describe('LIST — the two functions name SELL_TERMS', () => {
  it.each(['register.assert_terms_complete()', 'register.assert_verification_request()'])('%s', async (fn) => {
    const [f] = await db.migrator<{ src: string }[]>`SELECT prosrc AS src FROM pg_proc WHERE oid = ${fn}::regprocedure`
    const lists = [...f.src.matchAll(/ARRAY\[([^\]]+)\]::text\[\]/g)].map((x) => [...x[1].matchAll(/'([a-z_]+)'/g)].map((k) => k[1]))
    expect(lists.length).toBeGreaterThan(0)
    for (const keys of lists) expect(keys).toEqual([...SELL_TERMS])
  })
})

describe('ASK — the two sell terms and the Order Form, nothing else', () => {
  it('is written open with every other term still "Not entered yet"', async () => {
    const c = await commitment(DETAILS)
    const r = await ask(c)
    const [req] = await db.migrator<{ state: string; party: string }[]>`SELECT state, party_name AS party FROM register.verification_request WHERE id = ${r}`
    expect(req).toEqual({ state: 'open', party: 'Demir Yazılım' })
    expect((await row(c)).pending).toHaveLength(16)
  })

  it.each([['committed_rate'], ['model_locked']])('a pending %s is `terms_not_entered`', async (sell) => {
    const c = await commitment([sell, 'rollover'])
    expect(await failure(ask(c))).toBe('23514 terms_not_entered')
  })

  it('no Order Form is refused (the database’s word: `commitment_unevidenced`)', async () => {
    const c = await commitment(DETAILS, { evidenced: false })
    expect(await failure(ask(c))).toBe('23514 commitment_unevidenced')
  })

  it('the sell terms come before the Order Form, as in `askRefusalOf`', async () => {
    const c = await commitment(['model_locked'], { evidenced: false })
    expect(await failure(ask(c))).toBe('23514 terms_not_entered')
  })
})

describe('VERIFY — our check compares the sell terms; a colleague still checks every term', () => {
  it('compliance confirms with the details pending: verified by the staff person, the request closed, one reference', async () => {
    const c = await commitment(DETAILS)
    const r = await ask(c)
    expect(await confirm(c, r)).not.toBeNull()
    expect(await row(c)).toMatchObject({ q: 'verified', by: officer, v: 2 })
    expect((await row(c)).pending).toHaveLength(16)
    const [req] = await db.migrator<{ state: string; by: string }[]>`SELECT state, decided_by::text AS by FROM register.verification_request WHERE id = ${r}`
    expect(req).toEqual({ state: 'verified', by: officer })
  })

  it('a sell term reopened under the open request: compliance is refused `terms_not_entered`', async () => {
    const c = await commitment(DETAILS)
    const r = await ask(c)
    // Only the migrator can leave the request open across the edit.
    await db.migrator`ALTER TABLE register.commitment DISABLE TRIGGER commitment_supersedes_terms_check`
    try {
      await db.migrator`UPDATE register.commitment SET terms_pending = terms_pending || ARRAY['committed_rate']::text[] WHERE id = ${c}`
    } finally {
      await db.migrator`ALTER TABLE register.commitment ENABLE TRIGGER commitment_supersedes_terms_check`
    }
    await db.migrator`UPDATE register.verification_request SET commitment_version = 2 WHERE id = ${r}`
    expect(await failure(confirm(c, r))).toBe('23514 terms_not_entered')
    expect((await row(c)).q).toBe('unverified')
  })

  it('a colleague in the customer’s own session still waits for every term (0206)', async () => {
    const c = await commitment(['rollover'])
    const verify = () => asTenant(colleague, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${colleague}, verified_at = ops.now() WHERE id = ${c}`, 'signing_officer')
    expect(await failure(verify())).toBe('23514 terms_not_entered')
    await asTenant(owner, (tx) => tx`UPDATE register.commitment SET rollover = 'forfeit', terms_pending = array_remove(terms_pending, 'rollover') WHERE id = ${c}`)
    expect(await failure(verify())).toBeNull()
    expect((await row(c)).q).toBe('verified')
  })
})

describe('EDIT — entering a pending term later is an edit', () => {
  it('it re-opens the record our check verified (0205); kept verified, it is refused', async () => {
    const c = await commitment(DETAILS)
    await confirm(c, await ask(c))
    expect(
      await failure(asTenant(owner, (tx) => tx`UPDATE register.commitment SET rollover = 'forfeit', terms_pending = array_remove(terms_pending, 'rollover') WHERE id = ${c}`)),
    ).toBe('42501 verification_reopens')
    expect(
      await failure(
        asTenant(owner, (tx) => tx`
          UPDATE register.commitment SET rollover = 'forfeit', terms_pending = array_remove(terms_pending, 'rollover'),
                 data_quality = 'unverified', verified_by = NULL, verified_at = NULL
           WHERE id = ${c}`),
      ),
    ).toBeNull()
    expect(await row(c)).toMatchObject({ q: 'unverified', by: null })
    expect((await row(c)).pending).toHaveLength(15)
  })
})

describe('READ — the seller is pointed at us, never at a colleague who would be refused', () => {
  it('termsCheckView: no colleagues while a term is pending; the confirmed colleague once all are entered', async () => {
    const details = await commitment(DETAILS)
    const whole = await commitment([])
    const v = await m.view.termsCheckView(customer.id, [details, whole])
    expect(v.get(details)).toMatchObject({ state: 'none', colleagues: [] })
    expect(v.get(whole)).toMatchObject({ state: 'none', colleagues: [{ userId: colleague, name: 'Can Öz' }] })
    expect(await m.view.colleagueVerifiers(customer.id, details)).toEqual([])
    expect(await m.view.colleagueVerifiers(customer.id, whole)).toEqual([{ userId: colleague, name: 'Can Öz' }])
  })

  it('standingFactsIn + askRefusalOf: details pending may ask; a sell term pending or no Order Form may not', async () => {
    const WHO = { holdsVerb: true, tier: 'T2' as const }
    const ctx = { tenantId: customer.id, userId: owner, orgType: 'customer', role: 'owner', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, kybTier: 'T2' } as never
    const facts = (c: string) => m.sql.asRegisterTenant(ctx, (tx) => m.view.standingFactsIn(tx, c, owner))
    const details = await facts(await commitment(DETAILS))
    expect(details).toMatchObject({ pending: 16, sellPending: [] })
    expect(m.view.askRefusalOf(details!, WHO)).toBeNull()
    // A colleague's verify still waits for every term.
    expect(m.view.verifyRefusalOf(details!, WHO, { atSubmit: false })).toBe('terms_not_entered')
    const sell = await facts(await commitment(['model_locked', 'rollover', 'committed_rate']))
    expect(sell).toMatchObject({ pending: 3, sellPending: ['committed_rate', 'model_locked'] })
    expect(m.view.askRefusalOf(sell!, WHO)).toBe('terms_not_entered')
    const bare = await facts(await commitment(DETAILS, { evidenced: false }))
    expect(m.view.askRefusalOf(bare!, WHO)).toBe('order_form_required')
  })
})
