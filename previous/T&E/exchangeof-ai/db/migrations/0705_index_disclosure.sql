-- 0705 · index disclosure — Layer 1/index + ops. Owner SEC-L5 (index range 07xx, assigned by
-- SECURITY-R1 §4). 24 Sep 2026. SECURITY-R1 SEC-044, SEC-018 (index side); CHARTS-SPEC §0.1 F-1.
--
-- No 0014 object is touched, so no `reapply-after` line. Idempotent (REVOKE; DROP POLICY IF
-- EXISTS then CREATE POLICY).
--
-- ── 1 · index.published_series_point leaves app_tenant and app_staff (F-1, SEC-044) ─────
-- THE DEFECT. 0008:165 exposes `value_p10`/`value_p90` beside every published point, and
-- 0012:55,166 grant the view to app_tenant — every customer and provider session and the
-- signed-out reader (`asPublicReader`) — and to app_staff. The percentiles are nearest-rank:
-- at n = 5 the tenth percentile IS the cheapest print and the ninetieth the dearest, so the
-- view hands anyone the minimum and maximum single trade price behind a published day, and
-- hands the desk — which brokered some of those trades — the rest by elimination.
--
-- THE FIX. The whole view goes, not two columns: its only app_tenant/app_staff reader was
-- `latestUnflaggedPoint` (lib/queries/market-seller/reference.ts), the seller's corridor
-- comparator, which now reads `index.v_public_headline` (0702) — the published headline with
-- the same value, currency, as_of and counts and without the percentiles or any party field.
-- app_index and app_regulator keep the view (lib/queries/admin/regulator.ts:39 reads it as
-- app_regulator). Who still reads what, checked by grep before revoking:
--   index.published_series_point  lib/queries/admin/regulator.ts (app_regulator)      kept
--                                 lib/queries/market-seller/reference.ts (tenant/staff) moved
--                                 tests only otherwise
REVOKE ALL ON index.published_series_point FROM app_tenant, app_staff;

-- ── 2 · ops.internal_alert: the staff side of the index barrier (SEC-018) ───────────────
-- THE DEFECT. 0020 gave app_staff `staff_r USING (true)` on the pager; lib/jobs/index.ts pages
-- the index administrator there (`index_quarterly_review:contributor:…` named the panel
-- contributor; recompute divergences carry values and counts), and /desk/register-ops lists
-- every alert to every te_staff role — the contributor list 0013:179-182 says staff must not
-- see.
--
-- THE FIX. A RESTRICTIVE SELECT policy: a staff session sees no alert whose subject starts
-- `index`, except `index_intake:%` — the one index alert that is FOR the desk (an evidence
-- pack returned for correction, lib/actions/index/intake.ts). RESTRICTIVE, so it narrows every
-- permissive staff policy (0020's staff_r and staff_w) rather than competing with them, and
-- an UPDATE (acknowledge) can only reach a row the staff session may see. app_index's own
-- window (0020 index_r/index_i/index_w) is untouched. The LIKE escapes the underscore: in
-- `index_intake:%` an unescaped `_` would match any character.
DROP POLICY IF EXISTS staff_index_barrier ON ops.internal_alert;
CREATE POLICY staff_index_barrier ON ops.internal_alert AS RESTRICTIVE FOR SELECT TO app_staff
  USING (subject_ref IS NULL OR subject_ref NOT LIKE 'index%' OR subject_ref LIKE 'index\_intake:%');

COMMENT ON POLICY staff_index_barrier ON ops.internal_alert IS
  'SECURITY-R1 SEC-018: te_staff sees no index alert (subject index%) except the desk''s own index_intake:% returns.';
