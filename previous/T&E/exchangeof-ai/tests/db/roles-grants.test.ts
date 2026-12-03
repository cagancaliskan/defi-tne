/* Invariant 14 and Invariant 15, asserted against the cluster rather than against a
   comment: no role may bypass RLS, the append-only tables are append-only BY GRANT, and
   the index administrator cannot read the desk's book. */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { TEMPLATE_DB } from '../helpers/global-setup'
import { makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('roles-grants')

// app_compliance (LP-6, 0907): compliance and head_compliance — app_staff plus the case tables.
const RUNTIME_ROLES = ['app_tenant', 'app_staff', 'app_compliance', 'app_index', 'app_regulator'] as const

const APPEND_ONLY = [
  'register.usage_line',
  'register.report_run',
  'register.stranding_forecast',
  'register.commitment_spread',
  'register.commitment_revision',
  'desk.deal_stage_event',
  'desk.recovery_event',
  'market.listing_state_event',
  'market.slice_state_event',
  'market.attestation_poll',
  'market.consent_instrument',
  'market.execution_confirmation',
  'market.payment_event',
  'market.fee_waiver',
  'market.fee_invoice',
  'compliance.sanctions_screen',
  'compliance.provenance_declaration',
  'ledger.journal_entry',
  'ledger.journal_line',
  'ops.audit_event',
  'core.document',
] as const

describe('database roles', () => {
  it('gives no role BYPASSRLS — not even the migrator that owns every table', async () => {
    const rows = await db.admin<{ rolname: string; rolbypassrls: boolean }[]>`
      SELECT rolname, rolbypassrls FROM pg_roles WHERE rolname LIKE 'app\\_%'
    `
    expect(rows.length).toBeGreaterThanOrEqual(7)
    expect(rows.filter((r) => r.rolbypassrls)).toEqual([])
  })

  it('lets only app_login, app_migrator and app_auth log in', async () => {
    const rows = await db.admin<{ rolname: string; rolcanlogin: boolean }[]>`
      SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname LIKE 'app\\_%' ORDER BY rolname
    `
    const logins = rows.filter((r) => r.rolcanlogin).map((r) => r.rolname).sort()
    expect(logins).toEqual(['app_auth', 'app_login', 'app_migrator'])
  })

  it('makes app_login a member of exactly the five runtime roles', async () => {
    const rows = await db.admin<{ member_of: string }[]>`
      SELECT g.rolname AS member_of
        FROM pg_auth_members m
        JOIN pg_roles r ON r.oid = m.member
        JOIN pg_roles g ON g.oid = m.roleid
       WHERE r.rolname = 'app_login' ORDER BY 1
    `
    expect(rows.map((r) => r.member_of)).toEqual([...RUNTIME_ROLES].sort())
  })
})

describe('append-only by grant (Invariant 15)', () => {
  it.each(APPEND_ONLY)('refuses UPDATE and DELETE on %s to every runtime role', async (table) => {
    for (const role of RUNTIME_ROLES) {
      const granted = await db.admin<{ priv: string }[]>`
        SELECT privilege_type AS priv
          FROM information_schema.role_table_grants
         WHERE grantee = ${role}
           AND table_schema = ${table.split('.')[0]}
           AND table_name = ${table.split('.')[1]}
           AND privilege_type IN ('UPDATE', 'DELETE')
      `
      // A column-level UPDATE grant (report_run.revoked_at, ingest_run.finished_at …) is a
      // deliberate exception and does not appear as a table-level privilege.
      expect(granted.map((g) => g.priv)).toEqual([])
    }
  })

  it('raises 42501 when a tenant session tries to UPDATE a usage line', async () => {
    const t = await makeTenant(db)
    await db.migrator`
      INSERT INTO register.usage_line (tenant_id, source_id, source_line_id, occurred_on, provider, quantity, unit, cost, currency)
      VALUES (${t.id}, 'src-1', 'line-1', '2026-09-01', 'openai', 1000, 'token', '1.000000', 'USD')
    `
    await expect(
      db.as('app_tenant', { tenantId: t.id }, async (tx) => {
        await tx`UPDATE register.usage_line SET cost = '2.000000' WHERE tenant_id = ${t.id}`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('raises 42501 when a staff session tries to DELETE an audit event', async () => {
    await expect(
      db.as('app_staff', {}, async (tx) => {
        await tx`DELETE FROM ops.audit_event`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })
})

describe('the information barrier is a grant (ADR-10, GOV3)', () => {
  it('gives app_index no privilege at all on desk.deal', async () => {
    const rows = await db.admin<{ priv: string }[]>`
      SELECT privilege_type AS priv FROM information_schema.role_table_grants
       WHERE grantee = 'app_index' AND table_schema = 'desk'
    `
    expect(rows).toEqual([])
  })

  it('refuses an app_index session reading desk.deal', async () => {
    await expect(
      db.as('app_index', {}, async (tx) => {
        await tx`SELECT count(*) FROM desk.deal`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('refuses an app_staff session reading index.series_point', async () => {
    await expect(
      db.as('app_staff', {}, async (tx) => {
        await tx`SELECT count(*) FROM index.series_point`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('lets staff and tenants read the published series view and nothing else', async () => {
    // SECURITY-R1 SEC-044 (0705): `index.published_series_point` left app_tenant and app_staff —
    // its nearest-rank p10/p90 are single print prices at small n. CHARTS-SPEC M-1 (0706):
    // `index.v_public_headline` left them too — it hands every published day to any session.
    // Both read `index.v_series_history`, which returns every day only to a licensed organisation.
    for (const role of ['app_staff', 'app_tenant'] as const) {
      await db.as(role, {}, async (tx) => {
        const rows = await tx`SELECT count(*)::int AS n FROM index.v_series_history`
        expect(rows[0].n).toBe(0)
      })
      for (const view of ['published_series_point', 'v_public_headline']) {
        await expect(
          db.as(role, {}, async (tx) => {
            await tx.unsafe(`SELECT count(*) FROM index.${view}`)
          }),
        ).rejects.toMatchObject({ code: '42501' })
      }
    }
    await expect(
      db.as('app_tenant', {}, async (tx) => {
        await tx`SELECT count(*) FROM index.market_reference`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('lets app_index through the one door it has on the market side', async () => {
    await db.as('app_index', {}, async (tx) => {
      const rows = await tx`SELECT count(*)::int AS n FROM market.v_slice_for_index`
      expect(rows[0].n).toBe(0)
    })
    await expect(
      db.as('app_index', {}, async (tx) => {
        await tx`SELECT count(*) FROM market.listing`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })
})

/* SECURITY-R1 SEC-055 / SEC-056. app_login may BECOME each runtime role (withSession's `SET LOCAL
   ROLE`) but no longer INHERITS them, so a bare connection that never set a role reads nothing a
   runtime role could — while the mock adapters' own narrow grants and 1202's policies keep the
   CB7 halt gate, the mailer and the pager working on that bare connection. */
describe('app_login becomes, never inherits (SEC-055)', () => {
  it('holds every runtime membership WITH INHERIT FALSE, SET TRUE', async () => {
    const rows = await db.admin<{ grp: string; inherit_option: boolean; set_option: boolean }[]>`
      SELECT g.rolname AS grp, m.inherit_option, m.set_option
        FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member JOIN pg_roles g ON g.oid = m.roleid
       WHERE r.rolname = 'app_login' ORDER BY 1`
    expect(rows).toEqual([...RUNTIME_ROLES].sort().map((grp) => ({ grp, inherit_option: false, set_option: true })))
  })

  it('a bare app_login connection is refused what only a runtime role holds', async () => {
    for (const q of ['SELECT count(*) FROM index.series_point', 'SELECT count(*) FROM register.commitment', 'SELECT count(*) FROM desk.deal', 'SELECT count(*) FROM core.tenant']) {
      await expect(db.login.unsafe(q), q).rejects.toMatchObject({ code: '42501' })
    }
  })

  it('SET LOCAL ROLE still works from it — the door withSession uses', async () => {
    await db.as('app_staff', {}, async (tx) => {
      const [r] = await tx<{ me: string }[]>`SELECT current_user AS me`
      expect(r.me).toBe('app_staff')
    })
  })

  it('the CB7 gate still sees every halt scope it checks on the bare connection (it must never fail open), and nothing else', async () => {
    const { SECRET_READ_HALT_SCOPES } = await import('@/adapters/mock/secret-store')
    const halter = await makeUser(db)
    for (const scope of [...SECRET_READ_HALT_SCOPES, 'seller'])
      await db.migrator`INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES (${scope}::ops.halt_scope, 'sec-055', ${halter}::uuid, 'sec-055 test')`
    const seen = await db.login<{ scope: string }[]>`SELECT scope::text AS scope FROM ops.halt WHERE restored_at IS NULL AND scope_ref = 'sec-055' ORDER BY 1`
    expect(seen.map((r) => r.scope)).toEqual([...SECRET_READ_HALT_SCOPES].sort())
  })

  it('the bare connection keeps 0705’s index barrier on the pager (SEC-018): no index alert but the desk’s intake returns', async () => {
    await db.migrator`
      INSERT INTO ops.internal_alert (severity, title, body, subject_ref, paged_at) VALUES
        (2, 't', 'b', 'index_quarterly_review:contributor:sec055', ops.now()),
        (2, 't', 'b', 'index_intake:sec055', ops.now()),
        (2, 't', 'b', 'alert:sec055', ops.now())`
    const seen = await db.login<{ ref: string }[]>`SELECT subject_ref AS ref FROM ops.internal_alert WHERE subject_ref LIKE '%sec055' ORDER BY 1`
    expect(seen.map((r) => r.ref)).toEqual(['alert:sec055', 'index_intake:sec055'])
  })

  it('the mailer and the pager upsert idempotently on the bare connection', async () => {
    for (let i = 0; i < 2; i++) {
      const [m] = await db.login<{ id: string }[]>`
        INSERT INTO ops.outbox_message (id, channel, to_address, locale, template, subject, body, queued_at)
        VALUES ('7c3e1f1a-0000-4000-8000-00000000a055', 'email', 'x@example.test', 'en', 'consent.request', 's', 'b', ops.now())
        ON CONFLICT (id) DO UPDATE SET template = ops.outbox_message.template RETURNING id::text`
      expect(m.id).toBe('7c3e1f1a-0000-4000-8000-00000000a055')
      const [a] = await db.login<{ id: string }[]>`
        INSERT INTO ops.internal_alert (id, severity, title, body, subject_ref, paged_at)
        VALUES ('7c3e1f1a-0000-4000-8000-00000000b055', 2, 'ingest_stale', 'x', 'ref', ops.now())
        ON CONFLICT (id) DO UPDATE SET title = ops.internal_alert.title RETURNING id::text`
      expect(a.id).toBe('7c3e1f1a-0000-4000-8000-00000000b055')
    }
    // …and nothing more: it cannot delete what it queued, or rewrite a body.
    await expect(db.login`DELETE FROM ops.outbox_message`).rejects.toMatchObject({ code: '42501' })
    await expect(db.login`UPDATE ops.outbox_message SET body = 'forged'`).rejects.toMatchObject({ code: '42501' })
  })
})

describe('no temporary objects for PUBLIC (SEC-056)', () => {
  it('roles.sql revokes TEMPORARY on the database from PUBLIC; the migrator keeps its own grant', async () => {
    const tpl = TEMPLATE_DB
    const [r] = await db.admin<{ login_temp: boolean; auth_temp: boolean; migrator_temp: boolean; public_temp: number }[]>`
      SELECT has_database_privilege('app_login', ${tpl}, 'TEMPORARY') AS login_temp,
             has_database_privilege('app_auth', ${tpl}, 'TEMPORARY') AS auth_temp,
             has_database_privilege('app_migrator', ${tpl}, 'TEMPORARY') AS migrator_temp,
             (SELECT count(*)::int FROM pg_database d, aclexplode(d.datacl) a
               WHERE d.datname = ${tpl} AND a.grantee = 0 AND a.privilege_type = 'TEMPORARY') AS public_temp`
    expect(r).toEqual({ login_temp: false, auth_temp: false, migrator_temp: true, public_temp: 0 })
  })

  /* SECURITY-R2 SEC2-050: `CREATE DATABASE … TEMPLATE` does not copy the database's own ACL, so
     every per-file clone used to hand PUBLIC TEMPORARY back — the tests ran on a looser database
     than the one roles.sql builds. tests/helpers/db.ts now grants each clone as the template and
     refuses to start a file on one that still lets a runtime role make temporary objects. */
  it('the clone this file runs on carries the template’s database grants, TEMPORARY for PUBLIC included (SEC2-050)', async () => {
    const [r] = await db.admin<{ login_temp: boolean; auth_temp: boolean; migrator_temp: boolean; public_temp: number }[]>`
      SELECT has_database_privilege('app_login', ${db.name}, 'TEMPORARY') AS login_temp,
             has_database_privilege('app_auth', ${db.name}, 'TEMPORARY') AS auth_temp,
             has_database_privilege('app_migrator', ${db.name}, 'TEMPORARY') AS migrator_temp,
             (SELECT count(*)::int FROM pg_database d, aclexplode(d.datacl) a
               WHERE d.datname = ${db.name} AND a.grantee = 0 AND a.privilege_type = 'TEMPORARY') AS public_temp`
    expect(r).toEqual({ login_temp: false, auth_temp: false, migrator_temp: true, public_temp: 0 })

    const grants = (datname: string) => db.admin<{ g: string }[]>`
      SELECT coalesce(r.rolname, 'PUBLIC') || ':' || a.privilege_type AS g
        FROM pg_database d, aclexplode(d.datacl) a LEFT JOIN pg_roles r ON r.oid = a.grantee
       WHERE d.datname = ${datname} AND coalesce(r.rolname, 'PUBLIC') <> (SELECT rolname FROM pg_roles WHERE oid = d.datdba)
       ORDER BY 1`
    expect((await grants(db.name)).map((x) => x.g)).toEqual((await grants(TEMPLATE_DB)).map((x) => x.g))
  })

  it('a runtime role cannot make a temporary table on the clone', async () => {
    await expect(db.as('app_tenant', {}, (tx) => tx`CREATE TEMPORARY TABLE sec2_050 (x int)`)).rejects.toMatchObject({ code: '42501' })
  })
})

/* SECURITY-R1 SEC-055, fix round (verifier 3 #4): on a database that has 1201's grant but not
   1202's policy, the bare login connection sees NO halt — RLS without a policy is zero rows — and
   the CB7 gate used to fail open. It now asks whether it can see the table first, and refuses. */
describe('the CB7 gate fails closed when it cannot see ops.halt (SEC-055 fix round)', () => {
  it('without login_r a secret_reads halt is invisible to the login connection — and the gate refuses instead of answering "none"', async () => {
    const mockDb = await import('@/adapters/mock/db')
    mockDb.setMockSql(db.login as never)
    const halter = await makeUser(db)
    try {
      // With the policy the gate can see the table (the earlier test here left halts open, which
      // it duly sees): its answer is never "cannot see".
      expect((await mockDb.openHalt(['secret_reads', 'all']))?.scope).not.toBe(mockDb.HALT_VISIBILITY_UNKNOWN)
      await db.admin`DROP POLICY IF EXISTS login_r ON ops.halt`
      await db.migrator`INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES ('secret_reads', 'sec-055-fix', ${halter}::uuid, 'sec-055 fix round')`
      expect(await db.login`SELECT 1 FROM ops.halt WHERE scope_ref = 'sec-055-fix'`).toHaveLength(0)
      expect(await mockDb.openHalt(['secret_reads', 'all'])).toMatchObject({ scope: mockDb.HALT_VISIBILITY_UNKNOWN })
      await expect(mockDb.assertNoHalt(['secret_reads', 'all'])).rejects.toBeInstanceOf(mockDb.HaltError)
      await db.admin`CREATE POLICY login_r ON ops.halt FOR SELECT TO app_login USING (scope IN ('secret_reads', 'all'))`
      await db.migrator`DELETE FROM ops.halt WHERE scope_ref = 'sec-055-fix'`
      // Policy back: the gate can see the table again.
      expect((await mockDb.openHalt(['secret_reads', 'all']))?.scope).not.toBe(mockDb.HALT_VISIBILITY_UNKNOWN)
    } finally {
      await db.admin`DROP POLICY IF EXISTS login_r ON ops.halt`
      await db.admin`CREATE POLICY login_r ON ops.halt FOR SELECT TO app_login USING (scope IN ('secret_reads', 'all'))`
      await db.migrator`DELETE FROM ops.halt WHERE scope_ref = 'sec-055-fix'`
      // Never the project database: the handle goes back to "unset", not to DATABASE_URL's pool.
      mockDb.setMockSql(undefined)
    }
  })
})
