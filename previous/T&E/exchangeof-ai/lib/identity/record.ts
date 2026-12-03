/* THE VENDOR'S VERDICT, RECORDED (Round 4 · Part 3 · Stage A, lane L4; plan "PART 3", "Identity (Sumsub)": "webhook →
   recordVendorVerdict"; ADR-0017 §3 decision 6; migrations 0916 and 0115; CONNECT LIST rows 12–15).

   One door per kind of vendor case, each IDEMPOTENT and each RE-FETCHING the case from the vendor — so the three
   callers can run it as often as they like and in any order:
     · the Sumsub webhook (lib/webhooks/handlers/sumsub.ts, through `refreshVendorRef`): the event says which applicant;
     · the person's return from the vendor's page (`/back/verify`, `/back/liveness`; lib/identity/doors.ts) — the
       `outcome` on that URL is a hint and is never read here;
     · the `kyb_poll` job every 30 minutes (lib/jobs/kyb-poll.ts): every open case whose webhook did not arrive.

     recordVendorVerdict(checkId)     a KYB/KYC check: the review state and answer onto 0916's columns; the owners the
                                      vendor collected on its own page (deviation 5) — keyed hash, share, screen; then the
                                      founder's F6 default (lib/identity/policy.ts): a T1 check on GREEN with nothing to
                                      look at is CLEARED (`decided_by_policy = 'f6_t1_green'`); anything else stays in the
                                      compliance queue, now carrying the vendor's answer for the analyst.
     recordLivenessVerdict(checkId)   the video check bound to a check: passed → `video_liveness_at`; failed → recorded.
     completeScreenRequests(…)        screens that waited: the vendor's answer becomes `sanctions_screen` rows and the
                                      owner row points at its screen; a reconciliation hit pages the analyst.
     settleRepresentative(entryId)    the registry path (0115): the stamps the approval reads, once the vendor answered.

   Every statement runs as `app_compliance` (`asComplianceJob`): these are compliance's records, written on the vendor's
   word with no person acting, and `vendor_ref` / the answer are compliance-only columns (0907, 0916). Vendor calls
   happen BEFORE the transaction that writes their answer. A vendor that is not the one holding a reference (a mock case
   after the switch to Sumsub) is skipped, never asked. Nothing here is ever shown to the applicant: their sheet reads
   `vendor_status` and `liveness_status` only (where they stand), and the staff chain gets the audit row (J31, 0904). */
import { adapters, type AppAdapters } from '@/adapters'
import { UnknownCaseError } from '@/adapters/errors'
import type { ScreenOutcome } from '@/adapters/types'
import type { KybTier } from '@/domain/enums'
import { uboNameHashes, uboNameKeys } from '@/lib/env/ubo-name-key'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { grantHoldersIn } from '@/lib/queries/compliance/kyb'
import { pageSanctionsHit } from '@/lib/jobs/compliance'
import { asComplianceJob, raw, rows, type Tx } from '@/lib/queries/compliance/sql'

import { authorityToConfirm, f6Decision, verdictOf, type PolicyDecision, type VendorVerdict } from './policy'
import { insertScreenRows, writeScreenOutcome, type ScreenReason } from './screen'
import { identitySource, ownRef, vendorRef } from './vendor-ref'

type Identity = Pick<AppAdapters, 'kyb' | 'liveness' | 'sanctions'>
type Env = Readonly<Record<string, string | undefined>>
export type RecordDeps = { adapters?: () => Promise<Identity>; env?: Env }

const identity = (deps: RecordDeps): Promise<Identity> => (deps.adapters ?? adapters)()

/** A short code for an error, never its message. */
function codeOf(e: unknown): string {
  const c = (e as { code?: unknown } | null)?.code
  return typeof c === 'string' && /^[a-z][a-z0-9_.]{0,63}$/.test(c) ? c : e instanceof Error ? e.name : 'error'
}

// ── a KYB/KYC check ────────────────────────────────────────────────────────────────────────────────────────────────

type CheckRow = {
  id: string
  tenant_id: string
  tier_requested: KybTier
  status: string
  subject_kind: 'entity' | 'person'
  vendor_ref: string | null
  vendor_status: string | null
  vendor_answer: string | null
  duplicate_identity: boolean
  org_type: string
  account_kind: string
  jurisdiction: string | null
}

export type VerdictOutcome =
  | { outcome: 'not_found' | 'decided' | 'no_applicant' | 'other_vendor' | 'unknown_case' }
  | { outcome: 'recorded'; changed: boolean; verdict: VendorVerdict; decision: PolicyDecision | null; autoCleared: boolean }

async function readCheck(checkId: string): Promise<CheckRow | null> {
  const found = await asComplianceJob((tx) =>
    rows<CheckRow>(
      tx,
      raw`select k.id::text as id, k.tenant_id::text as tenant_id, k.tier_requested::text as tier_requested, k.status::text as status,
                 k.subject_kind, k.vendor_ref, k.vendor_status, k.vendor_answer, k.duplicate_identity,
                 t.org_type::text as org_type, t.account_kind::text as account_kind, t.jurisdiction
            from compliance.kyb_check k join core.tenant t on t.id = k.tenant_id
           where k.id = ${checkId}::uuid`,
    ),
  )
  return found[0] ?? null
}

/** F6's facts for one check, read in the transaction that may clear it. */
async function policyFacts(tx: Tx, c: CheckRow, verdict: VendorVerdict): Promise<Parameters<typeof f6Decision>[0]> {
  const [f] = await rows<{ findings: number; pending: number; pep: boolean }>(
    tx,
    raw`select (select count(*)::int from compliance.sanctions_screen s
                 where s.tenant_id = ${c.tenant_id}::uuid and s.result <> 'clear'
                   and coalesce(s.disposition_outcome, '') <> 'false_positive') as findings,
               (select count(*)::int from compliance.screen_request r
                 where r.tenant_id = ${c.tenant_id}::uuid and r.completed_at is null) as pending,
               exists (select 1 from compliance.kyb_ubo u where u.kyb_check_id = ${c.id}::uuid and u.pep) as pep`,
  )
  const company = c.org_type === 'customer' && c.account_kind === 'company'
  const holders = company ? await grantHoldersIn(tx, c.tenant_id) : []
  return {
    tierRequested: c.tier_requested,
    verdict,
    openScreenFindings: f?.findings ?? 0,
    pendingScreens: f?.pending ?? 0,
    pep: f?.pep ?? false,
    duplicateIdentity: c.duplicate_identity,
    authorityToConfirm: authorityToConfirm(holders),
  }
}

/** The database refuses a clear 0908/0909 forbid (a duplicate person, an identity changed since submission): the
 *  check stays in the queue, where compliance declines it. */
function isClearRefusal(e: unknown): boolean {
  const err = e as { message?: unknown; cause?: { message?: unknown } } | null
  const text = `${String(err?.message ?? '')} ${String(err?.cause?.message ?? '')}`
  return /duplicate_identity|identity_changed_since_submission|kyb_check_subject_fixed/.test(text)
}

/** See the header. */
export async function recordVendorVerdict(checkId: string, deps: RecordDeps = {}): Promise<VerdictOutcome> {
  const env = deps.env ?? process.env
  const c = await readCheck(checkId)
  if (!c) return { outcome: 'not_found' }
  if (c.status !== 'pending') return { outcome: 'decided' }
  if (!c.vendor_ref) return { outcome: 'no_applicant' }
  const caseId = ownRef(c.vendor_ref, 'KYB', env)
  if (!caseId) return { outcome: 'other_vendor' }

  const a = await identity(deps)
  let poll
  try {
    poll = await a.kyb.poll(caseId)
  } catch (e) {
    if (e instanceof UnknownCaseError) return { outcome: 'unknown_case' }
    throw e
  }
  const verdict = verdictOf(poll)

  /* DEVIATION 5: a company's owners are entered on the vendor's own page. Once the review is complete, every owner the
     vendor reports that this check does not hold yet is screened (outside any transaction) and recorded as the keyed
     name hash, the share and the screen — never the name. */
  const newOwners: { hash: string; sharePct: string; outcome: ScreenOutcome }[] = []
  if (c.subject_kind === 'entity' && verdict.state === 'completed' && poll.ubos.length > 0) {
    // During a key rotation an owner is held under either key (lib/env/ubo-name-key.ts); a new row is under the current.
    const keys = uboNameKeys(env)
    const held = new Set(
      (await asComplianceJob((tx) => rows<{ name_hash: string }>(tx, raw`select name_hash from compliance.kyb_ubo where kyb_check_id = ${c.id}::uuid`))).map(
        (r) => r.name_hash.trim(),
      ),
    )
    for (const u of poll.ubos) {
      const hashes = uboNameHashes(u.name, keys)
      if (hashes.some((h) => held.has(h))) continue
      const hash = hashes[0] as string
      held.add(hash)
      const outcome = await a.sanctions.screen([{ name: u.name, country: u.country || (c.jurisdiction ?? ''), kind: 'person' }], { reason: 'onboarding' })
      newOwners.push({ hash, sharePct: u.sharePct.toDP(2).toString(), outcome })
    }
  }
  const screenSource = identitySource('SANCTIONS', env)

  // A text[] travels as JSON: drizzle expands a JavaScript array into a parenthesised list, never an array literal.
  const labels = raw`array(select jsonb_array_elements_text(${JSON.stringify(verdict.labels)}::jsonb))::text[]`
  const changed = await asComplianceJob(async (tx) => {
    const updated = await rows<{ id: string }>(
      tx,
      raw`update compliance.kyb_check k
             set vendor_status = ${verdict.state},
                 vendor_answer = ${verdict.answer},
                 vendor_reject_type = ${verdict.rejectType},
                 vendor_labels = ${labels},
                 vendor_reviewed_at = case when ${verdict.state} = 'completed' then coalesce(k.vendor_reviewed_at, ops.now()) else null end,
                 identity_checked_at = case when ${verdict.answer} = 'green' then coalesce(k.identity_checked_at, ops.now()) else k.identity_checked_at end
           where k.id = ${c.id}::uuid and k.status = 'pending'
             and (k.vendor_status is distinct from ${verdict.state} or k.vendor_answer is distinct from ${verdict.answer}
                  or k.vendor_reject_type is distinct from ${verdict.rejectType} or k.vendor_labels is distinct from ${labels})
          returning k.id::text as id`,
    )
    for (const o of newOwners) {
      const target = { tenantId: c.tenant_id, subjectType: 'ubo' as const, subjectRef: o.hash, reason: 'onboarding' as const, kybCheckId: c.id }
      const written = o.outcome.status === 'complete' ? await insertScreenRows(tx, target, o.outcome, screenSource, { recordClear: true }) : null
      const [ubo] = await rows<{ id: string }>(
        tx,
        raw`insert into compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct, pep, sanctions_screen_id)
            values (${c.tenant_id}::uuid, ${c.id}::uuid, ${o.hash}, ${o.sharePct}::numeric, false, ${written?.screenId ?? null}::uuid)
            returning id::text as id`,
      )
      if (o.outcome.status === 'pending') await writeScreenOutcome(tx, { ...target, kybUboId: ubo?.id ?? null }, o.outcome, screenSource, { recordClear: true })
    }
    return updated.length > 0 || newOwners.length > 0
  })

  let decision: PolicyDecision | null = null
  let autoCleared = false
  if (verdict.state === 'completed') {
    try {
      autoCleared = await asComplianceJob(async (tx) => {
        decision = f6Decision(await policyFacts(tx, c, verdict))
        if (!decision.clear) return false
        const cleared = await rows<{ id: string }>(
          tx,
          raw`update compliance.kyb_check
                 set status = 'cleared', tier_granted = 'T1'::core.kyb_tier, checked_at = ops.now(),
                     expires_at = ops.now() + interval '1 year', decided_by_policy = 'f6_t1_green'
               where id = ${c.id}::uuid and status = 'pending' and vendor_answer = 'green'
              returning id::text as id`,
        )
        return cleared.length > 0
      })
    } catch (e) {
      if (!isClearRefusal(e)) throw e
      decision = { clear: false, why: 'duplicate_identity' }
      autoCleared = false
    }
  }

  if (changed || autoCleared) {
    const d = decision as PolicyDecision | null
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: 'compliance.kyb.vendor_verdict',
      resource: `kyb_check:${c.id}`,
      meta: {
        tenantId: c.tenant_id,
        kind: 'case',
        state: verdict.state,
        answer: verdict.answer,
        rejectType: verdict.rejectType,
        owners: newOwners.length,
        autoCleared,
        policy: autoCleared ? 'f6_t1_green' : d && !d.clear ? d.why : null,
      },
    })
  }
  return { outcome: 'recorded', changed, verdict, decision, autoCleared }
}

// ── the video check ────────────────────────────────────────────────────────────────────────────────────────────────

export type LivenessOutcome = { outcome: 'not_found' | 'nothing_open' | 'other_vendor' | 'unknown_case' } | { outcome: 'recorded'; status: 'pending' | 'passed' | 'failed'; changed: boolean }

/** See the header. `finished`: the person came back from the vendor's page (a hint): a session still `started` reads
 *  `pending` ("Checking…") until the vendor answers. */
export async function recordLivenessVerdict(checkId: string, deps: RecordDeps & { finished?: boolean } = {}): Promise<LivenessOutcome> {
  const env = deps.env ?? process.env
  const [c] = await asComplianceJob((tx) =>
    rows<{ id: string; tenant_id: string; status: string; liveness_status: string | null; video_liveness_ref: string | null }>(
      tx,
      raw`select id::text as id, tenant_id::text as tenant_id, status::text as status, liveness_status, video_liveness_ref
            from compliance.kyb_check where id = ${checkId}::uuid`,
    ),
  )
  if (!c) return { outcome: 'not_found' }
  if (c.status !== 'pending' || (c.liveness_status !== 'started' && c.liveness_status !== 'pending') || !c.video_liveness_ref) return { outcome: 'nothing_open' }
  const sessionId = ownRef(c.video_liveness_ref, 'LIVENESS', env)
  if (!sessionId) return { outcome: 'other_vendor' }

  let result
  try {
    result = await (await identity(deps)).liveness.result(sessionId)
  } catch (e) {
    if (e instanceof UnknownCaseError) return { outcome: 'unknown_case' }
    throw e
  }
  const next = result.status === 'pending' ? (deps.finished || c.liveness_status === 'pending' ? 'pending' : 'started') : result.status
  const updated = await asComplianceJob((tx) =>
    rows<{ id: string }>(
      tx,
      raw`update compliance.kyb_check
             set liveness_status = ${next},
                 video_liveness_at = case when ${next} = 'passed' then coalesce(video_liveness_at, ops.now()) else video_liveness_at end,
                 liveness_checked_at = case when ${next} in ('passed', 'failed') then ops.now() else liveness_checked_at end
           where id = ${c.id}::uuid and status = 'pending' and liveness_status in ('started', 'pending')
             and liveness_status is distinct from ${next}
          returning id::text as id`,
    ),
  )
  if (updated.length > 0 && (next === 'passed' || next === 'failed')) {
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: 'compliance.kyb.vendor_verdict',
      resource: `kyb_check:${c.id}`,
      meta: { tenantId: c.tenant_id, kind: 'liveness', state: 'completed', answer: next },
    })
  }
  return { outcome: 'recorded', status: result.status, changed: updated.length > 0 }
}

// ── screens that waited ────────────────────────────────────────────────────────────────────────────────────────────

export type ScreenCompletion = { examined: number; completed: number; stillPending: number; hits: number; skipped: number; failed: number }

type RequestRow = { id: string; tenant_id: string; subject_type: 'org' | 'ubo' | 'person'; subject_ref: string; kyb_check_id: string | null; kyb_ubo_id: string | null; source: string; vendor_ref: string; reason: ScreenReason }

/** See the header. `vendorRef` narrows to one vendor case (the webhook); otherwise every open request, oldest first. */
export async function completeScreenRequests(o: { vendorRef?: string; limit?: number } = {}, deps: RecordDeps = {}): Promise<ScreenCompletion> {
  const env = deps.env ?? process.env
  const source = identitySource('SANCTIONS', env)
  const open = await asComplianceJob((tx) =>
    rows<RequestRow>(
      tx,
      raw`select id::text as id, tenant_id::text as tenant_id, subject_type, subject_ref, kyb_check_id::text as kyb_check_id,
                 kyb_ubo_id::text as kyb_ubo_id, source, vendor_ref, reason
            from compliance.screen_request
           where completed_at is null ${o.vendorRef ? raw`and (vendor_ref = ${o.vendorRef} or ${o.vendorRef} = any(string_to_array(vendor_ref, ',')))` : raw``}
           order by requested_at limit ${o.limit ?? 200}`,
    ),
  )
  const out: ScreenCompletion = { examined: open.length, completed: 0, stillPending: 0, hits: 0, skipped: 0, failed: 0 }
  if (open.length === 0) return out
  const a = await identity(deps)
  for (const r of open) {
    if (r.source !== source) {
      out.skipped++
      continue
    }
    let outcome: ScreenOutcome
    try {
      outcome = await a.sanctions.result(r.vendor_ref)
    } catch (e) {
      out.failed++
      log.warn('identity.screen_request.failed', { code: codeOf(e) })
      continue
    }
    if (outcome.status === 'pending') {
      out.stillPending++
      continue
    }
    const complete = outcome
    const reconciliation = r.reason === 'delta' || r.reason === 'monthly'
    const done = await asComplianceJob(async (tx) => {
      const target = { tenantId: r.tenant_id, subjectType: r.subject_type, subjectRef: r.subject_ref, reason: r.reason }
      // A reconciliation keeps no clear row of its own for the delta; onboarding and the monthly screen do.
      const written = await insertScreenRows(tx, target, complete, r.source as 'mock' | 'sumsub', { recordClear: true, deltaRun: r.reason === 'delta' })
      const marked = await rows<{ id: string }>(
        tx,
        raw`update compliance.screen_request set completed_at = ops.now(), sanctions_screen_id = ${written.screenId}::uuid
             where id = ${r.id}::uuid and completed_at is null returning id::text as id`,
      )
      if (marked.length === 0) return { written, applied: false }
      if (r.kyb_ubo_id && written.screenId) {
        await tx.execute(raw`update compliance.kyb_ubo set sanctions_screen_id = ${written.screenId}::uuid where id = ${r.kyb_ubo_id}::uuid and sanctions_screen_id is null`)
      }
      if (reconciliation && written.hitIds[0]) await pageSanctionsHit(tx, r.tenant_id, written.hitIds[0])
      return { written, applied: true }
    })
    if (!done.applied) continue
    out.completed++
    out.hits += done.written.hitIds.length
  }
  return out
}

// ── the registry path (0115) ───────────────────────────────────────────────────────────────────────────────────────

export type RepresentativeOutcome = { outcome: 'not_found' | 'nothing_open' | 'other_vendor' | 'unknown_case' } | { outcome: 'recorded'; completed: boolean; verified: boolean }

/** The registry path's stamps, once the vendor has answered both the case and the video check (header). */
export async function settleRepresentative(entryId: string, deps: RecordDeps = {}): Promise<RepresentativeOutcome> {
  const env = deps.env ?? process.env
  const [e] = await asComplianceJob((tx) =>
    rows<{ id: string; case_ref: string | null; liveness_ref: string | null; state: string | null; decided: boolean }>(
      tx,
      raw`select id::text as id, representative_case_ref as case_ref, representative_liveness_ref as liveness_ref,
                 representative_review_state as state, (approved_at is not null or rejected_at is not null) as decided
            from core.waitlist_entry where id = ${entryId}::uuid`,
    ),
  )
  if (!e) return { outcome: 'not_found' }
  if (e.decided || e.state !== 'pending' || !e.case_ref || !e.liveness_ref) return { outcome: 'nothing_open' }
  const caseId = ownRef(e.case_ref, 'KYB', env)
  const sessionId = ownRef(e.liveness_ref, 'LIVENESS', env)
  if (!caseId || !sessionId) return { outcome: 'other_vendor' }
  const a = await identity(deps)
  let poll
  let live
  try {
    ;[poll, live] = await Promise.all([a.kyb.poll(caseId), a.liveness.result(sessionId)])
  } catch (err) {
    if (err instanceof UnknownCaseError) return { outcome: 'unknown_case' }
    throw err
  }
  if (poll.status === 'pending' || live.status === 'pending') return { outcome: 'recorded', completed: false, verified: false }
  const identityMatched = poll.status === 'cleared' && poll.officerMatch === true && poll.officerIdentityMatched === true
  const verified = identityMatched && live.status === 'passed'
  const registryLegalName = poll.registryLegalName?.trim() || null
  const updated = await asComplianceJob((tx) =>
    rows<{ id: string }>(
      tx,
      raw`update core.waitlist_entry
             set representative_review_state = 'completed', representative_reviewed_at = ops.now(),
                 representative_verified_at = case when ${verified}::boolean then ops.now() else null end,
                 representative_identity_matched_at = case when ${identityMatched}::boolean then ops.now() else null end,
                 registry_legal_name = ${registryLegalName}
           where id = ${e.id}::uuid and representative_review_state = 'pending' and approved_at is null and rejected_at is null
          returning id::text as id`,
    ),
  )
  if (updated.length > 0) {
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: 'compliance.kyb.vendor_verdict',
      resource: `waitlist_entry:${e.id}`,
      meta: { kind: 'representative', state: 'completed', identityProven: identityMatched, verified },
    })
  }
  return { outcome: 'recorded', completed: true, verified }
}

// ── one vendor reference, whatever it names (the webhook) ──────────────────────────────────────────────────────────

export type RefreshOutcome = { found: number; detail: string[] }

/** Every app record a Sumsub applicant stands behind, refreshed: a check's case, a check's video session, a screen that
 *  waits, a registry-path entry. `found` 0 means the app holds no such applicant (the caller decides whether to retry). */
export async function refreshVendorRef(source: 'sumsub' | 'mock', applicantId: string, deps: RecordDeps = {}): Promise<RefreshOutcome> {
  const ref = vendorRef(source, applicantId)
  const [checks, videos, entries] = await asComplianceJob(async (tx) =>
    Promise.all([
      rows<{ id: string }>(tx, raw`select id::text as id from compliance.kyb_check where vendor_ref = ${ref}`),
      rows<{ id: string }>(tx, raw`select id::text as id from compliance.kyb_check where video_liveness_ref = ${ref}`),
      rows<{ id: string }>(
        tx,
        raw`select id::text as id from core.waitlist_entry where representative_case_ref = ${ref} or representative_liveness_ref = ${ref}`,
      ),
    ]),
  )
  const detail: string[] = []
  for (const c of checks) detail.push(`case:${(await recordVendorVerdict(c.id, deps)).outcome}`)
  for (const c of videos) detail.push(`liveness:${(await recordLivenessVerdict(c.id, deps)).outcome}`)
  for (const e of entries) detail.push(`representative:${(await settleRepresentative(e.id, deps)).outcome}`)
  const screens = await completeScreenRequests({ vendorRef: applicantId }, deps)
  if (screens.examined > 0) detail.push(`screens:${screens.completed}/${screens.examined}`)
  return { found: checks.length + videos.length + entries.length + screens.examined, detail }
}
