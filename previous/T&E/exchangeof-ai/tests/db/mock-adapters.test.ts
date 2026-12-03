/* The mock adapters against a real Postgres.

   These are the tests the unit suite cannot write, because the whole claim of this package
   is that the mocks are DB-BACKED state machines: a Server Action in one request and a
   Playwright click in another see the same envelope, the same payment and the same outbox
   row. A test that held the state in memory would prove nothing.

   The file takes its own clone of the migrated template (`testDatabase`, P1's helper), so it
   never touches the founder's live database and may leave anything behind. The adapters
   run on the clone's app_login connection — the same role and the same absence of a
   surrounding transaction as in production.

   Run: `pnpm db:up && pnpm test:db` (this file: `pnpm test:db -- tests/db/mock-adapters.test.ts`). */
import 'dotenv/config'
import { beforeAll, describe, expect, it } from 'vitest'
import { Decimal, dec } from '@/domain/decimal'
import { FixedClock, setClockProvider } from '@/lib/clock'
import { log, redact, setLogSink } from '@/lib/log'
import { setMockSql } from '@/adapters/mock/db'
import { HaltError, createMockSecretStore } from '@/adapters/mock/secret-store'
import { ConnectorRefusedError, createMockConnector } from '@/adapters/mock/provider-connector'
import { createMockAttestation } from '@/adapters/mock/attestation'
import { createMockKyb } from '@/adapters/mock/kyb'
import { createMockSanctions } from '@/adapters/mock/sanctions'
import { completeScreen } from '@/adapters/shared/screen'
import { createMockDomainProof, createMockLiveness } from '@/adapters/mock/identity'
import { InvoiceCurrencyError, createMockInvoicing } from '@/adapters/mock/invoicing'
import { createMockMailer, createMockPager } from '@/adapters/mock/mailer'
import { createMockBlobs, createMockFx, createMockRateLimiter } from '@/adapters/mock/reference'
import { MOCK_ADAPTERS, secretNameFor } from '@/adapters/mock/rules'
import { fallbackRemaining, instrumentFor } from '@/lib/actions/market-seller/rules'
import { testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeTenant } from '../helpers/factories'

const EPOCH = '2026-09-14T09:00:00.000Z'
/** Everything this file writes is prefixed, so an assertion can pick its own rows out
 *  of a table that other tests also write. The clone is dropped at the end regardless. */
const P = 'p4atest'

const db = testDatabase('mock-adapters')

/** The adapters' own connection: the application login role, no surrounding transaction. */
let sql: Sql
/** Rows the adapters are not allowed to write themselves (auth.user, ops.halt, fx_rate). */
let admin: Sql

beforeAll(() => {
  sql = db.login
  admin = db.migrator
  setMockSql(sql as never)
  setClockProvider(() => new FixedClock(EPOCH))
})

// ── the vault ─────────────────────────────────────────────────────────────────────────
describe('SecretStore (16 §10.1; Invariant 1)', () => {
  const name = `te/${P}-vault/anthropic_admin_api`
  const value = 'sk-ant-admin01-FIXTUREdoNOTlog0123456789abcdef'
  const store = createMockSecretStore()

  it('stores a name and hands the value only to a callback', async () => {
    await store.put(name, value)
    expect(await store.exists(name)).toBe(true)
    const seen = await store.withSecret(name, async (v) => v.startsWith('sk-ant-admin01-'))
    expect(seen).toBe(true)
  })

  it('keeps only the prefix on the row — the material is never selected by anything else', async () => {
    const rows = await sql<{ prefix: string }[]>`SELECT prefix FROM mock.secret WHERE name = ${name}`
    expect(rows[0].prefix).toBe('sk-ant-admin01-')
    expect(rows[0].prefix).not.toContain('FIXTUREdoNOTlog')
  })

  it('never lets the value reach a log line (16 §10.4)', async () => {
    const lines: string[] = []
    setLogSink((l) => lines.push(l))
    try {
      await store.withSecret(name, async (v) => {
        // The worst case: a caller carelessly puts the value into an error.
        log.error('connector.probe.failed', { secretName: name, err: new Error(`upstream rejected ${v}`) })
        return null
      })
    } finally {
      setLogSink((l) => process.stdout.write(l + '\n'))
    }
    expect(lines.join('\n')).not.toContain('FIXTUREdoNOTlog')
    expect(lines.join('\n')).toContain('[REDACTED]')
    expect(redact(value)).not.toContain('FIXTUREdoNOTlog')
  })

  it('refuses every read while a CB7 halt is open, and resumes when it is restored', async () => {
    const haltId = await openHalt('secret_reads')
    try {
      await expect(store.withSecret(name, async () => 'never')).rejects.toBeInstanceOf(HaltError)
    } finally {
      await admin`DELETE FROM ops.halt WHERE id = ${haltId}`
    }
    expect(await store.withSecret(name, async () => 'again')).toBe('again')
  })

  it('makes a revoked secret behave as if it never existed', async () => {
    const tmp = `te/${P}-revoked/openai_admin_api`
    await store.put(tmp, 'sk-admin-fixture-0001')
    await store.revoke(tmp)
    expect(await store.exists(tmp)).toBe(false)
    await expect(store.withSecret(tmp, async () => 'x')).rejects.toThrow(/not in the store/)
    const rows = await sql<{ material: string }[]>`SELECT material FROM mock.secret WHERE name = ${tmp}`
    expect(rows[0].material).toBe('')
  })
})

/** `ops.halt.halted_by` is a real FK, so the drill needs an actor. The clone is this
 *  file's own, so inserting one as migrator costs nothing and is dropped with the database. */
async function openHalt(scope: 'secret_reads' | 'all'): Promise<string> {
  const inserted = await admin<{ id: string }[]>`
    INSERT INTO auth."user" (id, name, email, email_verified)
    VALUES (gen_random_uuid(), ${P + ' halt actor'}, ${P + '-halt@example.test'}, false)
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
    RETURNING id
  `
  const rows = await admin<{ id: string }[]>`
    INSERT INTO ops.halt (scope, halted_by, trigger)
    VALUES (${scope}::ops.halt_scope, ${inserted[0].id}, ${P + ' CB7 drill'})
    RETURNING id
  `
  return rows[0].id
}

// ── connectors ────────────────────────────────────────────────────────────────────────
describe('ProviderConnector (PRD §2.2.1; Invariant 16)', () => {
  const store = createMockSecretStore()
  const connector = createMockConnector('azure_foundry', store)
  const name = secretNameFor('northwind', MOCK_ADAPTERS.azure_foundry)

  beforeAll(async () => {
    await store.put(name, 'sk-admin-fixture-azure-0001')
  })

  it('probes read-only scopes and refuses a write-capable or request-path key', async () => {
    expect((await connector.probeScopes(name)).writeCapable).toBe(false)

    const writeName = `te/${P}-write/azure_cm_export`
    await store.put(writeName, 'sk-write-fixture-0001')
    expect((await connector.probeScopes(writeName)).writeCapable).toBe(true)
    await expect(connector.fetchWindow(writeName, '2026-08-01', '2026-08-31')).rejects.toBeInstanceOf(ConnectorRefusedError)

    const inferenceName = `te/${P}-inference/azure_cm_export`
    await store.put(inferenceName, 'sk-ant-api03-fixture-0001')
    expect((await connector.probeScopes(inferenceName)).requestPathKey).toBe(true)
    await expect(connector.fetchWindow(inferenceName, '2026-08-01', '2026-08-31')).rejects.toMatchObject({ code: 'request_path_key' })
  })

  it('returns the same window twice, byte for byte', async () => {
    const a = await connector.fetchWindow(name, '2026-08-01', '2026-08-07')
    const b = await connector.fetchWindow(name, '2026-08-01', '2026-08-07')
    expect(a.rows.length).toBeGreaterThan(0)
    expect(a.rows.map((r) => `${r.sourceLineId}:${r.cost.toString()}`)).toEqual(b.rows.map((r) => `${r.sourceLineId}:${r.cost.toString()}`))
    expect(a.rows.every((r) => r.occurredAt.slice(0, 10) >= '2026-08-01' && r.occurredAt.slice(0, 10) <= '2026-08-07')).toBe(true)
  })

  it('raises the statement version for the restated month (PRD §2.2.2)', async () => {
    expect((await connector.fetchWindow(name, '2026-07-01', '2026-07-31')).statementVersion).toBe(2)
    expect((await connector.fetchWindow(name, '2026-06-01', '2026-06-30')).statementVersion).toBe(1)
  })

  it('states the invoice total the reconciliation compares against', async () => {
    const stated = await connector.statedInvoiceTotal(name, '2026-08')
    expect(stated).not.toBeNull()
    const rows = (await connector.fetchWindow(name, '2026-08-01', '2026-08-31')).rows
    const connectorTotal = rows.reduce((s, r) => s.plus(r.cost), new Decimal(0))
    const delta = connectorTotal.minus(stated!.total).div(stated!.total)
    expect(delta.toDP(6).toString()).toBe('0.0021')
    expect(await connector.statedInvoiceTotal(name, '2019-01')).toBeNull()
  })

  it('reports that the GCP export is not backfilled', async () => {
    const gcp = createMockConnector('google_vertex', store)
    const gcpName = secretNameFor('seller-02', MOCK_ADAPTERS.google_vertex)
    await store.put(gcpName, 'sk-admin-fixture-gcp-0001')
    const w = await gcp.fetchWindow(gcpName, '2025-09-01', '2026-09-13')
    expect(w.earliestAvailable).toBeTruthy()
    expect(w.rows[0].occurredAt.slice(0, 10)).toBe(w.earliestAvailable)
  })
})

// ── attestation ───────────────────────────────────────────────────────────────────────
/** A probe receipt on file is the application's own record since lane L5 (0212 register.probe_receipt — the wizard
 *  writes it as the broker); the mock reads it through register.probe_receipt_on_file. */
async function fileProbeReceipt(ref: string, sha: string): Promise<void> {
  const t = await makeTenant(db)
  await admin`
    INSERT INTO register.probe_receipt (commitment_ref, tenant_id, document_sha256, observed_at)
    VALUES (${ref}, ${t.id}, ${sha}, ${EPOCH}::timestamptz)
    ON CONFLICT (commitment_ref) DO NOTHING`
}

describe('Attestation (08 §2.2, §2.5)', () => {
  const attestation = createMockAttestation()

  it('is weak for OpenAI GC until a probe receipt exists, then strong', async () => {
    const ref = `${P}-cmt-gc`
    await attestation.arm({ commitmentRef: ref, instrument: 'openai_gc', remaining: '120000', remainingUnit: 'tpm_month' })
    expect((await attestation.poll(ref, null)).strength).toBe('weak')
    await fileProbeReceipt(ref, 'a'.repeat(64))
    const after = await attestation.poll(ref, null)
    expect(after.strength).toBe('strong')
    expect(after.result).toBe('ok')
    expect(after.remaining?.toString()).toBe('120000')
  })

  it('fails past fail_after — the knob the 24h re-poll job rides (Invariant 6)', async () => {
    const ref = `${P}-cmt-fails`
    await attestation.arm({ commitmentRef: ref, instrument: 'azure_ptu', failAfter: '2026-09-13T00:00:00Z' })
    const polled = await attestation.poll(ref, null)
    expect(polled.result).toBe('fail')
    expect(polled.hardFail).toBe(true)
  })

  it('reports an unknown commitment as not_found rather than throwing', async () => {
    const polled = await attestation.poll(`${P}-cmt-missing`, null)
    expect(polled.status).toBe('not_found')
    expect(polled.result).toBe('fail')
  })

  /* Round 3, plan Part 4c (1203): a commitment nobody armed is answered from the provider's
     own record — `mock.provider_commitment` — so a commitment entered through the UI polls as
     active with something left, and its listing cap is no longer 0. */
  describe('an unarmed commitment: the provider\'s own record (1203)', () => {
    it('a uuid that is no commitment is not_found', async () => {
      const polled = await attestation.poll('00000000-0000-4000-8000-00000000dead', null)
      expect(polled.status).toBe('not_found')
      expect(polled.result).toBe('fail')
      expect(polled.hardFail).toBe(true)
      expect(polled.raw.reason).toBe('not_in_provider_record')
    })

    it('a commitment that ended before today is expired — a hard fail', async () => {
      const t = await makeTenant(db)
      const ref = await makeCommitment(db, t.id, { startsOn: '2026-01-01', endsOn: '2026-09-13' })
      const polled = await attestation.poll(ref, null)
      expect(polled.status).toBe('expired')
      expect(polled.result).toBe('fail')
      expect(polled.hardFail).toBe(true)
    })

    it('ending today is still active: expiry is ends_on < today, on the app\'s clock', async () => {
      const t = await makeTenant(db)
      const ref = await makeCommitment(db, t.id, { startsOn: '2026-01-01', endsOn: EPOCH.slice(0, 10) })
      expect((await attestation.poll(ref, null)).status).toBe('active')
    })

    it('a unit instrument is active with floor(amount / committed rate) units, strong', async () => {
      const t = await makeTenant(db)
      // makeCommitment's committed rate is 120 per PTU-month: 1,000,000 / 120 = 8,333.33 → 8,333.
      const ref = await makeCommitment(db, t.id, { provider: 'azure_foundry', amount: '1000000.000000' })
      const polled = await attestation.poll(ref, null)
      expect(polled.status).toBe('active')
      expect(polled.result).toBe('ok')
      expect(polled.hardFail).toBe(false)
      expect(polled.strength).toBe('strong')
      expect(polled.remaining?.toString()).toBe('8333')
      expect(polled.remainingUnit).toBe('per_ptu_month')
      expect(polled.remaining?.toString()).toBe(
        fallbackRemaining({ instrument: instrumentFor('azure_foundry'), amount: '1000000.000000', committedRate: '120.0000000000' })?.toString(),
      )
    })

    it('a dollar instrument is active with its amount, weak until a probe receipt, then strong', async () => {
      const t = await makeTenant(db)
      const ref = await makeCommitment(db, t.id, { provider: 'openai', amount: '300000.000000' })
      const polled = await attestation.poll(ref, null)
      expect(polled.status).toBe('active')
      expect(polled.result).toBe('ok')
      expect(polled.strength).toBe('weak')
      expect(polled.remaining?.toString()).toBe('300000')
      expect(polled.remainingUnit).toBe('USD')
      expect(polled.remaining?.toString()).toBe(
        fallbackRemaining({ instrument: instrumentFor('openai'), amount: '300000.000000', committedRate: '120.0000000000' })?.toString(),
      )
      await fileProbeReceipt(ref, 'b'.repeat(64))
      expect((await attestation.poll(ref, null)).strength).toBe('strong')
    })

    it('an armed row still wins over the provider record', async () => {
      const t = await makeTenant(db)
      const ref = await makeCommitment(db, t.id, { provider: 'azure_foundry', amount: '1000000.000000' })
      await attestation.arm({ commitmentRef: ref, instrument: 'azure_ptu', status: 'exhausted', remaining: '0' })
      const polled = await attestation.poll(ref, null)
      expect(polled.status).toBe('exhausted')
      expect(polled.result).toBe('fail')
    })
  })

  it('polls identically twice', async () => {
    const ref = `${P}-cmt-stable`
    await attestation.arm({ commitmentRef: ref, instrument: 'azure_ptu', remaining: '40' })
    const a = await attestation.poll(ref, null)
    const b = await attestation.poll(ref, null)
    expect({ ...a, remaining: a.remaining?.toString() }).toEqual({ ...b, remaining: b.remaining?.toString() })
  })
})

// ── KYB, sanctions, identity ──────────────────────────────────────────────────────────
describe('KybVendor (08 §2.1, §6)', () => {
  const kyb = createMockKyb()

  it('clears a normal entity and returns the submitted UBOs', async () => {
    const { caseId } = await kyb.startCase(
      {
        legalName: `${P} Northwind Systems Inc`,
        registrationNumber: 'DE-4411',
        jurisdiction: 'US',
        registeredAddress: { line1: '1 Harbour Way', city: 'Seattle' },
        incorporatedOn: '2019-04-02',
        officers: [{ name: 'A. Mercer', role: 'ceo' }],
        ubos: [{ name: 'A. Mercer', sharePct: '51.0', country: 'US' }],
      } as never,
      'T2',
    )
    const poll = await kyb.poll(caseId)
    expect(poll.status).toBe('cleared')
    expect(poll.ubos.map((u) => u.name)).toEqual(['A. Mercer'])
    expect(poll.ubos[0].sharePct.toString()).toBe('51')
    expect(poll.incorporatedOn).toBe('2019-04-02')
    expect(poll.findings).toContain('ubo_register_checked')
  })

  it('fails on FAIL-KYB and flags a payout account in another name', async () => {
    const { caseId } = await kyb.startCase(
      {
        legalName: `${P} FAIL-KYB Holdings Ltd`,
        registrationNumber: 'GB-1',
        jurisdiction: 'GB',
        registeredAddress: {},
        officers: [],
        bankAccountName: 'Somebody Else Ltd',
      } as never,
      'T1',
    )
    const poll = await kyb.poll(caseId)
    expect(poll.status).toBe('failed')
    expect(poll.bankAccountInOwnName).toBe(false)
    expect(poll.findings).toContain('registry_record_not_found')
  })
})

describe('SanctionsScreen (08 §5)', () => {
  it('hits, near-misses and clears, with a list version stamped', async () => {
    // identity v2 (Round 4 · Part 3): `complete` or `pending`; none of these names waits.
    const out = completeScreen(await createMockSanctions().screen([
      { name: 'SANCTIONED HOLDINGS LLC', country: 'RU' },
      { name: 'SANCTION-NEAR INDUSTRIES', country: 'AE' },
      { name: 'Lakeshore Analytics Ltd', country: 'GB' },
    ]))
    expect(out.hits.map((h) => h.result)).toEqual(['hit', 'near_miss'])
    expect(out.hits[0].list).toBe('OFAC')
    expect(out.hits[0].matchScore.toString()).toBe('1')
    expect(out.listVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(out.screenedAt).toBe(EPOCH)
  })
})

describe('DomainProof and Liveness', () => {
  it('verifies only the record it issued, and refuses free mail', async () => {
    const proof = createMockDomainProof()
    const domain = `${P}-northwind.example`
    const { record, expiresAt } = await proof.challenge(domain)
    expect(expiresAt > EPOCH).toBe(true)
    expect((await proof.verify(domain, 'te-verify=wrong')).verified).toBe(false)
    expect((await proof.verify(domain, record)).verified).toBe(true)
    expect((await proof.verify('gmail.com', record)).verified).toBe(false)
  })

  it('fails liveness on FAIL-LIVENESS', async () => {
    const liveness = createMockLiveness()
    const ok = await liveness.start({ userId: `${P}-u1`, name: 'Dilek Yıldız' })
    expect((await liveness.result(ok.sessionId)).status).toBe('passed')
    const bad = await liveness.start({ userId: `${P}-u2`, name: 'FAIL-LIVENESS Tester' })
    expect((await liveness.result(bad.sessionId)).status).toBe('failed')
  })
})

// ── e-signature ───────────────────────────────────────────────────────────────────────
// E-sign has no mock since Round 4 · Part 3 (deviation 7; lane L5): the envelope, the clicks, the SEC2-005 empty-group rule
// and the countersignature ref are the first-party implementation's — tests/db/esign-sign.test.ts (core.esign_sign, 0053).

// ── payments ──────────────────────────────────────────────────────────────────────────
// The processor's promises (collect once per key, the 28-day refusal, payouts off until onboarding, refund within the
// payment) are payments v2's since Round 4 · Part 3: tests/db/mock-adapters-v2.test.ts. The v1 mock (`createMockPayments`)
// was retired with its last caller (lane L3a).

// ── invoicing ─────────────────────────────────────────────────────────────────────────
describe('Invoicing (20 §6; Invariant 7)', () => {
  const invoicing = createMockInvoicing()
  // Round 4 · Part 3 (lane L9): an invoice is addressed to a name and its tax facts (InvoiceCustomer), never an id.
  const customer = (name: string, tr = false) => ({
    tenantId: '00000000-0000-4000-8000-00000000c0de', name, kind: 'company' as const, country: tr ? 'TR' : 'US',
    taxIdKind: tr ? ('vkn' as const) : null, taxId: tr ? '1234567890' : null, taxOffice: tr ? 'Kadıköy' : null,
    einvoiceAlias: null, email: null, address: null,
  })

  it('issues a stable number, idempotently', async () => {
    const req = {
      idempotencyKey: `${P}-inv-1`, customer: customer('Northwind Systems Inc'),
      lines: [{ label: 'desk success fee', amount: dec('4200.00') }],
      currency: 'USD' as const, issuer: 'US' as const,
    }
    const a = await invoicing.issue(req)
    const b = await invoicing.issue(req)
    expect(a.number).toBe(b.number)
    expect(a.invoiceId).toBe(b.invoiceId)
    expect(await invoicing.status(a.invoiceId)).toBe('open')
  })

  it('issues TRY from the TR entity with a USD reference, and refuses every other pairing', async () => {
    const ok = await invoicing.issue({
      idempotencyKey: `${P}-inv-try`, customer: customer('Anadolu Enerji A.Ş.', true),
      lines: [{ label: 'transfer fee', amount: dec('180000.00') }],
      currency: 'TRY', issuer: 'TR', usdRef: dec('5100.00'),
    })
    expect(ok.number).toMatch(/^TE-TR-/)

    await expect(
      invoicing.issue({ idempotencyKey: `${P}-inv-bad1`, customer: customer('x', true), lines: [{ label: 'f', amount: dec('1') }], currency: 'TRY', issuer: 'US' }),
    ).rejects.toBeInstanceOf(InvoiceCurrencyError)
    await expect(
      invoicing.issue({ idempotencyKey: `${P}-inv-bad2`, customer: customer('x', true), lines: [{ label: 'f', amount: dec('1') }], currency: 'USD', issuer: 'TR' }),
    ).rejects.toBeInstanceOf(InvoiceCurrencyError)
    await expect(
      invoicing.issue({ idempotencyKey: `${P}-inv-bad3`, customer: customer('x', true), lines: [{ label: 'f', amount: dec('1') }], currency: 'TRY', issuer: 'TR' }),
    ).rejects.toThrow(/USD reference/)
  })
})

// ── outbox, pager ─────────────────────────────────────────────────────────────────────
describe('Mailer and InternalPager (critic B19, C26)', () => {
  it('queues an email into ops.outbox_message, idempotently, and refuses an unknown template', async () => {
    const mailer = createMockMailer()
    const msg = {
      to: `${P}-cfo@example.test`, template: 'consent.request', locale: 'en' as const,
      vars: { sliceRef: 'SL-1', buyerName: 'Lakeshore', sellerName: 'Northwind', instrument: 'azure_ptu', units: '40' },
      idempotencyKey: `${P}-mail-1`,
    }
    const a = await mailer.send(msg)
    const b = await mailer.send(msg)
    expect(a.outboxId).toBe(b.outboxId)

    const rows = await sql<{ channel: string; template: string; body: string }[]>`
      SELECT channel::text AS channel, template, body FROM ops.outbox_message WHERE id = ${a.outboxId}
    `
    expect(rows[0].channel).toBe('email')
    expect(rows[0].template).toBe('consent.request')
    // No mail.json yet (P5-J): the placeholder names the template and the variables.
    expect(rows[0].body).toContain('consent.request')

    await expect(mailer.send({ ...msg, template: 'not.a.template', idempotencyKey: `${P}-mail-2` })).rejects.toThrow(/catalogue/)
  })

  it('sends the slack channel into the same outbox', async () => {
    const mailer = createMockMailer()
    const { outboxId } = await mailer.sendSlack({
      to: `${P}-ops-channel`, template: 'alert.ingest_stale', locale: 'en',
      vars: { provider: 'azure_foundry', lastSuccessAt: '2026-09-10T00:00:00Z' }, idempotencyKey: `${P}-slack-1`,
    })
    const rows = await sql<{ channel: string }[]>`SELECT channel::text AS channel FROM ops.outbox_message WHERE id = ${outboxId}`
    expect(rows[0].channel).toBe('slack')
  })

  it('pages ops.internal_alert with a severity', async () => {
    const { alertId } = await createMockPager().page({ severity: 'sev2', code: `${P} recon.break`, summary: 'three-way break over $0.01', ref: 'slice-1' })
    const rows = await sql<{ severity: number; subject_ref: string }[]>`SELECT severity, subject_ref FROM ops.internal_alert WHERE id = ${alertId}`
    expect(rows[0].severity).toBe(2)
    expect(rows[0].subject_ref).toBe('slice-1')
  })
})

// ── reference data, blobs, limits ─────────────────────────────────────────────────────
describe('FxSource, BlobStore, RateLimiter', () => {
  it('falls back to the nearest prior FX date and names the date it used (critic A5)', async () => {
    await admin`
      INSERT INTO register.fx_rate (base, quote, rate_date, rate, source)
      VALUES ('USD', 'TRY', '2026-09-11', 41.1234567890, ${P + ' fixture'})
      ON CONFLICT (base, quote, rate_date) DO UPDATE SET source = EXCLUDED.source
    `
    // 12 and 13 September 2026 are a Saturday and a Sunday: no row, so the Friday rate stands.
    const r = await createMockFx().rate('USD', 'TRY', '2026-09-13')
    expect(r.rateDate).toBe('2026-09-11')
    expect(r.rate.toString()).toBe('41.123456789')
    await expect(createMockFx().rate('USD', 'XXX', '2026-09-13')).rejects.toThrow(/no USD\/XXX rate/)
  })

  it('stores a blob content-addressed and returns the sha256 core.document records', async () => {
    const blobs = createMockBlobs()
    const bytes = new TextEncoder().encode('evidence pack item 1')
    const a = await blobs.put(`${P}/doc`, bytes, 'text/plain')
    const b = await blobs.put(`${P}/doc`, bytes, 'text/plain')
    expect(a.storageKey).toBe(b.storageKey)
    expect(a.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(a.byteSize).toBe(bytes.byteLength)
    expect(await blobs.exists(a.storageKey)).toBe(true)
    expect(new TextDecoder().decode((await blobs.get(a.storageKey))!)).toBe('evidence pack item 1')
    expect(await blobs.get(`${P}/missing`)).toBeNull()
  })

  it('spends tokens from the DB bucket and refuses past the ceiling', async () => {
    const limiter = createMockRateLimiter()
    const key = `${P}-r1`
    const first = await limiter.take('report_link', key, 59)
    expect(first.allowed).toBe(true)
    expect(first.remaining).toBe(1)
    expect((await limiter.take('report_link', key, 1)).allowed).toBe(true)
    const refused = await limiter.take('report_link', key, 1)
    expect(refused.allowed).toBe(false)
    expect(refused.remaining).toBe(0)
  })

  it('refills on the WALL clock while the business clock stays pinned (P5-J#1: the walkthrough report link)', async () => {
    // The business clock is FixedClock(EPOCH) for this whole file. A bucket drained a real
    // day ago (the shared database after a day of QA traffic) must refill anyway.
    const limiter = createMockRateLimiter()
    const key = `${P}-wall`
    await admin`
      INSERT INTO ops.rate_limit_bucket (bucket_key, tokens, refilled_at)
      VALUES (${'report_link:' + key}, -11, now() - interval '25 hours')
      ON CONFLICT (bucket_key) DO UPDATE SET tokens = -11, refilled_at = now() - interval '25 hours'
    `
    const r = await limiter.take('report_link', key, 1)
    expect(r.allowed).toBe(true)
    expect(r.remaining).toBe(59)
    const [row] = await admin<{ fresh: boolean }[]>`
      SELECT refilled_at > now() - interval '1 minute' AS fresh FROM ops.rate_limit_bucket WHERE bucket_key = ${'report_link:' + key}`
    expect(row.fresh).toBe(true)
  })

  it('does not refill inside the wall-clock window, and refills a bucket stamped in the future by an advanced business clock', async () => {
    const limiter = createMockRateLimiter()
    const drained = `${P}-drained`
    await admin`
      INSERT INTO ops.rate_limit_bucket (bucket_key, tokens, refilled_at) VALUES (${'report_link:' + drained}, 0, now() - interval '2 hours')
      ON CONFLICT (bucket_key) DO UPDATE SET tokens = 0, refilled_at = now() - interval '2 hours'
    `
    const refused = await limiter.take('report_link', drained, 1)
    expect(refused.allowed).toBe(false)
    expect(refused.resetAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)

    const future = `${P}-future`
    await admin`
      INSERT INTO ops.rate_limit_bucket (bucket_key, tokens, refilled_at) VALUES (${'report_link:' + future}, 0, now() + interval '5 days')
      ON CONFLICT (bucket_key) DO UPDATE SET tokens = 0, refilled_at = now() + interval '5 days'
    `
    expect((await limiter.take('report_link', future, 1)).allowed).toBe(true)
  })

  it('reads refilled_at as ISO-Z text, whatever the driver maps timestamptz to (the Next-runtime throw)', async () => {
    // A connection with no timestamptz parser hands back `2026-09-14 09:00:00+00`; the adapter
    // must not depend on the driver's mapping. Force text for every OID and take a token.
    const textOnly = (await import('postgres')).default(
      (process.env.DATABASE_URL as string).replace(/\/[^/?]+(\?|$)/, `/${db.name}$1`),
      { max: 1, prepare: false, onnotice: () => {}, fetch_types: false, types: { tz: { to: 1184, from: [1184], serialize: (x: string) => x, parse: (x: string) => x } } },
    )
    setMockSql(textOnly as never)
    try {
      const [probe] = await textOnly<{ at: unknown }[]>`SELECT now() AS at`
      expect(typeof probe.at).toBe('string') // the shape that made the old adapter throw
      const r = await createMockRateLimiter().take('sign_in', `${P}-text`, 1)
      expect(r.allowed).toBe(true)
      expect(r.resetAt).toMatch(/Z$/)
    } finally {
      setMockSql(sql as never)
      await textOnly.end({ timeout: 5 })
    }
  })
})

// ── the third recon leg ───────────────────────────────────────────────────────────────
// Round 4 · Part 3 (lane L10): no longer a mock. The provider's execution statement is the application's own record,
// market.provider_billing_observation (0612), proved in tests/db/provider-billing-observation.test.ts; the mock's copy of
// the settlement amount (adapters/mock/provider-billing.ts, deleted) was the tautology the plan removes.

// ── the factory (P5-J report request 2) ───────────────────────────────────────────────
describe('adapters() bundle', () => {
  it('installs the mail bundles, so a mail from any package renders its real body, not the placeholder', async () => {
    const { adapters, resetAdapters } = await import('@/adapters')
    const { renderMail } = await import('@/lib/report/mail')
    const { setMailBundles } = await import('@/adapters/mock/mailer')
    const saved = { ...process.env }
    for (const f of (await import('@/adapters/types')).MOCK_FLAGS) process.env[f] = '1'
    // The clock installer reads ops.clock_override on the migrator URL: point it at this
    // file's clone (no override row → CLOCK_EPOCH), never at the shared database.
    process.env.DATABASE_MIGRATOR_URL = (process.env.DATABASE_MIGRATOR_URL as string).replace(/\/[^/?]+(\?|$)/, `/${db.name}$1`)
    resetAdapters()
    try {
      const vars = { sliceRef: 'SL-9', buyerName: 'Lakeshore', sellerName: 'Northwind', instrument: 'azure_ptu', units: '40' }
      const a = await adapters()
      const { outboxId } = await a.mailer.send({ to: `${P}-bundle@example.test`, template: 'consent.request', locale: 'tr', vars, idempotencyKey: `${P}-bundle-1` })
      const [row] = await sql<{ subject: string; body: string }[]>`SELECT subject, body FROM ops.outbox_message WHERE id = ${outboxId}`
      expect(row.body).not.toMatch(/has no body in messages/)
      expect(row).toEqual(renderMail('tr', 'consent.request', vars))
    } finally {
      resetAdapters()
      setMailBundles({})
      process.env = saved
      await (await import('@/lib/db/client')).closeDb()
      setClockProvider(() => new FixedClock(EPOCH))
    }
  })
})
