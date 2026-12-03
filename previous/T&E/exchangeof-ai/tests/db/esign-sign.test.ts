/* 0053 core.esign_* — the first-party e-signature and its rules, 0212 register.probe_receipt, and 1206's copies
   (Round 4 · Part 3 · Stage A, lane L5; plan "PART 3", "First-party e-signature" and deviation 7; ADR-0017 §3 decision 8;
   CONNECT LIST row 23 — this file is its sandbox proof: "DB tests on a clone, no vendor").

     1  THE PERIMETER  no runtime role writes core.esign_*; staff and the regulator read; a tenant reads nothing directly;
        RLS forced; the doors are app_staff's (create/sign/decline) and app_tenant's (the window) alone;
     2  THE ACT  the adapter (adapters/real/esign.ts) signs over core.esign_sign: the audit row first, then the signature
        recording the person, the organisation, the network, the user agent, the consent words, the document sha256, the
        session hash and the MFA time; two parties → signed → countersigned, countersignature ref = the document sha256,
        the completion sha256 recomputable from the rows (SQL and the TypeScript twin agree); a second click is the same
        signature (no row, no audit);
     3  THE REFUSALS  named signers only (a stranger, or a named person in the other role); another document sha256;
        a declined envelope; a complete envelope cannot be declined; the session's person must be the signer; the act
        must name its own `esign.sign` audit row, once; an impersonated session builds no act;
     4  SEC2-005 IN SQL  a signer-only envelope stops at `signed` and is complete there; a countersigner-only one never
        leaves `sent`;
     5  THE TENANT'S WINDOW  core.esign_envelopes_visible: the named person sees the envelope, its signers by name and
        their own signature only; another organisation's person sees nothing;
     6  QUALIFIED  a kind in ESIGN_QUALIFIED_KINDS is AdapterNotBuiltError before anything is written;
     7  1206  mock envelopes, clicks and probe receipts are copied with their ids, completion stamped, the unknown skipped,
        and the mock tables dropped; register.probe_receipt_on_file answers app_login and app_staff, not a tenant;
     8  THE WORDS AND THE NAME  a screen's own tick words are stored under `<message key>@<locale>` (consentWordsOf);
        erasure copies the erased name onto the person's signer rows through core.esign_signer_erase, and only for an
        erased person; the signature stands.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before they are imported (the
   tests/db/secret-envelope.test.ts pattern). */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeCommitment, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'esign_sign'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

/** The error's code: EsignRefusedError's reason, a Postgres SQLSTATE (drizzle may wrap it as the cause), or the name. */
async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { reason?: string; code?: string; name?: string; message?: string; cause?: { code?: string; message?: string } }
    if (err.name === 'EsignRefusedError') return err.reason ?? 'esign_refused'
    const msg = err.message ?? err.cause?.message ?? ''
    const m = /esign_([a-z_]+):/.exec(msg)
    if (m) return m[1]!
    return err.code ?? err.cause?.code ?? err.name ?? 'error'
  }
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const RUNTIME = ['app_login', 'app_tenant', 'app_staff', 'app_compliance', 'app_index', 'app_regulator', 'app_auth']
const TABLES = ['core.esign_envelope', 'core.esign_signer', 'core.esign_signature']

type Esign = import('@/adapters/types').Esign
let esign: Esign
let m: {
  real: typeof import('@/adapters/real/esign')
  act: typeof import('@/lib/auth/signing-act')
  errors: typeof import('@/adapters/errors')
}

let tenantA: string
let tenantB: string
let alice: string
let bob: string
let carol: string

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    real: await import('@/adapters/real/esign'),
    act: await import('@/lib/auth/signing-act'),
    errors: await import('@/adapters/errors'),
  }
  esign = m.real.createFirstPartyEsign({ env: {} })
  tenantA = (await makeTenant(db)).id
  tenantB = (await makeTenant(db)).id
  alice = await makeUser(db, { name: 'Alice Signer' })
  bob = await makeUser(db, { name: 'Bob Countersigner' })
  carol = await makeUser(db, { name: 'Carol Stranger' })
})

/** Alice's act, from a session that has everything a browser session has. */
function actOf(userId: string, tenantId: string, role: 'signer' | 'countersigner', over: { documentSha256?: string } = {}) {
  return m.act.buildSigningAct(
    { userId, organizationId: tenantId, ip: '203.0.113.77', sessionId: `session-${userId}`, stepUpAt: '2026-10-12T09:00:00.000Z' },
    role,
    { userAgent: 'Mozilla/5.0 (test)', ...over },
  )
}

describe('1 · the perimeter', () => {
  it('lets no runtime role write the tables; staff, compliance and the regulator read; a tenant holds nothing', async () => {
    for (const t of TABLES) {
      const rows = await db.admin<{ role: string; w: boolean; r: boolean }[]>`
        SELECT x AS role, has_table_privilege(x, ${t}::regclass, 'INSERT, UPDATE, DELETE, TRUNCATE') AS w,
               has_table_privilege(x, ${t}::regclass, 'SELECT') AS r
          FROM unnest(${RUNTIME}::text[]) AS x`
      expect(rows.filter((r) => r.w).map((r) => r.role), `${t} writers`).toEqual([])
      expect(rows.filter((r) => r.r).map((r) => r.role).sort(), `${t} readers`).toEqual(['app_compliance', 'app_regulator', 'app_staff'])
      const [f] = await db.admin<{ rls: boolean; forced: boolean }[]>`
        SELECT relrowsecurity AS rls, relforcerowsecurity AS forced FROM pg_class WHERE oid = ${t}::regclass`
      expect(f, t).toEqual({ rls: true, forced: true })
    }
  })

  it('refuses a staff INSERT and a tenant SELECT (42501)', async () => {
    const id = '00000000-0000-4000-8000-0000000000aa'
    expect(await failure(db.as('app_staff', {}, (tx) => tx`INSERT INTO core.esign_envelope (id, title, kind, document_sha256) VALUES (${id}, 't', 't', ${'a'.repeat(64)})`))).toBe('42501')
    expect(await failure(db.as('app_tenant', { tenantId: tenantA, userId: alice }, (tx) => tx`SELECT 1 FROM core.esign_envelope`))).toBe('42501')
  })

  it('gives the doors to app_staff, and the window to app_tenant, alone', async () => {
    const doors: [string, string[]][] = [
      ['core.esign_create(uuid,text,text,text,jsonb)', ['app_compliance', 'app_staff']],
      ['core.esign_sign(uuid,uuid,text,uuid,inet,text,text,text,text,text,timestamptz,bigint)', ['app_compliance', 'app_staff']],
      ['core.esign_decline(uuid,text)', ['app_compliance', 'app_staff']],
      ['core.esign_envelopes_visible(uuid[],text[],boolean)', ['app_tenant']],
      ['core.esign_signer_erase(uuid)', ['app_compliance', 'app_staff']],
      ['register.probe_receipt_on_file(text)', ['app_compliance', 'app_login', 'app_staff']],
    ]
    for (const [fn, who] of doors) {
      const rows = await db.admin<{ role: string; exec: boolean }[]>`
        SELECT x AS role, has_function_privilege(x, ${fn}::regprocedure, 'EXECUTE') AS exec FROM unnest(${[...RUNTIME, 'public']}::text[]) AS x`
      expect(rows.filter((r) => r.exec).map((r) => r.role).sort(), fn).toEqual(who)
    }
  })
})

describe('2 · the act', () => {
  const doc = sha('frozen baseline · deal 1')
  let envelopeId: string

  it('creates one envelope per document and set of people, whatever the order the people are named in', async () => {
    const signers = [
      { userId: alice, name: 'Alice Signer', email: 'a@example.test', role: 'signer' as const },
      { userId: bob, name: 'Bob Countersigner', email: 'b@example.test', role: 'countersigner' as const },
    ]
    envelopeId = (await esign.createEnvelope({ title: 'desk_baseline · deal 1', sha256: doc, signers })).envelopeId
    const again = await esign.createEnvelope({ title: 'desk_baseline · deal 1', sha256: doc, signers: [...signers].reverse() })
    expect(again.envelopeId).toBe(envelopeId)
    expect(envelopeId).toBe(m.real.envelopeIdFor(doc, [{ userId: bob }, { userId: alice }]))
    const [e] = await db.migrator<{ kind: string; state: string; n: number }[]>`
      SELECT kind, state, (SELECT count(*)::int FROM core.esign_signer s WHERE s.envelope_id = e.id) AS n FROM core.esign_envelope e WHERE id = ${envelopeId}`
    expect(e).toEqual({ kind: 'desk_baseline', state: 'sent', n: 2 })
    expect(await esign.status(envelopeId)).toEqual({ state: 'sent', signedAt: undefined, countersignatureRef: undefined, completionSha256: undefined, signatures: [] })
  })

  it('the signer signs: the audit row first, then the act with everything it records', async () => {
    const out = await esign.sign(envelopeId, actOf(alice, tenantA, 'signer', { documentSha256: doc }))
    expect(out).toEqual({ state: 'signed', completionSha256: undefined })
    const [g] = await db.migrator<Record<string, unknown>[]>`
      SELECT g.role, g.tenant_id::text AS tenant_id, host(g.ip) AS ip, g.user_agent, g.consent_text_key, g.consent_text_sha256::text AS consent_sha,
             g.document_sha256::text AS document_sha256, g.session_sha256::text AS session_sha256, g.mfa_at, g.origin,
             a.action, a.actor_user_id::text AS actor, a.resource_type, a.resource_id
        FROM core.esign_signature g JOIN ops.audit_event a ON a.id = g.audit_event_id
       WHERE g.envelope_id = ${envelopeId} AND g.user_id = ${alice}`
    expect(g).toMatchObject({
      role: 'signer',
      tenant_id: tenantA,
      ip: '203.0.113.0', // the network, never the machine
      user_agent: 'Mozilla/5.0 (test)',
      consent_text_key: 'esign.consent.first_party.v1',
      consent_sha: sha(m.act.ESIGN_CONSENT.text),
      document_sha256: doc,
      session_sha256: m.act.sessionSha256(`session-${alice}`),
      origin: 'first_party',
      action: 'esign.sign',
      actor: alice,
      resource_type: 'esign_envelope',
      resource_id: envelopeId,
    })
    expect((g!.mfa_at as Date).toISOString()).toBe('2026-10-12T09:00:00.000Z')
    expect(JSON.stringify(g)).not.toContain(`session-${alice}`)
  })

  it('a second click is the same signature: no new row, no new audit row', async () => {
    const before = await db.migrator<{ g: number; a: number }[]>`
      SELECT (SELECT count(*)::int FROM core.esign_signature WHERE envelope_id = ${envelopeId}) AS g,
             (SELECT count(*)::int FROM ops.audit_event WHERE action = 'esign.sign' AND resource_id = ${envelopeId}) AS a`
    expect((await esign.sign(envelopeId, actOf(alice, tenantA, 'signer'))).state).toBe('signed')
    const after = await db.migrator<{ g: number; a: number }[]>`
      SELECT (SELECT count(*)::int FROM core.esign_signature WHERE envelope_id = ${envelopeId}) AS g,
             (SELECT count(*)::int FROM ops.audit_event WHERE action = 'esign.sign' AND resource_id = ${envelopeId}) AS a`
    expect(after).toEqual(before)
  })

  it('the countersigner signs: countersigned, the ref is the document sha256, completion is recomputable', async () => {
    const out = await esign.sign(envelopeId, actOf(bob, tenantB, 'countersigner', { documentSha256: doc }))
    expect(out.state).toBe('countersigned')
    const st = await esign.status(envelopeId)
    expect(st.state).toBe('countersigned')
    expect(st.countersignatureRef).toBe(doc)
    expect(st.completionSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(out.completionSha256).toBe(st.completionSha256)
    expect([...st.signatures].sort((a, b) => a.role.localeCompare(b.role))).toEqual([
      { userId: bob, role: 'countersigner' },
      { userId: alice, role: 'signer' },
    ])

    // A third party rebuilds the completion from the rows: SQL and the TypeScript twin agree.
    const lines = await db.migrator<{ role: 'signer' | 'countersigner'; user_id: string; consent: string; document: string; at: string }[]>`
      SELECT role, user_id::text AS user_id, consent_text_sha256::text AS consent, document_sha256::text AS document,
             to_char(signed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at
        FROM core.esign_signature WHERE envelope_id = ${envelopeId}`
    const text = m.real.completionText(envelopeId, doc, lines.map((l) => ({ role: l.role, userId: l.user_id, consentTextSha256: l.consent, documentSha256: l.document, signedAt: l.at })))
    const [sql] = await db.migrator<{ text: string }[]>`SELECT core.esign_completion_text(${envelopeId}::uuid) AS text`
    expect(sql!.text).toBe(text)
    expect(sha(text)).toBe(st.completionSha256)
    const [e] = await db.migrator<{ completed: boolean }[]>`SELECT completed_at IS NOT NULL AS completed FROM core.esign_envelope WHERE id = ${envelopeId}`
    expect(e!.completed).toBe(true)
  })

  it('a complete envelope cannot be declined', async () => {
    expect(await failure(esign.decline(envelopeId, 'changed my mind'))).toBe('complete')
  })
})

describe('3 · the refusals', () => {
  const doc = sha('seller_slice_schedule · refusals')
  let envelopeId: string

  beforeAll(async () => {
    envelopeId = (
      await esign.createEnvelope({
        title: 'seller_slice_schedule · refusals',
        sha256: doc,
        signers: [
          { userId: alice, name: 'Alice', email: 'a@example.test', role: 'signer' },
          { userId: bob, name: 'Bob', email: 'b@example.test', role: 'countersigner' },
        ],
      })
    ).envelopeId
  })

  /** `esign.sign` rows over this envelope: a refused act leaves none in the append-only chain. */
  const signAudits = async () =>
    (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE action = 'esign.sign' AND resource_id = ${envelopeId}`)[0]!.n

  it('a person the envelope does not name, or names in the other role, is refused not_named, and no audit row is written', async () => {
    expect(await failure(esign.sign(envelopeId, actOf(carol, tenantA, 'signer')))).toBe('not_named')
    expect(await failure(esign.sign(envelopeId, actOf(alice, tenantA, 'countersigner')))).toBe('not_named')
    expect(await signAudits()).toBe(0)
  })

  it('another document sha256 is refused hash_mismatch, and nothing is recorded — no signature, no audit row', async () => {
    expect(await failure(esign.sign(envelopeId, actOf(alice, tenantA, 'signer', { documentSha256: sha('other bytes') })))).toBe('hash_mismatch')
    const [n] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM core.esign_signature WHERE envelope_id = ${envelopeId}`
    expect(n!.n).toBe(0)
    expect(await signAudits()).toBe(0)
  })

  it('an unknown envelope is refused envelope_unknown', async () => {
    expect(await failure(esign.sign('00000000-0000-4000-8000-0000000000ff', actOf(alice, tenantA, 'signer')))).toBe('envelope_unknown')
  })

  it('the session\'s person must be the signer: staff cannot sign for someone (esign_not_the_signer)', async () => {
    const [audit] = await db.migrator<{ id: string }[]>`
      SELECT id::text AS id FROM ops.audit_event ORDER BY id DESC LIMIT 1`
    const call = db.as('app_staff', { userId: carol }, (tx) => tx`
      SELECT * FROM core.esign_sign(${envelopeId}::uuid, ${alice}::uuid, 'signer', ${tenantA}::uuid, null, null,
        'esign.consent.first_party.v1', ${'c'.repeat(64)}, ${doc}, null, null, ${audit!.id}::bigint)`)
    expect(await failure(call)).toBe('not_the_signer')
  })

  it('the act must name its own esign.sign audit row (esign_audit_missing), and a row backs one signature only', async () => {
    // Alice's own esign.sign row — but over another envelope (section 2's): not this act's.
    const [other] = await db.migrator<{ id: string }[]>`
      SELECT id::text AS id FROM ops.audit_event
       WHERE action = 'esign.sign' AND actor_user_id = ${alice} AND resource_id <> ${envelopeId} ORDER BY id LIMIT 1`
    const call = (auditId: string) =>
      db.as('app_staff', { userId: alice }, (tx) => tx`
        SELECT * FROM core.esign_sign(${envelopeId}::uuid, ${alice}::uuid, 'signer', ${tenantA}::uuid, null, null,
          'esign.consent.first_party.v1', ${'c'.repeat(64)}, ${doc}, null, null, ${auditId}::bigint)`)
    expect(await failure(call(other!.id))).toBe('audit_missing')
    expect(await failure(call('999999999'))).toBe('audit_missing')
    // Alice signs properly through the adapter; her audit row then cannot back Bob's act.
    await esign.sign(envelopeId, actOf(alice, tenantA, 'signer'))
    const [mine] = await db.migrator<{ id: string }[]>`
      SELECT audit_event_id::text AS id FROM core.esign_signature WHERE envelope_id = ${envelopeId} AND user_id = ${alice}`
    const reuse = db.as('app_staff', { userId: bob }, (tx) => tx`
      SELECT * FROM core.esign_sign(${envelopeId}::uuid, ${bob}::uuid, 'countersigner', ${tenantB}::uuid, null, null,
        'esign.consent.first_party.v1', ${'c'.repeat(64)}, ${doc}, null, null, ${mine!.id}::bigint)`)
    expect(await failure(reuse)).toBe('audit_missing')
  })

  it('a declined envelope is refused declined; declining twice is a no-op', async () => {
    await esign.decline(envelopeId, 'the terms changed')
    await esign.decline(envelopeId, 'again')
    expect(await failure(esign.sign(envelopeId, actOf(bob, tenantB, 'countersigner')))).toBe('declined')
    const [e] = await db.migrator<{ state: string; declined_reason: string }[]>`SELECT state, declined_reason FROM core.esign_envelope WHERE id = ${envelopeId}`
    expect(e).toEqual({ state: 'declined', declined_reason: 'the terms changed' })
  })

  it('an impersonated session builds no act', () => {
    expect(() => m.act.buildSigningAct({ userId: alice, impersonatedBy: carol }, 'signer')).toThrow(m.errors.EsignRefusedError)
  })
})

describe('4 · SEC2-005 in SQL: an empty role group is never satisfied', () => {
  it('a signer-only envelope stops at signed, with no countersignature ref, and is complete there', async () => {
    const doc = sha('signer only')
    const { envelopeId } = await esign.createEnvelope({ title: 'provenance_declaration · x', sha256: doc, signers: [{ userId: alice, name: 'Alice', email: 'a@example.test', role: 'signer' }] })
    expect((await esign.sign(envelopeId, actOf(alice, tenantA, 'signer'))).state).toBe('signed')
    const st = await esign.status(envelopeId)
    expect(st.state).toBe('signed')
    expect(st.countersignatureRef).toBeUndefined()
    expect(st.completionSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(st.signatures).toEqual([{ userId: alice, role: 'signer' }])
  })

  it('a countersigner-only envelope never leaves sent and is never complete', async () => {
    const { envelopeId } = await esign.createEnvelope({ title: 'odd · x', sha256: sha('countersigner only'), signers: [{ userId: bob, name: 'Bob', email: 'b@example.test', role: 'countersigner' }] })
    expect((await esign.sign(envelopeId, actOf(bob, tenantB, 'countersigner'))).state).toBe('sent')
    const st = await esign.status(envelopeId)
    expect(st.state).toBe('sent')
    expect(st.completionSha256).toBeUndefined()
    expect(st.signatures).toEqual([{ userId: bob, role: 'countersigner' }])
  })
})

describe('5 · the tenant\'s window', () => {
  it('shows the named person the envelope, its signers by name and their own signature only', async () => {
    const doc = sha('window')
    const { envelopeId } = await esign.createEnvelope({
      title: 'desk_baseline · window',
      sha256: doc,
      signers: [
        { userId: alice, name: 'Alice Signer', email: 'a@example.test', role: 'signer' },
        { userId: bob, name: 'Bob Countersigner', email: 'b@example.test', role: 'countersigner' },
      ],
    })
    await esign.sign(envelopeId, actOf(alice, tenantA, 'signer'))
    type Row = { o_id: string; o_state: string; o_signers: { userId: string; role: string; name: string }[]; o_signed_by_me: boolean }
    const asBob = await db.as('app_tenant', { tenantId: tenantB, userId: bob }, (tx) => tx<Row[]>`
      SELECT o_id::text AS o_id, o_state, o_signers, o_signed_by_me FROM core.esign_envelopes_visible(null, null, true) WHERE o_id = ${envelopeId}::uuid`)
    expect(asBob).toEqual([
      {
        o_id: envelopeId,
        o_state: 'signed',
        o_signers: [
          { userId: alice, role: 'signer', name: 'Alice Signer' },
          { userId: bob, role: 'countersigner', name: 'Bob Countersigner' },
        ],
        o_signed_by_me: false,
      },
    ])
    const asAlice = await db.as('app_tenant', { tenantId: tenantA, userId: alice }, (tx) => tx<Row[]>`
      SELECT o_signed_by_me FROM core.esign_envelopes_visible(array[${envelopeId}]::uuid[], null, false)`)
    expect(asAlice).toEqual([{ o_signed_by_me: true }])
    const asCarol = await db.as('app_tenant', { tenantId: tenantB, userId: carol }, (tx) => tx`
      SELECT 1 FROM core.esign_envelopes_visible(array[${envelopeId}]::uuid[], array[${doc}]::text[], true)`)
    expect(asCarol).toHaveLength(0)
  })
})

describe('6 · qualified', () => {
  it('a kind in ESIGN_QUALIFIED_KINDS is AdapterNotBuiltError before anything is written', async () => {
    const strict = m.real.createFirstPartyEsign({ env: { ESIGN_QUALIFIED_KINDS: 'counsel_kind, other_kind' } })
    const doc = sha('qualified')
    expect(await failure(strict.createEnvelope({ title: 'counsel_kind · 1', sha256: doc, signers: [{ userId: alice, name: 'A', email: 'a@example.test', role: 'signer' }] }))).toBe('adapter_not_built')
    expect((await db.migrator`SELECT 1 FROM core.esign_envelope WHERE document_sha256 = ${doc}`).length).toBe(0)
    expect(m.real.qualifiedKinds({}).size).toBe(0)
    expect(m.real.qualifiedKinds({ ESIGN_QUALIFIED_KINDS: '' }).size).toBe(0)
  })
})

describe('7 · 1206: the mock rows are copied, then the mock tables dropped', () => {
  it('copies envelopes with their ids, clicks and completion; probe receipts by commitment; skips the unknown', async () => {
    // Stand the mock tables up again on this clone (1201's shape), with rows a dev database would hold.
    await db.admin.unsafe(`
      CREATE TABLE mock.esign_envelope (id uuid PRIMARY KEY, title text NOT NULL, document_sha256 char(64) NOT NULL, signers jsonb NOT NULL,
        state text NOT NULL DEFAULT 'sent', signed_at timestamptz, countersignature_ref char(64), declined_reason text, created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE mock.esign_signature (envelope_id uuid NOT NULL REFERENCES mock.esign_envelope(id), user_id text NOT NULL, party text NOT NULL,
        signed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (envelope_id, user_id));
      CREATE TABLE mock.probe_receipt (commitment_ref text PRIMARY KEY, document_sha256 char(64) NOT NULL, observed_at timestamptz NOT NULL,
        headroom jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());`)
    const done = '0000aaaa-0000-4000-8000-000000000001'
    const pending = '0000aaaa-0000-4000-8000-000000000002'
    const unknown = '0000aaaa-0000-4000-8000-000000000003'
    const docDone = sha('mock done')
    const docPending = sha('mock pending')
    const signersDone = [{ userId: alice, name: 'Alice', email: 'a@example.test', role: 'signer' }, { userId: bob, name: 'Bob', email: 'b@example.test', role: 'countersigner' }]
    await db.admin`INSERT INTO mock.esign_envelope (id, title, document_sha256, signers, state, signed_at, countersignature_ref)
      VALUES (${done}, 'seller_slice_schedule · m1', ${docDone}, ${JSON.stringify(signersDone)}::jsonb, 'countersigned', '2026-10-01T10:00:00Z', ${docDone})`
    // A driver that stored the JSON as a jsonb string: read all the same.
    await db.admin`INSERT INTO mock.esign_envelope (id, title, document_sha256, signers, state)
      VALUES (${pending}, 'provenance_declaration · m2', ${docPending}, to_jsonb(${JSON.stringify([{ userId: alice, name: 'Alice', email: 'a@example.test', role: 'signer' }])}::text), 'sent')`
    await db.admin`INSERT INTO mock.esign_envelope (id, title, document_sha256, signers, state)
      VALUES (${unknown}, 'x · m3', ${sha('mock unknown')}, ${JSON.stringify([{ userId: 'p4atest-nobody', name: 'N', email: 'n@example.test', role: 'signer' }])}::jsonb, 'sent')`
    await db.admin`INSERT INTO mock.esign_signature (envelope_id, user_id, party, signed_at) VALUES
      (${done}, ${alice}, 'signer', '2026-10-01T09:00:00.123456Z'), (${done}, ${bob}, 'countersigner', '2026-10-01T10:00:00Z')`
    const commitment = await makeCommitment(db, tenantA)
    await db.admin`INSERT INTO mock.probe_receipt (commitment_ref, document_sha256, observed_at, headroom) VALUES
      (${commitment}, ${'d'.repeat(64)}, '2026-10-01T08:00:00Z', '{"tpm": 1}'::jsonb), ('p4atest-armed-ref', ${'e'.repeat(64)}, '2026-10-01T08:00:00Z', '{}'::jsonb)`

    await db.admin.unsafe(readFileSync(join(process.cwd(), 'db/migrations/1206_mock_drop_moved_tables.sql'), 'utf8'))

    const env = await db.migrator<{ id: string; state: string; origin: string; kind: string; completed: boolean; ref: string | null }[]>`
      SELECT id::text AS id, state, origin, kind, completion_sha256 IS NOT NULL AS completed, countersignature_ref::text AS ref
        FROM core.esign_envelope WHERE id IN (${done}, ${pending}, ${unknown}) ORDER BY id`
    expect(env).toEqual([
      { id: done, state: 'countersigned', origin: 'mock_copy', kind: 'seller_slice_schedule', completed: true, ref: docDone },
      { id: pending, state: 'sent', origin: 'mock_copy', kind: 'provenance_declaration', completed: false, ref: null },
    ])
    const sigs = await db.migrator<{ role: string; origin: string; audit: string | null }[]>`
      SELECT role, origin, audit_event_id::text AS audit FROM core.esign_signature WHERE envelope_id = ${done} ORDER BY role`
    expect(sigs).toEqual([
      { role: 'countersigner', origin: 'mock_copy', audit: null },
      { role: 'signer', origin: 'mock_copy', audit: null },
    ])
    const [c] = await db.migrator<{ text: string; stored: string }[]>`
      SELECT core.esign_completion_text(${done}::uuid) AS text, completion_sha256::text AS stored FROM core.esign_envelope WHERE id = ${done}`
    expect(sha(c!.text)).toBe(c!.stored)
    expect(c!.text).toContain(`signer|${alice}|`)

    const receipts = await db.migrator<{ ref: string; tenant: string; origin: string; headroom: unknown }[]>`
      SELECT commitment_ref AS ref, tenant_id::text AS tenant, origin, headroom FROM register.probe_receipt WHERE origin = 'mock_copy'`
    expect(receipts).toEqual([{ ref: commitment, tenant: tenantA, origin: 'mock_copy', headroom: { tpm: 1 } }])

    const gone = await db.admin<{ t: string | null }[]>`
      SELECT to_regclass('mock.esign_envelope')::text AS t UNION ALL SELECT to_regclass('mock.esign_signature')::text UNION ALL SELECT to_regclass('mock.probe_receipt')::text`
    expect(gone.map((g) => g.t)).toEqual([null, null, null])
    // The mock schema itself stays outside production (its other tables are still the mocks').
    const [schema] = await db.admin<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_namespace WHERE nspname = 'mock'`
    expect(schema!.n).toBe(1)
  })

  it('register.probe_receipt_on_file answers the bare login connection, and refuses a tenant', async () => {
    const commitment = await makeCommitment(db, tenantA)
    expect((await db.login<{ on: boolean }[]>`SELECT register.probe_receipt_on_file(${commitment}) AS on`)[0]!.on).toBe(false)
    await db.migrator`INSERT INTO register.probe_receipt (commitment_ref, tenant_id, document_sha256, observed_at) VALUES (${commitment}, ${tenantA}, ${'a'.repeat(64)}, now())`
    expect((await db.login<{ on: boolean }[]>`SELECT register.probe_receipt_on_file(${commitment}) AS on`)[0]!.on).toBe(true)
    expect(await failure(db.as('app_tenant', { tenantId: tenantA, userId: alice }, (tx) => tx`SELECT register.probe_receipt_on_file(${commitment})`))).toBe('42501')
    // The tenant reads its own receipts, and writes none.
    expect((await db.as('app_tenant', { tenantId: tenantA, userId: alice }, (tx) => tx`SELECT 1 FROM register.probe_receipt WHERE commitment_ref = ${commitment}`)).length).toBe(1)
    expect((await db.as('app_tenant', { tenantId: tenantB, userId: bob }, (tx) => tx`SELECT 1 FROM register.probe_receipt WHERE commitment_ref = ${commitment}`)).length).toBe(0)
    expect(await failure(db.as('app_tenant', { tenantId: tenantA, userId: alice }, (tx) => tx`UPDATE register.probe_receipt SET observed_at = now() WHERE commitment_ref = ${commitment}`))).toBe('42501')
  })
})

describe('8 · the words a screen showed, and the name after erasure', () => {
  const doc = sha('seller_slice_schedule · words')
  let envelopeId: string

  it('stores a tick\'s own words under its message key and language, read from the message files', async () => {
    const { default: en } = await import('@/messages/en/market-seller.json')
    const { default: tr } = await import('@/messages/tr/market-seller.json')
    const catalogue = { namespace: 'market-seller', en, tr }
    const words = m.act.consentWordsOf(catalogue, 'market-seller.sell.act.confirmPersonal', 'tr')
    expect(words.key).toBe('market-seller.sell.act.confirmPersonal@tr')
    expect(words.text).toBe((tr as { sell: { act: { confirmPersonal: string } } }).sell.act.confirmPersonal)
    envelopeId = (
      await esign.createEnvelope({ title: 'seller_slice_schedule · words', sha256: doc, signers: [{ userId: alice, name: 'Alice Signer', email: 'a@example.test', role: 'signer' }] })
    ).envelopeId
    const act = m.act.buildSigningAct({ userId: alice, organizationId: tenantA }, 'signer', { documentSha256: doc, consent: words })
    expect((await esign.sign(envelopeId, act)).state).toBe('signed')
    const [g] = await db.migrator<{ key: string; sha: string }[]>`
      SELECT consent_text_key AS key, consent_text_sha256::text AS sha FROM core.esign_signature WHERE envelope_id = ${envelopeId}`
    expect(g).toEqual({ key: 'market-seller.sell.act.confirmPersonal@tr', sha: sha(words.text) })
    // A key outside the catalogue, or an argument the screen did not fill, is refused before anything is written.
    expect(() => m.act.consentWordsOf(catalogue, 'market-seller.sell.act.nothing', 'en')).toThrow(m.errors.EsignRefusedError)
    expect(() => m.act.consentWordsOf({ namespace: 'x', en: { tick: 'I sign for {org}.' }, tr: { tick: '{org} için imzalıyorum.' } }, 'x.tick', 'en')).toThrow(m.errors.EsignRefusedError)
    expect(m.act.consentWordsOf({ namespace: 'x', en: { tick: 'I sign for {org}.' }, tr: { tick: '{org} için imzalıyorum.' } }, 'x.tick', 'en', { org: 'Acme' }).text).toBe('I sign for Acme.')
  })

  it('core.esign_signer_erase copies the erased name onto the person\'s signer rows, and refuses a live person', async () => {
    expect(await failure(db.as('app_staff', { userId: carol }, (tx) => tx`SELECT core.esign_signer_erase(${alice}::uuid)`))).toBe('not_erased')
    const [kept] = await db.migrator<{ name: string }[]>`SELECT name FROM core.esign_signer WHERE envelope_id = ${envelopeId} AND user_id = ${alice}`
    expect(kept!.name).toBe('Alice Signer')
    // The erasure's own shape on auth."user" (lib/actions/admin/erasure.ts), then the door.
    await db.migrator`UPDATE auth."user" SET name = 'Former member', ban_reason = 'erased', banned = true WHERE id = ${alice}`
    const [{ n }] = await db.as('app_staff', { userId: carol }, (tx) => tx<{ n: number }[]>`SELECT core.esign_signer_erase(${alice}::uuid) AS n`)
    expect(n).toBeGreaterThan(0)
    const names = await db.migrator<{ name: string }[]>`SELECT DISTINCT name FROM core.esign_signer WHERE user_id = ${alice}`
    expect(names).toEqual([{ name: 'Former member' }])
    // The signature and its completion stand: the name was never in them.
    const st = await esign.status(envelopeId)
    expect(st.state).toBe('signed')
    expect(st.signatures.map((g) => g.userId)).toEqual([alice])
    const [c] = await db.migrator<{ text: string; stored: string }[]>`
      SELECT core.esign_completion_text(${envelopeId}::uuid) AS text, completion_sha256::text AS stored FROM core.esign_envelope WHERE id = ${envelopeId}`
    expect(sha(c!.text)).toBe(c!.stored)
    // A second call changes nothing more.
    const [{ n: again }] = await db.as('app_staff', { userId: carol }, (tx) => tx<{ n: number }[]>`SELECT core.esign_signer_erase(${alice}::uuid) AS n`)
    expect(again).toBe(0)
  })
})
