-- 1003 · prune the demo_switch flag — Layer 0/ops. Owner P5-I (admin). Needs 1000.
--
-- The founder removed the demo switch on 25 Sep 2026 ("Dont do a demo switch. It will look
-- bad."; DECISIONS-SPEC D3). The code it advertised is deleted — lib/auth/demo.ts,
-- /api/dev/demo, /admin/demo and the admin.demo_switch permission — so the operator-visible
-- row that said it was reachable goes too. 1000 is never edited: the runner refuses a changed
-- applied migration, so its seed-key list is corrected here, in the table comment.
--
-- demo_clock stays: it advertises MOCK_CLOCK=1, the mock business clock every e2e run and the
-- walkthrough still need (/admin/clock, adapters/mock/clock.ts).
--
-- The `mfa` row's seeded note said "not wired into any auth path yet"; since SECURITY-R1
-- SEC-011, lib/auth/mfa.ts reads this flag outside production. db/seed/admin.ts now seeds the
-- true sentence, but the seed never overwrites an existing row (ON CONFLICT DO NOTHING), so a
-- database seeded earlier is corrected here — only while it still carries the old text, never
-- over a note an operator wrote.

DELETE FROM ops.feature_flag WHERE key = 'demo_switch';

UPDATE ops.feature_flag
   SET note = 'Switches two-step sign-in outside production. Production always requires it (lib/auth/mfa.ts).'
 WHERE key = 'mfa'
   AND note = 'not wired into any auth path yet — advisory only';

COMMENT ON TABLE ops.feature_flag IS
  'P5I-admin-dashboards.md: the operator-visible flag table for /admin/flags. Seeded keys: mfa, market_mode_3, csv_only, demo_clock. demo_clock is advisory (the actual gate is MOCK_CLOCK, which a database row cannot change); mfa is read by lib/auth/mfa.ts outside production; market_mode_3 and csv_only are load-bearing once a consuming package reads them.';
