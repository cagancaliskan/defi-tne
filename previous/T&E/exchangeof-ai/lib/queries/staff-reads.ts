/* THE STAFF READ REGISTRY — every staff read and the verbs it needs (25 Sep 2026, founder answer
   5; ADR-0012 staff least privilege).

   One row per exported session read in lib/queries/{desk,compliance,admin}/*.ts: the function,
   named `<area>/<file>.<fn>`, and `need` — any one of these verbs lets a session run it. The
   read passes its row to the belt:

       export async function sanctionsView(session: AppSession) {
         return readAsCompliance(session, needOf('compliance/sanctions.sanctionsView'), async (tx) => …)
       }

   and `requireRead` (lib/queries/read-refused.ts) throws `ReadRefused` before the transaction
   when the session holds none of them. A read's `need` is the union of the read rules of the
   pages that call it (lib/auth/page-read.ts `PAGE_READ`), so no page a seat may open throws.

   tests/perimeter/staff-reads.test.ts holds three things: every exported session read in those
   files has a row here and every row names a function that exists; every staff page's reads
   admit every role its read rule admits; and this table × `PERMS` equals
   tests/perimeter/staff-reach.golden.json — which role reaches which read. A change in who reads
   what is a reviewed diff of that file.

   Pure data (types from lib/auth/roles.ts only), so a query module imports it without a cycle.
   The functions whose first parameter is a transaction (`fillCounts`, `readAuditChain`, …) run
   inside a caller's transaction that already passed the belt; pure helpers read nothing. Neither
   has a row. Rows are appended by LP-1…LP-3 (`pendingCarveOuts`, …) and C0; never edited by two
   lanes at once (DECISIONS-SPEC §4.2). */
import type { Permission } from '@/lib/auth/roles'

const DESK: readonly Permission[] = ['desk.read']
const CASE: readonly Permission[] = ['compliance.case.read']

export const STAFF_READS = [
  // ── desk ────────────────────────────────────────────────────────────────────────────
  /* Round 4 · Part 2 (debt register #69): the five rows of lib/queries/desk/consents.ts and
     executions.ts are gone with the files — the consent list and the execution checklist have had no
     page since W6-R (the transfer sheet reads the record through `desk/transfer.*`), and the
     provider area has its own `lib/queries/provider/executions.ts`. */
  { name: 'desk/deals.dealBoard', need: DESK },
  { name: 'desk/deals.dealDetail', need: DESK },
  { name: 'desk/deals.forecastsForDeal', need: DESK },
  { name: 'desk/friday.fridaySheet', need: ['desk.read', 'desk.sheet.read'] },
  { name: 'desk/leads.sellerLeads', need: DESK },
  { name: 'desk/leads.buyerLeads', need: DESK },
  { name: 'desk/leads.leadById', need: DESK },
  // Round 3 · Stage 6 (lane B): Desk › Deals › Enquiries — the /contact messages (core.lead, 0914).
  { name: 'desk/enquiries.enquiryList', need: DESK },
  { name: 'desk/enquiries.enquiryById', need: DESK },
  { name: 'desk/matching.listingForMatching', need: DESK },
  { name: 'desk/matching.candidateBuyers', need: DESK },
  { name: 'desk/ops.registerOpsHealth', need: ['desk.read', 'desk.ops.read'] },
  // /desk/register-ops and /admin/mocks (the internal alerts the mock inbox shows ops_admin).
  { name: 'desk/ops.internalAlerts', need: ['desk.read', 'desk.ops.read'] },
  { name: 'desk/ops.reconciliationRuns', need: ['desk.read', 'desk.reconciliation.read'] },
  { name: 'desk/ops.renewalObservations', need: DESK },
  { name: 'desk/pipeline.pipelineBoard', need: ['desk.read', 'desk.pipeline.read'] },
  { name: 'desk/providers.providerList', need: DESK },
  { name: 'desk/providers.providerDetail', need: DESK },
  // /desk/authorities and the consent form's authority picker; its confirmers read it.
  { name: 'desk/reference.authorities', need: ['desk.read', 'desk.authority.confirm'] },
  // SECURITY-R2 SEC2-003: the channel evidence of an unverified name, opened by the person who
  // confirms it — its confirmers only; the desk seat that registers names does not read it back.
  { name: 'desk/reference.authorityEvidence', need: ['desk.authority.confirm'] },
  // /desk/instruments: ops_admin changes a rule's price mode there.
  { name: 'desk/reference.instrumentRules', need: ['desk.read', 'desk.instruments.read'] },
  // /desk/instruments (LP-2): the signed carve-outs ops_admin puts into effect, moved off the
  // provider page it no longer opens.
  { name: 'desk/reference.pendingCarveOuts', need: ['desk.read', 'desk.instruments.read'] },
  { name: 'desk/reference.pricePoints', need: DESK },
  { name: 'desk/reference.instrumentListRates', need: DESK },
  { name: 'desk/reference.fxRates', need: DESK },
  /* W5-S (w5-staff-lists.md §4.2): the desk transfer sheet (W5-L2), opened over Today and over
     the pipeline (A5 W5-17) — any of the two pages' verbs, and the record verb compliance holds.
     `payoutBlockers` and `deskTodayFacts` feed Today alone: blocker CODES, never a halt's scope,
     reason or caller (§4.3.1). */
  { name: 'desk/transfer.resolveDeskTransfer', need: ['desk.read', 'desk.pipeline.read', 'desk.transfer.read'] },
  { name: 'desk/transfer.deskTransferRecord', need: ['desk.read', 'desk.pipeline.read', 'desk.transfer.read'] },
  { name: 'desk/transfer.payoutBlockers', need: DESK },
  // Today's step facts in one desk transaction (W5-L2's fourth read): the desk's own list.
  { name: 'desk/transfer.deskTodayFacts', need: DESK },

  // ── compliance ──────────────────────────────────────────────────────────────────────
  // SECURITY-R2 SEC2-014: compliance's own pager (sanctions hits, SLA breaches, bursts), for W5's
  // To do (V18); the desk's `internalAlerts` leaves these titles out.
  { name: 'compliance/alerts.complianceAlerts', need: CASE },
  { name: 'compliance/appeals.pendingAppealLifts', need: CASE },
  { name: 'compliance/appeals.appeals', need: CASE },
  { name: 'compliance/concentration.concentrationSnapshot', need: CASE },
  { name: 'compliance/concentration.cardCapUsage', need: CASE },
  { name: 'compliance/halts.halts', need: ['compliance.case.read', 'compliance.halts.read'] },
  /* W5-S (w5-staff-lists.md §4.2, W5-L3): the Halt… sheet's seller picker — organisation names,
     so case readers only (A5 W5-5: the officers read counts, never names); and the names of the
     colleagues who can approve a two-person request, for the requester's one sentence (§3.4) —
     every seat that opens a halt or a To do sheet. */
  { name: 'compliance/halts.haltTargets', need: CASE },
  { name: 'compliance/approvers.approversFor', need: ['compliance.case.read', 'compliance.halts.read'] },
  { name: 'compliance/holds.amberHolds', need: CASE },
  { name: 'compliance/kyb.kybQueue', need: CASE },
  // LP-6: the staff KYB read moved here from lib/queries/auth/onboarding.ts (`kybChecksOf`), since
  // only app_compliance reads a screen's result (0907).
  { name: 'compliance/kyb.kybChecksFor', need: CASE },
  { name: 'compliance/kyb.kybOrgDetail', need: CASE },
  { name: 'compliance/ladder.ladderEvents', need: CASE },
  { name: 'compliance/ladder.redCounters', need: CASE },
  { name: 'compliance/overview.complianceOverview', need: ['compliance.case.read', 'compliance.overview.read'] },
  // Round 4 · Part 3 (the SEAMS lane, item 8; F8 pending): the open disputes a person closes (won | lost) — organisation
  // names, so case readers only.
  { name: 'compliance/disputes.openDisputes', need: CASE },
  { name: 'compliance/payouts.trustedAccounts', need: CASE },
  { name: 'compliance/payouts.pendingPayoutChanges', need: CASE },
  { name: 'compliance/provenance.provenanceView', need: CASE },
  // Round 4 · Part 3 (lane L3a, 0614; F7): the day-28 collections a halt kept from the refund clock, for the
  // two-person "refund now" rows and sheet — organisation names, so case readers only.
  { name: 'compliance/refund-now.pendingRefundNow', need: CASE },
  { name: 'compliance/reverification.reverificationQueues', need: CASE },
  { name: 'compliance/sanctions.sanctionsView', need: CASE },
  { name: 'compliance/tm.tmAlerts', need: CASE },
  { name: 'compliance/tm.tmTuningLog', need: CASE },
  // F6 (J4): the applicant queue is compliance's; the desk has no Compliance area.
  { name: 'compliance/waitlist.pendingWaitlist', need: CASE },
  // W2 C0 (DECISIONS-SPEC D8, D10): the terms checks customers ask for (W2-L6) and a personal
  // account's identity (W2-L7) — compliance only; C0 declares them, the lanes fill them.
  { name: 'compliance/terms-check.openTermsChecks', need: CASE },
  { name: 'compliance/terms-check.termsCheckDetail', need: CASE },
  // W2-L6: the Order Form of one open terms check, for the GET handler beside /compliance/terms.
  { name: 'compliance/terms-check.termsCheckOrderForm', need: CASE },
  { name: 'compliance/person.personIdentityFor', need: CASE },
  /* W6-C0 (lease L-reads; w6-staff-merges.md §5.3): Compliance › Members — the list (name, kind,
     tier, standing, last check; no email, no address) and one member's file (checks,
     re-verifications, name-match dispositions, payout accounts by holder, bank country and the
     last four characters, card-cap use, decisions) — and Records › Decisions, the decided rows of
     every case table. The case readers only. */
  { name: 'compliance/members.memberList', need: CASE },
  { name: 'compliance/members.memberFile', need: CASE },
  { name: 'compliance/records.decisions', need: CASE },

  // ── admin (ops_admin; each read its page's admin verb) ────────────────────────────────
  { name: 'admin/audit.listChains', need: ['admin.audit.read'] },
  { name: 'admin/audit.verifyOneChain', need: ['admin.audit.read'] },
  { name: 'admin/audit.verifyRequestedChain', need: ['admin.audit.read'] },
  { name: 'admin/audit.lastAuditVerdicts', need: ['admin.audit.read'] },
  { name: 'admin/audit.barrierCrossingAttempts', need: ['admin.audit.read'] },
  { name: 'admin/audit.impersonationLog', need: ['admin.audit.read'] },
  { name: 'admin/flags.listFlags', need: ['admin.flags'] },
  { name: 'admin/instruments.listInstrumentRules', need: ['admin.instruments'] },
  { name: 'admin/jobs.listJobRuns', need: ['admin.jobs'] },
  { name: 'admin/jobs.listQueuedJobs', need: ['admin.jobs'] },
  // Also called by lib/queries/auth/outbox.ts with no session (the mock mailbox): LP-3 keeps
  // that path belt-free rather than inventing a session for it.
  { name: 'admin/mocks.mockPanel', need: ['admin.mocks'] },
  { name: 'admin/orgs.listOrgs', need: ['admin.orgs'] },
  { name: 'admin/orgs.orgById', need: ['admin.orgs'] },
  // SECURITY-R2 SEC2-015 (W6, V15): the organisations search and one organisation's sheet.
  { name: 'admin/orgs.findOrgs', need: ['admin.orgs'] },
  { name: 'admin/orgs.orgSheet', need: ['admin.orgs'] },
  { name: 'admin/users.listUsers', need: ['admin.users'] },
  // LP-3 (founder answer Q-F2): support finds a customer's people by searching, audited and capped.
  { name: 'admin/users.findPeople', need: ['admin.users'] },

  // ── the regulator (app_regulator; `readAsRegulator`) ─────────────────────────────────
  { name: 'admin/regulator.regulatorTenants', need: ['regulator.read'] },
  { name: 'admin/regulator.regulatorHalts', need: ['regulator.read'] },
  { name: 'admin/regulator.regulatorSeries', need: ['regulator.read'] },
  { name: 'admin/regulator.regulatorSliceSummary', need: ['regulator.read'] },
] as const satisfies readonly { name: `${'desk' | 'compliance' | 'admin'}/${string}.${string}`; need: readonly Permission[] }[]

export type StaffReadName = (typeof STAFF_READS)[number]['name']
export type StaffRead = { readonly name: StaffReadName; readonly need: readonly Permission[] }

const BY_NAME: ReadonlyMap<string, readonly Permission[]> = new Map(STAFF_READS.map((r) => [r.name, r.need]))

/** The verbs a registered read needs (any of). Typed by name, so a read that is not in the
 *  registry does not compile. */
export function needOf(name: StaffReadName): readonly Permission[] {
  const need = BY_NAME.get(name)
  if (!need) throw new Error(`lib/queries/staff-reads: ${name} has no row`)
  return need
}
