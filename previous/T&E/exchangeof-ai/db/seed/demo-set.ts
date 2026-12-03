/* THE DEMO SET (round 3, plan "make it real" Part 4b; Stage 3 lane B). Data only, no database.

   Eight organisations and twenty people replace the thirty and sixty-five the seed carried
   before. Every key is a surviving seed key, so the v5 ids (db/seed/ids.ts) of the rows the demo
   reads did not move; the few people who are new got new keys, and Northwind's signer became a
   Trader under the key `northwind-trader`.

   One file says who is in the demo, and four readers agree by construction:
     · db/seed/tenants.ts   the organisations;
     · db/seed/auth.ts      the people, their seats, Anadolu Enerji's departments, the personal
                            account's identity;
     · scripts/credentials-book.ts  the books, written outside the repository (FREE-STACK P6):
                            the investors' book and, apart, the staff sheet (P8);
     · tests/db/member-role-fit.test.ts  the count (20) and, under `gate`, one seat per role.

   THE GATE'S EXTRA SEATS. The end-of-round smoke sweep opens every page as every role (25 of
   them). The demo set holds 17. `COVERAGE_SEATS` adds one seat per missing role, inside an
   organisation that already exists, keyed `coverage-<role>` — written ONLY when the seed runs
   with SEED_SCENARIO=gate (db/seed/scenario.ts), so the founder's demo never shows them.

   Not a seed file: registry.ts lists it in NOT_A_SEED_FILE. Pure, so the book and the tests read
   it without a database. */
import type { Role } from '../../lib/auth/roles'

export type DemoOrgType = 'customer' | 'provider' | 'te_staff' | 'benchmark_admin' | 'regulator_readonly'

/** What the organisation shows on screen (lib/ui/audience.ts `experienceOf` for a customer; the
 *  area for everyone else). For the book; the product derives it, nothing stores it. */
export type DemoShows = 'team' | 'departments' | 'solo' | 'personal' | 'provider' | 'staff' | 'index' | 'regulator'

export type DemoOrg = {
  key: string
  name: string
  orgType: DemoOrgType
  shows: DemoShows
  /** The language its people read by default. */
  locale: 'en' | 'tr'
  /** What this organisation is for, in one plain line (the book). */
  purpose: string
}

export type DemoSeat = {
  /** `user:<key>` — the stable id, and the local part of the address. */
  key: string
  name: string
  org: string
  role: Role
  locale?: 'en' | 'tr'
  /** `revenue_owner:{desk,settlement,index}` — the four-eyes approver check reads these. */
  tags?: string[]
  /** Anadolu Enerji's departments: the department this person works in (a key of DEPARTMENTS). */
  department?: string
}

export const DEMO_ORGS: readonly DemoOrg[] = [
  { key: 'northwind', name: 'Northwind Systems Inc', orgType: 'customer', shows: 'team', locale: 'en', purpose: 'A team that sells unused AI capacity: an owner, a trader who buys and sells, a viewer.' },
  { key: 'anadolu-enerji', name: 'Anadolu Enerji A.Ş.', orgType: 'customer', shows: 'departments', locale: 'tr', purpose: 'A Turkish company in two departments that pays in lira and buys capacity.' },
  { key: 'bosphorus', name: 'Bosphorus Yazılım A.Ş.', orgType: 'customer', shows: 'solo', locale: 'tr', purpose: 'A one-person Turkish company: the owner sells and buys alone.' },
  { key: 'personal-tr', name: 'Nilay Aksoy', orgType: 'customer', shows: 'personal', locale: 'tr', purpose: 'A personal account: one person tracking their own AI spend.' },
  { key: 'provider-azure', name: 'Microsoft Azure (provider portal)', orgType: 'provider', shows: 'provider', locale: 'en', purpose: 'The AI provider that says yes or no to a transfer of its capacity.' },
  { key: 'te-staff', name: 'Token and Exchange', orgType: 'te_staff', shows: 'staff', locale: 'tr', purpose: 'The people who run the exchange: desk, compliance, operations.' },
  { key: 'benchmark', name: 'Exchange of AI Index Administration', orgType: 'benchmark_admin', shows: 'index', locale: 'tr', purpose: 'The separate team that publishes the price index.' },
  { key: 'regulator', name: 'Regulator (read-only)', orgType: 'regulator_readonly', shows: 'regulator', locale: 'tr', purpose: 'A regulator who can read everything and change nothing.' },
]

/** Anadolu Enerji's two departments (core.department, 0107). Keys are the v5 names'
 *  suffixes: `department:anadolu-enerji:<key>`. */
export const DEPARTMENTS: readonly { org: string; key: string; name: string }[] = [
  { org: 'anadolu-enerji', key: 'uretim', name: 'Üretim' },
  { org: 'anadolu-enerji', key: 'ticaret', name: 'Ticaret' },
]

/** The twenty people of the demo, one seat each. */
export const DEMO_SEATS: readonly DemoSeat[] = [
  { key: 'northwind-owner', name: 'Dana Whitfield', org: 'northwind', role: 'owner' },
  { key: 'northwind-trader', name: 'Helen Vasquez', org: 'northwind', role: 'trader' },
  { key: 'northwind-viewer', name: 'Owen Hartley', org: 'northwind', role: 'viewer' },

  { key: 'anadolu-enerji-owner', name: 'Selin Tanrıkulu', org: 'anadolu-enerji', role: 'owner', locale: 'tr' },
  { key: 'anadolu-enerji-admin', name: 'Can Özkan', org: 'anadolu-enerji', role: 'admin', locale: 'tr', department: 'uretim' },
  { key: 'anadolu-enerji-signing', name: 'Burak Demir', org: 'anadolu-enerji', role: 'signing_officer', locale: 'tr', department: 'ticaret' },
  { key: 'anadolu-enerji-buyer', name: 'Elif Şimşek', org: 'anadolu-enerji', role: 'buyer_officer', locale: 'tr', department: 'ticaret' },
  { key: 'anadolu-enerji-finance', name: 'Hakan Yılmaz', org: 'anadolu-enerji', role: 'finance', locale: 'tr', department: 'uretim' },

  { key: 'bosphorus-owner', name: 'Zeynep Arslan', org: 'bosphorus', role: 'owner', locale: 'tr' },

  { key: 'personal-tr-owner', name: 'Nilay Aksoy', org: 'personal-tr', role: 'owner', locale: 'tr' },

  { key: 'provider-azure-authority', name: 'Azure Consent Authority', org: 'provider-azure', role: 'account_owner' },
  { key: 'provider-azure-engineer', name: 'Azure Provisioning Engineer', org: 'provider-azure', role: 'provider_engineer' },

  { key: 'staff-desk', name: 'Nadia Farouk', org: 'te-staff', role: 'desk', locale: 'tr' },
  { key: 'staff-desk-lead', name: 'Gökhan Eren', org: 'te-staff', role: 'desk_lead', locale: 'tr', tags: ['revenue_owner:desk'] },
  { key: 'staff-compliance', name: 'İpek Doğan', org: 'te-staff', role: 'compliance', locale: 'tr' },
  { key: 'staff-ops-admin', name: 'Cem Bilgin', org: 'te-staff', role: 'ops_admin', locale: 'tr' },
  { key: 'staff-officer-ceo', name: 'Kaan Aydemir', org: 'te-staff', role: 'officer_ceo', locale: 'tr' },

  { key: 'index-admin', name: 'Ayşe Korkmaz', org: 'benchmark', role: 'index_admin', locale: 'tr', tags: ['revenue_owner:index'] },
  { key: 'oversight-chair', name: 'Independent Chair', org: 'benchmark', role: 'oversight_independent', locale: 'tr' },

  { key: 'regulator-reader', name: 'Regulator Reader', org: 'regulator', role: 'reader', locale: 'tr' },
]

/** One seat per role the demo set lacks — written only under SEED_SCENARIO=gate. Each sits in an
 *  organisation that already exists and changes no organisation's experience (Northwind stays a
 *  team; Bosphorus keeps its one member). */
export const COVERAGE_SEATS: readonly DemoSeat[] = [
  { key: 'coverage-finops', name: 'Marcus Reed', org: 'northwind', role: 'finops' },
  { key: 'coverage-engineer', name: 'Sam Okoye', org: 'northwind', role: 'engineer' },
  { key: 'coverage-provider_viewer', name: 'Azure Read-only Seat', org: 'provider-azure', role: 'provider_viewer' },
  { key: 'coverage-head_compliance', name: 'Leyla Kurtuluş', org: 'te-staff', role: 'head_compliance', locale: 'tr' },
  { key: 'coverage-officer_cto', name: 'Okan Yurt', org: 'te-staff', role: 'officer_cto', locale: 'tr' },
  { key: 'coverage-officer_fin', name: 'Sevgi Tan', org: 'te-staff', role: 'officer_fin', locale: 'tr', tags: ['revenue_owner:settlement'] },
  { key: 'coverage-index_analyst', name: 'Deniz Uçar', org: 'benchmark', role: 'index_analyst', locale: 'tr' },
  { key: 'coverage-oversight_member', name: 'Oversight Member', org: 'benchmark', role: 'oversight_member', locale: 'tr' },
]

/** The seats a scenario writes: the demo's twenty, plus the coverage seats under `gate`. */
export function seatsFor(scenario: string): readonly DemoSeat[] {
  return scenario === 'gate' ? [...DEMO_SEATS, ...COVERAGE_SEATS] : DEMO_SEATS
}

/** `dana.whitfield@northwind.example` would need a name parser; the seat key is stable,
 *  readable and already unique, and the domain is the organisation's own — which matters,
 *  because the free-mail refusal (08 §2.1) is live on every path into `auth.user`. */
export function addressFor(seat: Pick<DemoSeat, 'key' | 'org'>): string {
  return `${ADDRESS_KEY[seat.key] ?? seat.key}@${domainFor(seat.org)}`
}

/** The domain of an organisation's addresses (`provider-azure` → `azure.example`). */
function domainFor(org: string): string {
  return `${org.replace(/^provider-/, '')}.example`
}

/** A seat whose sign-in address is not its key. The key — and the ids derived from it
 *  (`user:<key>`, `member:<key>`) — stay; only the address a person types changes. The chief
 *  executive's address never says "officer" (Round 3 · Stage 4 lane D: the role word does not
 *  appear to customers or on the demo book). */
const ADDRESS_KEY: Readonly<Record<string, string>> = {
  'staff-officer-ceo': 'staff-ceo',
}

/* THE TWO PASSWORDS (FREE-STACK P8; founder, 19 Oct 2026: "the T&E staff and regulator seats stay with you behind
   their own password"). The T&E staff and the regulator read strangers' rows (core.lead, core.waitlist_entry), so
   their seats sign in with SEED_STAFF_PASSWORD and never appear in the investors' book; the customer, provider and
   index seats share SEED_PASSWORD. Which seat takes which is decided here, by the organisation's type; the values
   are db/seed/passwords.ts's. */

/** The organisations whose seats sign in with the staff password: T&E's own and the regulator. */
export const STAFF_PASSWORD_ORGS: readonly string[] = DEMO_ORGS.filter((o) => o.orgType === 'te_staff' || o.orgType === 'regulator_readonly').map((o) => o.key)

/** True for a seat of the T&E staff or the regulator (the coverage seats included). */
export function holdsStaffPassword(seat: Pick<DemoSeat, 'org'>): boolean {
  return STAFF_PASSWORD_ORGS.includes(seat.org)
}

/** True for an address of the T&E staff or the regulator (e2e/fixtures/auth.ts signs a seat in by its address). */
export function addressHoldsStaffPassword(email: string): boolean {
  const at = email.lastIndexOf('@')
  if (at < 0) return false
  const domain = email.slice(at + 1).trim().toLowerCase()
  return STAFF_PASSWORD_ORGS.some((org) => domainFor(org) === domain)
}

/** The one pending applicant on the waitlist (no organisation yet). */
export const WAITLIST_APPLICANT = { name: 'Rosalind Beck', email: 'rosalind.beck@cartwright.example', company: 'Cartwright Analytics Ltd' } as const

/** One step of the route. `step` is what the person does on this machine (the local database: Admin › Test tools
 *  is there). `live` is the same step on the live site, only where it differs (the staging tier: no Test tools, and
 *  the clock of go-live step 12 runs the jobs; FREE-STACK P6). `without` is what a book that does not hold this
 *  seat says in its place — every step taken by a T&E staff or regulator seat has one, because the investors' book
 *  holds neither (P8). */
export type RouteStep = { seat: string; step: string; live?: string; without?: string }

/** Ten steps through the demo, in plain words (the book). Each names the person who signs in.
 *  The route is one trade, start to finish (Round 3 · Stage 7): a seller puts capacity on offer
 *  in one screen, a buyer presses Buy in one sheet, the provider consents and records the
 *  delivery, the operations admin runs every job, the seller sees Paid then Complete with
 *  nothing to sign, the index team prints and publishes, and Prices shows the point. */
export const DEMO_ROUTE: readonly RouteStep[] = [
  { seat: 'bosphorus-owner', step: 'Home › Add a commitment: seven fields, the Order Form is optional. Then Market › Sell capacity: answer "anything unusual?" and press Put it on offer, all on one screen. Checking is optional.' },
  { seat: 'anadolu-enerji-buyer', step: 'Market: open the offer and press Buy. One sheet holds the card, the pledge and the Buy button. The consent letter to the provider goes out by itself.' },
  { seat: 'provider-azure-authority', step: 'Requests: the transfer waits for a yes or a no. Read the letter and the terms and approve it in writing.' },
  { seat: 'provider-azure-engineer', step: 'Requests: the transfer is approved. Press Record delivery once the capacity has moved.' },
  {
    seat: 'staff-ops-admin',
    step: 'Admin › Test tools › Jobs › Run every job now (confirm it\'s you, then press it again). Nothing runs the scheduled jobs on its own here; this moves the trade on.',
    live: 'With the meeting window armed, nothing to press: the clock runs the jobs every minute, and Paid follows delivery within a minute or two. Without it, Admin › Health › Job runs › Run now… on settlement_run (the seller is paid), then invoice_issue, then evidence_assembly (the proof pack), confirming each.',
    without: 'Token and Exchange moves the trade on: the seller is paid and the proof pack is sealed. Nobody signs in for this step; wait for Paid on the next one.',
  },
  { seat: 'bosphorus-owner', step: 'Home: the sale reads Paid to seller, then Complete. After delivery there is nothing to sign.' },
  { seat: 'index-admin', step: 'The index: Today shows the new proof pack. Accept and print, then open the series, press Record today\'s calculation, then Publish… › Publish unflagged. On the seeded trades it publishes as Index; Assessment shows only when too few trades stand behind a series.' },
  { seat: 'personal-tr-owner', step: 'Prices: the published point is on the chart, marked Index. A personal account reads Home, Market, Prices and Spend.' },
  { seat: 'anadolu-enerji-owner', step: 'Settings › People › Departments: Üretim and Ticaret. Commitments and Spend carry department chips and filter by them.' },
  { seat: 'northwind-trader', step: 'Market: a Trader sells and buys from one seat. Dana Whitfield (owner) and Owen Hartley (viewer) read the same company with their own menus.' },
]
