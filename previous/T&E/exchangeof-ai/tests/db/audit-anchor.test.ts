/* SECURITY-R1 SEC-032 (and SEC-016's audit page reads) against a real database.

   The chain was tamper-evident only against people who could not write it: the verifier trusted
   row 0's `prev_hash` and never looked at `ops.audit_chain_head`, nothing outside the database
   held a reference value, and the hourly ship read `id > lastId`, skipping a row that committed
   after a higher id shipped. These run the real writer (`writeAudit`), the real jobs through the
   real runner (`runKind`, so the runs are recorded the way production records them) and the
   admin page's reads, and then do what someone with the migrator's password could do — as the
   superuser, the one role here that can delete from ops.audit_event at all. */
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { chainHash, type AuditRow } from '../../domain/audit'
import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('sec_l7_audit_anchor')

type Mods = {
  audit: typeof import('@/lib/queries/auth/audit')
  admin: typeof import('@/lib/queries/admin/audit')
  jobs: typeof import('@/lib/jobs/audit')
  runner: typeof import('@/lib/jobs/runner')
  clock: typeof import('@/lib/clock')
  client: typeof import('@/lib/db/client')
  domain: typeof import('@/domain/audit')
}
let m: Mods
const dirs: string[] = []

/** The business clock, `minutes` after EPOCH — in the process and in `ops.clock_override`, so a
 *  module that reloads the override (the mock clock adapter) reads the same instant. */
async function at(minutes: number): Promise<void> {
  const iso = new m.clock.OffsetClock(new m.clock.FixedClock(EPOCH), minutes * 60_000).iso()
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`UPDATE ops.clock_override SET now_at = ${iso}::timestamptz`
  })
  m.clock.setClockProvider(() => new m.clock.FixedClock(iso))
}

async function shipDir(): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), 'sec-l7-ship-'))
  dirs.push(d)
  process.env.AUDIT_SHIP_DIR = d
  return d
}

async function shippedIds(dir: string): Promise<string[]> {
  const out: string[] = []
  for (const f of (await readdir(dir)).filter((x) => x.endsWith('.jsonl')).sort()) {
    const text = await readFile(join(dir, f), 'utf8')
    for (const line of text.trim().split('\n').filter(Boolean)) out.push((JSON.parse(line) as AuditRow & { id: string }).id)
  }
  return out
}

async function write(tenantId: string | null, n: number, action = 'test.sec032'): Promise<string[]> {
  const ids: string[] = []
  for (let i = 0; i < n; i++) {
    const id = await m.audit.writeAudit({ tenantId, actorUserId: null, action, resource: `tenant:${tenantId}`, ip: '203.0.113.7', meta: { step: i } })
    expect(id).not.toBeNull()
    ids.push(id!)
  }
  return ids
}

const session = (userId: string) => ({ userId, role: 'ops_admin', organizationId: null, orgType: 'te_staff' }) as never
let reader: string

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    audit: await import('@/lib/queries/auth/audit'),
    admin: await import('@/lib/queries/admin/audit'),
    jobs: await import('@/lib/jobs/audit'),
    runner: await import('@/lib/jobs/runner'),
    clock: await import('@/lib/clock'),
    client: await import('@/lib/db/client'),
    domain: await import('@/domain/audit'),
  }
  await at(0)
  reader = await makeUser(db)
}, 120_000)

afterAll(async () => {
  m?.clock.resetClockProvider()
  await m?.client.closeDb()
  for (const d of dirs) await rm(d, { recursive: true, force: true })
  delete process.env.AUDIT_SHIP_DIR
  delete process.env.AUDIT_ANCHOR_TO
})

describe('verifyChain over the database — genesis, head and anchor (SEC-032)', () => {
  it('a chain written by writeAudit verifies against its genesis, its head and the last anchor', async () => {
    const t = await makeTenant(db)
    await write(t.id, 3)
    expect(await m.admin.verifyOneChain(session(reader), t.id)).toEqual({ ok: true, events: 3, brokenAt: null, breaks: [] })
  })

  it('cutting the tail is caught by the head; moving the head back too is caught by the anchor; the nightly job pages it', async () => {
    await at(0)
    const t = await makeTenant(db)
    const ids = await write(t.id, 4)

    // The hourly ship anchors every head — this chain's included — and records the run.
    await at(10)
    await shipDir()
    const shipped = await m.runner.runKind('audit_ship')
    expect(shipped.status).toBe('done')
    // The runner keeps the job's own detail one level down; the anchor is on it.
    const [{ anchor }] = await db.migrator<{ anchor: Parameters<typeof m.admin.anchorFor>[0] }[]>`
      SELECT detail->'detail'->'anchor' AS anchor FROM ops.job_run WHERE id = ${shipped.jobRunId}::uuid`
    expect(m.admin.anchorFor(anchor, t.id)).toMatchObject({ lastId: ids[3] })

    // Someone with the migrator's password deletes the last row …
    await db.admin`DELETE FROM ops.audit_event WHERE id = ${ids[3]}::bigint`
    const cut = await m.admin.verifyOneChain(session(reader), t.id)
    expect(cut.ok).toBe(false)
    expect(cut.breaks.map((b) => b.reason).sort()).toEqual(['anchor', 'head'])

    // … and moves the head back to the row before, so the linkage and the head agree again.
    const [prev] = await db.admin<{ hash: string }[]>`SELECT hash FROM ops.audit_event WHERE id = ${ids[2]}::bigint`
    await db.admin`UPDATE ops.audit_chain_head SET last_hash = ${prev.hash}, last_id = ${ids[2]}::bigint WHERE chain_key = ${t.id}::uuid`
    const relinked = await m.admin.verifyOneChain(session(reader), t.id)
    expect(relinked).toMatchObject({ ok: false, events: 3, brokenAt: 3, breaks: [{ index: 3, reason: 'anchor', id: null }] })

    // The nightly job finds it, keeps its verdict for the page, and pages once.
    await at(20)
    const nightly = await m.runner.runKind('audit_verify')
    expect(nightly.status).toBe('done')
    expect(String((nightly.detail as { detail: { brokenChains: string | null } }).detail.brokenChains)).toContain(t.id)
    const verdicts = await m.admin.lastAuditVerdicts(session(reader))
    expect(verdicts.verifiedAt).not.toBeNull()
    expect(verdicts.byChain[t.id]).toEqual({ ok: false, events: 3, breaks: 1, firstBreakId: null })
    const alerts = await db.migrator<{ body: string }[]>`SELECT body FROM ops.internal_alert WHERE subject_ref = ${`audit_chain:${t.id}`}`
    expect(alerts).toHaveLength(1)
    expect(alerts[0].body).toContain('(anchor)')
  })

  it('deleting the first row is broken at the genesis — the linkage alone would call the rest intact', async () => {
    const t = await makeTenant(db)
    const ids = await write(t.id, 3)
    await db.admin`DELETE FROM ops.audit_event WHERE id = ${ids[0]}::bigint`
    const rows = await db.migrator<{ id: string }[]>`SELECT id::text FROM ops.audit_event WHERE tenant_id = ${t.id}::uuid ORDER BY id`
    expect(rows).toHaveLength(2)
    const v = await m.admin.verifyOneChain(session(reader), t.id)
    expect(v).toMatchObject({ ok: false, brokenAt: 0 })
    expect(v.breaks).toEqual([{ index: 0, id: ids[1], reason: 'genesis' }])
  })

  it("editing row 0's prev_hash is broken, and every broken row is reported, not only the first", async () => {
    const t = await makeTenant(db)
    const ids = await write(t.id, 4)
    await db.admin`UPDATE ops.audit_event SET prev_hash = ${'f'.repeat(64)} WHERE id = ${ids[0]}::bigint`
    await db.admin`UPDATE ops.audit_event SET detail = '{"step":9}'::jsonb WHERE id = ${ids[2]}::bigint`
    const v = await m.admin.verifyOneChain(session(reader), t.id)
    expect(v.ok).toBe(false)
    expect(v.breaks.map((b) => `${b.index}:${b.reason}`)).toEqual(['0:genesis', '0:hash', '2:hash'])
  })
})

describe('the hourly ship keeps one mark per chain (SEC-032)', () => {
  it('a row that commits after a higher id on another chain is shipped by the next run — never skipped, never twice', async () => {
    await at(30)
    const late = await makeTenant(db)
    const early = await makeTenant(db)
    await write(late.id, 1, 'test.sec032.late.first')
    const dir = await shipDir()
    const base = await m.runner.runKind('audit_ship')
    expect(base.status).toBe('done')
    const baseIds = await shippedIds(dir)
    // The first ship in this directory holds every row not shipped before — the late chain's
    // first row among them — once each.
    const [lateFirst] = await db.migrator<{ id: string }[]>`SELECT id::text FROM ops.audit_event WHERE tenant_id = ${late.id}::uuid`
    expect(baseIds).toContain(lateFirst.id)
    expect(new Set(baseIds).size).toBe(baseIds.length)

    await at(40)
    const now = m.clock.clock().iso()
    const [head] = await db.migrator<{ last_hash: string }[]>`SELECT last_hash FROM ops.audit_chain_head WHERE chain_key = ${late.id}::uuid`

    // Writer 1 takes id N on the `late` chain and does not commit yet.
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    let lateId = ''
    let taken!: () => void
    const tookId = new Promise<void>((r) => (taken = r))
    const writer1 = db.migrator.begin(async (tx) => {
      const prev = head.last_hash
      const row = { tenant_id: late.id, actor_user_id: null, actor_role: null, action: 'test.sec032.late', resource_type: null, resource_id: null, ip: null, at: now, detail: {}, prev_hash: prev }
      const hash = chainHash(prev, row)
      const [r] = await tx<{ id: string }[]>`
        INSERT INTO ops.audit_event (tenant_id, action, at, detail, prev_hash, hash)
        VALUES (${late.id}::uuid, 'test.sec032.late', ${now}::timestamptz, '{}'::jsonb, ${prev}, ${hash}) RETURNING id::text`
      lateId = r.id
      taken()
      await gate
    })
    await tookId

    // Writer 2 takes id N+1 on the `early` chain and commits.
    const [earlyId] = await write(early.id, 1, 'test.sec032.early')
    expect(BigInt(earlyId)).toBeGreaterThan(BigInt(lateId))

    // The next ship sees N+1 and not N. Shipping by `id > lastId` over the table would have sent
    // N+1 and moved the one mark past N for ever.
    await at(41)
    expect((await m.runner.runKind('audit_ship')).status).toBe('done')
    const afterFirst = (await shippedIds(dir)).slice(baseIds.length)
    expect(afterFirst).toEqual([earlyId])

    release()
    await writer1

    // The run after it ships N — and does not ship N+1 again.
    await at(42)
    expect((await m.runner.runKind('audit_ship')).status).toBe('done')
    const afterSecond = (await shippedIds(dir)).slice(baseIds.length + afterFirst.length)
    expect(afterSecond).toEqual([lateId])

    // Nothing twice, and the late chain verifies from the files alone — its first row from the
    // base ship, its late row from the last one.
    const all = await shippedIds(dir)
    expect(new Set(all).size).toBe(all.length)
    const text = (await Promise.all((await readdir(dir)).filter((f) => f.endsWith('.jsonl')).sort().map((f) => readFile(join(dir, f), 'utf8')))).join('')
    const lateRows = text.trim().split('\n').map((l) => JSON.parse(l) as AuditRow & { id: string }).filter((r) => r.tenant_id === late.id)
    expect(lateRows.map((r) => r.action)).toEqual(['test.sec032.late.first', 'test.sec032.late'])
    expect(m.domain.verifyChain(lateRows, { chainKey: late.id }).ok).toBe(true)
  })

  it('refuses a directory that does not persist, pages, and keeps the mark where it was', async () => {
    await at(60)
    process.env.VERCEL = '1'
    try {
      const refused = await m.runner.runKind('audit_ship')
      expect(refused.status).toBe('done')
      expect((refused.detail as { detail: { refused: string | null; shipped: number } }).detail).toMatchObject({ refused: 'vercel_function_filesystem', shipped: 0 })
    } finally {
      delete process.env.VERCEL
    }
    expect(await db.migrator`SELECT 1 FROM ops.internal_alert WHERE subject_ref = 'audit_ship:vercel_function_filesystem'`).toHaveLength(1)
  })
})

describe('the anchor mail (SEC-032)', () => {
  it('goes to every compliance seat of the desk and to AUDIT_ANCHOR_TO, once per state of the heads', async () => {
    await at(70)
    const staff = await singletonTenant(db, 'te_staff')
    const officer = await makeUser(db, { email: `compliance-anchor-${Math.random().toString(36).slice(2, 9)}@te-staff.example` })
    await addMember(db, staff.id, officer, 'compliance')
    const officerEmail = (await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${officer}`)[0].email
    process.env.AUDIT_ANCHOR_TO = 'auditor@firm.example'

    const a = await m.jobs.sendAnchor()
    expect(a.failed).toBe(0)
    expect(a.recipients).toBeGreaterThanOrEqual(2)
    expect(a.sent).toBe(a.recipients)
    // The digest is the digest of every head in the database, in their canonical order.
    const heads = await db.migrator<{ chain_key: string; last_id: string | null; last_hash: string }[]>`
      SELECT chain_key::text, last_id::text, last_hash FROM ops.audit_chain_head`
    expect(a.digest).toBe(m.domain.anchorDigest(heads))
    const mails = async (to: string) => db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'audit.anchor' AND to_address = ${to}`
    expect(await mails(officerEmail)).toHaveLength(1)
    expect(await mails('auditor@firm.example')).toHaveLength(1)

    // Nothing moved: nothing new is sent.
    await m.jobs.sendAnchor()
    expect(await mails(officerEmail)).toHaveLength(1)

    // A head moved: a new anchor goes out.
    await write((await makeTenant(db)).id, 1)
    const b = await m.jobs.sendAnchor()
    expect(b.digest).not.toBe(a.digest)
    expect(await mails(officerEmail)).toHaveLength(2)
    expect(await mails('auditor@firm.example')).toHaveLength(2)
  })
})

describe('the database checked against a MAILED anchor (SEC-032 fix round, verifier 3 #3)', () => {
  it('delete the tail, move the head back and rewrite the stored anchor: the nightly verdict cannot see it; the heads that were mailed can', async () => {
    await at(80)
    const t = await makeTenant(db)
    const ids = await write(t.id, 4)
    await shipDir()
    const shipped = await m.runner.runKind('audit_ship')
    expect(shipped.status).toBe('done')
    const [run] = await db.migrator<{ detail: { detail?: { anchor?: { digest: string; heads: { chain_key: string; last_id: string | null; last_hash: string }[] } } } }[]>`
      SELECT detail FROM ops.job_run WHERE id = ${shipped.jobRunId}::uuid`
    const anchored = run.detail.detail!.anchor!
    // What the mail carries (lib/jobs/audit.ts sendAnchor: `digest` and `heads`), as a reader has it.
    const mail = `Hello,\n\nThe fingerprint of their latest entries is:\n\n${anchored.digest}\n\nThe latest entry of each chain, which the fingerprint covers:\n\n${m.domain.formatAnchorHeads(anchored.heads)}\n\nKeep this message.`
    // (Earlier tests in this file cut other chains on purpose; this one is intact.)
    expect((await m.jobs.verifyAgainstMailedAnchor(mail)).broken).not.toContain(t.id)

    // The migrator-level actor: delete the tail row, relink the head, rewrite the stored anchor.
    await db.admin`DELETE FROM ops.audit_event WHERE id = ${ids[3]}::bigint`
    const [prev] = await db.admin<{ hash: string }[]>`SELECT hash FROM ops.audit_event WHERE id = ${ids[2]}::bigint`
    await db.admin`UPDATE ops.audit_chain_head SET last_hash = ${prev.hash}, last_id = ${ids[2]}::bigint WHERE chain_key = ${t.id}::uuid`
    await db.admin`
      UPDATE ops.job_run
         SET detail = jsonb_set(detail, '{detail,anchor,heads}',
               (SELECT jsonb_agg(CASE WHEN h->>'chain_key' = ${t.id}::text THEN jsonb_build_object('chain_key', h->>'chain_key', 'last_id', ${ids[2]}::text, 'last_hash', ${prev.hash}::text) ELSE h END)
                  FROM jsonb_array_elements(detail->'detail'->'anchor'->'heads') h))
       WHERE id = ${shipped.jobRunId}::uuid`

    // The nightly job compares with the copy the attacker rewrote — stated in lib/jobs/audit.ts.
    const nightly = await m.jobs.auditVerify()
    expect((nightly.detail.verdicts as Record<string, { ok: boolean }>)[t.id].ok).toBe(true)
    // The mailed heads are outside the database: the cut is found, and the digest still matches the list.
    const check = await m.jobs.verifyAgainstMailedAnchor(mail)
    expect(check.digestOk).toBe(true)
    expect(check.broken).toContain(t.id)
    expect(check.byChain[t.id].ok).toBe(false)
    // A tampered LIST is caught by the digest it was mailed with.
    const forged = mail.replace(`${t.id} ${ids[3]} `, `${t.id} ${ids[2]} `)
    expect(forged).not.toBe(mail)
    expect((await m.jobs.verifyAgainstMailedAnchor(forged, anchored.digest)).digestOk).toBe(false)
  })
})

describe('/admin/audit reads (SEC-016)', () => {
  it('verifies only the chain it is asked for; a key with no chain, or no key at all, is null', async () => {
    const t = await makeTenant(db)
    await write(t.id, 2)
    const got = await m.admin.verifyRequestedChain(session(reader), t.id.toUpperCase())
    expect(got).toEqual({ chainKey: t.id, result: { ok: true, events: 2, brokenAt: null, breaks: [] } })
    expect(await m.admin.verifyRequestedChain(session(reader), '99999999-9999-4999-8999-999999999999')).toBeNull()
    expect(await m.admin.verifyRequestedChain(session(reader), 'not-a-chain')).toBeNull()
  })

  it('lists the platform chain and each tenant chain with their counts through the index-usable filters', async () => {
    const t = await makeTenant(db)
    await write(t.id, 3)
    await write(null, 1)
    const chains = await m.admin.listChains(session(reader))
    const mine = chains.find((c) => c.chainKey === t.id)
    expect(mine?.events.value).toBe('3')
    const platform = chains.find((c) => c.chainKey === m.admin.PLATFORM_CHAIN_KEY)
    const [{ n }] = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.audit_event WHERE tenant_id IS NULL`
    expect(platform?.events.value).toBe(n)
  })
})
