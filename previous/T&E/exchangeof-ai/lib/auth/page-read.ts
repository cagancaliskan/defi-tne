/* PAGE READ RULES — which read verb opens which staff page (25 Sep 2026, founder answer 5;
   ADR-0012 staff least privilege).

   An AREA says whether a seat may be in the desk, compliance, admin, regulator or index area at
   all (`AREAS_BY_ROLE`, lib/queries/auth/shell.ts). Inside an area, every page used to open for
   every seat that entered it: the desk read the sanctions queue, the officers read every deal's
   fee, IT read every KYB file. The founder: "they should see less of each other's data. No
   unnecessary data should be shown."

   So a staff page now also has a READ RULE: the verbs of which the seat must hold ANY ONE. One
   table, read by every place that decides whether to offer or open a page:

     1. the gate — `areaRefusal` / `areaRefusedInHandler` (components/auth/customer-gate.tsx)
        refuse a page the seat's verbs do not open, with its own sentence and the area's
        audit row;
     2. the rail and ⌘K — a nav item's `permissions` equal its page's `anyOf`
        (tests/perimeter/staff-reach.test.ts holds the two equal);
     3. the area tabs and the landing — `entryOf` (lib/nav/entry.ts) opens an area at the first
        page the seat may open;
     4. entity links — `hrefFor` (lib/entity.ts) skips an address the viewer may not open;
     5. e2e/routes.ts — a route's allowed seats are its area's, filtered by `mayOpenRole`.

   ORDER: first match wins, so a specific page comes before its area's default row. A path in a
   RULED area that matches no row opens for nobody (fail closed): a new staff page without a rule
   is refused, and tests/perimeter/staff-reach.test.ts fails the build before anyone meets it. A
   path outside those areas (the register, the market, settings, the provider portal) has no rule
   and is the area gate's alone — except three downloads (B1-S N-4, W5-S): the commitments
   schedule, the accounting schedule and the Settings audit export, for the seats that export
   (`register.export`), refused in their handlers by `areaRefusedInHandler` with this rule in the
   row. (The two customer settings pages that deal with money had rows until W5-S; both now
   answer 308 into Settings › Payments, whose section rule decides.)

   PURE, AND IMPORTED BY RELATIVE PATH. e2e/routes.ts loads this file under Playwright and tsx,
   outside Next, the way it loads lib/nav/tabs.ts: nothing here may reach next-intl, React, a
   session or the database. That is why `mayOpen(session, path)` — which needs `can` and
   `mayEnterArea` — lives in lib/auth/access.ts, and why `mayOpenRole` answers the READ RULE for
   a bare role and leaves the area half (`areasFor(role)`) to its caller. */
import { hasPermission, type Permission, type Role } from './roles'
import { areaOf, pathOf, type AreaKey } from '../routes'

/** Any-of: the page opens when the seat may enter its area AND holds one of these. */
export type ReadRule = { readonly match: RegExp; readonly anyOf: readonly Permission[] }

/** The areas whose every page carries a read rule. A path in one of them that no rule matches
 *  opens for nobody. */
export const RULED_AREAS: ReadonlySet<AreaKey> = new Set<AreaKey>(['desk', 'compliance', 'admin', 'regulator', 'index'])

export const PAGE_READ: readonly ReadRule[] = [
  // ── desk: specific pages first, the area's default last ───────────────────────────────
  /* WAVE 5 (W5-S; w5-staff-lists.md §6.1). `/desk` is Today, the desk's own work list, and its
     transfer sheet (`?sheet=transfer`): the officers leave it. What they read on the desk is the
     Weekly review — aggregates only — on `/desk/reports`; `entryOf` walks an officer's rail
     there, so an old `/desk` bookmark lands on the review, not on a refusal. */
  { match: /^\/desk$/, anyOf: ['desk.read'] },
  /* WAVE 6 (W6-C0, W6-R, 26 Sep 2026; w6-staff-merges.md §5.1, BUILD-SPEC-W3-7 V29). A merged page
     admits exactly the union of the seats that opened the pages it absorbed, and `QUERY_READ`
     below narrows each view and sheet back to its old audience. W6-R widened Reports and Providers
     and deleted the rows of the pages it retired — `pipeline`, `authorities`, `reconciliation`,
     `instruments`, `register-ops` — in the same commit as their nav items, so a rail item and its
     page's rule are equal at every commit (staff-reach T2).
     · Transfers, every transfer's home: the pipeline's seats and the transfer record's.
     · Providers: the desk, and the confirmers of People who can consent (SEC-006's second person).
     · Reports: the Weekly review's readers (the officers), Reconciliation's (officer_fin),
       Customer registers' (platform operations), and the desk. */
  { match: /^\/desk\/transfers$/, anyOf: ['desk.read', 'desk.pipeline.read', 'desk.transfer.read'] },
  { match: /^\/desk\/providers$/, anyOf: ['desk.read', 'desk.authority.confirm'] },
  { match: /^\/desk\/reports$/, anyOf: ['desk.read', 'desk.sheet.read', 'desk.reconciliation.read', 'desk.ops.read'] },
  // One unverified name's channel evidence, a download handler (SECURITY-R2 SEC2-003): the person
  // who confirms it opens it — never the desk seat that registered it.
  { match: /^\/desk\/authorities\/[^/]+\/evidence$/, anyOf: ['desk.authority.confirm'] },
  // Deals and Rates, the desk's own.
  { match: /^\/desk(\/.*)?$/, anyOf: ['desk.read'] },

  // ── compliance ────────────────────────────────────────────────────────────────────────
  // To do: the case readers' items; the officers see the counts (rows link only where they open).
  { match: /^\/compliance$/, anyOf: ['compliance.case.read', 'compliance.overview.read'] },
  /* W6 (A6 §5.1): Records, the examiner view, and its CSV — the case readers, and the halts
     readers for the Halts view (ops_admin, the officers); `QUERY_READ` narrows each view back to
     the page it absorbed. W6-R deleted the halts page's row with the page (V12). */
  { match: /^\/compliance\/records(\/export)?$/, anyOf: ['compliance.case.read', 'compliance.halts.read'] },
  // Members, and the terms check's Order Form handler (F6: the desk has no Compliance area).
  { match: /^\/compliance(\/.*)?$/, anyOf: ['compliance.case.read'] },

  // ── admin: each page its own admin verbs; `QUERY_READ` narrows each view ────────────────
  { match: /^\/admin$/, anyOf: ['admin.audit.read'] },
  /* W6-R (A6 §5.1): Organisations absorbed People (`/admin/users`) and the organisation record
     (`/admin/orgs/:id`); its views narrow back to each verb. W6-R deleted the rows of `users`,
     `instruments`, `flags`, `mocks`, `clock` and `jobs` with their pages. The search handler
     beside it (`/admin/orgs/find`, V15) asks the VIEW's rule by href, never its own path. */
  { match: /^\/admin\/orgs$/, anyOf: ['admin.orgs', 'admin.users'] },
  // The audit page and its CSV beside it.
  { match: /^\/admin\/audit(\/export)?$/, anyOf: ['admin.audit.read'] },
  // Rules — each view its old page's verb (`QUERY_READ`) — and Test tools (404 in production).
  { match: /^\/admin\/rules$/, anyOf: ['admin.instruments', 'admin.flags', 'admin.audit.read'] },
  { match: /^\/admin\/tools$/, anyOf: ['admin.clock', 'admin.mocks'] },

  // ── the regulator and the index ───────────────────────────────────────────────────────
  { match: /^\/regulator$/, anyOf: ['regulator.read'] },
  { match: /^\/index(\/.*)?$/, anyOf: ['index.read'] },

  /* No customer settings page carries a rule any more (W5-S, the B1-R hand-off; W3-7 N-4, A4
     H-10). `/settings/payout` and `/settings/billing` answer 308 to Settings › Payments
     (lib/routes.ts `RETIRED`) before any rule is asked, and Payments' own section rule
     (`SECTION_READ`, lib/settings/sections.ts) refuses the seats those two rows refused. */

  // ── customer downloads with a read rule of their own (B1-S N-4; A3 §3.3, A4 H-10) ─────
  // The two commitments CSVs beside Commitments — the schedule of every commitment (moved from
  // /register/timeline/export, V27, with SR2's raised gate) and the accounting schedule — and the
  // audit chain's CSV under Settings: the seats that export, and each handler's
  // `areaRefusedInHandler` names this rule in its row.
  { match: /^\/register\/commitments\/export$/, anyOf: ['register.export'] },
  { match: /^\/register\/commitments\/export\/accounting$/, anyOf: ['register.export'] },
  { match: /^\/settings\/audit\/export$/, anyOf: ['register.export'] },
]

/* ── one view or one sheet of a ruled page (Wave 6, W6-C0; w6-staff-merges.md §5.2) ─────────────

   W6 merges pages into views (`?view=`) and records into sheets (`?sheet=`). A merged page admits
   the union of the seats that opened the pages it absorbs; a QUERY RULE narrows each view and each
   sheet back to its old audience. The page rule still applies — a query rule only narrows it,
   never widens it — so `ruleAdmits(href)` is: the page rule admits, AND every query rule this
   href's query carries admits. `mayOpen`, `mayOpenRole`, `entryOf`, the gate, the palette and
   e2e/routes.ts all ask `ruleAdmits` with the whole href, and so apply both without an edit.

   A page opened with no `?view=` renders the first view the seat may read (`firstReadable`), with
   no refusal; an explicit `?view=` the seat may not read is refused, like a page. Pure data. */

/** A read rule on one query value of a ruled page — a view (`?view=`) or a record sheet (`?sheet=`). */
export type QueryRule = { readonly path: string; readonly param: 'view' | 'sheet'; readonly value: string; readonly anyOf: readonly Permission[] }

/** The halt verbs that START a halt — every `HALT_PERMISSION` scope (lib/actions/compliance/
 *  halt-scopes.ts, which this pure file cannot import) and never `halt.restore`. BUILD-SPEC-W3-7
 *  V12: the Halt… form is for a seat that may call one; tests/unit/auth/query-read.test.ts holds
 *  the list equal to that map. */
export const HALT_START_VERBS: readonly Permission[] = [
  'halt.seller', 'halt.settlement_run', 'halt.index_publication', 'halt.provider_listings',
  'halt.instrument_listings', 'halt.secret_reads', 'halt.all',
]

const CASE_READ: readonly Permission[] = ['compliance.case.read']
const HALTS_READ: readonly Permission[] = ['compliance.case.read', 'compliance.halts.read']

export const QUERY_READ: readonly QueryRule[] = [
  // ── Desk › Providers: the list is the desk's; People who can consent also its confirmers ──
  { path: '/desk/providers', param: 'view', value: 'providers', anyOf: ['desk.read'] },
  { path: '/desk/providers', param: 'view', value: 'people', anyOf: ['desk.read', 'desk.authority.confirm'] },
  // A provider's contacts are desk CRM: compliance never reads them.
  { path: '/desk/providers', param: 'sheet', value: 'provider', anyOf: ['desk.read'] },
  { path: '/desk/providers', param: 'sheet', value: 'new-person', anyOf: ['desk.authority.write'] },
  // ── Desk › Rates: the three add forms ──
  { path: '/desk/rates', param: 'sheet', value: 'add', anyOf: ['desk.reference.write'] },
  // ── Desk › Reports: each view its old page's seats; the two forms the desk lead's ──
  { path: '/desk/reports', param: 'view', value: 'weekly', anyOf: ['desk.read', 'desk.sheet.read'] },
  { path: '/desk/reports', param: 'view', value: 'reconciliation', anyOf: ['desk.read', 'desk.reconciliation.read'] },
  { path: '/desk/reports', param: 'view', value: 'renewals', anyOf: ['desk.read'] },
  { path: '/desk/reports', param: 'view', value: 'registers', anyOf: ['desk.read', 'desk.ops.read'] },
  { path: '/desk/reports', param: 'sheet', value: 'numbers', anyOf: ['desk.lead.write'] },
  { path: '/desk/reports', param: 'sheet', value: 'renewal', anyOf: ['desk.lead.write'] },
  /* Round 3 · Stage 5: the Broker statement sheet is the desk's to read (who signed it, until when);
     only the desk lead signs it, and the action refuses every other seat (standing-statement-action). */
  { path: '/desk/reports', param: 'sheet', value: 'statement', anyOf: ['desk.read'] },
  // ── Compliance › Records: five case views, and Halts for the halts readers too ──
  { path: '/compliance/records', param: 'view', value: 'screening', anyOf: CASE_READ },
  { path: '/compliance/records', param: 'view', value: 'decisions', anyOf: CASE_READ },
  { path: '/compliance/records', param: 'view', value: 'penalties', anyOf: CASE_READ },
  { path: '/compliance/records', param: 'view', value: 'halts', anyOf: HALTS_READ },
  { path: '/compliance/records', param: 'view', value: 'limits', anyOf: CASE_READ },
  { path: '/compliance/records', param: 'view', value: 'rules', anyOf: CASE_READ },
  { path: '/compliance/records', param: 'sheet', value: 'rule-change', anyOf: ['compliance.tm.tune'] },
  /* The halt sheets (V12): the Halt… form for a seat that may start one, one halt's record for
     the halts readers — on Records › Halts since W6-R, which deleted the halts page's row with it. */
  { path: '/compliance/records', param: 'sheet', value: 'halt-new', anyOf: HALT_START_VERBS },
  { path: '/compliance/records', param: 'sheet', value: 'halt', anyOf: HALTS_READ },
  // ── Admin: Health's second state, and each view of Organisations and Rules ──
  { path: '/admin', param: 'view', value: 'jobs', anyOf: ['admin.jobs'] },
  { path: '/admin/orgs', param: 'view', value: 'orgs', anyOf: ['admin.orgs'] },
  { path: '/admin/orgs', param: 'sheet', value: 'org', anyOf: ['admin.orgs'] },
  { path: '/admin/orgs', param: 'view', value: 'people', anyOf: ['admin.users'] },
  { path: '/admin/orgs', param: 'sheet', value: 'person', anyOf: ['admin.users'] },
  // Round 3 · Stage 6: Create organisation (the bootstrap form) is the organisations verb's.
  { path: '/admin/orgs', param: 'sheet', value: 'new-org', anyOf: ['admin.orgs'] },
  { path: '/admin/rules', param: 'view', value: 'instruments', anyOf: ['admin.instruments'] },
  { path: '/admin/rules', param: 'sheet', value: 'rule', anyOf: ['admin.instruments'] },
  // Round 3 · Stage 6: Add instrument rule (the bootstrap form), the instruments verb's like the rule it adds.
  { path: '/admin/rules', param: 'sheet', value: 'new-rule', anyOf: ['admin.instruments'] },
  { path: '/admin/rules', param: 'view', value: 'features', anyOf: ['admin.flags'] },
  // New: the staff half of the old roles page (plan §4.5).
  { path: '/admin/rules', param: 'view', value: 'roles', anyOf: ['admin.audit.read'] },
  // ── Index: New series (Round 3 · Stage 6), the bootstrap form of the seat that opens a series ──
  { path: '/index/series', param: 'sheet', value: 'new-series', anyOf: ['index.series.create'] },
]

/** The query of an internal href, or null when it carries none. */
function queryOf(href: string): URLSearchParams | null {
  const at = href.indexOf('?')
  if (at === -1) return null
  const hashAt = href.indexOf('#', at)
  return new URLSearchParams(href.slice(at + 1, hashAt === -1 ? undefined : hashAt))
}

/** Every QueryRule whose path is this href's path and whose param carries its value in this href. */
export function queryRulesOf(href: string): QueryRule[] {
  const query = queryOf(href)
  if (query === null) return []
  const path = pathOf(href)
  return QUERY_READ.filter((r) => r.path === path && query.getAll(r.param).includes(r.value))
}

/** The first of `values` (in display order) the seat may read on `path`, or null. The page renders
 *  it when `?view=` is absent; an explicit `?view=` goes through `ruleAdmits` like any href. Asks
 *  the query rules alone: the page rule is the gate's, and has already answered by the time a
 *  page picks its view. A value no rule names is open to every seat the page admits. */
export function firstReadable(path: string, param: 'view', values: readonly string[], holds: (p: Permission) => boolean): string | null {
  const readable = (value: string) => QUERY_READ.every((r) => r.path !== path || r.param !== param || r.value !== value || r.anyOf.some(holds))
  return values.find(readable) ?? null
}

/** The rule of an internal href (its query and fragment are not the path), or null when none
 *  matches. First match wins. */
export function readRuleOf(href: string): ReadRule | null {
  const path = pathOf(href)
  return PAGE_READ.find((r) => r.match.test(path)) ?? null
}

/** True when the path belongs to an area whose every page carries a rule. */
export function isRuledPath(href: string): boolean {
  const area = areaOf(href)
  return area !== null && RULED_AREAS.has(area)
}

/** The read-rule half of "may open": true when `holds` answers yes to one of the page's verbs,
 *  true for a path no rule covers outside the ruled areas, and false for a path inside them that
 *  no rule matches (fail closed) — and, since W6-C0, false when a view or sheet the href names
 *  carries a query rule the seat holds no verb of (`QUERY_READ`). The area half is the caller's
 *  (`mayEnterArea`, `areasFor`). */
export function ruleAdmits(href: string, holds: (p: Permission) => boolean): boolean {
  const rule = readRuleOf(href)
  if (rule === null ? isRuledPath(href) : !rule.anyOf.some(holds)) return false
  return queryRulesOf(href).every((r) => r.anyOf.some(holds))
}

/** The read rule for a bare role (no session, no hold, no impersonation): e2e/routes.ts filters
 *  an area's roles by it, and `entryOf` and the landing ask it for a role. Compose it with the
 *  role's areas for the whole answer — `areasFor(role).includes(area) && mayOpenRole(role, p)`. */
export function mayOpenRole(role: Role, href: string): boolean {
  return ruleAdmits(href, (p) => hasPermission(role, p))
}
