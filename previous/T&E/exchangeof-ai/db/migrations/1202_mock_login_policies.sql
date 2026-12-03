-- 1202 · app_login's own privileges and policies, so it can stop inheriting the runtime roles
-- (SECURITY-R1 SEC-055). Owner SEC-L6. Applied BEFORE db/roles.sql switches the membership to
-- `WITH INHERIT FALSE, SET TRUE`: roles.sql makes that switch only once this file's policies
-- exist in the database it is applied to (lib/db/migrate.ts applies roles.sql again after the
-- migrations for exactly this reason).
--
-- WHY. `GRANT app_tenant, app_staff, app_index, app_regulator TO app_login` (roles.sql) was a
-- plain membership, and a plain membership INHERITS: every privilege and every RLS policy of
-- all four runtime roles applied to a bare app_login connection before any `SET LOCAL ROLE`.
-- ADR-10 says app_login "holds no privileges of its own"; in fact it held the union of
-- staff's SELECT-everything, the index role's `index.*` and the regulator's reads — the index
-- barrier and every tenant boundary lived only in the discipline of calling `withSession`.
-- A connection that forgot (or a query that ran before) the SET ROLE read across all of it.
--
-- WHY A NAIVE FIX FAILS OPEN. The mock adapters (adapters/mock/*, the stand-ins for systems
-- outside T&E) and /admin/mocks deliberately run on the bare login connection, outside the
-- caller's transaction, and reach five application tables. Three are under FORCE ROW LEVEL
-- SECURITY with policies written only for the runtime roles. Take the inheritance away without
-- a policy for app_login and:
--   · ops.halt returns ZERO rows to the CB7 gate (`openHalt`, adapters/mock/db.ts) — the
--     credential-store halt would never be seen, and secret reads would carry on during a
--     compromise: the gate fails OPEN;
--   · the mailer and the pager lose their ON CONFLICT upserts into ops.outbox_message and
--     ops.internal_alert (no UPDATE privilege on the conflict column, no UPDATE policy);
--   · every mock table whose default is `ops.now()` loses the clock row it reads, and the
--     explicit casts to `market.*`, `core.*` and `compliance.*` enum types lose their schema.
-- So app_login gets exactly those, of its own, here — and nothing on any other table.
--
-- Idempotent: GRANTs are no-ops when held; every policy is DROP IF EXISTS then CREATE. No
-- 0014 object is touched, so no `reapply-after` line. No new table: no Drizzle mirror.

-- Name lookup for the enum types the mocks cast to (`'held'::market.settlement_state`,
-- `::core.kyb_tier`, `::compliance.kyb_status`, `::market.attestation_strength`,
-- `::ops.outbox_channel`). USAGE on a schema reads no table in it. 1201 granted ops, register.
GRANT USAGE ON SCHEMA core, compliance, market, ops, register TO app_login;

-- `ops.now()` (the business clock, an invoker function) reads ops.clock_override; every mock
-- row's `DEFAULT ops.now()` calls it on this connection. The table has no RLS (0011).
GRANT SELECT ON ops.clock_override TO app_login;

-- The conflict columns of the mailer's and the pager's idempotent upserts
-- (`ON CONFLICT (id) DO UPDATE SET template = …` / `SET title = …`, adapters/mock/mailer.ts).
-- 1201 granted SELECT and INSERT on both tables.
GRANT UPDATE (template) ON ops.outbox_message TO app_login;
GRANT UPDATE (title) ON ops.internal_alert TO app_login;

-- ── the policies ─────────────────────────────────────────────────────────────────────
-- The CB7 halt gate (adapters/mock/secret-store.ts → `assertNoHalt(SECRET_READ_HALT_SCOPES)`)
-- reads the halts that stop secret reads: `secret_reads` and `all`. Nothing else on the bare
-- connection reads a halt, and a seller halt names a tenant (0020), so that is all it sees.
-- SELECT only: app_login never opens or lifts one. A mock that ever checks another scope must
-- widen this list in a new migration, or its gate reads zero rows and FAILS OPEN — which
-- tests/db/roles-grants.test.ts checks for every scope in SECRET_READ_HALT_SCOPES.
DROP POLICY IF EXISTS login_r ON ops.halt;
CREATE POLICY login_r ON ops.halt FOR SELECT TO app_login USING (scope IN ('secret_reads', 'all'));

-- The outbox is the mock mailer's own output, and /admin/mocks shows it (lib/queries/admin/
-- mocks.ts). Read, queue, and the no-op update of the idempotent upsert — never DELETE.
DROP POLICY IF EXISTS login_r ON ops.outbox_message;
CREATE POLICY login_r ON ops.outbox_message FOR SELECT TO app_login USING (true);
DROP POLICY IF EXISTS login_i ON ops.outbox_message;
CREATE POLICY login_i ON ops.outbox_message FOR INSERT TO app_login WITH CHECK (true);
DROP POLICY IF EXISTS login_u ON ops.outbox_message;
CREATE POLICY login_u ON ops.outbox_message FOR UPDATE TO app_login USING (true) WITH CHECK (true);

-- The internal pager's rows (adapters/mock/mailer.ts `createMockPager`), same shape — but
-- behind the same index barrier 0705 draws for staff (SEC-018): /admin/mocks lists these rows
-- to a staff seat through this connection, and while app_login inherited app_staff, 0705's
-- RESTRICTIVE `staff_index_barrier` applied to it. It no longer inherits, so the predicate is
-- written here: no alert whose subject starts `index`, except the desk's own `index_intake:%`.
-- The mock pager never pages an index subject (its refs are `alert:`, recon and carve-out ids;
-- the index jobs write their alerts as app_index), so its upsert is unaffected.
DROP POLICY IF EXISTS login_r ON ops.internal_alert;
CREATE POLICY login_r ON ops.internal_alert FOR SELECT TO app_login
  USING (subject_ref IS NULL OR subject_ref NOT LIKE 'index%' OR subject_ref LIKE 'index\_intake:%');
DROP POLICY IF EXISTS login_i ON ops.internal_alert;
CREATE POLICY login_i ON ops.internal_alert FOR INSERT TO app_login
  WITH CHECK (subject_ref IS NULL OR subject_ref NOT LIKE 'index%' OR subject_ref LIKE 'index\_intake:%');
DROP POLICY IF EXISTS login_u ON ops.internal_alert;
CREATE POLICY login_u ON ops.internal_alert FOR UPDATE TO app_login
  USING (subject_ref IS NULL OR subject_ref NOT LIKE 'index%' OR subject_ref LIKE 'index\_intake:%')
  WITH CHECK (subject_ref IS NULL OR subject_ref NOT LIKE 'index%' OR subject_ref LIKE 'index\_intake:%');

COMMENT ON POLICY login_r ON ops.halt IS
  'SEC-055 (1202): the CB7 gate on the bare login connection sees the secret_reads and all halts. Required before app_login stops inheriting app_staff, or the gate fails open.';
