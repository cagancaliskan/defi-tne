/* The `kyb_poll` job — every 30 minutes (vercel.json); migration 1016 gives it its job-kind slot. Round 4 · Part 3 ·
   Stage A: the seam by lane L0, the body by lane L4 identity (plan "PART 3", "Identity (Sumsub)"; ADR-0017 §3
   decision 6; migration 0916).

   WHAT IT DOES. The webhook is how the identity vendor's verdict normally arrives; this is the net under it — for every
   OPEN vendor case whose answer the app has not recorded, it asks the vendor again, through the same idempotent doors
   the webhook uses (lib/identity/record.ts):
     · a check whose case is not completed (`vendor_status` init, pending or on hold) → `recordVendorVerdict` (and the
       founder's F6 default for a T1 check on GREEN);
     · a check whose video check is started or pending → `recordLivenessVerdict`;
     · a screen that waited (`compliance.screen_request`) → `completeScreenRequests`;
     · a registry-path application whose review is pending (0115) → `settleRepresentative`.
   A case the vendor that answers now does not hold (a mock case after the switch to Sumsub) is counted, never sent.
   Oldest first, at most `BATCH` of each kind a run, so a backlog drains over several runs instead of one long one.

   A JOB THAT CANNOT DO ITS WORK THROWS (P3-CONTRACTS, L0 "JOB BODIES"; debt register #37): one case the vendor refuses is
   counted in `detail.failed` and the others still run; when every case it tried failed — the vendor unreachable, a
   switch refused, stage A's `AdapterNotBuiltError` under `ADAPTER_KYB=real` — the run throws the first error, so
   `ops.job_run` records it failed. Nothing open: a zero summary, no vendor called. */
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { asComplianceJob, raw, rows } from '@/lib/queries/compliance/sql'
import { completeScreenRequests, recordLivenessVerdict, recordVendorVerdict, settleRepresentative, type RecordDeps } from '@/lib/identity/record'

export type KybPollSummary = {
  kind: 'kyb_poll'
  at: string
  /** Rows looked at this run. */
  examined: number
  /** Rows changed this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

/** At most this many of each kind per run. */
export const BATCH = 100

export async function kybPoll(deps: RecordDeps = {}): Promise<KybPollSummary> {
  const [cases, videos, entries] = await asComplianceJob((tx) =>
    Promise.all([
      rows<{ id: string }>(
        tx,
        raw`select id::text as id from compliance.kyb_check
             where status = 'pending' and vendor_ref is not null and vendor_status in ('init', 'pending', 'on_hold')
             order by created_at limit ${BATCH}`,
      ),
      rows<{ id: string }>(
        tx,
        raw`select id::text as id from compliance.kyb_check
             where status = 'pending' and video_liveness_ref is not null and liveness_status in ('started', 'pending')
             order by created_at limit ${BATCH}`,
      ),
      rows<{ id: string }>(
        tx,
        raw`select id::text as id from core.waitlist_entry
             where representative_review_state = 'pending' and approved_at is null and rejected_at is null
             order by requested_at limit ${BATCH}`,
      ),
    ]),
  )

  let tried = 0
  let failed = 0
  let firstError: unknown = null
  let recorded = 0
  let autoCleared = 0
  let livenessDecided = 0
  let representatives = 0
  let foreign = 0
  const attempt = async (fn: () => Promise<void>) => {
    tried++
    try {
      await fn()
    } catch (e) {
      failed++
      firstError ??= e
      log.warn('jobs.kyb_poll.case_failed', { error: e instanceof Error ? e.name : 'unknown' })
    }
  }

  for (const c of cases) {
    await attempt(async () => {
      const r = await recordVendorVerdict(c.id, deps)
      if (r.outcome === 'other_vendor') foreign++
      if (r.outcome === 'recorded' && r.changed) recorded++
      if (r.outcome === 'recorded' && r.autoCleared) autoCleared++
    })
  }
  for (const c of videos) {
    await attempt(async () => {
      const r = await recordLivenessVerdict(c.id, deps)
      if (r.outcome === 'other_vendor') foreign++
      if (r.outcome === 'recorded' && r.changed && r.status !== 'pending') livenessDecided++
    })
  }
  for (const e of entries) {
    await attempt(async () => {
      const r = await settleRepresentative(e.id, deps)
      if (r.outcome === 'other_vendor') foreign++
      if (r.outcome === 'recorded' && r.completed) representatives++
    })
  }
  const screens = await completeScreenRequests({ limit: BATCH }, deps)

  const triedAll = tried + screens.examined - screens.skipped
  const failedAll = failed + screens.failed
  if (triedAll > 0 && failedAll === triedAll) throw firstError ?? Object.assign(new Error('kyb_poll: the vendor answered none of the open cases'), { code: 'kyb_poll_failed' })

  const examined = cases.length + videos.length + entries.length + screens.examined
  const changed = recorded + autoCleared + livenessDecided + representatives + screens.completed
  return {
    kind: 'kyb_poll',
    at: clock().iso(),
    examined,
    changed,
    detail: {
      cases: cases.length,
      recorded,
      autoCleared,
      videos: videos.length,
      livenessDecided,
      representatives: entries.length,
      representativesSettled: representatives,
      screens: screens.examined,
      screensCompleted: screens.completed,
      screensPending: screens.stillPending,
      screenHits: screens.hits,
      otherVendor: foreign + screens.skipped,
      failed: failedAll,
    },
  }
}
