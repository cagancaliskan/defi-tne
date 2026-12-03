/* A one-person company for the journeys — created, and removed again (DECISIONS-SPEC J12; W2-L6).

   No solo or personal tenant enters the shared seed: new seeded customers move the k-rule counts
   (0045), the provider briefing, the goldens and every existing shot. So the terms-check and solo
   journeys make their own, and take it away when they are done:

     Demir Yazılım — a customer company, TR, admitted on the registry path, at the tier the
     journey asks for; Ayşe Demir its only member, an owner holding `sign` and `buy` on her own
     sign-up declaration (`basis = 'sole_member'`, 0105) — so nobody else can verify her terms;
     with, when asked, one unverified commitment she entered, whose Order Form is on file (a real
     PDF in the mock blob store, so "Open the Order Form" downloads bytes) — entered in full, or,
     with `termsPending`, as the seven-field save leaves it: every other term "Not entered yet"
     (0206 `terms_pending`, domain/register/terms.ts `PENDING_TERMS`; W3-L3, A3 R4).

   Everything is written as the cluster superuser (the seed's footing: the integrity triggers treat
   it as the migrator), with the business clock the walkthrough pins. `removeOnePerson` deletes
   every row that names the tenant — its chain, its requests, the index reference a confirmed
   terms check filed, its mail — with the integrity triggers off for that one transaction
   (`session_replication_role = replica`, the tests/db fixture footing), so the append-only rows a
   journey wrote go with the tenant they belong to. The staff chain keeps its own rows.

   Each journey project (en, tr) makes its own, with the locale in the address and the slug, so the
   two never meet. */
import 'dotenv/config'
import { createHash } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import postgres from 'postgres'

import { PENDING_TERMS } from '../../domain/register/terms'
import { PASSWORD } from './auth'

type Sql = ReturnType<typeof postgres>

export type OnePerson = {
  tenantId: string
  userId: string
  email: string
  name: string
  org: string
  /** The unverified commitment with its Order Form, when asked for. */
  commitmentId: string | null
  commitmentLabel: string | null
}

export type OnePersonOptions = {
  locale: 'en' | 'tr'
  /** T0 is day one; T2 can sell. */
  tier?: 'T0' | 'T1' | 'T2'
  /** One unverified commitment Ayşe entered, its Order Form on file. */
  commitment?: boolean
  /** The finality acknowledgement and a trusted payout account — a seller who can list. */
  sellerReady?: boolean
  /** A forecast that says the commitment will likely go partly unused: a sell prospect, which
   *  is where Home offers the terms check (J34). Needs `commitment`. */
  prospect?: boolean
  /** The commitment as the seven-field save leaves it: the basics and the Order Form entered,
   *  every other term "Not entered yet" — so the record's one button is Finish the terms and
   *  nothing is verified, checked or listed (plan F5). A list names the terms still pending
   *  instead (a flow part-way through). Needs `commitment`. */
  termsPending?: boolean | readonly string[]
}

export const ONE_PERSON = { name: 'Ayşe Demir', org: 'Demir Yazılım', label: 'Azure reservation 2026–27' } as const

/** The smallest well-formed PDF: what a checker downloads. */
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
)

function superuser(): Sql {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('e2e/fixtures/one-person: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  return postgres(url, { max: 1, prepare: false, onnotice: () => {} })
}

export function onePersonEmail(locale: 'en' | 'tr'): string {
  return `ayse-${locale}@demir-yazilim.example`
}

export async function createOnePerson(o: OnePersonOptions): Promise<OnePerson> {
  const email = onePersonEmail(o.locale)
  const slug = `demir-yazilim-${o.locale}`
  const passwordHash = await hashPassword(PASSWORD)
  const sql = superuser()
  try {
    // A run that died before its teardown left one behind: start clean.
    const stale = await sql<{ id: string }[]>`SELECT id::text AS id FROM core.tenant WHERE slug = ${slug}`
    if (stale[0]) await removeWith(sql, stale[0].id, email)

    return (await sql.begin(async (tx) => {
      const t = tx as unknown as Sql
      await t`SELECT set_config('app.env', 'dev', true)`
      const [org] = await t<{ id: string }[]>`
        INSERT INTO auth.organization (name, slug, created_at) VALUES (${ONE_PERSON.org}, ${slug}, ops.now()) RETURNING id::text AS id`
      await t`
        INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address,
                                 registration_number, primary_timezone, account_kind, admission_basis, created_at)
        VALUES (${org.id}, ${slug}, ${ONE_PERSON.org}, 'customer', ${o.tier ?? 'T0'}::core.kyb_tier, 'TR', 'TR',
                ${t.json({ line1: 'Levent Cd. 1', city: 'İstanbul', country: 'TR' })}, ${`REG-DEMIR-${o.locale.toUpperCase()}`},
                'Europe/Istanbul', 'company', 'representative_check', ops.now())`
      const [user] = await t<{ id: string }[]>`
        INSERT INTO auth."user" (name, email, email_verified, status, locale, created_at, updated_at)
        VALUES (${ONE_PERSON.name}, ${email}, true, 'active', ${o.locale}, ops.now(), ops.now()) RETURNING id::text AS id`
      await t`
        INSERT INTO auth.account (account_id, provider_id, user_id, password, created_at, updated_at)
        VALUES (${user.id}, 'credential', ${user.id}, ${passwordHash}, ops.now(), ops.now())`
      await t`INSERT INTO auth.member (organization_id, user_id, role, created_at) VALUES (${org.id}, ${user.id}, 'owner', ops.now())`
      // D7: the only member acts for the company from approval, on her own declaration.
      for (const authority of ['sign', 'buy']) {
        await t`
          INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by, basis)
          VALUES (${org.id}, ${user.id}, ${authority}, ${user.id}, 'sole_member')`
      }
      if (o.sellerReady) {
        await t`
          INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by, signed_at, ip)
          VALUES (${org.id}, 'finality'::core.acknowledgement_kind, 'v1', ${user.id}, ops.now(), '203.0.113.10'::inet)`
        await t`
          INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at, active)
          VALUES (${org.id}, ${`acct_${slug}`}, ${ONE_PERSON.org}, 'TR', ops.now(), ops.now(), true)`
      }

      let commitmentId: string | null = null
      if (o.commitment) {
        const storageKey = `fixture/one-person/${org.id}/order-form`
        const blob = { sha: createHash('sha256').update(PDF).digest('hex') }
        await t`
          INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size, created_at)
          VALUES (${storageKey}, ${PDF}, 'application/pdf', ${blob.sha}, ${PDF.byteLength}, ops.now())
          ON CONFLICT (storage_key) DO NOTHING`
        const [doc] = await t<{ id: string }[]>`
          INSERT INTO core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
          VALUES (${org.id}, 'order_form', ${storageKey}, ${blob.sha}, ${PDF.byteLength}, 'application/pdf', ${user.id}) RETURNING id::text AS id`
        // `termsPending`: what `saveBasicsIn` writes on a first save — every term not entered yet (0206).
        // Round 3 (gate, 10 Oct 2026): the commitment is an AZURE reservation. The Round 3 demo set
        // carries one consent authority, Azure's (db/seed/tenants.ts AUTHORITIES), so an Anthropic
        // commitment is refused `authority_unknown` before its rate is looked at — Home drew no row for
        // it and Sell never reached `committed_rate_out_of_range`. At 12.5 against the list rate of
        // 150 per PTU-month the committed rate is still far under the sanity band.
        const asked = o.termsPending ?? false
        const pending = typeof asked === 'boolean' ? (asked ? [...PENDING_TERMS] : []) : PENDING_TERMS.filter((k) => asked.includes(k))
        const [c] = await t<{ id: string }[]>`
          INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, source_document_id,
                                           committed_rate, committed_rate_unit, committed_rate_currency, economic_structure, instrument, region, data_class,
                                           terms_pending)
          VALUES (${org.id}, 'azure_foundry'::register.provider_kind, 'reserved_throughput', ${ONE_PERSON.label}, 250000, 'USD',
                  (ops.now() - interval '60 days')::date, (ops.now() + interval '300 days')::date, ${doc.id},
                  12.5, 'per_ptu_month', 'USD', 'prepaid'::market.economic_structure, 'azure_ptu'::market.instrument_kind, 'westeurope', 'D2',
                  ${pending}::text[])
          RETURNING id::text AS id`
        // Ayşe entered it: its creation marker names her, so no colleague can verify it (16 §4.4).
        await t`UPDATE register.commitment_revision SET changed_by = ${user.id} WHERE commitment_id = ${c.id} AND version = 0`
        commitmentId = c.id
        if (o.prospect) {
          await t`
            INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, stranded_p10, stranded_p50, stranded_p90, p_strand, quality)
            VALUES (${org.id}, ${c.id}, ops.today(), 300, 12000, 18400, 26000, 0.7200, 'medium'::register.forecast_quality)`
        }
      }

      return {
        tenantId: org.id,
        userId: user.id,
        email,
        name: ONE_PERSON.name,
        org: ONE_PERSON.org,
        commitmentId,
        commitmentLabel: o.commitment ? ONE_PERSON.label : null,
      }
    })) as OnePerson
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** Every row that names the tenant, then the tenant, the person and the organisation. */
async function removeWith(sql: Sql, tenantId: string, email: string): Promise<void> {
  await sql.begin(async (tx) => {
    const t = tx as unknown as Sql
    await t`SET LOCAL session_replication_role = replica`
    // The index reference a confirmed terms check filed, and its link.
    await t`DELETE FROM index.market_reference WHERE contributor_tenant_id = ${tenantId}`
    const tables = await t<{ q: string }[]>`
      SELECT format('%I.%I', c.table_schema, c.table_name) AS q
        FROM information_schema.columns c
        JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name AND tb.table_type = 'BASE TABLE'
       WHERE c.column_name = 'tenant_id'
         AND c.table_schema IN ('core', 'register', 'desk', 'market', 'compliance', 'ledger', 'ops')`
    for (const { q } of tables) await t.unsafe(`DELETE FROM ${q} WHERE tenant_id = $1`, [tenantId])
    await t`DELETE FROM ops.audit_chain_head WHERE chain_key = ${tenantId}`
    await t`DELETE FROM ops.outbox_message WHERE lower(to_address) = lower(${email})`
    await t`DELETE FROM mock.blob WHERE storage_key LIKE ${`fixture/one-person/${tenantId}/%`}`
    const users = await t<{ id: string }[]>`SELECT id::text AS id FROM auth."user" WHERE lower(email) = lower(${email})`
    for (const u of users) {
      await t`DELETE FROM auth.session WHERE user_id = ${u.id}`
      await t`DELETE FROM auth.account WHERE user_id = ${u.id}`
      await t`DELETE FROM auth.member WHERE user_id = ${u.id}`
      await t`DELETE FROM auth."user" WHERE id = ${u.id}`
    }
    await t`DELETE FROM auth.member WHERE organization_id = ${tenantId}`
    await t`DELETE FROM core.tenant WHERE id = ${tenantId}`
    await t`DELETE FROM auth.organization WHERE id = ${tenantId}`
  })
}

export async function removeOnePerson(p: Pick<OnePerson, 'tenantId' | 'email'>): Promise<void> {
  const sql = superuser()
  try {
    await removeWith(sql, p.tenantId, p.email)
  } finally {
    await sql.end({ timeout: 5 })
  }
}
