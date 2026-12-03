-- 0305 · the desk's weekly figures — "Last week" beside every figure (Round 4 · Part 2 · W1b,
-- lane L-DESK; debt register #66). Owner B-desk (the desk's 03xx range).
--
-- WHY. Desk › Reports › Weekly review shows three groups. The four hand-entered figures are
-- really per week (desk.manual_metric.week_start), so they always had a "Last week" column. The
-- other two groups read the market as it stands now (market.mv_market_five: offers, matches,
-- approvals, deliveries, completions) or as totals to date (consent requests sent and answered,
-- median days to consent, transfers paid out) — a snapshot has no honest "Last week" unless
-- somebody saved last week's snapshot. This table is where it is saved.
--
-- WHAT IT HOLDS. One row per figure per week. The `desk_weekly_snapshot` job (1010; Mondays
-- 00:05 UTC, lib/jobs/desk-weekly-snapshot.ts) reads the same figures the page reads and writes
-- them once, under the Monday of the week that just ended. `figure_code` names the figure the way
-- Desk › Reports does (`market.slices_matched`, `provider.consents_sent`, `monthly.fill_rate`;
-- the list is SNAPSHOT_FIGURES in lib/queries/desk/friday.ts). `reading` is the value as a number;
-- `currency` is set only when the figure is an amount (none of today's are). A figure the read
-- could not measure gets NO ROW — the page then shows "Last week: not saved", never a zero
-- (CLAUDE.md rule 2). `recorded_at` is the database clock at the write, which the page shows as
-- the figure's observation time (a run that is late says so).
--
-- WRITTEN ONCE. The job inserts with ON CONFLICT DO NOTHING on (week_start, figure_code), so a
-- re-run (or `pnpm clock advance` twice in a week) changes nothing, and app_staff holds INSERT and
-- SELECT only: no runtime role rewrites or deletes a saved week. app_migrator (DDL, the seed) is
-- not a runtime connection. Global like desk.manual_metric (0301): the desk works on one calendar,
-- there is no tenant_id and no RLS; SELECT reaches app_staff and app_regulator through 0017's
-- default privileges and is granted again below so a live database converges.
--
-- Idempotent: CREATE TABLE IF NOT EXISTS, GRANT. Needs only 0001 (desk schema), 0004's
-- gen_random_uuid and ops.now(). No 0014 object is touched, so no `reapply-after` line.

CREATE TABLE IF NOT EXISTS desk.weekly_figure (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start  date NOT NULL,         -- Monday of the ISO week this row reports (the week that had just ended when it was saved)
  figure_code text NOT NULL,         -- 'market.listings_attested' | 'provider.consents_sent' | 'monthly.fill_rate' | … (SNAPSHOT_FIGURES)
  reading     numeric(20,6) NOT NULL, -- a count, a day count or a percentage; an amount carries `currency`
  currency    char(3),               -- set only when the figure is an amount
  recorded_at timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (week_start, figure_code),
  CONSTRAINT weekly_figure_week_is_monday CHECK (EXTRACT(ISODOW FROM week_start) = 1),
  CONSTRAINT weekly_figure_currency_shape CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$')
);

GRANT SELECT, INSERT ON desk.weekly_figure TO app_staff;
GRANT SELECT ON desk.weekly_figure TO app_regulator;
