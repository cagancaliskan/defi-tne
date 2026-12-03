# ADR-0012 — Staff least privilege: reads are verbs, one table opens each page

**Status:** accepted, 25 Sep 2026 · **Decider:** the founder, answer 5 to SECURITY-R1 question 4
(SEC-017): "yeah they should see less of each other's data. No unnecessary data should be shown."
F6 of the radical-simplification plan (approved 24 Sep 2026) is applied with it: the desk seats
leave the Compliance area. Design: `decisions/least-privilege.md`, judged in
`decisions/DECISIONS-SPEC.md` §2.2 (rulings J4–J8).
**Amends:** ADR-09 (the role catalogue) and ADR-10 (one database role per organisation type —
see "The database role" below; LP-6, 25 Sep 2026).

## Context

Before this, every one of the eight staff roles held the same read bundle (`STAFF_READ`:
`register.read`, `desk.read`, `compliance.read`, `desk.reconciliation.read`,
`compliance.concentration.read`), and every staff role but the admin-only ones entered both the
desk and the compliance areas. A page gated its AREA and then gated its BUTTONS; the rows were
read for anyone inside the area. So the desk read every sanctions result, TM alert, KYB file and
halt reason (the tipping-off class); the officers read every deal's fee and every provider
contact; IT read every KYB file and every customer person's email. `compliance.read` was checked
nowhere; `desk.waitlist.approve` and `desk.fee_schedule.write` were held and never checked; the
consent-authority confirmation — a signing act — was guarded by a read and narrowed in its handler.

## Decision

1. **Reads are verbs, named for the job.** Nine new read verbs replace the bundle:
   `compliance.case.read` (compliance, head_compliance), `compliance.overview.read` (the
   officers), `compliance.halts.read` (ops_admin, the officers), `desk.sheet.read` (the officers),
   `desk.pipeline.read` and `desk.transfer.read` (compliance, head_compliance),
   `desk.instruments.read` and `desk.ops.read` (ops_admin), `index.coi.read_all` (index_admin and
   both oversight roles). `desk.read` stays the desk's and the desk lead's; `register.read` stays
   the customer's. `compliance.read`, `compliance.concentration.read`, `desk.waitlist.approve` and
   `desk.fee_schedule.write` are removed. Confirming a consent authority is its own write verb,
   `desk.authority.confirm` (desk_lead, compliance, head_compliance).
2. **Any-of.** A page opens when the seat may enter its area AND holds any one of its verbs. The
   desk keeps the whole desk through `desk.read`; compliance reaches the three desk records it
   investigates through its own verbs, without holding the desk's. Any-of keeps the matrix small:
   no role needs a verb per page.
3. **One table.** `PAGE_READ` (`lib/auth/page-read.ts`) is read by the gate
   (`components/auth/customer-gate.tsx`), the rail and ⌘K (a nav item's `permissions` equal its
   page's rule), the area tabs and the landing (`entryOf`, `lib/nav/entry.ts`), entity links
   (`entityViewerOf`, `hrefFor`), and the e2e page map (`mayOpenRole`). First match wins; a path in
   the desk, compliance, admin, regulator or index area that no rule matches opens for nobody.
4. **Throw, don't answer empty.** Every staff query names its verbs in
   `lib/queries/staff-reads.ts` and runs through `readAsDesk` / `readAsCompliance` / `readAsAdmin`
   / `readAsRegulator`, which throw `ReadRefused` before any transaction. An empty sanctions list
   reads as "no open hits"; a query that answered a refused seat with no rows would render a false
   zero. Pages gate first, so a throw is a page that forgot its gate — a test failure, not a
   plausible empty table. The registry × `PERMS` is snapshotted in
   `tests/perimeter/staff-reach.golden.json`; a change in who reads what is a reviewed diff.
5. **Not selected, rather than hidden.** A column a seat does not need is left out of the SQL
   (the LP lanes: halts' withheld cells, payout references as the last four characters, admin's
   people found only by a search and shown with the email masked), so it cannot leak through a
   client component's props.
6. **The database role (LP-6).** compliance and head_compliance run as a new database role,
   `app_compliance`, and the case tables and columns leave `app_staff`. A role and not a row
   policy on `app.role`, because a revoked grant fails LOUD (42501) while a row policy fails
   SILENT — `EXISTS` over an invisible row is `false`, which is a guard failing open. The guard
   predicates that read case tables (`market.party_trading_blocked`, the UBO overlap, the TM4
   dedupe) become `SECURITY DEFINER` doors first (0605, 0907). The ADR-10 amendment is below.
7. **F6.** `AREAS_BY_ROLE.desk = ['desk']`, the same for `desk_lead`. The desk never approved
   anyone (its verb was dead) and holds no halt verb; the applicant queue, its screening and its
   note are compliance's. There is no queue-only read for the desk.

## Who reaches what

| Role | Keeps | Stops seeing |
|---|---|---|
| desk, desk_lead | the whole desk (21 pages) | every compliance page (the area is gone) |
| compliance, head_compliance | every compliance page; the pipeline, consent and execution records, the authorities they confirm (19 pages) | the desk CRM: leads, deals and fees, provider contacts, renewals, reference data, register-ops |
| ops_admin | the admin area; instrument rules and register-ops health; the halts page (13 pages) | compliance cases, the desk CRM, and (LP-3) customer tax residency, address and people's emails by default |
| officer_ceo, officer_cto | the weekly review, the compliance counts, the halts page (3) | deals, providers, case files |
| officer_fin | the same, plus reconciliation (4) | the same |
| index_analyst | the index (LP-4: its own conflict declarations and prohibition records) | colleagues' declarations and records |
| reader (regulator) | unchanged | — |

## The honest equivalents

Every removal is of READING. No check, four-eyes step, halt, screen or record is removed, and
every write path keeps its guard.

| Who loses what | The control it served | What they still have, and why it is enough |
|---|---|---|
| desk: screening, TM, KYB, halt reasons, the applicant queue | the desk must not match, pay or list for a party that may not trade | every such path refuses with a neutral code (`party_suspended`, `payout_under_review`; SEC-001/008). The desk learns "not now" when it acts, never "why" — which, under tipping-off rules, is what a customer-facing person must not know. Admission is compliance's decision |
| officers: case files | senior-management oversight; the halt and restore decision | the overview counts and SLA breaches (no names), and the halts page in full — the one decision officers take |
| ops_admin: registers, cases, CRM, customer emails by default | account support: suspend, two-step reset, impersonate with a reason | a search by part of a name, part of an email or the company name finds the person asked about (founder, Q-F2): every search audited, at most 20 rows, a row is name, company, role, status and the masked email, and the full address is revealed only by opening the row, with a reason that is audited too; no unfiltered list (before a search the page shows only our own seats whose trading prohibition is out of date), no export. Org pages keep names, roles, status and two-step; platform health stays |
| compliance: the desk CRM | investigating a transfer | pipeline, consent detail, execution detail and authorities remain readable; no compliance decision reads a deal's fee or a provider's contacts |
| index_analyst: colleagues' conflicts | BMR-style conflict management | index_admin and both oversight roles keep the full register and review it; the analyst declares and sees their own |
| customer viewers: colleagues' IPs | account-security review | owner and admin — the seats that end sessions and change security — keep the IP column |

## Consequences

- An area tab opens where the seat may read: IT's Desk tab opens register-ops, compliance's opens
  the pipeline. Every landing that opened before still opens at the same root.
- A refused page answers `permission_denied` with its own sentence (`auth.guard.page`), the
  area's audit action and the refusing rule in the row's detail — never the frame's area
  sentence, which would be false for a seat that is in the area.
- An entity name the viewer cannot open is plain text, not a link to a refusal.
- `asDesk` / `asCompliance` / `asAdmin` are no longer read paths: the LP closing gate (25 Sep
  2026) moved the last query onto `readAs*`. They remain only as the transaction a server action
  opens after its `assert`, and `tests/perimeter/staff-reads.test.ts` fails any caller outside
  `lib/actions/`.
- The regulator's reach is unchanged: supervisory access is set by the licence and the law, not
  by us (Q-C10).

## ADR-10 amendment: the compliance function's database role (LP-6, 25 Sep 2026)

ADR-10 gives each organisation type one database role. It gains one sentence: **compliance and
head_compliance run as `app_compliance`, which inherits `app_staff` and alone reads the case
tables.** The compliance jobs run as it too (`asComplianceJob`, the only caller that names it);
every other staff seat, `asStaff(null)` and the market boards stay `app_staff`
(`lib/db/withSession.ts` `dbRoleFor`).

- `db/roles.sql`: `app_compliance` is NOLOGIN, NOBYPASSRLS, `GRANT app_staff TO app_compliance
  WITH INHERIT TRUE, SET FALSE`, and `app_login` may `SET ROLE` to it without inheriting it
  (SEC-055). Every `TO app_staff` policy binds it, the index barrier's restrictive ones included.
- `0907_compliance_case_perimeter.sql`: `app_staff` loses SELECT on the case tables and keeps
  only the columns the staff-shaped paths use (a screen's and an alert's `id` for `insert …
  returning`; an owner's tenant and check; the guard columns of `kyb_check`, `screen_review`,
  `sanction_event` and `provenance_declaration`). The writes only compliance makes — disposing a
  screen, dispositioning an alert, the tuning log, appeals — move with the reads.
- Three definer doors keep the staff paths from reading a case table to decide:
  `compliance.ubo_overlap` (the match guard), `compliance.open_alert_id` (the TM4 dedupe) and
  `compliance.case_queue_counts` (the officers' counts, refused to any other seat). With
  `market.party_trading_blocked` and `market.seller_is_suspended` (0605) they are
  `SECURITY DEFINER` with a pinned `search_path`; `tests/db/definer-catalog.test.ts` keeps them so.
- Why a role and not a row policy: a revoked grant fails LOUD (42501), a row policy fails SILENT
  and a guard over an invisible row answers "no" — `tests/db/staff-case-perimeter.test.ts`
  pins both the refusals and the guards.

## Amendment: a customer seat's Settings reads (Wave 4, 26 Sep 2026; BUILD-SPEC-W3-7 V31)

The same rule — a read is a verb, named for the job, and no seat reads what its job does not use
(answer 5) — reaches the customer side when every settings page becomes one Settings page with six
sections (w4-settings-front.md §3). Each section is read through verbs a seat already holds
(`SECTION_READ`, `lib/settings/sections.ts`, asked with the grant-aware `can()`), and a section a
seat cannot read is refused in place with its own `settings.access_denied` row.

One narrowing follows, and is accepted as taken: **FinOps no longer sees the organisation's list
of signed documents.** FinOps signs nothing and trades nothing; it read that list only because the
Market's documents sheet was open to every seat that enters the Market. Owners, admins and the people
who sign still read it (Settings › Agreements). The subscription plan moves to Payments, a money
read (`settings.billing.read`), for the same reason.

