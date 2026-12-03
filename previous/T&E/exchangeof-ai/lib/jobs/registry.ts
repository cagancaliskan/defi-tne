/* The job registry: every `ops.job_kind` this build runs, mapped to the area package's own
   function. ADR-17; P5I-admin-dashboards.md build item 3.

   Each area owns its own job LOGIC (`lib/jobs/{register,rfq,desk,transfers,index,audit,
   compliance,alerts,digest}.ts`); this file only wires the kind name to the function.
   Nothing here opens a transaction; every function does its own, through `withSession`.

   Completeness is a rule, not a hope: every member of `domain/enums.JOB_KIND` is either in
   `REGISTRY` or in `DEFERRED_JOBS` with the reason it cannot run yet, and
   tests/unit/jobs/registry.test.ts fails otherwise. As of wave 3 every kind is registered
   (compliance's seven, J's alerts and digest, F's quarterly_review and B's two desk jobs —
   0019 gave those three enum slots) and `DEFERRED_JOBS` is empty.

   `JOB_ORDER` is ADR-17's order as the P5-I brief spells it out (holds release before the
   settlement run reads them; an expired listing is not re-polled; suspend before de-list;
   verify the audit chain before shipping it), with the kinds that brief did not name placed
   next to their kin: `monthly_full_screen` after `sanctions_delta`, `screen_review_sla`
   after `sla_breach`, `quarterly_review` after `panel_aggregate` (lib/jobs/index.ts
   INDEX_JOB_ORDER), the two desk jobs after `realise_at_expiry`, `listing_advance` (Round 3 · Stage 4, 1004)
   after the compliance jobs — a KYB expiry, a sanctions hit or a suspension lands before a held
   offer is moved on — and before `index_recompute`, so a print it releases is an input that
   night, `evidence_assembly` (Round 3 · Stage 5, 1005) after `settlement_run` and `invoice_issue`, so a pack
   is sealed in the run that paid its seller, and `retention` (SECURITY-R1
   SEC-037) last of all: it deletes only what every other job is done with. Round 4 · Part 2
   (1008–1010) adds `prices_digest` after `quarterly_review` (the week's published series are
   final by then), `desk_weekly_snapshot` after the desk jobs (last week's figures once the deals
   that end it have moved), and `two_step_recovery` before `outbox_dispatch` and `retention`. W0 registered them
   as stubs; their lanes (L-PRICES, L-DESK, L-AUTH) filled the bodies in their own modules, and
   this file did not change when they did. Round 4 · Part 3 (1011–1017, lane L0) adds the real platform's seven:
   `webhook_process`, `processor_sync`, `fx_ingest` and `kyb_poll` FIRST (what a vendor has said lands before any
   other job reads it), `refund_due` after `settlement_run` (so money that is delivered and release-eligible, which `payout_holds` cleared in this
   same pass, is released first and never refunded on day 28; it still follows `execution_window`, which judges delivery),
   `invoice_issue` after `refund_due` (an invoice is issued after the commit that earned it, and a refund can change it), and `outbox_dispatch` just before `retention` (so the mail every
   earlier job queued goes out in the same pass). L0 registered them as stubs; their lanes fill the bodies in
   their own modules. `pnpm clock advance` (runner.ts `runAllDue`) runs every registered kind
   in this order. `UNSCHEDULED_JOBS` are runnable by name but have no enum slot, so the
   runner never runs them on a clock advance — each carries its reason. */
import type { JobKind } from '@/domain/enums'
import { JOB_KIND } from '@/domain/enums'
import { runAlerts } from '@/lib/jobs/alerts'
import { auditShip, auditVerify } from '@/lib/jobs/audit'
import {
  concentrationSnapshot,
  haltNotices,
  kybExpiry,
  monthlyFullScreen,
  sanctionsDelta,
  screenReviewSla,
  tmRules,
} from '@/lib/jobs/compliance'
import { deskHandoffLeads, deskSlaBreach, realiseAtExpiry } from '@/lib/jobs/desk'
import { deskWeeklySnapshot } from '@/lib/jobs/desk-weekly-snapshot'
import { runDigest } from '@/lib/jobs/digest'
import { evidenceAssembly } from '@/lib/jobs/evidence-assembly'
import { fxIngest } from '@/lib/jobs/fx-ingest'
import {
  delist20bd,
  indexRecompute,
  panelAggregate,
  quarterlyReview,
  threeFlaggedDays,
} from '@/lib/jobs/index'
import { invoiceIssue } from '@/lib/jobs/invoice-issue'
import { kybPoll } from '@/lib/jobs/kyb-poll'
import { listingAdvance } from '@/lib/jobs/listing-advance'
import { outboxDispatch } from '@/lib/jobs/outbox-dispatch'
import { processorSync } from '@/lib/jobs/processor-sync'
import { pricesDigest } from '@/lib/jobs/prices-digest'
import { refundDue } from '@/lib/jobs/refund-due'
import { registerJobs } from '@/lib/jobs/register'
import { retention } from '@/lib/jobs/retention'
import { runQuoteExpiryJob, runModeEvaluationJob } from '@/lib/jobs/rfq'
import {
  attestationRepoll,
  executionWindow,
  payoutHolds,
  recon as transfersRecon,
  settlementRun,
  slaBreach,
  transferByExpiry,
} from '@/lib/jobs/transfers'
import { twoStepRecovery } from '@/lib/jobs/two-step-recovery'
import { webhookProcess } from '@/lib/jobs/webhook-process'

export const KNOWN_JOB_KINDS: readonly JobKind[] = JOB_KIND

/** A job's return value, whatever shape its own area gives it — the runner only needs to
 *  be able to JSON-serialise it into `ops.job_run.detail`. */
export type JobResult = Record<string, unknown>

const nightlyRefreshRun = registerJobs.find((j) => j.kind === 'nightly_refresh')!.run

/** Every kind this build can actually run, keyed by `domain/enums.JobKind`. Wrapped so
 *  every entry returns a plain JSON-able object regardless of its area's own summary
 *  shape (`IndexJobSummary`, `DeskJobSummary`, transfers' `JobSummary`, or the bare object
 *  `registerJobs`/`rfq` return). */
export const REGISTRY: Partial<Record<JobKind, () => Promise<JobResult>>> = {
  nightly_refresh: async () => (await nightlyRefreshRun()) as unknown as JobResult,

  alerts: async () => (await runAlerts()) as unknown as JobResult,
  digest: async () => (await runDigest()) as unknown as JobResult,

  sanctions_delta: async () => sanctionsDelta() as unknown as Promise<JobResult>,
  kyb_expiry: async () => kybExpiry() as unknown as Promise<JobResult>,
  monthly_full_screen: async () => monthlyFullScreen() as unknown as Promise<JobResult>,
  tm_rules: async () => tmRules() as unknown as Promise<JobResult>,
  concentration: async () => concentrationSnapshot() as unknown as Promise<JobResult>,
  halt_notices: async () => haltNotices() as unknown as Promise<JobResult>,
  screen_review_sla: async () => screenReviewSla() as unknown as Promise<JobResult>,

  payout_holds: async () => payoutHolds() as unknown as Promise<JobResult>,
  quote_expiry: async () => runQuoteExpiryJob() as unknown as Promise<JobResult>,
  transfer_by_expiry: async () => transferByExpiry() as unknown as Promise<JobResult>,
  attestation_repoll: async () => attestationRepoll() as unknown as Promise<JobResult>,
  execution_window: async () => executionWindow() as unknown as Promise<JobResult>,
  sla_breach: async () => slaBreach() as unknown as Promise<JobResult>,
  settlement_run: async () => settlementRun() as unknown as Promise<JobResult>,
  recon: async () => transfersRecon() as unknown as Promise<JobResult>,

  index_recompute: async () => indexRecompute() as unknown as Promise<JobResult>,
  three_flagged_days: async () => threeFlaggedDays() as unknown as Promise<JobResult>,
  delist_20bd: async () => delist20bd() as unknown as Promise<JobResult>,
  panel_aggregate: async () => panelAggregate() as unknown as Promise<JobResult>,
  quarterly_review: async () => quarterlyReview() as unknown as Promise<JobResult>,

  // P5-I's own — cross-tenant, superseding lib/jobs/index.ts's narrower
  // benchmark_admin-only audit_verify.
  audit_verify: async () => auditVerify() as unknown as Promise<JobResult>,
  audit_ship: async () => auditShip() as unknown as Promise<JobResult>,

  realise_at_expiry: async () => realiseAtExpiry() as unknown as Promise<JobResult>,
  desk_handoff_leads: async () => deskHandoffLeads() as unknown as Promise<JobResult>,
  desk_sla_breach: async () => deskSlaBreach() as unknown as Promise<JobResult>,

  // Round 3 · Stage 4 (1004): offers whose holds have cleared move on to `listed`; prints of
  // offers on a commitment a person has since verified rejoin the index inputs.
  listing_advance: async () => listingAdvance() as unknown as Promise<JobResult>,

  // Round 3 · Stage 5 (1005): the proof pack of every posted-offer trade the settlement run paid,
  // sealed with no human press — after `settlement_run`, before `index_recompute`.
  evidence_assembly: async () => evidenceAssembly() as unknown as Promise<JobResult>,

  // Round 4 · Part 2 (1008–1010): each body lives in its own module
  // (lib/jobs/{prices-digest,desk-weekly-snapshot,two-step-recovery}.ts).
  prices_digest: async () => pricesDigest() as unknown as Promise<JobResult>,
  desk_weekly_snapshot: async () => deskWeeklySnapshot() as unknown as Promise<JobResult>,
  two_step_recovery: async () => twoStepRecovery() as unknown as Promise<JobResult>,

  // Round 4 · Part 3 · Stage A (1011–1017, lane L0): every job kind of the real platform, registered as a
  // STUB that returns a zero summary with `detail.pending` until its lane fills the body in its own module
  // (lib/jobs/{outbox-dispatch,webhook-process,fx-ingest,processor-sync,refund-due,kyb-poll,invoice-issue}.ts).
  // Nothing here calls a vendor; the bodies run through the adapters, which are mocks until the CONNECT LIST says so.
  outbox_dispatch: async () => outboxDispatch() as unknown as Promise<JobResult>,
  webhook_process: async () => webhookProcess() as unknown as Promise<JobResult>,
  fx_ingest: async () => fxIngest() as unknown as Promise<JobResult>,
  processor_sync: async () => processorSync() as unknown as Promise<JobResult>,
  refund_due: async () => refundDue() as unknown as Promise<JobResult>,
  kyb_poll: async () => kybPoll() as unknown as Promise<JobResult>,
  invoice_issue: async () => invoiceIssue() as unknown as Promise<JobResult>,

  // SECURITY-R1 SEC-037 (1002): deletes what has outlived its use — last, after every job
  // that might still read it.
  retention: async () => retention() as unknown as Promise<JobResult>,
}

/** A JOB_KIND that cannot run yet, with the reason. Empty: every kind is registered. A kind
 *  lands here only with a sentence a founder can read on /admin/jobs. */
export const DEFERRED_JOBS: Partial<Record<JobKind, string>> = {}

/** Runnable by name (`pnpm jobs run <name>`) but with no `ops.job_kind` slot, so never
 *  enqueued, never recorded in `ops.job_run`, never run by `pnpm clock advance`. */
export const UNSCHEDULED_REASONS: Record<string, string> = {
  mode_evaluation:
    'lib/jobs/rfq.ts inserts market.mode_evaluation without ON CONFLICT against UNIQUE (instrument_rule_id, as_of), so a second clock advance inside one business day would fail; it joins the clock once that insert is idempotent',
}

export const UNSCHEDULED_JOBS: Record<string, () => Promise<JobResult>> = {
  mode_evaluation: async () => ({ rows: await runModeEvaluationJob() }) as unknown as JobResult,
}

/** ADR-17's order (see the header). Every registered kind appears exactly once. */
const RAW_ORDER: readonly string[] = [
  'webhook_process', 'processor_sync', 'fx_ingest', 'kyb_poll',
  'payout_holds', 'quote_expiry', 'transfer_by_expiry', 'attestation_repoll', 'execution_window', 'sla_breach',
  'screen_review_sla', 'kyb_expiry', 'sanctions_delta', 'monthly_full_screen', 'tm_rules', 'concentration',
  'listing_advance', 'alerts', 'digest', 'nightly_refresh', 'recon', 'settlement_run', 'refund_due', 'invoice_issue', 'evidence_assembly', 'index_recompute', 'three_flagged_days',
  'delist_20bd', 'panel_aggregate', 'quarterly_review', 'prices_digest', 'audit_verify', 'audit_ship', 'halt_notices',
  'realise_at_expiry', 'desk_handoff_leads', 'desk_sla_breach', 'desk_weekly_snapshot', 'two_step_recovery', 'outbox_dispatch', 'retention',
]

export const JOB_ORDER: readonly JobKind[] = RAW_ORDER.filter((k): k is JobKind => (KNOWN_JOB_KINDS as readonly string[]).includes(k))
