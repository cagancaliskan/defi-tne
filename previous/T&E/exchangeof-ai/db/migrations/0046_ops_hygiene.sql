-- 0046 · ops hygiene: no bearer report link stays in the idempotency store (SECURITY-R1
-- SEC-045). Owner SEC-L6.
--
-- lib/report/token.ts promises that a report link's token is "handed to the person who asked
-- for it, and never stored" — only its peppered sha256 is (register.report_run). But the
-- Register guard (lib/actions/register/guard.ts) stored every action's whole answer in
-- `ops.idempotency_key.response` for its 24-hour replay window, and `generateReportAction`'s
-- answer carries the link itself: `{"status":"ok","code":"report_generated","detail":
-- "/r/<id>?t=<token>"}`. `ops.*` is readable by every staff seat and the regulator, so for a
-- day each generated link — the entire authentication perimeter of `/r/<id>` — sat where a
-- staff reader could open it.
--
-- The guard now stores the answer without a bearer parameter (`replayBody`), and scopes the
-- key to the organisation. This file removes what the old code already wrote: every stored
-- report-generation answer, and any other stored answer that carries a `/r/<uuid>?t=` link.
-- Deleting an idempotency row only means a double submit inside its window runs again; for a
-- report that is a second link, which is harmless and revocable.
--
-- Idempotent (a DELETE by predicate). No 0014 object is touched, so no `reapply-after` line.
-- No new object: nothing to grant, no Drizzle mirror.

DELETE FROM ops.idempotency_key
 WHERE action = 'register.report.generate.request'
    OR response::text ~ '/r/[0-9a-fA-F-]{36}\?t=';
