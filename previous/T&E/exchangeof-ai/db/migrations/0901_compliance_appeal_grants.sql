-- 0901 · grants + RLS for `compliance.appeal` (0900 created the table after 0012/0013 had
-- already run their one-time `GRANT ... ON ALL TABLES IN SCHEMA compliance` and RLS-policy
-- loop, so this table was left ungranted and unprotected — caught live: `permission denied
-- for table appeal` under app_staff). Same shapes 0012/0013 gave every other
-- `compliance.*` table with a `tenant_id` column. Owner P5-H.

GRANT SELECT, INSERT, UPDATE, DELETE ON compliance.appeal TO app_tenant, app_staff;
GRANT SELECT ON compliance.appeal TO app_regulator;

ALTER TABLE compliance.appeal ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance.appeal FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON compliance.appeal;
CREATE POLICY migrator_all ON compliance.appeal TO app_migrator USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS tenant_rw ON compliance.appeal;
CREATE POLICY tenant_rw ON compliance.appeal TO app_tenant
  USING (tenant_id = core.current_tenant()) WITH CHECK (tenant_id = core.current_tenant());

DROP POLICY IF EXISTS staff_r ON compliance.appeal;
CREATE POLICY staff_r ON compliance.appeal FOR SELECT TO app_staff USING (true);

DROP POLICY IF EXISTS staff_w ON compliance.appeal;
CREATE POLICY staff_w ON compliance.appeal TO app_staff USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS reg_r ON compliance.appeal;
CREATE POLICY reg_r ON compliance.appeal FOR SELECT TO app_regulator USING (true);
