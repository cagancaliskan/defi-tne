/* The page map as data (P6 build item 2): every route in `lib/routes.ts`, the seats that may
   open it, the seats that must be refused, and the states it can render.

   Nothing here retypes a path. `ROUTES` walks the `routes` object itself — a static entry is
   used as is, a dynamic one is called with `:name` placeholders taken from its own parameter
   list — and the allowed roles come from two sources that already decide them in the
   application:

     · `AREAS_BY_ROLE` in lib/auth/areas.ts (re-exported by lib/queries/auth/shell.ts) — which
       areas a role may enter (the shell hides every other area, and each area's frame refuses
       it). It is read from the source file rather than imported, as it was when it lived in the
       shell module, which pulls in next-intl's server runtime.
     · `ROLES_BY_ORG_TYPE` / `ALL_ROLES` in lib/auth/roles.ts — the role catalogue.
     · `mayOpenRole` in lib/auth/page-read.ts — a staff page's read rule (25 Sep 2026, ADR-0012):
       inside the desk, compliance, admin, regulator and index areas a role that enters the area
       opens only the pages its read verbs open, so a route's allowed roles are its area's
       roles FILTERED by the page's rule, and every role the rule refuses is a refused seat
       whose REF and audit row the sweep checks. Imported: page-read.ts is pure and imports
       by relative path, like lib/nav/tabs.ts.

   A dynamic segment names the seeded row it opens (`seed:` a uuid-v5 name from
   db/seed/ids.ts, `query:` one SQL value for rows whose ids the database generates,
   `literal:` for tokens and provider codes) and, where the row belongs to one tenant, the
   tenant whose seats open it. Every role has a seeded seat under the `gate` scenario (the demo
   set plus `coverage-<role>`, db/seed/demo-set.ts); a role with no seat in a SCOPED tenant stays
   in `allowed` — the matrix is the matrix — and the smoke sweep records it as unexercised
   instead of pretending. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { mayOpenRole } from '../lib/auth/page-read'
import { ALL_ROLES, ROLES_BY_ORG_TYPE, type Role } from '../lib/auth/roles'
import { TABS } from '../lib/nav/tabs'
import { GOVERNANCE_SHEETS, pathOf, RETIRED, routes, withQuery, type AreaKey } from '../lib/routes'
import { isSettingsSection, mayReadSectionRole, settingsHref, type SettingsSection } from '../lib/settings/sections'

export type PageState = 'E0' | 'L' | 'ERR' | 'REF' | 'SUPPRESSED'

export type ParamSource = { seed: string } | { query: string } | { literal: string }

export type RouteSpec = {
  /** `register.commitment`, `outside.reportPdf` — the key path in lib/routes.ts. */
  key: string
  /** The internal (locale-less) path, `:param` placeholders for dynamic segments. */
  path: string
  area: AreaKey | 'auth' | 'account' | 'method' | 'legal' | 'settings' | 'series' | 'prices' | 'contact' | 'home' | 'dev' | 'outside'
  allowed: Role[] | 'anyone'
  refused: Role[]
  /** `both`: served under /en and /tr. `none`: outside the locale (the report link, the APIs). */
  locale: 'both' | 'none'
  states: PageState[]
  params?: Record<string, ParamSource>
  /** The tenant whose seats open a tenant-scoped row (`northwind`, `anadolu-enerji`, `azure`). */
  scope?: string
  /** Status the route answers when it is not a page (the APIs). */
  expectStatus?: number
  /** Why the sweep does not open it, when it does not. */
  skip?: string
  /** Set on a spec that is not a page of its own but a query state of one (`?tab=`,
   *  `?sheet=`): it comes from `VARIANTS` or `TABS`, not from the walk, and its `refused` is
   *  empty because its parent's spec already proves the refusal on the same pathname. */
  variant?: 'tab' | 'sheet'
  /** Set on a route handler that answers a file rather than a page (`HANDLERS`). */
  handler?: 'csv'
  /** Set on a key whose path is a `RETIRED` row's `from` (lib/routes.ts): the internal path +
   *  query it answers 308 to, with the key's own `:param` placeholders, so `resolvePath`
   *  resolves it with the same values. The sweep follows the hop and asserts it landed here.
   *  `parent` is the key of the page it lands on, whose seats it must share (see below). */
  retired?: { to: string; parent: string }
}

// ── roles and seats ───────────────────────────────────────────────────────────────────

const ROOT = join(__dirname, '..')

/** `AREAS_BY_ROLE`, parsed from lib/auth/areas.ts. */
export function areasByRole(): Record<Role, AreaKey[]> {
  const src = readFileSync(join(ROOT, 'lib', 'auth', 'areas.ts'), 'utf8')
  const body = src.slice(src.indexOf('AREAS_BY_ROLE'), src.indexOf('export function areasFor'))
  const out = {} as Record<Role, AreaKey[]>
  for (const m of body.matchAll(/^\s*([a-z_]+):\s*\[([^\]]*)\]/gm)) {
    out[m[1] as Role] = [...m[2].matchAll(/'([a-z]+)'/g)].map((x) => x[1] as AreaKey)
  }
  for (const r of ALL_ROLES) if (!out[r]) throw new Error(`e2e/routes: AREAS_BY_ROLE has no entry for ${r}`)
  return out
}

const CUSTOMER = [...ROLES_BY_ORG_TYPE.customer] as Role[]

/** One seeded seat per role (db/seed/demo-set.ts; db/seed/auth.ts prints the table). The demo
 *  set's twenty people cover seventeen roles; the other eight are the `coverage-<role>` seats the
 *  `gate` scenario adds (COVERAGE_SEATS), which is the scenario the e2e database is reset to. */
export const DEFAULT_SEATS: Partial<Record<Role, string>> = {
  owner: 'northwind-owner@northwind.example',
  admin: 'anadolu-enerji-admin@anadolu-enerji.example',
  finops: 'coverage-finops@northwind.example',
  finance: 'anadolu-enerji-finance@anadolu-enerji.example',
  engineer: 'coverage-engineer@northwind.example',
  viewer: 'northwind-viewer@northwind.example',
  signing_officer: 'anadolu-enerji-signing@anadolu-enerji.example',
  buyer_officer: 'anadolu-enerji-buyer@anadolu-enerji.example',
  trader: 'northwind-trader@northwind.example',
  account_owner: 'provider-azure-authority@azure.example',
  provider_engineer: 'provider-azure-engineer@azure.example',
  provider_viewer: 'coverage-provider_viewer@azure.example',
  desk: 'staff-desk@te-staff.example',
  desk_lead: 'staff-desk-lead@te-staff.example',
  compliance: 'staff-compliance@te-staff.example',
  head_compliance: 'coverage-head_compliance@te-staff.example',
  ops_admin: 'staff-ops-admin@te-staff.example',
  officer_ceo: 'staff-ceo@te-staff.example',
  officer_cto: 'coverage-officer_cto@te-staff.example',
  officer_fin: 'coverage-officer_fin@te-staff.example',
  index_admin: 'index-admin@benchmark.example',
  oversight_member: 'coverage-oversight_member@benchmark.example',
  oversight_independent: 'oversight-chair@benchmark.example',
  index_analyst: 'coverage-index_analyst@benchmark.example',
  reader: 'regulator-reader@regulator.example',
}

/** The seats of one tenant, for tenant-scoped rows. Northwind (the seller: owner, trader,
 *  viewer, and the gate's FinOps and Engineer), Anadolu Enerji (the buyer, in departments) and
 *  Azure. */
export const SCOPED_SEATS: Record<string, Partial<Record<Role, string>>> = {
  northwind: {
    owner: DEFAULT_SEATS.owner!, trader: DEFAULT_SEATS.trader!, viewer: DEFAULT_SEATS.viewer!,
    finops: DEFAULT_SEATS.finops!, engineer: DEFAULT_SEATS.engineer!,
  },
  'anadolu-enerji': {
    owner: 'anadolu-enerji-owner@anadolu-enerji.example', admin: DEFAULT_SEATS.admin!, finance: DEFAULT_SEATS.finance!,
    signing_officer: DEFAULT_SEATS.signing_officer!, buyer_officer: DEFAULT_SEATS.buyer_officer!,
  },
  azure: { account_owner: DEFAULT_SEATS.account_owner!, provider_engineer: DEFAULT_SEATS.provider_engineer!, provider_viewer: DEFAULT_SEATS.provider_viewer! },
}

/** The seat a role opens `spec` with, or undefined when no seeded seat exists. */
export function seatFor(spec: RouteSpec, role: Role): string | undefined {
  if (spec.scope) return SCOPED_SEATS[spec.scope]?.[role]
  return DEFAULT_SEATS[role]
}

// ── dynamic segments ──────────────────────────────────────────────────────────────────

/* THE DEMO SET (Round 3 · Stage 3; db/seed/demo-set.ts, plan Part 4b) carries one transfer
   per step of the story and nothing beyond it: Northwind's listing (`listing:northwind:azure-ptu`,
   listed), the TR↔TR match (`listing:transfers:try-match`, matched) and the Azure inbox item
   (`listing:provider:northwind-pending`, consent requested) — no settled transfer, no proof
   pack, no open request for prices, no hold, no halt in force and no pending company check.
   Those were exhibits of the organisations the set dropped.

   THE GATE SEED CARRIES THEM (Round 4 · Part 1, lane R1; SEED_SCENARIO=gate only, so the
   founder's demo never shows them). The sheets that wait on one of those rows were skipped
   from Stage 3 until then; each now opens a gate-only row: an open request for prices from
   Anadolu Enerji on openai_gc (db/seed/market-buyer.ts), an amber hold waiting for review on
   `listing:transfers:gate-hold` (db/seed/transfers.ts), the pending company check of
   `tenant:gate-applicant` (db/seed/tenants.ts + compliance.ts), a halt in force on neocloud_top
   listings (db/seed/compliance.ts) and the proof pack of `listing:transfers:gate-pack`, an
   Anadolu Enerji → Bosphorus TR↔TR match settled with its pack (db/seed/transfers.ts).
   db/seed/walkthrough.ts checks all of them under `gate`. The smoke sweep asserts that every
   parameter resolves (e2e/journeys/smoke.spec.ts), so a row the seed loses fails the gate. */

/** The TR↔TR match's proof pack — the row the pack's JSON and the index intake open once it is settled. */
const PACK_OF_TRY_MATCH = `SELECT e.id::text AS v FROM market.evidence_pack e WHERE e.listing_id = '{listing:transfers:try-match}'::uuid LIMIT 1`

/** The same pack, or — while it has none (try-match stays at `matched`: a demo settles it live) — a well-formed id that names no pack: the
 *  evidence forwarder answers an unknown pack with its one not-found sentence at 200 ("not yours"
 *  and "not there" are one answer), which is the page's documented behaviour and the state the
 *  sweep proves until the seed settles the match. */
const PACK_OF_TRY_MATCH_OR_NONE = `SELECT coalesce((${PACK_OF_TRY_MATCH}), '00000000-0000-4000-8000-000000000000') AS v`

/** Where each dynamic route's parameters come from, and whose tenant row it opens. Keyed by
 *  the lib/routes.ts key; a new dynamic route without an entry fails `buildRoutes()`. */
const DYNAMIC: Record<string, { params: Record<string, ParamSource>; scope?: string; skip?: string; expectStatus?: number }> = {
  'auth.invite': { params: { token: { literal: 'walkthrough-unknown-invitation' } } },
  'auth.reset': { params: { token: { literal: 'walkthrough-unknown-reset' } } },
  // SEC-L2: an unknown token draws the same page as a live one — GET never reads or spends it.
  'auth.verifyEmail': { params: { token: { literal: 'walkthrough-unknown-verify' } } },
  /* Round 4 · Part 2 (L-PRICES): the weekly prices email's two link pages, built — the census went
     49 → 51 with them (founder's approval of the Round 4 plan, 11 Oct 2026). Like `verifyEmail`, an
     unknown token draws the same page as a live one: GET never reads or spends it. */
  'auth.subscribe': { params: { token: { literal: 'walkthrough-unknown-subscribe' } } },
  'auth.unsubscribe': { params: { token: { literal: 'walkthrough-unknown-unsubscribe' } } },
  'register.commitment': { params: { id: { seed: 'commitment:northwind:azure-ptu' } }, scope: 'northwind' },
  'register.commitmentEdit': { params: { id: { seed: 'commitment:northwind:azure-ptu' } }, scope: 'northwind' },
  /* The proof pack of the TR↔TR match, as its buyer reads it — the forwarder to its transfer
     sheet; today (the match is at `matched`, no pack) its not-found sentence, see PACK_OF_TRY_MATCH_OR_NONE. */
  'market.evidence': { params: { packId: { query: PACK_OF_TRY_MATCH_OR_NONE } }, scope: 'anadolu-enerji' },
  /* The pack as a JSON download (SEC-050): a route handler that answers a file, not a page, so
     the browser half would download it and there is no DOM to read. Its gate — 404 for a bad
     id, the market area's REF (403 + one `market.access_denied` row) for finance, engineer and
     viewer, then RLS — is proved by tests/actions/transfers/security-r1.test.ts. */
  'market.evidenceJson': {
    params: { packId: { query: PACK_OF_TRY_MATCH } },
    scope: 'anadolu-enerji',
    skip: 'a JSON download handler, not a page: its gate is proved by tests/actions/transfers/security-r1.test.ts',
  },
  /* Keyed `id`, because the builder's parameter is `id` (lib/routes.ts, `document: (id)`).
     It was keyed `documentId`, and `resolvePath` (fixtures/params.ts) replaces `:<key>`
     literally and hands back the path UNCHANGED on a miss — so the sweep opened
     `/signatures/:id` and called the answer a result. The params guard at the end of
     `buildRoutes()` now throws on that shape (22 Sep 2026). M1 moved the page from
     `signatures.document` (/signatures/:id, now a RETIRED 308) to /market/documents/:id. */
  'market.document': { params: { id: { query: `SELECT d.id::text AS v FROM core.document d WHERE d.kind = 'desk_baseline' AND d.tenant_id = '{tenant:northwind}'::uuid ORDER BY d.uploaded_at LIMIT 1` } }, scope: 'northwind' },
  'index.series': { params: { id: { seed: 'index:series:A' } } },
  series: { params: { id: { seed: 'index:series:B' } } },
  'outside.report': { params: { id: { seed: 'report_run:northwind:latest' } } },
  'outside.reportPdf': { params: { id: { seed: 'report_run:northwind:latest' } } },
  'outside.reportCsv': { params: { id: { seed: 'report_run:northwind:latest' } } },
  'outside.reportJson': { params: { id: { seed: 'report_run:northwind:latest' } } },
  'outside.indexPoint': { params: { series: { literal: 'TE.openai_gc.us-east.D2.6-12' }, date: { literal: 'latest' } } },
  'outside.indexHistory': { params: { series: { literal: 'TE.openai_gc.us-east.D2.6-12' } }, expectStatus: 402 },
  'outside.jobs': { params: { kind: { literal: 'alerts' } }, expectStatus: 401 },
  /* The ERR boundary's reference lookup (app/api/errors/[digest], SECURITY-R1 SEC-070). Swept
     anonymously, like every route outside the locale: a digest nothing recorded answers 200
     `{ reference: null }` after its 3 × 200 ms poll — not a 404, which would tell a stranger
     which digests exist. A recorded digest answers the row's OPAQUE twelve-digit reference
     (`detail.ref`, `^[0-9]{12}$`), never the audit row id; that, the 400 on a malformed digest
     and the per-network meter are proved against a real database by tests/db/request-error.test.ts,
     because the sweep has no way to make the server record an error on purpose. */
  'outside.errorReference': { params: { digest: { literal: 'no-such-digest' } } },
  /* The market workspace's query-state builders (lib/routes.ts, 22 Sep 2026). `/market?tab=…`
     is `/market` — the same pathname, the same area gate, the same page — so the walk does not
     sweep the builder; the concrete values are swept as `market.root` variants (VARIANTS).
     The literals are what the builder would be called with, so the params guard still checks
     that every name reaches the path. */
  'market.sheet': { params: { kind: { literal: 'transfer' }, id: { literal: 'swept-as-a-variant' } }, skip: 'swept as market.root variants' },
  /* Wave 2's Market builders (C0, BUILD-SPEC §3.0): the same pathname, swept as `market.root`
     variants (VARIANTS below; the views through `TABS.market`). */
  'market.view': { params: { v: { literal: 'history' } }, skip: 'swept as market.root variants' },
  'market.buy': { params: { listingId: { literal: 'swept-as-a-variant' } }, skip: 'swept as market.root variants' },
  'market.ask': { params: { i: { literal: 'openai_gc' } }, skip: 'swept as market.root variants' },
  /* Round 3 · Stage 6 (lane C's builders; the entries are lane B's, which owns this file): the Market
     on one instrument, and the seller's "Capacities you follow" sheet — swept as `market.root`. */
  'market.instrument': { params: { i: { literal: 'openai_gc' } }, skip: 'swept as market.root variants' },
  'market.follow': { params: {}, skip: 'swept as market.root variants' },
  /* The Order Form one terms check names (W2-L6, DECISIONS-SPEC D8): a download handler that
     answers the file, not a page — its gate (compliance only, open request only, the read
     audited) is proved by W2-L6's action and db tests. */
  'compliance.termsOrderForm': { params: { id: { literal: 'swept-as-a-download' } }, skip: 'download handler' },
  /* Members search (Round 4 · Part 2 W0, C0a; L-COMPLY builds the handler): the sealed-search POST
     beside Members, the /admin/orgs/find pattern — not a page. */
  'compliance.membersFind': { params: {}, skip: 'search handler (POST only)' },
  /* One consent authority's channel evidence (SECURITY-R2 SEC2-003, hand-off H-7): a download
     handler for the person who confirms it — its gate, the unverified-only read and the audit row
     before the bytes are proved by tests/perimeter/authority-evidence.test.ts. */
  'desk.authorityEvidence': { params: { id: { literal: 'swept-as-a-download' } }, skip: 'download handler' },
  /* WAVE 3 (B1-C0, 26 Sep 2026; w3-register.md §3.3). Query-state builders over the Register's
     pages: the same pathname, the same area gate, the same page — so the walk does not sweep the
     builder. Their real values are swept as their parent's variants (VARIANTS and TABS.spend,
     which land with the pages that read them). */
  'register.commitmentTerm': { params: { id: { seed: 'commitment:northwind:openai-prepaid' }, term: { literal: 'committed_rate' } }, scope: 'northwind', skip: 'swept as register.commitmentEdit variants' },
  'register.verifyMode': { params: { id: { seed: 'commitment:northwind:openai-prepaid' } }, scope: 'northwind', skip: 'swept as register.commitment variants' },
  'register.accounting': { params: {}, skip: 'swept as register.commitments variants' },
  'register.spendView': { params: { v: { literal: 'price' } }, skip: 'swept as register.spend variants' },
  'register.spendBy': { params: { by: { literal: 'team' } }, skip: 'swept as register.spend variants' },
  'register.spendGroup': { params: { by: { literal: 'team' }, key: { literal: 'swept-as-a-variant' } }, skip: 'swept as register.spend variants' },
  'register.spendRules': { params: {}, skip: 'swept as register.spend variants' },
  'register.report': { params: { id: { seed: 'report_run:northwind:latest' } }, skip: 'swept as register.reports variants' },
  'register.weeklySummary': { params: { week: { literal: 'swept-as-a-variant' } }, skip: 'swept as register.reports variants' },
  'register.generate': { params: { kind: { literal: 'monthly' } }, skip: 'swept as register.reports variants' },
  /* The Order Form's handlers (B1-S N-3, SECURITY-R2 hand-off H-13): the upload answers a POST
     only and the read answers the file, so neither is a page the sweep opens. Their gates —
     the session and `register.commitment.write` before the body is read; the register area,
     `register.read` and an audited read before the bytes — are proved by
     tests/perimeter/register-order-form{,-upload}.test.ts and api-route-guards.test.ts. */
  'register.orderFormUpload': { params: {}, skip: 'upload handler (POST only)' },
  /* The usage CSV upload (Round 4 · Part 2 W0, C0a; L-REGISTER builds the handler). */
  'register.usageCsv': { params: {}, skip: 'upload handler (POST only)' },
  'register.commitmentOrderForm': { params: { id: { seed: 'commitment:northwind:openai-prepaid' } }, scope: 'northwind', skip: 'download handler' },
  /* WAVE 4 (B1-C0; w4-settings-front.md §9.2): a section is `/settings?section=…`, swept as a
     `settings.root#tab:<section>` variant (TABS.settings). */
  'settings.section': { params: { s: { literal: 'company' } }, skip: 'swept as settings.root variants' },
  /* WAVE 5 (W5-C, 26 Sep 2026; w5-staff-lists.md §7.3). The staff work lists' sheet builders:
     each is its landing with a record open over it, the same pathname and the same gate, so the
     walk does not sweep the builder; the real values are swept as VARIANTS of the landing. The
     seven records the sheets absorbed lost their keys and DYNAMIC entries at W6-R: each old path
     answers 308 through its `RETIRED` row, which redirects.spec.ts sweeps from the table itself.
     The halt sheets moved to Records › Halts at W6-R (V12). */
  'desk.sheet': { params: { kind: { literal: 'transfer' }, id: { literal: 'swept-as-a-variant' } }, skip: 'swept as desk.root variants' },
  'compliance.sheet': { params: { kind: { literal: 'kyb' }, id: { literal: 'swept-as-a-variant' } }, skip: 'swept as compliance.root variants' },
  'compliance.haltNew': { params: {}, skip: 'swept as compliance.records variants' },
  'compliance.haltSheet': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as compliance.records variants' },
  'index.sheet': { params: { kind: { literal: 'pack' }, id: { literal: 'swept-as-a-variant' } }, skip: 'swept as index.root variants' },
  'provider.sheet': { params: { kind: { literal: 'request' }, id: { literal: 'swept-as-a-variant' } }, skip: 'swept as provider.root variants' },
  /* WAVE 6 (W6-C0, W6-R, 26 Sep 2026; w6-staff-merges.md §7.5). The merged staff pages' record
     builders: each is its page with a record open over it, swept as that page's VARIANTS below.
     `deal`, `provider`, `org` and `publication` kept their names when W6-R retired their pages and
     flipped them into sheet builders; their seeded rows moved to the VARIANTS that open them. */
  'desk.transfer': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as desk.transfers variants' },
  'desk.deal': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as desk.deals variants' },
  'desk.provider': { params: { p: { literal: 'azure_foundry' } }, skip: 'swept as desk.providers variants' },
  'admin.org': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as admin.orgs variants' },
  'index.publication': { params: { series: { seed: 'index:series:B' }, date: { literal: 'swept-as-a-variant' } }, skip: 'swept as index.series variants' },
  'desk.lead': { params: { view: { literal: 'sellers' }, id: { literal: 'swept-as-a-variant' } }, skip: 'swept as desk.deals variants' },
  /* Round 3 · Stage 6 (lane B): one /contact message over Deals › Enquiries, swept as `desk.deals#sheet:enquiry`;
     and /contact's two titles, swept as `contact` variants (the same page, `?about=`). */
  'desk.enquiry': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as desk.deals variants' },
  joinWaitlist: { params: {}, skip: 'swept as contact variants' },
  forProviders: { params: {}, skip: 'swept as contact variants' },
  'compliance.member': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as compliance.members variants' },
  'admin.person': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as admin.orgs variants' },
  'admin.rule': { params: { id: { literal: 'swept-as-a-variant' } }, skip: 'swept as admin.rules variants' },
  /* The Regulator page's CSV, one view per request (A6 §6.8): outside the locale, so swept
     anonymously — a signed-out request is 401 before anything is read. */
  'outside.regulatorCsv': { params: { view: { literal: 'activity' } }, expectStatus: 401 },
}

/* A RETIRED KEY WHOSE LANDING ADMITS OTHER SEATS, NAMED (W5-C, 26 Sep 2026).

   `buildRoutes()` refuses a retired key whose landing page admits different seats (see
   "retired keys" below): the refused half of the sweep would fail for a reason that is not a
   defect. An honest exception is named here with its reason and a mode:

     · `sheet-narrows` — a record that lands on its SHEET over a page that opens for more seats,
       where the sheet refuses the extra ones again with the REF state and its audit row. The
       key's seats must be a STRICT SUBSET of the landing's.

   EMPTY SINCE W6-R (26 Sep 2026). Its one entry, `compliance.kyb`, went with its key: a KYB
   record lands on the member file's Checks over Members, which opens for the case readers
   alone, and `/desk`'s four W5 records went at W5-S. A key that is still in lib/routes.ts and
   answers 308 must now land on a page with its own seats, or be deleted with its row.

   An entry whose key is not retired, or whose key lands on equal seats, is stale and throws. */
const RETIRED_SEAT_EXCEPTIONS: Readonly<Record<string, { mode: 'sheet-narrows'; why: string }>> = {}

/** A query state of a page, swept as its own spec (plan §2.3). `path` is built by calling the
 *  builders — `routes.market.sheet('transfer', ':id')`, `withQuery(routes.register.risk,
 *  { tab: 'timeline' })` — never retyped; a `:name` the builder encoded (`%3Aid`) is put back
 *  for every `params` key. `parent` is the key of the page it is a state of, which must be an
 *  emitted spec: the variant takes its area and `allowed` from it, and `refused: []`, so
 *  `refusedSeats()` in the sweep stays as it is. `key` names the state, by convention
 *  `<parent>#<variant>:<what>` (`market.root#sheet:transfer`). */
export type VariantSpec = {
  key: string
  parent: string
  path: string
  variant: 'tab' | 'sheet'
  params?: Record<string, ParamSource>
  scope?: string
  /** The state can render a SUPPRESSED figure slot (same meaning as `SUPPRESSIBLE`). */
  suppressible?: boolean
  /** A section of /settings (W4, w4-settings-front.md §9.2). The section has its own read rule
   *  (`SECTION_READ`, lib/settings/sections.ts) on top of the page's: the variant opens for the
   *  parent's seats that read the section, and every other parent seat is REFUSED — it meets the
   *  section refusal and its `settings.access_denied` row, which the sweep's refused half checks. */
  section?: SettingsSection
  /** Why the sweep does not open this state yet (a page still redirecting). */
  skip?: string
}

/** Tab strips whose variants are emitted but not yet opened, by TABS name, with the reason.
 *  An entry is deleted in the commit that makes its reason false. Empty since B1-R: /settings is
 *  the Settings page (W4-L1), so its six sections are swept. */
const TAB_SKIP: Readonly<Record<string, string>> = {}

/* THE SHEET DEBT, PAID (Round 4 · Part 2, W2b, lane L-GATE; debt register #73). The twenty-three
   sheet kinds the tree named and no variant opened (tests/perimeter/sheets-swept.test.ts
   `SHEET_DEBT`, now empty), each a state of the page it opens over, each path built by the page's
   own builder. A form sheet takes no id. A record sheet opens a row the gate seed carries — by its
   seed name, or, where a journey before the budget run may decide the seeded row, by a query that
   prefers the seeded row and accepts any other still open — so a row a journey closed is "cannot be
   measured", never the sheet's not-found sentence measured as if it were the record:
     · Desk: Add a rate (Rates) and Add a person (Providers › People who can consent);
     · Compliance: Record a rule change (Records › Rule changes); To do's eight record kinds — the
       pending sign-up (`waitlist:cartwright`, db/seed/auth.ts), Northwind's sanctions near-miss
       (db/seed/compliance.ts), Anadolu Enerji's source declaration open for review
       (`listing:anadolu-enerji:azure-ptu-try`, db/seed/market-seller.ts), Northwind's TM6 alert
       (db/seed/register.ts), and the gate's appeal, lift and terms check (db/seed/gate-exhibits.ts)
       — and the penalty record of the gate's penalised seller (`ladder`, an organisation's id);
       `refund` (Round 4 · Part 3 · Stage A, lane L3a's "refund now"): the gate's collection at the
       refund clock's day 28, never paid out (db/seed/gate-exhibits.ts `listing:gate:refund-now`);
     · Settings › Connections: one billing source and Add a provider account, as Northwind's owner;
     · Index: one transfer in over Inputs (the proof pack S30 opens), the pending methodology
       proposal over Rules and "Propose a change…", and Governance's seven form sheets. */
const SHEET_DEBT_PAID: VariantSpec[] = [
  { key: 'desk.rates#sheet:add', parent: 'desk.rates', path: withQuery(routes.desk.rates, { sheet: 'add' }), variant: 'sheet' },
  {
    key: 'desk.providers#sheet:new-person',
    parent: 'desk.providers',
    path: withQuery(routes.desk.providers, { view: 'people', sheet: 'new-person' }),
    variant: 'sheet',
  },
  {
    key: 'compliance.records#sheet:rule-change',
    parent: 'compliance.records',
    path: withQuery(routes.compliance.records, { view: 'rules', sheet: 'rule-change' }),
    variant: 'sheet',
  },
  {
    key: 'compliance.root#sheet:waitlist',
    parent: 'compliance.root',
    path: routes.compliance.sheet('waitlist', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT w.id::text AS v FROM core.waitlist_entry w WHERE w.approved_at IS NULL AND w.rejected_at IS NULL ORDER BY (w.id = '{waitlist:cartwright}'::uuid) DESC, w.requested_at, w.id LIMIT 1` } },
  },
  {
    key: 'compliance.root#sheet:sanctions',
    parent: 'compliance.root',
    path: routes.compliance.sheet('sanctions', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT s.id::text AS v FROM compliance.sanctions_screen s WHERE s.disposition IS NULL AND s.result <> 'clear' ORDER BY (s.id = '{sanctions:near-miss-exhibit}'::uuid) DESC, s.screened_at, s.id LIMIT 1` } },
  },
  {
    key: 'compliance.root#sheet:provenance',
    parent: 'compliance.root',
    path: routes.compliance.sheet('provenance', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT d.id::text AS v FROM compliance.provenance_declaration d WHERE d.manual_review AND d.decision IS NULL ORDER BY (d.listing_id = '{listing:anadolu-enerji:azure-ptu-try}'::uuid) DESC, d.signed_at, d.id LIMIT 1` } },
  },
  {
    key: 'compliance.root#sheet:tm',
    parent: 'compliance.root',
    path: routes.compliance.sheet('tm', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT a.id::text AS v FROM compliance.tm_alert a WHERE a.disposition IS NULL ORDER BY (a.id = '{tm_alert:northwind:request_path_key}'::uuid) DESC, a.triage_due_at, a.id LIMIT 1` } },
  },
  {
    key: 'compliance.root#sheet:appeals',
    parent: 'compliance.root',
    path: routes.compliance.sheet('appeals', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT a.id::text AS v FROM compliance.appeal a WHERE a.decision IS NULL ORDER BY (a.id = '{appeal:gate-penalised:warning}'::uuid) DESC, a.due_at, a.id LIMIT 1` } },
  },
  {
    /* The penalty record of one customer organisation (To do's `ladder` row carries its id): the gate's
       penalised seller, on its warning. */
    key: 'compliance.root#sheet:ladder',
    parent: 'compliance.root',
    path: routes.compliance.sheet('ladder', ':id'),
    variant: 'sheet',
    params: { id: { seed: 'tenant:gate-penalised' } },
  },
  {
    key: 'compliance.root#sheet:lift',
    parent: 'compliance.root',
    path: routes.compliance.sheet('lift', ':id'),
    variant: 'sheet',
    params: {
      id: {
        query: `SELECT f.id::text AS v FROM ops.four_eyes_action f JOIN compliance.sanction_event e ON f.subject_ref = 'sanction_event:' || e.id::text
                 WHERE f.kind = 'lift_suspension' AND f.executed_at IS NULL AND f.returned_at IS NULL AND e.lifted_at IS NULL
                 ORDER BY (f.id = '{four_eyes_action:gate-penalised:lift}'::uuid) DESC, f.requested_at, f.id LIMIT 1`,
      },
    },
  },
  {
    key: 'compliance.root#sheet:terms',
    parent: 'compliance.root',
    path: routes.compliance.sheet('terms', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT v.id::text AS v FROM register.verification_request v WHERE v.state = 'open' ORDER BY (v.id = '{verification_request:gate:northwind:gpu-cluster}'::uuid) DESC, v.requested_at, v.id LIMIT 1` } },
  },
  {
    /* The two-person "refund now" (lane L3a; founder F7): the sheet's id is the SLICE of a collection at
       the clock's day 28, executed, neither paid out nor refunded (lib/queries/compliance/refund-now.ts
       reads exactly those) — the gate's own first, any other such collection otherwise. */
    key: 'compliance.root#sheet:refund',
    parent: 'compliance.root',
    path: routes.compliance.sheet('refund', ':id'),
    variant: 'sheet',
    params: {
      id: {
        query: `SELECT st.slice_id::text AS v FROM market.settlement st JOIN market.slice s ON s.id = st.slice_id
                 WHERE st.refund_clock_stage = 'day28' AND st.payout_at IS NULL AND st.refunded_at IS NULL AND s.state = 'executed'
                   AND NOT EXISTS (SELECT 1 FROM market.processor_operation o WHERE o.settlement_id = st.id AND o.kind = 'refund' AND o.completed_at IS NULL)
                 ORDER BY (st.listing_id = '{listing:gate:refund-now}'::uuid) DESC, st.funds_collected_at, st.id LIMIT 1`,
      },
    },
  },
  {
    key: 'settings.root#sheet:source',
    parent: 'settings.root',
    path: settingsHref('connections', { sheet: 'source', id: ':id' }),
    variant: 'sheet',
    section: 'connections',
    scope: 'northwind',
    params: { id: { query: `SELECT pa.id::text AS v FROM register.provider_account pa WHERE pa.tenant_id = '{tenant:northwind}'::uuid AND pa.revoked_at IS NULL ORDER BY pa.created_at, pa.id LIMIT 1` } },
  },
  {
    key: 'settings.root#sheet:provider-account',
    parent: 'settings.root',
    path: settingsHref('connections', { sheet: 'provider-account' }),
    variant: 'sheet',
    section: 'connections',
    scope: 'northwind',
  },
  {
    key: 'index.inputs#sheet:intake',
    parent: 'index.inputs',
    path: routes.index.sheet.intake(':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT s.id::text AS v FROM market.slice s JOIN market.evidence_pack e ON e.slice_id = s.id WHERE s.listing_id IN ('{listing:transfers:try-match}'::uuid, '{listing:transfers:gate-pack}'::uuid) ORDER BY (s.listing_id = '{listing:transfers:try-match}'::uuid) DESC LIMIT 1` } },
  },
  {
    key: 'index.rules#sheet:proposal',
    parent: 'index.rules',
    path: routes.index.sheet.proposal(':id'),
    variant: 'sheet',
    params: { id: { seed: 'index:doc:proposal-pending' } },
  },
  { key: 'index.rules#sheet:propose', parent: 'index.rules', path: routes.index.sheet.propose(), variant: 'sheet' },
  ...GOVERNANCE_SHEETS.map(
    (kind): VariantSpec => ({ key: `index.governance#sheet:${kind}`, parent: 'index.governance', path: routes.index.sheet.governanceSheet(kind), variant: 'sheet' }),
  ),
]

/** The market workspace's sheets (M2, 22 Sep 2026; plan §2.3). Each is `/market` with a
 *  record open over it (`?sheet=…&id=…`), swept as its own spec under `market.root`.
 *
 *  Tab strips do NOT go here: every `TABS` value (lib/nav/tabs.ts, `TABS.market` on
 *  `routes.market.root`) is emitted as `market.root#tab:<value>` by the loop in
 *  `buildRoutes()` below, so a tab exists in the sweep the moment it exists there. Listing
 *  one here as well would emit its key twice, which the completeness check refuses.
 *
 *  The params and scopes are the old detail pages' own (their `DYNAMIC` entries went with
 *  their keys at M4), because each sheet IS that record now: `#sheet:transfer` the Northwind
 *  listing `/market/listings/:id` opened, `#sheet:transfer:slice` the slice
 *  `/market/matches/:id` opened, `#sheet:request` the buyer's open request `/market/rfq/:id`
 *  opened (the gate seed's open request from Anadolu Enerji, Round 4). `#sheet:transfer:bad-id` is the pasted-garbage case
 *  (plan §1.1 "Depth"): `resolveTransfer` answers null without a query for a non-uuid, and
 *  the page must render the sheet's E0 sentence at 200 with no console error — never a 500,
 *  never a crash in `::uuid`. */
export const VARIANTS: VariantSpec[] = [
  {
    key: 'market.root#sheet:transfer',
    parent: 'market.root',
    path: routes.market.sheet('transfer', ':id'),
    variant: 'sheet',
    params: { id: { seed: 'listing:northwind:azure-ptu' } },
    scope: 'northwind',
    // the old listing page (/market/listings/:id) could render a SUPPRESSED slot; the sheet renders the same record
    suppressible: true,
  },
  {
    key: 'market.root#sheet:transfer:slice',
    parent: 'market.root',
    path: routes.market.sheet('transfer', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT s.id::text AS v FROM market.slice s WHERE s.listing_id = '{listing:provider:northwind-pending}'::uuid LIMIT 1` } },
    scope: 'northwind',
  },
  {
    key: 'market.root#sheet:request',
    parent: 'market.root',
    path: routes.market.sheet('request', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT r.id::text AS v FROM market.rfq r WHERE r.tenant_id = '{tenant:anadolu-enerji}'::uuid AND r.state = 'open' ORDER BY r.deadline_at LIMIT 1` } },
    scope: 'anadolu-enerji',
  },
  {
    key: 'market.root#sheet:transfer:bad-id',
    parent: 'market.root',
    path: routes.market.sheet('transfer', 'bad-id'),
    variant: 'sheet',
  },
  /* The one id-less sheet (23 Sep 2026, v4.2 §9.3): the weekly activity chart at full size,
     on the instrument with the most executed weeks in the seed. */
  {
    key: 'market.root#sheet:activity',
    parent: 'market.root',
    path: withQuery(routes.market.root, { i: 'vertex_gsu', sheet: 'activity' }),
    variant: 'sheet',
  },
  /* WAVE 2 (W2-L3, BUILD-SPEC §3.3). The Market's new sheets, each swept as a state of
     `market.root` (the sheets themselves are W2-L5's): Ask for prices on the request-priced
     instrument, as Anadolu Enerji's buyer reads it; Buy on the seed's posted Azure offer (the one-submit
     sheet, Round 3 · Stage 5) and on an offer that is not on the book (its one sentence, never a
     form); every signed document, as
     Northwind reads them. The views (`?view=history`, `?view=money`) are `TABS.market` values,
     emitted as `market.root#tab:<view>` by the loop in `buildRoutes()`. */
  {
    key: 'market.root#sheet:ask',
    parent: 'market.root',
    path: routes.market.ask('openai_gc'),
    variant: 'sheet',
    scope: 'anadolu-enerji',
  },
  {
    /* Round 3 · Stage 6 (lane C): the seller's "Capacities you follow" — open instruments, one switch each. */
    key: 'market.root#sheet:follow',
    parent: 'market.root',
    path: routes.market.follow(),
    variant: 'sheet',
  },
  {
    /* Round 3 · Stage 5 (ADR-0015): Northwind's Azure offer is POSTED (ask 95), so the Anadolu Enerji
       buyer opens the real "Before you buy" sheet on it — the offer's facts, the steps still missing and
       the one Buy button. */
    key: 'market.root#sheet:buy',
    parent: 'market.root',
    path: routes.market.buy(':listingId'),
    variant: 'sheet',
    params: { listingId: { seed: 'listing:northwind:azure-ptu' } },
    scope: 'anadolu-enerji',
  },
  {
    /* The same sheet on an offer that is not on the book (the Azure inbox item, at consent requested):
       its one sentence `buy.notOffered`, never a form. */
    key: 'market.root#sheet:buy:not-offered',
    parent: 'market.root',
    path: routes.market.buy(':listingId'),
    variant: 'sheet',
    params: { listingId: { seed: 'listing:provider:northwind-pending' } },
    scope: 'anadolu-enerji',
  },
  /* WAVE 3 (B1-R, 26 Sep 2026; w3-register.md §3.3, BUILD-SPEC-W3-7 V26). The Register's query
     states: verify mode is a state of the record (kind 'tab', V26 — a mode, not a sheet), the
     accounting checks a view of Commitments, the term flow a state of the edit page; Spend's and
     Reports' sheets are states of those pages. Spend's two views are `TABS.spend` values. */
  {
    key: 'register.commitment#verify',
    parent: 'register.commitment',
    path: routes.register.verifyMode(':id'),
    variant: 'tab',
    params: { id: { seed: 'commitment:northwind:openai-prepaid' } },
    scope: 'northwind',
  },
  {
    key: 'register.commitments#view:accounting',
    parent: 'register.commitments',
    path: routes.register.accounting(),
    variant: 'tab',
    scope: 'northwind',
  },
  {
    key: 'register.commitmentEdit#term',
    parent: 'register.commitmentEdit',
    path: routes.register.commitmentTerm(':id', 'committed_rate'),
    variant: 'tab',
    params: { id: { seed: 'commitment:northwind:openai-prepaid' } },
    scope: 'northwind',
  },
  {
    key: 'register.spend#sheet:group',
    parent: 'register.spend',
    path: routes.register.spendGroup('team', ':key'),
    variant: 'sheet',
    params: { key: { query: `SELECT u.team_ref AS v FROM register.usage_line_current u WHERE u.tenant_id = '{tenant:northwind}'::uuid AND u.team_ref IS NOT NULL LIMIT 1` } },
    scope: 'northwind',
  },
  {
    key: 'register.spend#sheet:rules',
    parent: 'register.spend',
    path: routes.register.spendRules(),
    variant: 'sheet',
    scope: 'northwind',
  },
  {
    key: 'register.reports#sheet:report',
    parent: 'register.reports',
    path: routes.register.report(':id'),
    variant: 'sheet',
    params: { id: { seed: 'report_run:northwind:latest' } },
    scope: 'northwind',
    suppressible: true,
  },
  /* The weekly summary the old /register/alerts/digest/:week page drew (its DYNAMIC query moved
     here with the page). */
  {
    key: 'register.reports#sheet:weekly',
    parent: 'register.reports',
    path: routes.register.weeklySummary(':week'),
    variant: 'sheet',
    params: { week: { query: `SELECT to_char(max(w.week_start), 'YYYY-MM-DD') AS v FROM register.weekly_digest w WHERE w.tenant_id = '{tenant:northwind}'::uuid` } },
    scope: 'northwind',
  },
  {
    key: 'register.reports#sheet:generate',
    parent: 'register.reports',
    path: routes.register.generate('monthly'),
    variant: 'sheet',
    scope: 'northwind',
  },
  /* WAVE 4 (B1-R; w4-settings-front.md §9.2). The Settings sheets, each under its section — so
     the variant opens for the parent's seats that read that section and every other parent seat
     meets the section refusal (`VariantSpec.section`). Northwind's owner is at T2, so the verify
     sheet opens on its "Contribute prices" choice; the T0 path is solo.spec's. The member sheet
     with a bad id is its one not-found sentence at 200. */
  ...([
    ['sheet:verify', settingsHref('company', { sheet: 'verify' }), 'company', 'northwind'],
    ['sheet:invite', settingsHref('people', { sheet: 'invite' }), 'people', 'northwind'],
    ['sheet:roles', settingsHref('people', { sheet: 'roles' }), 'people', 'northwind'],
    ['sheet:authority', settingsHref('people', { sheet: 'authority' }), 'people', 'northwind'],
    ['sheet:member:bad-id', settingsHref('people', { sheet: 'member', id: 'bad-id' }), 'people', 'northwind'],
    ['sheet:connect', settingsHref('connections', { sheet: 'connect' }), 'connections', 'northwind'],
    ['sheet:upload', settingsHref('connections', { sheet: 'upload' }), 'connections', 'northwind'],
    ['sheet:payout', settingsHref('payments', { sheet: 'payout' }), 'payments', 'northwind'],
    ['sheet:payment-method', settingsHref('payments', { sheet: 'payment-method' }), 'payments', 'anadolu-enerji'],
    ['sheet:read:finality', settingsHref('agreements', { sheet: 'read', id: 'finality' }), 'agreements', 'northwind'],
    ['sheet:read:nda', settingsHref('agreements', { sheet: 'read', id: 'nda' }), 'agreements', 'anadolu-enerji'],
    ['edit:details', settingsHref('company', { edit: 'details' }), 'company', 'northwind'],
  ] as const).map(([what, path, section, scope]): VariantSpec => ({ key: `settings.root#${what}`, parent: 'settings.root', path, variant: 'sheet', section, scope })),
  /* Round 3 · Stage 3 (lane C): the Departments experience's two sheets over People, as Anadolu
     Enerji's owner reads them — the list of its departments, and one department (Üretim,
     `department:anadolu-enerji:uretim`; db/seed/demo-set.ts DEPARTMENTS). Both open only for a
     seat holding settings.members.write in the Team or Departments experience. */
  {
    key: 'settings.root#sheet:departments',
    parent: 'settings.root',
    path: settingsHref('people', { sheet: 'departments' }),
    variant: 'sheet',
    section: 'people',
    scope: 'anadolu-enerji',
  },
  {
    key: 'settings.root#sheet:department',
    parent: 'settings.root',
    path: settingsHref('people', { sheet: 'department', id: ':id' }),
    variant: 'sheet',
    section: 'people',
    scope: 'anadolu-enerji',
    params: { id: { seed: 'department:anadolu-enerji:uretim' } },
  },
  /* WAVE 5 (W5-C, 26 Sep 2026; w5-staff-lists.md §7.3, BUILD-SPEC-W3-7 §4.1). The staff sheets,
     each a state of the list it opens over. The desk transfer sheet takes a listing, a slice or a
     consent-request id (`resolveDeskTransfer`), and a pasted non-uuid is its E0 sentence at 200
     (`#sheet:transfer:bad-id`, as the Market's). Compliance items: the open low-price review, the
     pending KYB check (its organisation — the id the retired /compliance/kyb/:orgId carried) and
     Northwind's payout-account change (its four-eyes request); since Stage 3 the first two are
     the gate seed's rows (Round 4: the demo set carries no hold and no pending check). The halt sheets (V12) moved to
     Records › Halts at W6-R, below. The provider's request sheet
     takes a consent-request or a slice id, scoped to Azure's seats. Params are the retired
     pages' own seeded rows wherever one existed. */
  {
    key: 'desk.root#sheet:transfer',
    parent: 'desk.root',
    path: routes.desk.sheet('transfer', ':id'),
    variant: 'sheet',
    params: { id: { seed: 'listing:northwind:azure-ptu' } },
  },
  {
    key: 'desk.root#sheet:transfer:slice',
    parent: 'desk.root',
    path: routes.desk.sheet('transfer', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT s.id::text AS v FROM market.slice s WHERE s.listing_id = '{listing:transfers:try-match}'::uuid LIMIT 1` } },
  },
  {
    key: 'desk.root#sheet:transfer:bad-id',
    parent: 'desk.root',
    path: routes.desk.sheet('transfer', 'bad-id'),
    variant: 'sheet',
  },
  {
    key: 'compliance.root#sheet:holds',
    parent: 'compliance.root',
    path: routes.compliance.sheet('holds', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT r.id::text AS v FROM compliance.screen_review r WHERE r.reviewed_at IS NULL ORDER BY r.opened_at LIMIT 1` } },
  },
  {
    key: 'compliance.root#sheet:kyb',
    parent: 'compliance.root',
    path: routes.compliance.sheet('kyb', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT k.tenant_id::text AS v FROM compliance.kyb_check k WHERE k.status = 'pending' ORDER BY k.created_at LIMIT 1` } },
  },
  {
    key: 'compliance.root#sheet:payouts',
    parent: 'compliance.root',
    path: routes.compliance.sheet('payouts', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT f.id::text AS v FROM ops.four_eyes_action f WHERE f.kind = 'payout_destination_change' AND f.approved_at IS NULL AND f.executed_at IS NULL ORDER BY f.requested_at LIMIT 1` } },
  },
  {
    key: 'index.root#sheet:pack',
    parent: 'index.root',
    path: routes.index.sheet('pack', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT s.id::text AS v FROM market.slice s JOIN market.evidence_pack e ON e.slice_id = s.id WHERE s.listing_id IN ('{listing:transfers:try-match}'::uuid, '{listing:transfers:gate-pack}'::uuid) ORDER BY (s.listing_id = '{listing:transfers:try-match}'::uuid) DESC LIMIT 1` } },
  },
  {
    key: 'provider.root#sheet:request',
    parent: 'provider.root',
    path: routes.provider.sheet('request', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT c.id::text AS v FROM market.consent_request c WHERE c.listing_id = '{listing:provider:northwind-pending}'::uuid LIMIT 1` } },
    scope: 'azure',
  },
  {
    key: 'provider.root#sheet:request:slice',
    parent: 'provider.root',
    path: routes.provider.sheet('request', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT s.id::text AS v FROM market.slice s WHERE s.listing_id = '{listing:provider:northwind-pending}'::uuid LIMIT 1` } },
    scope: 'azure',
  },
  {
    /* Round 4 · Part 2 (carve-out as consent, 0609; S31c). The request of the one slice consented under
       an applied standing carve-out — the gate's own exhibit (db/seed/gate-exhibits.ts, `listing:gate:
       carve-out`), so the sheet draws "Recorded under your standing carve-out" ([data-carve-out-recorded])
       and no Consent/Refuse act. Gate seed only; the query resolves nothing on the walkthrough. */
    key: 'provider.root#sheet:request:carve-out',
    parent: 'provider.root',
    path: routes.provider.sheet('request', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT c.id::text AS v FROM market.consent_request c WHERE c.listing_id = '{listing:gate:carve-out}'::uuid ORDER BY c.sent_at DESC LIMIT 1` } },
    scope: 'azure',
  },
  /* WAVE 6 (W6-C0, 26 Sep 2026; w6-staff-merges.md §7.5). The merged staff pages' sheets whose
     builders exist at C0, each a state of its page: the transfer sheet over Transfers (a listing,
     and the consent request the retired /desk/consents/:id opened), a seller lead over Deals, a
     checked organisation's file over Members, a person over Organisations › People and an instrument
     rule over Rules. A sheet with a read rule of its own (`QUERY_READ`) opens for the parent's
     seats it admits and refuses the rest (`addVariant`). W6-R added the sheets of the builders it
     flipped — a deal over Deals, a provider over Providers (and a pasted unknown code, its E0
     sentence at 200), an organisation over Organisations, one published day over its series — and
     moved the two halt sheets onto Records › Halts (V12): `halt-new`, the Halt… form, for a seat
     that may start a halt, and `halt`, one halt in force, for the halts readers. The deal and day
     params are the retired pages' own seeded rows. */
  {
    key: 'desk.transfers#sheet:transfer',
    parent: 'desk.transfers',
    path: routes.desk.transfer(':id'),
    variant: 'sheet',
    params: { id: { seed: 'listing:northwind:azure-ptu' } },
  },
  {
    key: 'desk.transfers#sheet:transfer:consent',
    parent: 'desk.transfers',
    path: routes.desk.transfer(':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT c.id::text AS v FROM market.consent_request c WHERE c.listing_id = '{listing:provider:northwind-pending}'::uuid LIMIT 1` } },
  },
  {
    key: 'desk.deals#sheet:lead',
    parent: 'desk.deals',
    path: routes.desk.lead('sellers', ':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT l.id::text AS v FROM desk.lead l WHERE l.side = 'seller' ORDER BY l.created_at, l.id LIMIT 1` } },
  },
  {
    key: 'compliance.members#sheet:member',
    parent: 'compliance.members',
    path: routes.compliance.member(':id'),
    variant: 'sheet',
    // A checked organisation's file: a pending check first (under `gate`, tenant:gate-applicant's), else the oldest (the demo set's are all cleared).
    params: { id: { query: `SELECT k.tenant_id::text AS v FROM compliance.kyb_check k ORDER BY (k.status = 'pending') DESC, k.created_at LIMIT 1` } },
  },
  {
    key: 'admin.orgs#sheet:person',
    parent: 'admin.orgs',
    path: routes.admin.person(':id'),
    variant: 'sheet',
    params: { id: { seed: 'user:northwind-trader' } },
  },
  {
    /* Round 3 · Stage 6 (lane B): the oldest /contact message, or — with none in the demo set — the
       nil uuid, which draws the sheet's one empty sentence at 200. */
    key: 'desk.deals#sheet:enquiry',
    parent: 'desk.deals',
    path: routes.desk.enquiry(':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT coalesce((SELECT l.id::text FROM core.lead l ORDER BY l.created_at, l.id LIMIT 1), '00000000-0000-4000-8000-000000000000') AS v` } },
  },
  /* Round 3 · Stage 6 (lane A's sheets; the rows are lane B's, which owns this file): the bootstrap
     forms — Create organisation over Admin › Organisations, Add instrument rule over Admin › Rules,
     New series over the Index's series list. Form sheets: no id. */
  {
    key: 'admin.orgs#sheet:new-org',
    parent: 'admin.orgs',
    path: withQuery(routes.admin.orgs, { sheet: 'new-org' }),
    variant: 'sheet',
  },
  {
    key: 'admin.rules#sheet:new-rule',
    parent: 'admin.rules',
    path: withQuery(routes.admin.rules, { sheet: 'new-rule' }),
    variant: 'sheet',
  },
  {
    key: 'index.seriesList#sheet:new-series',
    parent: 'index.seriesList',
    path: withQuery(routes.index.seriesList, { sheet: 'new-series' }),
    variant: 'sheet',
  },
  {
    key: 'contact#about:waitlist',
    parent: 'contact',
    path: routes.joinWaitlist(),
    variant: 'tab',
  },
  {
    key: 'contact#about:provider',
    parent: 'contact',
    path: routes.forProviders(),
    variant: 'tab',
  },
  {
    key: 'desk.deals#sheet:deal',
    parent: 'desk.deals',
    path: routes.desk.deal(':id'),
    variant: 'sheet',
    params: { id: { seed: 'deal:northwind:anthropic-minimum' } },
  },
  {
    key: 'desk.providers#sheet:provider',
    parent: 'desk.providers',
    path: routes.desk.provider('azure_foundry'),
    variant: 'sheet',
  },
  {
    key: 'desk.providers#sheet:provider:bad-id',
    parent: 'desk.providers',
    path: routes.desk.provider('no-such-provider'),
    variant: 'sheet',
  },
  {
    key: 'compliance.records#sheet:halt-new',
    parent: 'compliance.records',
    path: routes.compliance.haltNew(),
    variant: 'sheet',
  },
  {
    key: 'compliance.records#sheet:halt',
    parent: 'compliance.records',
    path: routes.compliance.haltSheet(':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT h.id::text AS v FROM ops.halt h WHERE h.restored_at IS NULL ORDER BY h.halted_at LIMIT 1` } },
  },
  {
    key: 'admin.orgs#sheet:org',
    parent: 'admin.orgs',
    path: routes.admin.org(':id'),
    variant: 'sheet',
    params: { id: { seed: 'tenant:northwind' } },
  },
  {
    key: 'index.series#sheet:day',
    parent: 'index.series',
    path: routes.index.publication(':series', ':date'),
    variant: 'sheet',
    params: { series: { seed: 'index:series:B' }, date: { query: `SELECT to_char(max(p.as_of), 'YYYY-MM-DD') AS v FROM index.series_point p WHERE p.series_id = '{index:series:B}'::uuid AND p.published_at IS NOT NULL` } },
    // the retired publication page could render a SUPPRESSED slot; the day sheet draws the same value
    suppressible: true,
  },
  {
    key: 'admin.rules#sheet:rule',
    parent: 'admin.rules',
    path: routes.admin.rule(':id'),
    variant: 'sheet',
    params: { id: { query: `SELECT r.id::text AS v FROM market.instrument_rule r ORDER BY r.provider, r.instrument, r.id LIMIT 1` } },
  },
  /* Round 3 · Stage 5: the Broker statement over Reports (`?sheet=statement`, lib/auth/page-read.ts
     narrows it to the desk's seats, so the officers who read the Weekly review are refused at the
     sheet). Today links here with no view; the page draws the first view the seat reads under it. */
  {
    key: 'desk.reports#sheet:statement',
    parent: 'desk.reports',
    path: withQuery(routes.desk.reports, { sheet: 'statement' }),
    variant: 'sheet',
  },
  ...SHEET_DEBT_PAID,
]

/** Keys of route handlers that answer a CSV, not a page: an allowed seat expects 200 and a
 *  `content-type` starting `text/csv`, a refused one the audit row (plan §1.2 item 2).
 *  `market.export` landed at M2 (22 Sep 2026): the blotter's CSV, `/market/export?tab=&view=`,
 *  gated on the market area only (no tier) — every market seat gets its own rows, every other
 *  seat the 4xx reason code. The three register exports joined when they moved (B1-R, V27): the
 *  commitment book and the accounting schedule beside Commitments, the audit chain under
 *  Settings. Each asks `areaRefusedInHandler` first, so a refused seat writes its row, and then
 *  `register.export`; the seats come from the page's read rule (lib/auth/page-read.ts). */
export const HANDLERS: ReadonlySet<string> = new Set<string>([
  'market.export', 'register.commitmentsExport', 'register.accountingExport', 'settings.auditExport',
  // W6-C0 (A6 §7.5): the Records CSV (this view, `?view=`) and the audit CSV beside their pages.
  'compliance.recordsExport', 'admin.auditExport',
])

/** Pages served under /[locale] that lib/routes.ts has no entry for.
 *
 *  EMPTY, AND IT SHOULD STAY EMPTY (21 Sep 2026). It held three: `/signatures/:documentId`,
 *  `/register/alerts/digest/:week` and `/admin/orgs/:id`. A page in here is a page the sweep
 *  can reach and the PRODUCT cannot name — two of the three were linked by a hand-built
 *  template string (`${routes.signatures}/${r.documentId}`), which is what rule 11 and the
 *  `lib/routes.ts` header ("Dynamic segments are functions so a typo in an id cannot become a
 *  route") exist to stop. All three now have route builders and DYNAMIC entries above, so
 *  they are swept exactly once, under one area classification.
 *
 *  Adding a row here is a way of saying "this page has no route yet". Prefer giving it one. */
export const UNMAPPED_PAGES: { path: string; area: RouteSpec['area']; params: Record<string, ParamSource>; scope?: string }[] = []

/** Pages that can render a SUPPRESSED figure slot (product.md §0 and §1). */
const SUPPRESSIBLE = new Set([
  // W3 (B1-R): stranding, price, consumption and position went with their pages; the withheld
  // spread is Spend's price view now (`TABS.spend`), and the record keeps its Price vs list fold.
  'register.root', 'register.commitment', 'register.spend#tab:price',
  'market.evidence',
  // M2 (22 Sep 2026): the workspace's strip and board, and the Money tab that absorbs the
  // settlements and invoices tables (a `TABS` variant, emitted by the loop in buildRoutes()).
  // M4 (23 Sep 2026) deleted `market.listing`, `market.settlements`, `market.invoices` and
  // `market.browse` with their pages: the listing's slot is `#sheet:transfer`'s
  // (`suppressible` in VARIANTS), the two tables' are the Money tab's, and the browse board's
  // is the workspace board's (`market.root`).
  'market.root', 'market.root#tab:money',
  'provider.briefing', 'index.series', 'series', 'outside.report', 'regulator',
  // W5 (W5-C): the Weekly review moved from /desk to /desk/reports and took its slot with it.
  // W6-C0 (A6 §7.5): `desk.root` is Today, a list with no figure, and leaves the set; the review is
  // also Reports' first view, and the Regulator's Activity and Index views draw the figures its
  // page drew.
  'desk.reports', 'desk.reports#tab:weekly', 'regulator#tab:activity', 'regulator#tab:index',
])

// ── the build ─────────────────────────────────────────────────────────────────────────

function placeholders(fn: (...a: string[]) => string): string[] {
  const m = /^\s*(?:function\s*\w*)?\(?\s*([^)=]*?)\s*\)?\s*=>/.exec(fn.toString())
  return (m?.[1] ?? '').split(',').map((s) => s.trim().replace(/:.*$/, '')).filter(Boolean)
}

/** Put back the `:name` placeholders a builder percent-encoded. `withQuery` and
 *  `encodeURIComponent` turn `:id` into `%3Aid`, and `resolvePath` looks for `:id` literally;
 *  without this every query-state path would reach the sweep unresolved. */
function restorePlaceholders(path: string, names: readonly string[]): string {
  let out = path
  for (const n of names) out = out.split(encodeURIComponent(`:${n}`)).join(`:${n}`)
  return out
}

/** True when `path` carries `:name` as a whole placeholder (`:id` is not in `/x/:idx`). */
function hasPlaceholder(path: string, name: string): boolean {
  return new RegExp(`:${name}(?![A-Za-z0-9_])`).test(path)
}

/* ── retired keys (plan §2.1, M3 23 Sep 2026) ───────────────────────────────────────────
   Between a path's `RETIRED` row and the deletion of its page (M4 for the market), the key
   is still in lib/routes.ts, so the walk still emits it — and every request to it now meets
   the 308 before the page. The sweep's HTTP half and its browser both follow redirects, so
   such a key is really a sweep of its DESTINATION under the old address. That is honest only
   on one condition, which the plan states and this file now enforces: the destination must
   admit and refuse exactly the seats the old key did. Then the allowed half proves the hop
   lands on a 200 for every seat that had the page, and the refused half proves every seat
   that was refused still meets the REF and writes its audit row — at the new URL. Where the
   destination admits more (`/market/payment-method` → `/settings`, which every customer role
   may open), the refused half would fail for a reason that is not a defect, so that key is
   deleted in the same commit as its row (phase S) — and `buildRoutes()` throws if a row
   lands before its key goes.

   A retired key also records WHERE it must land (`retired.to`), and the sweep asserts the
   browser ended there: without that, a row pointing at the wrong tab would pass as long as
   the wrong tab rendered. */

/** A `RETIRED` pattern as an anchored regex: `:name(alt|alt)` / `:name(class)` keep their
 *  constraint as a named group, a bare `:name` takes one segment — path-to-regexp's reading
 *  of the same string, which is what Next matches the row with. */
function retiredPattern(from: string): RegExp {
  let out = ''
  let at = 0
  for (const m of from.matchAll(/:([A-Za-z_]\w*)(?:\(([^)]*)\))?/g)) {
    out += from.slice(at, m.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out += `(?<${m[1]}>${m[2] ?? '[^/]+'})`
    at = (m.index ?? 0) + m[0].length
  }
  out += from.slice(at).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${out}$`)
}

/** A value for a key's own `:param` placeholder that satisfies the only constraint a
 *  `RETIRED` row puts on an id (`[0-9a-f-]{36}`), so a dynamic key is matched by the row that
 *  retires it. It never reaches a request: the placeholder is put back in `to`. */
const RETIRED_PROBE = '00000000-0000-4000-8000-00000000000'

/** The row `path` answers 308 through (first match wins, as in next.config.ts), with the
 *  path's placeholders carried into `to`; null when no row retires it. */
function retiredTarget(path: string): string | null {
  const names = [...path.matchAll(/:([A-Za-z_]\w*)/g)].map((m) => m[1])
  const probes = new Map(names.map((n, i) => [n, `${RETIRED_PROBE}${i}`]))
  let concrete = path
  for (const [n, v] of probes) concrete = concrete.replace(new RegExp(`:${n}(?![A-Za-z0-9_])`), v)
  for (const row of RETIRED) {
    const m = retiredPattern(row.from).exec(concrete)
    if (!m) continue
    let to = row.to
    for (const [group, value] of Object.entries(m.groups ?? {})) to = to.replace(new RegExp(`:${group}(?![A-Za-z0-9_])`), value)
    for (const [n, v] of probes) to = to.split(v).join(`:${n}`)
    return to
  }
  return null
}

function sameSeats(a: RouteSpec['allowed'], b: RouteSpec['allowed']): boolean {
  if (a === 'anyone' || b === 'anyone') return a === b
  return a.length === b.length && a.every((r) => b.includes(r))
}

/** Every seat of `a` is a seat of `b`, and `b` has more (see RETIRED_SEAT_EXCEPTIONS). */
function strictSubset(a: RouteSpec['allowed'], b: RouteSpec['allowed']): boolean {
  if (a === 'anyone') return false
  if (b === 'anyone') return true
  return a.every((r) => b.includes(r)) && b.length > a.length
}

function areaOfKey(key: string, path: string): RouteSpec['area'] {
  const top = key.split('.')[0]
  if (top === 'home') return 'home'
  /* `prices` (Round 3 · Stage 2, 9 Oct 2026): `/series`, the list of published series — public,
     like the series page each row opens. */
  /* `contact`, `joinWaitlist`, `forProviders` (Round 3 · Stage 6, lane B): `/contact`, signed out —
     public like sign-up. */
  if (['contact', 'joinWaitlist', 'forProviders'].includes(top)) return 'contact'
  /* `legal` (Round 4 · Part 3 · Stage A, lane L11; CONNECT LIST row 38): the four legal texts, public like /method. */
  if (['auth', 'account', 'method', 'legal', 'settings', 'series', 'prices', 'dev', 'outside', 'regulator'].includes(top)) return top as RouteSpec['area']
  void path
  return top as AreaKey
}

export function buildRoutes(): RouteSpec[] {
  const byRole = areasByRole()
  const rolesFor = (area: AreaKey) => ALL_ROLES.filter((r) => byRole[r].includes(area))
  /* The seats that open one page: its area's roles, filtered by the page's read rule
     (lib/auth/page-read.ts; J6). Outside the ruled areas the rule admits every role, so the
     register, the market and the provider portal are their area's roles exactly as before. */
  const rolesOpening = (area: AreaKey, path: string) => rolesFor(area).filter((r) => mayOpenRole(r, path))
  const out: RouteSpec[] = []

  const add = (key: string, path: string, dyn?: (typeof DYNAMIC)[string]) => {
    const area = areaOfKey(key, path)
    let allowed: RouteSpec['allowed']
    switch (area) {
      case 'home': case 'auth': case 'method': case 'legal': case 'series': case 'prices': case 'contact': case 'outside': case 'dev':
        allowed = 'anyone'
        break
      /* Every customer seat — filtered by a page's read rule where it has one: the audit chain's
         CSV opens only for the seats that export (B1-S N-4; lib/auth/page-read.ts), and the rest
         of the customer roles are refused seats. A section's own rule narrows its variants. */
      case 'settings':
        allowed = CUSTOMER.filter((r) => mayOpenRole(r, path))
        break
      /* SEC-036: the person's own pages, for every seat — and none is refused. A signed-out
         visitor is sent to sign in, which is not a refusal of a seat. */
      case 'account':
        allowed = [...ALL_ROLES]
        break
      default:
        allowed = rolesOpening(area as AreaKey, path)
    }
    const refused = allowed === 'anyone' ? [] : ALL_ROLES.filter((r) => !(allowed as Role[]).includes(r))
    const states: PageState[] = area === 'outside' ? ['REF'] : ['E0', 'L', 'ERR', 'REF']
    if (SUPPRESSIBLE.has(key)) states.push('SUPPRESSED')
    out.push({
      key, path, area, allowed, refused,
      locale: area === 'outside' ? 'none' : 'both',
      states,
      ...(dyn ? { params: dyn.params, scope: dyn.scope, expectStatus: dyn.expectStatus, skip: dyn.skip } : {}),
      ...(area === 'dev' ? { skip: 'dev-only surface: notFound() in a production build (lib/routes.ts)' } : {}),
      ...(key === 'outside.auth' ? { skip: 'the Better Auth handler root, not a page' } : {}),
      ...(HANDLERS.has(key) ? { handler: 'csv' as const } : {}),
    })
  }

  const walk = (node: unknown, prefix: string[]) => {
    if (typeof node === 'string') return add(prefix.join('.'), node)
    if (typeof node === 'function') {
      const key = prefix.join('.')
      const dyn = DYNAMIC[key]
      if (!dyn) throw new Error(`e2e/routes: dynamic route ${key} has no DYNAMIC entry — name the seeded row it opens`)
      const names = placeholders(node as (...a: string[]) => string)
      return add(key, restorePlaceholders((node as (...a: string[]) => string)(...names.map((n) => `:${n}`)), names), dyn)
    }
    if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, [...prefix, k])
  }
  walk(routes, [])

  for (const p of UNMAPPED_PAGES) {
    const allowed = rolesOpening(p.area as AreaKey, p.path)
    out.push({ key: `unmapped:${p.path}`, path: p.path, area: p.area, allowed, refused: ALL_ROLES.filter((r) => !allowed.includes(r)), locale: 'both', states: ['E0', 'L', 'ERR', 'REF'], params: p.params, scope: p.scope })
  }

  // ── retired keys: where each lands, and the seats rule (see retiredTarget above) ────────
  for (const s of out) {
    if (s.locale !== 'both') continue
    const to = retiredTarget(s.path)
    if (to === null) continue
    const landing = pathOf(to)
    const parent = out.find((p) => p.path === landing && retiredTarget(p.path) === null)
    if (!parent) throw new Error(`e2e/routes: ${s.key} answers 308 to ${to}, and no route in lib/routes.ts is ${landing} — a retired path must land on a page the sweep knows`)
    const exception = RETIRED_SEAT_EXCEPTIONS[s.key]
    if (exception) {
      if (sameSeats(s.allowed, parent.allowed)) {
        throw new Error(`e2e/routes: ${s.key} lands on ${parent.key} with the same seats now — delete its RETIRED_SEAT_EXCEPTIONS entry`)
      }
      if (exception.mode === 'sheet-narrows' && !strictSubset(s.allowed, parent.allowed)) {
        throw new Error(`e2e/routes: ${s.key} answers 308 to ${to} (${parent.key}), and its seats are not a subset of the landing's — a sheet can only narrow a page`)
      }
    } else if (!sameSeats(s.allowed, parent.allowed)) {
      throw new Error(
        `e2e/routes: ${s.key} answers 308 to ${to} (${parent.key}), which admits different seats — its refused half would fail for a reason that is not a defect. Delete the key in the same commit as its RETIRED row (plan §2.1)`,
      )
    }
    s.retired = { to, parent: parent.key }
  }
  const unretired = Object.keys(RETIRED_SEAT_EXCEPTIONS).filter((k) => !out.some((s) => s.key === k && s.retired))
  if (unretired.length) throw new Error(`e2e/routes: RETIRED_SEAT_EXCEPTIONS names ${unretired.join(', ')}, which no retired key carries — remove the entry`)

  // ── query states: the VARIANTS table, then one tab variant per TABS value ─────────────
  const walked = new Map(out.map((s) => [s.key, s]))
  const addVariant = (v: VariantSpec) => {
    const parent = walked.get(v.parent)
    if (!parent) throw new Error(`e2e/routes: variant ${v.key} names parent ${v.parent}, which lib/routes.ts does not emit`)
    const states: PageState[] = ['E0', 'L', 'ERR', 'REF']
    if (v.suppressible || SUPPRESSIBLE.has(v.key)) states.push('SUPPRESSED')
    /* A settings section narrows its parent's seats (see `VariantSpec.section`). So, since W6-C0,
       does a staff view or sheet with a read rule of its own (`QUERY_READ`, lib/auth/page-read.ts
       — `mayOpenRole` asks it with the whole href): the variant opens for the parent's seats it
       admits, and every other parent seat is REFUSED at the variant — an officer at
       `/desk/reports?view=renewals` meets `permission_denied` and its audit row (A6 §7.5). A
       variant with no rule of its own shares the parent's seats and leaves the refusal to its
       parent's spec, as before. */
    const section = v.section
    const allowed =
      parent.allowed === 'anyone'
        ? parent.allowed
        : section
          ? parent.allowed.filter((r) => mayReadSectionRole(r, section))
          : parent.allowed.filter((r) => mayOpenRole(r, v.path))
    const refused = parent.allowed === 'anyone' ? [] : parent.allowed.filter((r) => !(allowed as Role[]).includes(r))
    out.push({
      key: v.key,
      path: restorePlaceholders(v.path, Object.keys(v.params ?? {})),
      area: parent.area,
      allowed,
      refused,
      locale: parent.locale,
      states,
      variant: v.variant,
      ...(v.params ? { params: v.params } : {}),
      ...(v.scope ? { scope: v.scope } : {}),
      ...(v.skip ? { skip: v.skip } : {}),
    })
  }
  for (const v of VARIANTS) addVariant(v)
  for (const [name, tab] of Object.entries(TABS)) {
    const parent = [...walked.values()].find((s) => s.path === tab.path && !s.params)
    if (!parent) throw new Error(`e2e/routes: TABS.${name} is on ${tab.path}, which no static route in lib/routes.ts emits`)
    for (const value of tab.values) {
      addVariant({
        key: `${parent.key}#tab:${value}`,
        parent: parent.key,
        path: withQuery(tab.path, { [tab.param]: value }),
        variant: 'tab',
        scope: parent.scope,
        // The Settings strip's values ARE its sections, each with its own read rule.
        ...(tab.param === 'section' && isSettingsSection(value) ? { section: value } : {}),
        ...(TAB_SKIP[name] ? { skip: TAB_SKIP[name] } : {}),
      })
    }
  }

  /* COMPLETENESS (22 Sep 2026). Each table above is keyed by a route key, and before this a
     key that no longer matched anything did nothing at all: a renamed route silently lost
     its SUPPRESSED state, its seeded params or its CSV check, and the sweep went on green.
     The workspaces rename and retire routes by the dozen (plan §2.2), so a stale key is now
     a thrown error at load, before a single test runs. */
  const emitted = new Set<string>()
  for (const s of out) {
    if (emitted.has(s.key)) throw new Error(`e2e/routes: two specs share the key ${s.key}`)
    emitted.add(s.key)
  }
  const stale = (table: string, keys: Iterable<string>) => {
    const missing = [...keys].filter((k) => !emitted.has(k))
    if (missing.length) throw new Error(`e2e/routes: ${table} names ${missing.join(', ')}, which no spec carries — rename or remove the entry with the route`)
  }
  stale('SUPPRESSIBLE', SUPPRESSIBLE)
  stale('DYNAMIC', Object.keys(DYNAMIC))
  stale('HANDLERS', HANDLERS)
  const strips = new Set(Object.keys(TABS))
  const staleSkips = Object.keys(TAB_SKIP).filter((n) => !strips.has(n))
  if (staleSkips.length) throw new Error(`e2e/routes: TAB_SKIP names ${staleSkips.join(', ')}, which TABS does not carry — remove the entry with the strip`)

  /* Every parameter a spec names must reach its path as `:name`. `resolvePath` substitutes
     the placeholder literally and returns the path unchanged when it is not there, so a
     params key that disagrees with the builder's own parameter name (`documentId` against
     `document: (id)`) opened the literal `:id` URL and was counted as swept. */
  for (const s of out) {
    if (s.skip || !s.params) continue
    const absent = Object.keys(s.params).filter((n) => !hasPlaceholder(s.path, n))
    if (absent.length) throw new Error(`e2e/routes: ${s.key} names params ${absent.join(', ')} that its path ${s.path} does not carry — key them by the builder's parameter names`)
  }
  return out
}

export const ROUTES: RouteSpec[] = buildRoutes()
