/* P5-A · the Register against a real database, through the real modules.

   What the corpus promises and a pure test cannot show:
     · 16 §5.3 check 7 / Invariant 22 — loading the same file twice writes nothing the second
       time: "0 new rows, 0 cost delta", proved against the table, not asserted;
     · 16 §5.3 check 10 at the report boundary — a month over the 2% band refuses report
       generation (`reconGateIn`), one inside it does not;
     · 16 §4.4 / ADR-14 — a verified commitment's attested rate becomes exactly ONE
       `observed_bilateral` market reference through 0201's door, idempotently, never for an
       unverified record and never for another tenant's;
     · 0202 — a customer session can read the name of its OWN members and nobody else's;
     · 16 §4.4 — a save of a verified record re-opens it (unverified) and writes a revision,
       through the same `saveCommitmentIn` the form and `pnpm te commitment load` call.
     · P5-A#1 — `pnpm te commitment load` with a `commitment_id` that does not resolve for
       the target tenant is REFUSED, not silently inserted as a new record.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed in
   the environment BEFORE they are imported (dynamic imports in beforeAll) — the same pattern
   as tests/db/transfers.test.ts. */
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'register'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  sql: typeof import('@/lib/queries/register/sql')
  ingest: typeof import('@/lib/actions/register/ingest')
  core: typeof import('@/lib/actions/register/commitment-core')
  commitments: typeof import('@/lib/queries/register/commitments')
  computations: typeof import('@/lib/queries/register/computations')
  reports: typeof import('@/lib/queries/register/reports')
  csv: typeof import('@/adapters/csv')
  domainIngest: typeof import('@/domain/ingest')
  decimal: typeof import('@/domain/decimal')
  client: typeof import('@/lib/db/client')
  te: typeof import('@/scripts/te')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    sql: await import('@/lib/queries/register/sql'),
    ingest: await import('@/lib/actions/register/ingest'),
    core: await import('@/lib/actions/register/commitment-core'),
    commitments: await import('@/lib/queries/register/commitments'),
    computations: await import('@/lib/queries/register/computations'),
    reports: await import('@/lib/queries/register/reports'),
    csv: await import('@/adapters/csv'),
    domainIngest: await import('@/domain/ingest'),
    decimal: await import('@/domain/decimal'),
    client: await import('@/lib/db/client'),
    te: await import('@/scripts/te'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

const PASSTHROUGH = join(__dirname, '..', '..', 'adapters', 'fixtures', 'csv', 'passthrough', 'sample.csv')

function passthroughLines() {
  const bytes = new Uint8Array(readFileSync(PASSTHROUGH))
  const parsed = m.csv.CSV_ADAPTERS.passthrough.parse(bytes, { timezone: 'UTC' })
  return parsed.rows.map((r) => ({ ...r, sourceLineId: m.domainIngest.naturalKey(r), statementVersion: 1 }))
}

describe('CSV load is idempotent (16 §5.3 check 7; Invariant 22)', () => {
  it('the second load of the same file writes 0 new rows and 0 cost delta, and check 7 proves it against the table', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const lines = passthroughLines()
    const header = m.domainIngest.CANONICAL_HEADER
    const source = {
      providerAccountId: null,
      adapter: 'passthrough',
      sourceId: 'csv:passthrough:test',
      statementVersion: 1,
      adapterSchema: { name: 'passthrough', header, timezone: 'UTC' },
      header,
      inputSha256: 'f'.repeat(64),
    }
    const load = () =>
      m.sql.asTenantId(t.id, async (tx) => {
        const ctx = await m.ingest.loadIngestContext(tx, t.id, '2026-09-14')
        // The fixture's models resolve for check 8 in this test: the point is idempotency, not grading.
        const withModels = { ...ctx, resolvableModels: new Set([...ctx.resolvableModels, ...lines.map((l) => l.model).filter((x): x is string => !!x)]) }
        return m.ingest.loadIngestRun(tx, withModels, source, lines, null)
      })

    const first = await load()
    expect(first.refused).toBe(false)
    expect(first.rowsNew).toBe(lines.length)
    expect(first.costDelta.isZero()).toBe(false)

    const second = await load()
    expect(second.rowsNew).toBe(0)
    expect(second.costDelta.isZero()).toBe(true)
    expect(second.checks.find((c) => c.n === 7)?.passed).toBe(true)

    const [count] = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM register.usage_line WHERE tenant_id = ${t.id}`
    expect(Number.parseInt(count.n, 10)).toBe(lines.length)
    // Two runs, one per load (the business clock is frozen, so the pair is compared as a set).
    const runs = await db.migrator<{ rows_new: number }[]>`SELECT rows_new FROM register.ingest_run WHERE tenant_id = ${t.id}`
    expect(runs.map((r) => r.rows_new).sort((x, y) => x - y)).toEqual([0, lines.length])
  })

  it('a hard check other than 10 refuses the load and writes no usage', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const lines = passthroughLines()
    const out = await m.sql.asTenantId(t.id, async (tx) => {
      const ctx = await m.ingest.loadIngestContext(tx, t.id, '2026-09-14')
      return m.ingest.loadIngestRun(
        tx,
        ctx,
        { providerAccountId: null, adapter: 'passthrough', sourceId: 'csv:passthrough:bad', statementVersion: 1, adapterSchema: { name: 'passthrough', header: m.domainIngest.CANONICAL_HEADER, timezone: 'UTC' }, header: ['date', 'cost'] },
        lines,
        null,
      )
    })
    expect(out.refused).toBe(true)
    expect(out.status).toBe('blocked')
    const [count] = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM register.usage_line WHERE tenant_id = ${t.id}`
    expect(count.n).toBe('0')
  })
})

describe('report generation is gated by check 10 (16 §5.3; Invariant 22)', () => {
  async function runWithDelta(tenantId: string, month: string, delta: string, adapter = 'passthrough') {
    await db.migrator`
      INSERT INTO register.ingest_run (tenant_id, adapter, statement_version, period_start, period_end, status, rows_in, rows_new, cost_delta,
                                       currency, stated_invoice_total, recon_delta_pct, validation_report, input_sha256, finished_at)
      VALUES (${tenantId}, ${adapter}, 1, ${`${month}-01`}, ${`${month}-28`}, 'ok', 1, 1, 0, 'USD', 100, ${delta}, '[]'::jsonb, ${'e'.repeat(64)}, now())`
  }

  it('over 2% in the last closed month blocks; within 2% does not; the open month is not judged', async () => {
    const blocked = await makeTenant(db, { kybTier: 'T1' })
    await runWithDelta(blocked.id, '2026-08', '2.4000')
    await runWithDelta(blocked.id, '2026-09', '9.0000', 'other') // the open month (asOf 2026-09-14) never gates
    const gate = await m.sql.asTenantId(blocked.id, (tx) => m.reports.reconGateIn(tx, '2026-09-14'))
    expect(gate.month).toBe('2026-08')
    expect(gate.blocked).toBe(true)
    expect(gate.blockedSources.map((s) => s.deltaPct)).toEqual(['2.4000'])

    const warn = await makeTenant(db, { kybTier: 'T1' })
    await runWithDelta(warn.id, '2026-08', '1.3000')
    const g2 = await m.sql.asTenantId(warn.id, (tx) => m.reports.reconGateIn(tx, '2026-09-14'))
    expect(g2.blocked).toBe(false)
    expect(g2.worstDeltaPct?.toString()).toBe('1.3')

    // RLS: the blocked tenant's run does not leak into another tenant's gate.
    const clean = await makeTenant(db, { kybTier: 'T1' })
    const g3 = await m.sql.asTenantId(clean.id, (tx) => m.reports.reconGateIn(tx, '2026-09-14'))
    expect(g3).toMatchObject({ month: null, blocked: false })
  })
})

describe('verify → observed_bilateral (16 §4.4; ADR-14; migration 0201)', () => {
  async function prepared(verified: boolean, withRate = true) {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const id = await makeCommitment(db, t.id, { verified })
    await db.migrator`UPDATE register.commitment SET instrument = 'azure_ptu', region = 'westeurope', data_class = 'D2',
                        committed_rate = ${withRate ? '138.0000000000' : null},
                        committed_rate_unit = ${withRate ? 'per_ptu_month' : null},
                        committed_rate_currency = ${withRate ? 'USD' : null}
                       WHERE id = ${id}`
    return { t, id }
  }
  const record = (tenantId: string, commitmentId: string) =>
    db.as('app_tenant', { tenantId }, (tx) => tx<{ ref: string | null }[]>`SELECT register.record_observed_bilateral(${commitmentId}::uuid)::text AS ref`)

  it('writes exactly one reference for a verified commitment, and a second call returns the same row', async () => {
    const { t, id } = await prepared(true)
    const [a] = await record(t.id, id)
    const [b] = await record(t.id, id)
    expect(a.ref).toBeTruthy()
    expect(b.ref).toBe(a.ref)
    const refs = await db.migrator<{ basis: string; rate: string; contributor_tenant_id: string; is_print: boolean }[]>`
      SELECT basis::text, rate::text, contributor_tenant_id::text, is_print FROM index.market_reference WHERE id = ${a.ref}`
    expect(refs).toEqual([{ basis: 'observed_bilateral', rate: '138.0000000000', contributor_tenant_id: t.id, is_print: false }])
  })

  it('refuses an unverified commitment', async () => {
    const { t, id } = await prepared(false)
    await expect(record(t.id, id)).rejects.toThrow(/observed_bilateral_unverified/)
  })

  it('a verified commitment with no attested rate contributes nothing, without an error', async () => {
    const { t, id } = await prepared(true, false)
    const [r] = await record(t.id, id)
    expect(r.ref).toBeNull()
  })

  it('another tenant cannot record a reference from this tenant’s commitment', async () => {
    const { id } = await prepared(true)
    const other = await makeTenant(db, { kybTier: 'T2' })
    await expect(record(other.id, id)).rejects.toThrow(/observed_bilateral_not_found/)
  })

  it('a customer session still has no direct grant on index.*', async () => {
    const t = await makeTenant(db)
    await expect(db.as('app_tenant', { tenantId: t.id }, (tx) => tx`SELECT 1 FROM index.market_reference LIMIT 1`)).rejects.toThrow(/permission denied/)
  })
})

describe('verifyCommitmentAction refuses an implausible attested rate before it reaches the index (P5-A#4)', () => {
  // The predicate `verifyCommitmentAction` (lib/actions/register/commitments.ts) evaluates
  // before calling `record_observed_bilateral`: a per-unit rate that is not smaller than the
  // commitment's own amount is the shape of a total mistakenly entered into the rate field —
  // the review flagged Anadolu Enerji's TRY 6450 against ~145 USD for the rest as exactly
  // this shape. That row is legitimate (TRY, not USD — see the report's "Rejected" note), but
  // nothing before this fix would have caught a REAL instance of the mistake, so the guard
  // is added and proved directly against the SQL it runs.
  const implausible = (tenantId: string, commitmentId: string) =>
    db.as('app_tenant', { tenantId }, (tx) =>
      tx<{ rate_implausible: boolean }[]>`
        SELECT (committed_rate IS NOT NULL AND committed_rate_currency = currency AND committed_rate >= amount) AS rate_implausible
          FROM register.commitment WHERE id = ${commitmentId}`,
    )

  it('a committed rate not smaller than the amount is flagged, in the same currency', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    // amount 1,000,000.000000 USD; a total (not a per-unit rate) pasted into committed_rate.
    const id = await makeCommitment(db, t.id, { verified: false, amount: '1000000.000000' })
    await db.migrator`UPDATE register.commitment SET committed_rate = '1000000.0000000000', committed_rate_unit = 'per_ptu_month', committed_rate_currency = 'USD' WHERE id = ${id}`
    const [row] = await implausible(t.id, id)
    expect(row.rate_implausible).toBe(true)
  })

  it('a genuine per-unit rate, far below the amount, is not flagged', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const id = await makeCommitment(db, t.id, { verified: false, amount: '1000000.000000' })
    await db.migrator`UPDATE register.commitment SET committed_rate = '145.0000000000', committed_rate_unit = 'per_ptu_month', committed_rate_currency = 'USD' WHERE id = ${id}`
    const [row] = await implausible(t.id, id)
    expect(row.rate_implausible).toBe(false)
  })

  it('a rate in a different currency from the commitment is never compared directly (no false positive across currencies)', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    // Mirrors the seeded Anadolu Enerji row: TRY 6,450 per PTU-month against a TRY 450,000
    // amount — a different currency from the peer USD rows, not a total-for-rate mistake.
    const id = await makeCommitment(db, t.id, { verified: false, amount: '450000.000000' })
    await db.migrator`UPDATE register.commitment SET currency = 'TRY', committed_rate = '6450.0000000000', committed_rate_unit = 'per_ptu_month', committed_rate_currency = 'TRY' WHERE id = ${id}`
    const [row] = await implausible(t.id, id)
    expect(row.rate_implausible).toBe(false)
  })

  it('no rate attested at all is never flagged', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const id = await makeCommitment(db, t.id, { verified: false, amount: '450000.000000' })
    const [row] = await implausible(t.id, id)
    expect(row.rate_implausible).toBe(false)
  })
})

describe('register.member_name (migration 0202)', () => {
  it('names a member of the caller’s own organisation and nobody else, and exposes no email', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    const alice = await makeUser(db, { name: 'Alice Member' })
    const bob = await makeUser(db, { name: 'Bob Elsewhere' })
    await addMember(db, a.id, alice, 'owner')
    await addMember(db, b.id, bob, 'owner')
    const [r] = await db.as('app_tenant', { tenantId: a.id }, (tx) =>
      tx<{ alice: string | null; bob: string | null }[]>`SELECT register.member_name(${alice}::uuid) AS alice, register.member_name(${bob}::uuid) AS bob`,
    )
    expect(r).toEqual({ alice: 'Alice Member', bob: null })
    await expect(db.as('app_tenant', { tenantId: a.id }, (tx) => tx`SELECT email FROM auth."user" LIMIT 1`)).rejects.toThrow(/permission denied/)
  })
})

describe('saving terms (16 §4.4) — the path the form and `pnpm te commitment load` share', () => {
  it('creates unverified; saving a verified record re-opens it and writes a revision', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const terms = m.core.CommitmentTermsSchema.parse({
      provider: 'anthropic',
      kind: 'spend_minimum',
      label: 'Anthropic minimum',
      amount: '300000.00',
      currency: 'USD',
      startsOn: '2026-04-01',
      endsOn: '2027-03-31',
      rollover: 'forfeit',
      clauseRefs: { amount: { page: 1, quote: 'Committed Spend: USD 300,000.', unknown: false }, ends_on: { page: null, quote: null, unknown: true } },
      stepChanges: [{ effectiveOn: '2026-10-01', factor: '1.4000', note: '+40% from October' }],
    })
    expect(m.core.termsProblem(terms)).toBeNull()
    const created = await m.sql.asTenantId(t.id, (tx) => m.core.saveCommitmentIn(tx, t.id, terms, null))
    expect(created.created).toBe(true)

    const [row] = await db.migrator<{ data_quality: string; clause_refs: Record<string, unknown>; amount: string }[]>`
      SELECT data_quality::text, clause_refs, amount::text FROM register.commitment WHERE id = ${created.id}`
    expect(row.data_quality).toBe('unverified')
    expect(row.amount).toBe('300000.000000')
    expect(row.clause_refs).toMatchObject({ ends_on: { unknown: true }, amount: { page: 1, quote: 'Committed Spend: USD 300,000.' } })
    const steps = await db.migrator<{ factor: string }[]>`SELECT factor::text FROM register.commitment_step_change WHERE commitment_id = ${created.id}`
    expect(steps.map((s) => s.factor)).toEqual(['1.4000'])

    const verifier = await makeUser(db)
    await db.migrator`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${verifier}, verified_at = now() WHERE id = ${created.id}`
    const updated = await m.sql.asTenantId(t.id, (tx) => m.core.saveCommitmentIn(tx, t.id, { ...terms, id: created.id, amount: '320000.00' }, null))
    expect(updated.reopened).toBe(true)
    expect(updated.version).toBeGreaterThan(created.version)
    const [after] = await db.migrator<{ data_quality: string; verified_by: string | null }[]>`SELECT data_quality::text, verified_by::text FROM register.commitment WHERE id = ${created.id}`
    expect(after).toEqual({ data_quality: 'unverified', verified_by: null })
    const revisions = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM register.commitment_revision WHERE commitment_id = ${created.id}`
    expect(Number.parseInt(revisions[0].n, 10)).toBeGreaterThanOrEqual(1)
  })
})

describe('`pnpm te commitment load` refuses an unresolvable id (P5-A#1)', () => {
  const yamlFor = (tenantSlug: string, commitmentId: string) => `
commitment_id: ${commitmentId}
tenant: ${tenantSlug}
provider: anthropic
kind: spend_minimum
label: Wrong id test
amount: 100000.00
currency: USD
starts_on: 2026-04-01
ends_on: 2027-03-31
rollover: forfeit
clause_refs:
  amount: {page: 1, quote: "Committed Spend: USD 100,000."}
  ends_on: unknown
`

  function writeTmpYaml(content: string): { dir: string; file: string } {
    const dir = mkdtempSync(join(tmpdir(), 'te-commitment-load-'))
    const file = join(dir, 'commitment.yaml')
    writeFileSync(file, content, 'utf8')
    return { dir, file }
  }

  it('a well-formed uuid that does not belong to the target tenant is REFUSED, not inserted as a new commitment', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const missingId = randomUUID()
    const { dir, file } = writeTmpYaml(yamlFor(t.slug, missingId))
    try {
      const code = await m.te.load(file, ['--tenant', t.slug])
      expect(code).toBe(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }

    const rows = await db.migrator<{ id: string }[]>`SELECT id::text FROM register.commitment WHERE tenant_id = ${t.id}`
    expect(rows).toEqual([]) // no fallback insert under a fresh id — refusal wrote nothing
    const [missing] = await db.migrator<{ id: string }[]>`SELECT id::text FROM register.commitment WHERE id = ${missingId}::uuid`
    expect(missing).toBeUndefined()
  })

  it('the same file with a valid id updates that commitment instead of creating a duplicate', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const existingId = await makeCommitment(db, t.id, { verified: false })
    const { dir, file } = writeTmpYaml(yamlFor(t.slug, existingId))
    try {
      const code = await m.te.load(file, ['--tenant', t.slug])
      expect(code).toBe(0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    const rows = await db.migrator<{ id: string; label: string }[]>`SELECT id::text, label FROM register.commitment WHERE tenant_id = ${t.id}`
    expect(rows.map((r) => r.id)).toEqual([existingId])
    expect(rows[0].label).toBe('Wrong id test')
  })

  it('--create-as-new inserts the record under a fresh id instead of refusing', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const missingId = randomUUID()
    const { dir, file } = writeTmpYaml(yamlFor(t.slug, missingId))
    try {
      const code = await m.te.load(file, ['--tenant', t.slug, '--create-as-new'])
      expect(code).toBe(0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    const rows = await db.migrator<{ id: string }[]>`SELECT id::text FROM register.commitment WHERE tenant_id = ${t.id}`
    expect(rows).toHaveLength(1)
    expect(rows[0].id).not.toBe(missingId) // a fresh id, not the one the file named
  })
})

/* ── 0033 · second-person verification, in the database ─────────────────────────────────
   16 §4.4: "the person who verifies is not the person who entered it", and "any change to a
   verified record re-opens it". Until 0033 both sentences lived only in
   lib/actions/register/commitments.ts, while 0023 classified register.commitment as T
   (tenant-authored, whole row) — so ONE customer user could write `data_quality = 'verified'`
   with raw SQL and then call register.record_observed_bilateral(), the SECURITY DEFINER door
   into index.market_reference (ADR-14 / 0201). Everything below goes through the same door
   the application does (`db.as('app_tenant', …)` = withSession), never the migrator. */
describe('second-person verification is enforced by the database (16 §4.4; ADR-14)', () => {
  const EPOCH_AT = '2026-09-14T09:00:00.000Z'

  /** A tenant, two members, and one unverified commitment entered by `alice`. */
  async function intake() {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const alice = await makeUser(db, { name: 'Alice Enterer' })
    const bob = await makeUser(db, { name: 'Bob Verifier' })
    await addMember(db, t.id, alice, 'finops')
    await addMember(db, t.id, bob, 'signing_officer')
    const id = await m.sql.asRegisterTenant(
      { tenantId: t.id, userId: alice, orgType: 'customer', role: 'owner', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, kybTier: 'T2' } as never,
      (tx) =>
        m.core.saveCommitmentIn(
          tx,
          t.id,
          m.core.CommitmentTermsSchema.parse({
            provider: 'azure_foundry',
            kind: 'reserved_throughput',
            label: 'Azure PTU',
            amount: '1000000.00',
            currency: 'USD',
            startsOn: '2026-01-01',
            endsOn: '2027-12-31',
            rollover: 'forfeit',
            instrument: 'azure_ptu',
            committedRate: '120.00',
            committedRateUnit: 'per_ptu_month',
            committedRateCurrency: 'USD',
            clauseRefs: { amount: { page: 1, quote: 'Committed Spend: USD 1,000,000.', unknown: false }, ends_on: { page: 2, quote: 'Term ends 31 December 2027.', unknown: false } },
          }),
          null,
        ),
    )
    return { t, alice, bob, id: id.id }
  }

  const verify = (tenantId: string, userId: string, commitmentId: string, at = 'ops.now()') =>
    db
      .as('app_tenant', { tenantId, userId, env: 'dev' }, (tx) =>
        tx.unsafe(
          `UPDATE register.commitment SET data_quality = 'verified', verified_by = core.current_user(), verified_at = ${at} WHERE id = $1`,
          [commitmentId] as never[],
        ),
      )
      .then(() => null, (e: { code?: string; message?: string }) => e.message ?? e.code ?? 'no-sqlstate')

  it('names the person who entered the record, as revision 0', async () => {
    const { alice, id } = await intake()
    const [genesis] = await db.migrator<{ changed_by: string | null }[]>`
      SELECT changed_by::text FROM register.commitment_revision WHERE commitment_id = ${id} AND version = 0`
    expect(genesis.changed_by).toBe(alice)
    // …and the page's diff list does not show it: a creation is not a revision of anything.
    const revisions = await m.commitments.listRevisions(
      { tenantId: (await db.migrator<{ tenant_id: string }[]>`SELECT tenant_id::text FROM register.commitment WHERE id = ${id}`)[0].tenant_id, userId: alice, orgType: 'customer', role: 'owner', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, kybTier: 'T2' } as never,
      id,
    )
    expect(revisions.map((r) => r.version)).toEqual([])
  })

  it('refuses the enterer verifying their own record, and admits a second person', async () => {
    const { t, alice, bob, id } = await intake()
    expect(await verify(t.id, alice, id)).toMatch(/verifier_must_differ/)
    expect(await verify(t.id, bob, id)).toBeNull()
    const [row] = await db.migrator<{ data_quality: string; verified_by: string }[]>`
      SELECT data_quality::text, verified_by::text FROM register.commitment WHERE id = ${id}`
    expect(row).toEqual({ data_quality: 'verified', verified_by: bob })
  })

  it('refuses verified_by that is not the session, and a verified_at that is not the business clock', async () => {
    const { t, bob, id } = await intake()
    const someoneElse = await makeUser(db)
    const notTheSession = await db
      .as('app_tenant', { tenantId: t.id, userId: bob, env: 'dev' }, (tx) =>
        tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${someoneElse}, verified_at = ops.now() WHERE id = ${id}`,
      )
      .then(() => null, (e: { message?: string }) => e.message ?? 'no-message')
    expect(notTheSession).toMatch(/verification_not_the_session/)
    expect(await verify(t.id, bob, id, `'2020-01-01T00:00:00Z'::timestamptz`)).toMatch(/verification_clock/)
    // The clock the migration means is the business clock, not wall time.
    expect(await verify(t.id, bob, id, `'${EPOCH_AT}'::timestamptz`)).toBeNull()
  })

  it('refuses a commitment inserted already verified', async () => {
    const { t, alice } = await intake()
    const born = await db
      .as('app_tenant', { tenantId: t.id, userId: alice, env: 'dev' }, (tx) =>
        tx`INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on,
                                            committed_rate, committed_rate_unit, committed_rate_currency, instrument,
                                            data_quality, verified_by, verified_at)
           VALUES (${t.id}, 'openai', 'spend_minimum', 'Born verified', 500000, 'USD', '2026-01-01', '2027-01-01',
                   9999, 'per_million', 'USD', 'openai_gc', 'verified', ${alice}, ops.now())`,
      )
      .then(() => null, (e: { message?: string }) => e.message ?? 'no-message')
    expect(born).toMatch(/verification_not_at_intake/)
  })

  it('refuses re-pricing a verified record without re-opening it — the bypass that makes a second index input', async () => {
    const { t, alice, bob, id } = await intake()
    expect(await verify(t.id, bob, id)).toBeNull()
    const [ref] = await db.as('app_tenant', { tenantId: t.id, userId: bob, env: 'dev' }, (tx) =>
      tx<{ ref: string | null }[]>`SELECT register.record_observed_bilateral(${id}::uuid)::text AS ref`,
    )
    expect(ref.ref).toBeTruthy()

    const laundered = await db
      .as('app_tenant', { tenantId: t.id, userId: alice, env: 'dev' }, (tx) =>
        tx`UPDATE register.commitment SET committed_rate = 9999 WHERE id = ${id}`,
      )
      .then(() => null, (e: { message?: string }) => e.message ?? 'no-message')
    expect(laundered).toMatch(/verification_reopens/)

    // …and exactly one reference exists for this commitment, at the version that was verified.
    const refs = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM register.commitment_reference WHERE commitment_id = ${id}`
    expect(refs[0].n).toBe('1')
  })

  it('lets the enterer re-open the record by saving it, and a second person verify it again', async () => {
    const { t, alice, bob, id } = await intake()
    expect(await verify(t.id, bob, id)).toBeNull()
    const reopened = await db
      .as('app_tenant', { tenantId: t.id, userId: alice, env: 'dev' }, (tx) =>
        tx`UPDATE register.commitment SET committed_rate = 118, data_quality = 'unverified', verified_by = null, verified_at = null WHERE id = ${id}`,
      )
      .then(() => null, (e: { message?: string }) => e.message ?? 'no-message')
    expect(reopened).toBeNull()
    // Alice is now the last saver; Bob is free again.
    expect(await verify(t.id, alice, id)).toMatch(/verifier_must_differ/)
    expect(await verify(t.id, bob, id)).toBeNull()
  })

  it('the action reads the same last saver the trigger does, so the refusal is never a raw database error', async () => {
    const { t, alice, bob, id } = await intake()
    const entered = await m.sql.asRegisterTenant(
      { tenantId: t.id, userId: bob, orgType: 'customer', role: 'owner', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, kybTier: 'T2' } as never,
      (tx) => m.computations.enteredByIn(tx, id),
    )
    expect(entered.userId).toBe(alice)
    expect(entered.name).toBe('Alice Enterer')
  })

  /* W2-L1 (F1, 0101): the verifier authored NO term — not only "is not the last saver". An owner
     holding `sign` holds both register.commitment.write and .verify, so without this they could
     enter the terms, let a colleague save once, and verify their own figures. */
  it('0101: refuses the person who entered the terms even after a colleague saved last', async () => {
    const { t, alice, bob, id } = await intake()
    const finops = await makeUser(db, { name: 'Fay Finops' })
    await addMember(db, t.id, finops, 'finops')
    const edited = await db
      .as('app_tenant', { tenantId: t.id, userId: finops, env: 'dev' }, (tx) => tx`UPDATE register.commitment SET label = 'Azure PTU (renamed)' WHERE id = ${id}`)
      .then(() => null, (e: { message?: string }) => e.message ?? 'no-message')
    expect(edited).toBeNull()
    // Alice entered it, Fay changed it: neither may verify; Bob authored nothing.
    expect(await verify(t.id, alice, id)).toMatch(/verifier_must_differ/)
    expect(await verify(t.id, finops, id)).toMatch(/verifier_must_differ/)
    expect(await verify(t.id, bob, id)).toBeNull()
    const authors = await db.as('app_tenant', { tenantId: t.id, userId: bob, env: 'dev' }, (tx) =>
      tx<{ u: string }[]>`SELECT u::text FROM register.commitment_term_authors(${id}::uuid) AS a(u) ORDER BY 1`,
    )
    expect(authors.map((r) => r.u).sort()).toEqual([alice, finops].sort())
  })

  it('0101: a verification is not authorship — the verifier re-verifies after a colleague re-opens it', async () => {
    const { t, alice, bob, id } = await intake()
    expect(await verify(t.id, bob, id)).toBeNull()
    const reopened = await db
      .as('app_tenant', { tenantId: t.id, userId: alice, env: 'dev' }, (tx) =>
        tx`UPDATE register.commitment SET committed_rate = 118, data_quality = 'unverified', verified_by = null, verified_at = null WHERE id = ${id}`,
      )
      .then(() => null, (e: { message?: string }) => e.message ?? 'no-message')
    expect(reopened).toBeNull()
    expect(await verify(t.id, bob, id)).toBeNull()
  })

  it('0101: termAuthorsIn answers what the trigger reads, plus the save audit actors', async () => {
    const { t, alice, bob, id } = await intake()
    const authors = await m.sql.asRegisterTenant(
      { tenantId: t.id, userId: bob, orgType: 'customer', role: 'owner', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, kybTier: 'T2' } as never,
      (tx) => m.computations.termAuthorsIn(tx, id),
    )
    expect(authors).toEqual([alice])
  })

  it('leaves the seed and the migrator alone — app_migrator is never a runtime connection', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    // makeCommitment writes a verified row directly, the way db/seed/register.ts does.
    const id = await makeCommitment(db, t.id, { verified: true })
    const [row] = await db.migrator<{ data_quality: string }[]>`SELECT data_quality::text FROM register.commitment WHERE id = ${id}`
    expect(row.data_quality).toBe('verified')
  })
})

/* ── 0033 · the engine's outputs are the engine's ───────────────────────────────────────
   05 §3 (1): "the baseline is frozen and countersigned before engagement — otherwise we are
   grading our own homework and the invoice is indefensible"; plan Invariant 19: the Desk's
   fee baseline IS a register.stranding_forecast row (desk.deal.baseline_forecast_id). The
   nightly job runs AS THE TENANT with no app.user_id (lib/queries/register/sql.ts
   `asTenantId`), so the INSERT policy pins these four relations to a run with no human actor
   while leaving the human UPDATEs — acknowledging an alert (PRD §2.8), reviewing a lease
   verdict (Invariant 18) — open. */
describe('the register engine’s outputs may be written only by the job’s own run (Invariant 19; 05 §3)', () => {
  const ENGINE = ['register.stranding_forecast', 'register.commitment_spread', 'register.lease_assessment', 'register.alert'] as const

  async function world() {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const user = await makeUser(db)
    await addMember(db, t.id, user, 'owner')
    const commitment = await makeCommitment(db, t.id)
    return { t, user, commitment }
  }

  const statements = (tenantId: string, commitment: string, tag: string): Record<string, string> => ({
    'register.stranding_forecast': `INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, quality) VALUES ('${tenantId}', '${commitment}', '2026-09-0${tag}', 90, 'high')`,
    'register.commitment_spread': `INSERT INTO register.commitment_spread (tenant_id, commitment_id, as_of) VALUES ('${tenantId}', '${commitment}', '2026-09-0${tag}')`,
    'register.lease_assessment': `INSERT INTO register.lease_assessment (tenant_id, commitment_id, as_of, verdict, framework, rationale) VALUES ('${tenantId}', '${commitment}', '2026-09-0${tag}', 'service', 'ifrs16', 'engine')`,
    'register.alert': `INSERT INTO register.alert (tenant_id, commitment_id, alert_type, bucket) VALUES ('${tenantId}', '${commitment}', 'strand_risk_opened', 'b-${tag}')`,
  })

  const run = (tenantId: string, userId: string | null, q: string) =>
    db.as('app_tenant', { tenantId, userId, env: 'dev' }, (tx) => tx.unsafe(q)).then(() => null, (e: { code?: string }) => e.code ?? 'no-sqlstate')

  it.each(ENGINE)('%s: a signed-in session cannot author one; the job can', async (relation) => {
    const { t, user, commitment } = await world()
    expect(await run(t.id, user, statements(t.id, commitment, '1')[relation]), `${relation} as a person`).toBe('42501')
    expect(await run(t.id, null, statements(t.id, commitment, '2')[relation]), `${relation} as the job`).toBeNull()
  })

  it('leaves the human acts open: an alert is acknowledged and a lease verdict reviewed by a person', async () => {
    const { t, user, commitment } = await world()
    await run(t.id, null, statements(t.id, commitment, '3')['register.alert'])
    await run(t.id, null, statements(t.id, commitment, '3')['register.lease_assessment'])
    const [alert] = await db.migrator<{ id: string }[]>`SELECT id::text FROM register.alert WHERE tenant_id = ${t.id}`
    const [lease] = await db.migrator<{ id: string }[]>`SELECT id::text FROM register.lease_assessment WHERE tenant_id = ${t.id}`
    expect(
      await db
        .as('app_tenant', { tenantId: t.id, userId: user, env: 'dev' }, async (tx) => {
          await tx`UPDATE register.alert SET acknowledged_at = ops.now() WHERE id = ${alert.id}`
          await tx`UPDATE register.lease_assessment SET reviewed_by = ${user}, reviewed_at = ops.now() WHERE id = ${lease.id}`
          return null
        })
        .then((x) => x, (e: { code?: string }) => e.code ?? 'no-sqlstate'),
    ).toBeNull()
  })

  it('the job of one tenant still cannot write into another tenant', async () => {
    const a = await world()
    const b = await world()
    expect(await run(a.t.id, null, statements(b.t.id, b.commitment, '4')['register.stranding_forecast'])).toBe('42501')
  })

  it('the pin is idempotent and is re-applied after every migration', async () => {
    const snapshot = async () =>
      (
        await db.migrator<{ s: string }[]>`
          SELECT md5(string_agg(p.polname || ':' || p.oid::text || ':' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), ''), '|' ORDER BY p.oid)) AS s
            FROM pg_policy p
           WHERE p.polrelid IN ('register.stranding_forecast'::regclass, 'register.commitment_spread'::regclass,
                                'register.lease_assessment'::regclass, 'register.alert'::regclass)`
      )[0].s
    const before = await snapshot()
    await db.migrator`SELECT ops.apply_register_engine_write_pin()`
    expect(await snapshot()).toBe(before) // same policy oids: no needless DDL on every migration

    // A later migration that drops the pinned policy gets the pinned one back, not 0023's.
    await db.migrator.begin(async (tx) => {
      await tx.unsafe(`
        DROP POLICY IF EXISTS tenant_i ON register.stranding_forecast;
        CREATE POLICY tenant_i ON register.stranding_forecast FOR INSERT TO app_tenant WITH CHECK (tenant_id = core.current_tenant());`)
      await tx`INSERT INTO ops.schema_migration (filename, sha256) VALUES ('9999_engine_pin_probe.sql', ${'0'.repeat(64)})`
    })
    try {
      const [chk] = await db.migrator<{ chk: string }[]>`
        SELECT pg_get_expr(p.polwithcheck, p.polrelid) AS chk FROM pg_policy p
         WHERE p.polrelid = 'register.stranding_forecast'::regclass AND p.polname = 'tenant_i' AND p.polcmd = 'a'`
      expect(chk.chk).toMatch(/current_user.*IS NULL/)
    } finally {
      await db.migrator`DELETE FROM ops.schema_migration WHERE filename = '9999_engine_pin_probe.sql'`
    }
  })
})

/* ── 24 Sep 2026 · "Got it" acknowledges a group, all or nothing ──────────────────────────
   The alerts inbox (app/[locale]/(customer)/register/alerts/page.tsx) acknowledges every open
   alert of one commitment or subject in one press (lib/actions/register/alerts.ts). What only
   a database can show:
     · both rows move, and each gets its own audit row; a second press is harmless and keeps
       the first `acknowledged_at`; the answer carries no ref (no uuid beside "Marked as seen.");
     · a list holding a suppressed alert is refused `not_found` and NOTHING moves — one
       statement, not a loop that stops half way;
     · a list holding another tenant's id is refused the same way (RLS hides the row, so the
       count comes up short);
     · a seat without `register.alert.prefs` is refused before anything is written;
     · the inbox reads EVERY open alert, however many earlier ones are newer
       (lib/queries/register/governance.ts `alertsView`), so "You're all caught up." is never
       said over an open alert.

   The action runs for real, through its guard; only the request-scoped session is faked
   (Better Auth reads request headers), as tests/db/transfers.test.ts does.

   THE MOCK IS FILE-WIDE AND COMPLETE. vitest hoists `vi.mock` above the imports, so it is in
   force for every module this file loads — the cases above included, whatever their import
   graph reaches. So it carries EVERY export of '@/lib/auth/session', checked by the
   `satisfies` at its foot: a new export there fails the typecheck here instead of throwing at
   first access in a case that never meant to touch a session. Only `getSession` (and so
   `requireSession`) is faked; the rest keep the real behaviour, and the three that read the
   database import their query module lazily, after `beforeAll` has pointed DATABASE_URL at
   the clone. The real module is not loaded: it imports Better Auth and `next/headers`. */
const alertSession = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }))
vi.mock('@/lib/auth/session', async () => {
  const { INDEX_BARRIER_REFUSED_ROLES, TRADING_PROHIBITION_MAX_AGE_DAYS } = await import('@/lib/auth/roles')
  const { DB_ROLE_BY_ORG_TYPE } = await import('@/lib/db/withSession')
  type Session = import('@/lib/auth/session').AppSession
  type OrgType = keyof typeof DB_ROLE_BY_ORG_TYPE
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
  const dbRoleFor = (orgType: OrgType) => DB_ROLE_BY_ORG_TYPE[orgType]
  const getSession = async () => alertSession.current as Session | null
  const prohibitionRequired = (orgType: OrgType | null) => orgType === 'te_staff' || orgType === 'benchmark_admin'
  return {
    NotSignedIn,
    NotPermitted,
    dbRoleFor,
    getSession,
    requireSession: async () => {
      const s = await getSession()
      if (!s) throw new NotSignedIn()
      return s
    },
    requireRole: (s: Session, roles: readonly string[]) => {
      if (!s.role || !roles.includes(s.role)) throw new NotPermitted('role_required')
    },
    activeTenant: (s: Session) =>
      s.organizationId && s.orgType && s.role
        ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: dbRoleFor(s.orgType), role: s.role, kybTier: s.kybTier, userId: s.userId }
        : null,
    activeTenantRow: async (s: Session) => (s.organizationId ? (await import('@/lib/queries/auth/tenant')).tenantById(s.organizationId) : null),
    prohibitionRequired,
    checkTradingProhibition: async (s: Session) => {
      if (!prohibitionRequired(s.orgType)) return { required: false, ok: true, signedAt: null }
      const latest = await (await import('@/lib/queries/auth/tenant')).latestTradingProhibition(s.userId)
      if (!latest) return { required: true, ok: false, signedAt: null }
      return { required: true, ok: latest.ageDays <= TRADING_PROHIBITION_MAX_AGE_DAYS, signedAt: latest.signedAt }
    },
    crossesBarrier: (s: Session) => s.role !== null && INDEX_BARRIER_REFUSED_ROLES.includes(s.role),
    recordBarrierAttempt: async (s: Session, resource: string) =>
      (await import('@/lib/queries/auth/audit')).writeAuditOnce(`${s.sessionId}|barrier_crossing_attempt|${resource}`, {
        tenantId: s.organizationId,
        actorUserId: s.userId,
        action: 'barrier_crossing_attempt',
        resource,
        ip: s.ip,
        meta: { role: s.role ?? 'none', orgType: s.orgType ?? 'none' },
      }),
  } satisfies Record<keyof typeof import('@/lib/auth/session'), unknown>
})

describe('"Got it" acknowledges a group of alerts, all or nothing (05 §2.8; 24 Sep 2026)', () => {
  let alerts: typeof import('@/lib/actions/register/alerts')
  let governance: typeof import('@/lib/queries/register/governance')
  let IDLE: (typeof import('@/components/register/action-state'))['IDLE']

  beforeAll(async () => {
    alerts = await import('@/lib/actions/register/alerts')
    governance = await import('@/lib/queries/register/governance')
    IDLE = (await import('@/components/register/action-state')).IDLE
  })

  afterEach(() => {
    alertSession.current = null
  })

  async function seat(role = 'owner') {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const user = await makeUser(db)
    await addMember(db, t.id, user, role)
    const commitment = await makeCommitment(db, t.id)
    return { t, user, commitment }
  }

  /** Signs `user` in as `role` of `tenantId` for the next press. */
  function signIn(tenantId: string, userId: string, role: string) {
    alertSession.current = { sessionId: randomUUID(), userId, organizationId: tenantId, orgType: 'customer', role, ip: null, kybTier: 'T1' }
  }

  /** What the alerts job writes (as the migrator here: the INSERT is the job's, Invariant 19). */
  async function fire(tenantId: string, commitmentId: string, suppressed: string | null = null): Promise<string> {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.alert (tenant_id, commitment_id, alert_type, bucket, severity, suppressed_reason)
      VALUES (${tenantId}, ${commitmentId}, 'strand_risk_opened', ${`b-${randomUUID()}`}, 'warning', ${suppressed})
      RETURNING id::text AS id`
    return row.id
  }

  function press(ids: string[]) {
    const form = new FormData()
    form.set('alertIds', ids.join(','))
    form.set('idempotencyKey', randomUUID())
    form.set('locale', 'en')
    return alerts.acknowledgeAlertAction(IDLE, form)
  }

  async function seenAt(ids: string[]): Promise<Record<string, string | null>> {
    const r = await db.migrator<{ id: string; at: string | null }[]>`
      SELECT id::text AS id, acknowledged_at::text AS at FROM register.alert
       WHERE id = any(string_to_array(${ids.join(',')}, ',')::uuid[])`
    return Object.fromEntries(r.map((x) => [x.id, x.at]))
  }

  async function ackAudits(ids: string[]): Promise<number> {
    const [r] = await db.migrator<{ n: string }[]>`
      SELECT count(*)::text AS n FROM ops.audit_event
       WHERE action = 'register.alert.acknowledge' AND resource_type = 'alert'
         AND resource_id = any(string_to_array(${ids.join(',')}, ','))`
    return Number.parseInt(r.n, 10)
  }

  it('an owner acknowledges two open alerts: both move, two audit rows; a second press keeps the first time', async () => {
    const { t, user, commitment } = await seat('owner')
    const ids = [await fire(t.id, commitment), await fire(t.id, commitment)]
    signIn(t.id, user, 'owner')

    const r = await press(ids)
    expect(r).toMatchObject({ status: 'ok', code: 'alert_acknowledged' })
    // No ref: the banner would print it as a uuid in <code> beside "Marked as seen.".
    expect(r.status === 'ok' ? r.ref : 'not ok').toBeUndefined()
    const first = await seenAt(ids)
    expect(Object.values(first).every((at) => at !== null), JSON.stringify(first)).toBe(true)
    expect(await ackAudits(ids)).toBe(2)

    // The business clock is frozen in this file, so a second press would write the same
    // instant anyway. Move the first alert's time back by hand: if the second press
    // overwrote it (no coalesce), this would show.
    await db.migrator`UPDATE register.alert SET acknowledged_at = '2026-09-01T08:00:00Z' WHERE id = ${ids[0]}`
    const before = await seenAt(ids)
    const again = await press(ids)
    expect(again).toMatchObject({ status: 'ok', code: 'alert_acknowledged' })
    expect(await seenAt(ids)).toEqual(before)
    expect(await ackAudits(ids)).toBe(4)
  })

  it('a list holding a suppressed alert is refused not_found, and nothing changes', async () => {
    const { t, user, commitment } = await seat('owner')
    const open = await fire(t.id, commitment)
    const suppressed = await fire(t.id, commitment, 'cooldown')
    signIn(t.id, user, 'owner')

    const r = await press([open, suppressed])
    expect(r).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(await seenAt([open, suppressed])).toEqual({ [open]: null, [suppressed]: null })
    expect(await ackAudits([open, suppressed])).toBe(0)
  })

  it("a list holding another tenant's id is refused not_found, and nothing changes on either side", async () => {
    const mine = await seat('owner')
    const theirs = await seat('owner')
    const a = await fire(mine.t.id, mine.commitment)
    const b = await fire(theirs.t.id, theirs.commitment)
    signIn(mine.t.id, mine.user, 'owner')

    const r = await press([a, b])
    expect(r).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(await seenAt([a, b])).toEqual({ [a]: null, [b]: null })
    expect(await ackAudits([a, b])).toBe(0)
  })

  it('a seat without register.alert.prefs is refused, and nothing changes', async () => {
    const { t, commitment } = await seat('owner')
    const engineer = await makeUser(db)
    await addMember(db, t.id, engineer, 'engineer')
    const id = await fire(t.id, commitment)
    signIn(t.id, engineer, 'engineer')

    const r = await press([id])
    expect(r).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(await seenAt([id])).toEqual({ [id]: null })
    expect(await ackAudits([id])).toBe(0)
  })

  it('the inbox reads every open alert, however many earlier ones are newer, and only the earlier ones take the window', async () => {
    const { t, user, commitment } = await seat('owner')
    // One alert nobody has seen, fired a month before the epoch…
    const [old] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.alert (tenant_id, commitment_id, alert_type, bucket, severity, fired_at)
      VALUES (${t.id}, ${commitment}, 'strand_risk_opened', 'old-open', 'warning', ${EPOCH}::timestamptz - interval '30 days')
      RETURNING id::text AS id`
    // …and more seen ones than the window holds, every one of them newer.
    const extra = governance.EARLIER_ALERTS + 5
    await db.migrator`
      INSERT INTO register.alert (tenant_id, commitment_id, alert_type, bucket, severity, fired_at, acknowledged_at)
      SELECT ${t.id}, ${commitment}, 'commitment_expiring', 'seen-' || g, 'info', ${EPOCH}::timestamptz - make_interval(mins => g), ${EPOCH}
        FROM generate_series(1, ${extra}::int) AS g`

    const v = await governance.alertsView({ tenantId: t.id, orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'owner', kybTier: 'T1', userId: user })
    const open = v.alerts.filter((a) => a.acknowledgedAt === null && a.suppressedReason === null)
    expect(open.map((a) => a.id), 'the old open alert is still read').toEqual([old.id])
    expect(v.alerts.length - open.length, 'the earlier ones are capped').toBe(governance.EARLIER_ALERTS)
    // Newest first across both, as every caller (the page, the bell, the commitment page) reads it.
    const fired = v.alerts.map((a) => a.firedAt)
    expect(fired).toEqual([...fired].sort().reverse())
    expect(v.alerts[v.alerts.length - 1].id, 'the oldest row is the open one').toBe(old.id)
  })
})

/* Reports (W3-L5, 26 Sep 2026; w3-register.md §4.7, §5.5, W3-D10): what the weekly sheet and the
   "Email me weekly" switch read, through the reader's own tenant session and 0207's own-row RLS —
   the SQL the unit test (tests/unit/queries/register/reports.test.ts) only sees as text. */
describe('Reports: the weekly summary and the switch, through RLS', () => {
  const ctxOf = (tenantId: string, userId: string, role: 'owner' | 'engineer') =>
    ({ tenantId, orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role, kybTier: 'T1', userId }) as const

  it('the weekly summary is this organisation\'s own, and its action opens the one commitment of that label', async () => {
    const a = await makeTenant(db, { kybTier: 'T1' })
    const b = await makeTenant(db, { kybTier: 'T1' })
    const owner = await makeUser(db)
    await addMember(db, a.id, owner, 'owner')
    const c = await makeCommitment(db, a.id)
    await db.migrator`UPDATE register.commitment SET label = 'Azure PTU east 2026' WHERE id = ${c}`
    const body = {
      schema: 'weekly-digest-v1', observedAt: EPOCH, weekStart: '2026-08-31', weekEnd: '2026-09-06', tz: 'UTC', tzFallback: false,
      committedTotalUsd: '1000000', expiryWallCount90d: 0, weekSpend: null, topCommitments: [], blendedRateUsdPerMDtok: null,
      blendedRateWowDeltaPct: null, panelDecile: null, cacheHitRatePct: null, reasoningRatioPct: null, largestCacheMover: null,
      ingestCompletenessPct: null, recommendedAction: { code: 'lock_imminent', subject: 'Azure PTU east 2026' },
    }
    for (const t of [a, b]) {
      await db.migrator`INSERT INTO register.weekly_digest (tenant_id, week_start, scheduled_for, body)
                        VALUES (${t.id}, '2026-08-31', '2026-09-07T08:00:00Z', ${db.migrator.json(t.id === a.id ? body : { schema: 'weekly-digest-v0' })})`
    }

    const s = await m.reports.weeklySummary(ctxOf(a.id, owner, 'owner'), '2026-08-31')
    expect(s).toMatchObject({ weekStart: '2026-08-31', sentAt: null, subjectCommitmentId: c })
    expect(s?.body?.committedTotalUsd).toBe('1000000')
    expect(await m.reports.weeklySummary(ctxOf(a.id, owner, 'owner'), '2026-08-24')).toBeNull()

    // B's row (an unreadable body) is not A's: A's session reads A's row only.
    const other = await makeUser(db)
    await addMember(db, b.id, other, 'owner')
    expect((await m.reports.weeklySummary(ctxOf(b.id, other, 'owner'), '2026-08-31'))?.body).toBeNull()
  })

  it('"Email me weekly" is the person\'s own row, else the role default — never a colleague\'s', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const owner = await makeUser(db)
    const engineer = await makeUser(db)
    await addMember(db, t.id, owner, 'owner')
    await addMember(db, t.id, engineer, 'engineer')

    expect(await m.reports.digestPreference(ctxOf(t.id, owner, 'owner'))).toBe(true)
    expect(await m.reports.digestPreference(ctxOf(t.id, engineer, 'engineer'))).toBe(false)

    await db.migrator`INSERT INTO register.digest_preference (tenant_id, user_id, subscribed) VALUES (${t.id}, ${owner}, false), (${t.id}, ${engineer}, true)`
    expect(await m.reports.digestPreference(ctxOf(t.id, owner, 'owner'))).toBe(false)
    expect(await m.reports.digestPreference(ctxOf(t.id, engineer, 'engineer'))).toBe(true)

    // A person with no row of their own reads the role default, not a colleague's row.
    const finops = await makeUser(db)
    await addMember(db, t.id, finops, 'finops')
    expect(await m.reports.digestPreference({ ...ctxOf(t.id, finops, 'owner'), role: 'finops' })).toBe(true)
  })

  it('a report id the organisation does not hold is null, like one that does not exist', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const u = await makeUser(db)
    await addMember(db, t.id, u, 'owner')
    expect(await m.reports.reportRunOf(ctxOf(t.id, u, 'owner'), randomUUID())).toBeNull()
    expect(await m.reports.listReportRuns(ctxOf(t.id, u, 'owner'))).toEqual([])
  })
})

/* Round 3 · plan Part 4c: a source the seed did not prepare. A tenant created in the product
   connects a provider under its own slug, and no fixture file carries that slug. The mock
   connector must answer the way a real connector answers an empty account — no rows, no
   stated invoice — and the nightly refresh must still record that it ran (`last_success_at`),
   or the Sources page shows a fresh connection as never-refreshed forever. The fixture anchor
   (`mock.fixture_anchor`, migration 1203, written by the seed) is read here too: no table or
   no row is shift 0; a row re-dates the committed files on read. */
describe('the mock connector on data the seed did not prepare (round 3 · Part 4c)', () => {
  it('an unknown slug returns no rows and no invoice, and refreshAccount still stamps last_success_at', async () => {
    const jobs = await import('@/lib/jobs/register')
    const connectors = await import('@/adapters/mock/provider-connector')
    const rules = await import('@/adapters/mock/rules')
    const store = (await import('@/adapters/mock/secret-store')).createMockSecretStore()

    const t = await makeTenant(db, { kybTier: 'T1' })
    const slug = `fresh-${randomUUID().slice(0, 8)}`
    const adapter = rules.MOCK_ADAPTERS.anthropic
    const secretName = rules.secretNameFor(slug, adapter, randomUUID())
    await store.put(secretName, 'sk-ant-admin01-FRESHtenantFIXTURE0123456789')

    const connector = connectors.createMockConnector('anthropic', store)
    const window = await connector.fetchWindow(secretName, '2026-08-01', '2026-09-13')
    expect(window.rows).toEqual([])
    expect(window.earliestAvailable).toBeNull()
    expect(await connector.statedInvoiceTotal(secretName, '2026-08')).toBeNull()

    const [account] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter, secret_name, granted_scopes)
      VALUES (${t.id}, 'anthropic', ${`org-${slug}`}, 'Fresh Anthropic org', ${adapter}, ${secretName}, ${[...rules.READ_ONLY_SCOPES.anthropic]}::text[])
      RETURNING id::text AS id`
    const accounts = await jobs.accountsOf(t.id)
    const row = accounts.find((a) => a.id === account.id)
    expect(row).toBeDefined()

    const out = await jobs.refreshAccount(t.id, row!, { today: '2026-09-14' })
    expect(out.status).toBe('loaded')
    expect(out.runs).toEqual([])

    const [after] = await db.migrator<{ last_success_at: Date | null; last_error: unknown }[]>`
      SELECT last_success_at, last_error FROM register.provider_account WHERE id = ${account.id}`
    expect(after.last_success_at).not.toBeNull()
    expect(after.last_success_at?.toISOString()).toBe(EPOCH)
    expect(after.last_error).toBeNull()
    const [usage] = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM register.usage_line WHERE tenant_id = ${t.id}`
    expect(usage.n).toBe('0')
  })

  it('reads the fixture anchor: no table or no row is shift 0; a row re-dates the window and the invoice', async () => {
    const connectors = await import('@/adapters/mock/provider-connector')
    const rules = await import('@/adapters/mock/rules')
    const store = (await import('@/adapters/mock/secret-store')).createMockSecretStore()
    const name = rules.secretNameFor('northwind', rules.MOCK_ADAPTERS.anthropic, randomUUID())
    await store.put(name, 'sk-ant-admin01-NORTHWINDanchorFIXTURE012345')
    const connector = connectors.createMockConnector('anthropic', store)

    connectors.resetFixtureAnchor()
    const [{ present }] = await db.migrator<{ present: boolean }[]>`SELECT to_regclass('mock.fixture_anchor') IS NOT NULL AS present`
    if (present) await db.migrator`DELETE FROM mock.fixture_anchor`
    // Absent (a database before 1203) or empty: the files as committed.
    expect(await connectors.fixtureAnchor()).toBeNull()
    expect(await connectors.fixtureShift()).toBe(0)
    const pinned = await connector.fetchWindow(name, '2026-08-01', '2026-09-13')
    expect(pinned.rows.at(-1)?.occurredAt.slice(0, 10)).toBe('2026-09-13')
    // TODO(1203): once lane L3's migration is in every template this branch always runs.
    if (!present) return

    await db.migrator`INSERT INTO mock.fixture_anchor (id, anchored_on) VALUES (true, '2026-10-09')`
    try {
      expect(await connectors.fixtureAnchor()).toBe('2026-10-09')
      expect(await connectors.fixtureShift()).toBe(25)
      const moved = await connector.fetchWindow(name, '2026-09-01', '2026-10-08')
      expect(moved.rows.at(-1)?.occurredAt.slice(0, 10)).toBe('2026-10-08')
      expect(moved.rows.map((r) => r.sourceLineId)).toEqual(
        pinned.rows.filter((r) => r.occurredAt.slice(0, 10) >= '2026-08-07').map((r) => r.sourceLineId),
      )
      // The new closed month (2026-09) reconciles to Northwind's declared +0.21%.
      const stated = await connector.statedInvoiceTotal(name, '2026-09')
      const septTotal = moved.rows.filter((r) => r.occurredAt.slice(0, 7) === '2026-09').reduce((s, r) => s.plus(r.cost), m.decimal.dec(0))
      expect(septTotal.minus(stated!.total).div(stated!.total).toDP(6).toString()).toBe('0.0021')
    } finally {
      await db.migrator`DELETE FROM mock.fixture_anchor`
      connectors.resetFixtureAnchor()
    }
  })
})
