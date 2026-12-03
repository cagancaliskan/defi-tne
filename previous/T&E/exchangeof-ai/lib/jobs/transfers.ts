/* The transfer lifecycle's scheduled work. ADR-17 (Postgres job queue; `pnpm clock advance`
   runs due jobs in order), 20 §3 (every clock), 08 §2.5 (24h re-poll; hard fail suspends
   within one cycle), 08 §6 (24h first-payout hold), 03 §5 (28 days).

   Each job is a function of the business clock and the database, idempotent — running one
   twice in the same instant changes nothing the first run did not — and returns a small
   summary the runner writes to `ops.job_run.detail`. Registration with the runner is P5-I's
   (`lib/jobs/runner.ts`): it imports `TRANSFER_JOBS` and calls `run(kind)`; this file does
   not import the runner, so neither package waits on the other.

     transfer_by_expiry   listed listings and pre-execution slices past transfer_by → expired
                          (+ refund in full if anything was collected); and consented slices
                          whose buyer never funded them, past the two-business-day funding
                          window → expired, `funding_lapsed`, units released (SEC-028); and
                          the buyer's confirmation (founder decision 4, 0606): a pending one
                          past its two business days → expired, `confirmation_lapsed`; before
                          that, its three reminders (Q-F5: a business day, four hours and one
                          hour before the deadline), each once
     attestation_repoll   every listed listing and every open pre-consent slice, every 24h;
                          a hard fail suspends the seller (sanction ladder) within this cycle
     payout_holds         held settlements whose 24h hold has passed → collected (released)
     execution_window     consented slices past ten business days without an execution
                          confirmation → failed_execution → refunded, logged against the provider
     sla_breach           attested ≤5 bd · kyb_cleared ≤5 bd · consent_precheck same day ·
                          execution ≤10 bd · print ≤2 bd — one `market.sla_breach` row per miss
     settlement_run       executed slices whose payout is due → settle (refusals are recorded,
                          not retried in a loop); a collection refunded by the 28-day clock
                          (refund_due, lane L3a) is not asked again
     recon                the daily three-way reconciliation (`./recon.ts`) */
import { addBusinessDays } from '@/domain/clock'
import { confirmationLapsed, confirmationReminderDue, executionDeadline, fundingLapsed } from '@/domain/lifecycle'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { repollAttestation, suspendOnHardFail } from '@/lib/actions/transfers/attestation'
import { jobActor, systemCtx } from '@/lib/actions/transfers/actor'
import { remindBuyerConfirmation } from '@/lib/actions/transfers/core/buyer-confirmation'
import { expire, failExecution, lapseConfirmation, lapseFunding } from '@/lib/actions/transfers/core/exits'
import { settle } from '@/lib/actions/transfers/core/settlement'
import { raw, rows, toIso } from '@/lib/queries/transfers/sql'
import { runRecon } from './recon'

export type TransferJobKind =
  | 'transfer_by_expiry'
  | 'attestation_repoll'
  | 'payout_holds'
  | 'execution_window'
  | 'sla_breach'
  | 'settlement_run'
  | 'recon'

export interface JobSummary {
  kind: TransferJobKind
  at: string
  examined: number
  changed: number
  refused: number
  detail: Record<string, string | number | boolean | null>
}

function summary(kind: TransferJobKind, examined: number, changed: number, refused: number, detail: JobSummary['detail'] = {}): JobSummary {
  return { kind, at: clock().iso(), examined, changed, refused, detail }
}

/* A job's database reads run as the platform with no person named. */
const JOB_CTX = (kind: string) => systemCtx(jobActor(kind))

export async function transferByExpiry(): Promise<JobSummary> {
  const due = await withSession(JOB_CTX('transfer_by_expiry'), (tx) =>
    rows<{ kind: 'listing' | 'slice'; id: string }>(
      tx,
      raw`select 'listing' as kind, l.id from market.listing l
           where l.state = 'listed' and l.transfer_by is not null and l.transfer_by < ops.today()
          union all
          select 'slice' as kind, s.id from market.slice s join market.listing l on l.id = s.listing_id
           where s.state in ('matched', 'consent_requested', 'consented')
             and l.transfer_by is not null and l.transfer_by < ops.today()
           order by 1, 2`,
    ),
  )
  let changed = 0
  let refused = 0
  for (const row of due) {
    const r = await expire({ kind: row.kind, id: row.id }, { ...jobActor('transfer_by_expiry'), idempotencyKey: `job:transfer_by_expiry:${clock().today()}` })
    if (r.status === 'ok') changed++
    else refused++
  }

  // SEC-028 (ADR-04): the buyer's funding window. A consented slice whose collection failed
  // waits two business days for the buyer's retry; past that its units go back to the listing.
  const today = clock().today()
  const unfunded = await withSession(JOB_CTX('transfer_by_expiry'), (tx) =>
    rows<{ id: string; consented_at: string | Date }>(
      tx,
      raw`select s.id, cr.responded_at as consented_at
            from market.slice s
            join lateral (select responded_at from market.consent_request c
                           where c.slice_id = s.id and c.state = 'consented' and c.responded_at is not null
                           order by c.sent_at desc limit 1) cr on true
           where s.state = 'consent_requested' and s.funding_pending
           order by cr.responded_at`,
    ),
  )
  let lapsed = 0
  for (const u of unfunded) {
    if (!fundingLapsed(toIso(u.consented_at) as string, today)) continue
    const r = await lapseFunding({ sliceId: u.id }, { ...jobActor('transfer_by_expiry'), idempotencyKey: `job:funding_lapse:${u.id}` })
    if (r.status === 'ok') lapsed++
    else {
      refused++
      log.warn('transfers.job.funding_lapse.refused', { sliceId: u.id, code: r.status === 'refused' ? r.code : r.status })
    }
  }

  // Founder decision 4 (0606) and answer Q-F5: the buyer's confirmation window. Every open
  // confirmation of a slice still matched, soonest first: past its deadline it lapses (the slice
  // expires at no cost, units back on offer); before it, the reminder that is due — one business
  // day left, four hours, one hour — goes to the people who can buy for the buyer, each stage once.
  const now = clock().iso()
  const open = await withSession(JOB_CTX('transfer_by_expiry'), (tx) =>
    rows<{ id: string; slice_id: string; buyer_tenant_id: string; due_at: string | Date; instrument: string }>(
      tx,
      raw`select bc.id::text as id, bc.slice_id::text as slice_id, bc.buyer_tenant_id::text as buyer_tenant_id, bc.due_at,
                 r.instrument::text as instrument
            from market.buyer_confirmation bc
            join market.slice s on s.id = bc.slice_id
            join market.listing l on l.id = s.listing_id
            join market.instrument_rule r on r.id = l.instrument_rule_id
           where bc.state = 'pending' and s.state = 'matched'
           order by bc.due_at`,
    ),
  )
  let confirmationsLapsed = 0
  let confirmationsReminded = 0
  for (const c of open) {
    const dueAt = toIso(c.due_at) as string
    if (confirmationLapsed(dueAt, now)) {
      const r = await lapseConfirmation({ sliceId: c.slice_id }, { ...jobActor('transfer_by_expiry'), idempotencyKey: `job:confirmation_lapse:${c.slice_id}` })
      if (r.status === 'ok') confirmationsLapsed++
      else {
        refused++
        log.warn('transfers.job.confirmation_lapse.refused', { sliceId: c.slice_id, code: r.status === 'refused' ? r.code : r.status })
      }
      continue
    }
    const stage = confirmationReminderDue(dueAt, now)
    if (stage) {
      await remindBuyerConfirmation({ id: c.id, sliceId: c.slice_id, buyerTenantId: c.buyer_tenant_id, instrument: c.instrument, dueAt }, stage)
      confirmationsReminded++
    }
  }
  return summary('transfer_by_expiry', due.length + unfunded.length + open.length, changed + lapsed + confirmationsLapsed, refused, {
    fundingLapsed: lapsed,
    confirmationsLapsed,
    confirmationsReminded,
  })
}

export async function attestationRepoll(): Promise<JobSummary> {
  const ctx = JOB_CTX('attestation_repoll')
  const listings = await withSession(ctx, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`select distinct l.id from market.listing l
           left join market.slice s on s.listing_id = l.id and s.state in ('matched', 'consent_requested')
           where (l.state = 'listed' or s.id is not null)
             and (l.attestation_polled_at is null or l.attestation_polled_at <= ops.now() - interval '24 hours')
           order by l.id`,
    ),
  )
  let failed = 0
  let suspended = 0
  for (const l of listings) {
    await withSession(ctx, async (tx) => {
      const r = await repollAttestation(tx, l.id)
      if (r.result === 'fail' && r.sellerTenantId) {
        failed++
        if (await suspendOnHardFail(tx, r.sellerTenantId, l.id, r.status)) suspended++
      }
    })
  }
  return summary('attestation_repoll', listings.length, listings.length, failed, { suspended })
}

export async function payoutHolds(): Promise<JobSummary> {
  const released = await withSession(JOB_CTX('payout_holds'), async (tx) => {
    const due = await rows<{ id: string; amount: string; currency: string; slice_id: string }>(
      tx,
      raw`select id, abs(transfer_amount)::text as amount, currency, slice_id from market.settlement
           where state = 'held' and first_settlement_hold_until <= ops.now() and payout_at is null`,
    )
    for (const st of due) {
      await rows(tx, raw`update market.settlement set state = 'collected' where id = ${st.id}::uuid`)
      await rows(
        tx,
        raw`insert into market.payment_event (settlement_id, kind, amount, currency, at, idempotency_key, raw)
            values (${st.id}::uuid, 'release', ${st.amount}::numeric, ${st.currency}, ops.now(), ${`release:${st.id}`},
                    ${JSON.stringify({ rule: '08 §6', slice: st.slice_id })}::jsonb)
            on conflict (idempotency_key) do nothing`,
      )
    }
    return due.length
  })
  return summary('payout_holds', released, released, 0)
}

export async function executionWindow(): Promise<JobSummary> {
  const consented = await withSession(JOB_CTX('execution_window'), (tx) =>
    rows<{ id: string; consented_at: string | Date }>(
      tx,
      raw`select s.id, s.consented_at from market.slice s
           where s.state = 'consented'
             and not exists (select 1 from market.execution_confirmation e where e.slice_id = s.id)
           order by s.consented_at`,
    ),
  )
  const today = clock().today()
  let changed = 0
  let refused = 0
  for (const s of consented) {
    const consentedAt = toIso(s.consented_at) as string
    if (executionDeadline(consentedAt, 'US') >= today) continue
    const r = await failExecution({ sliceId: s.id }, { ...jobActor('execution_window'), idempotencyKey: `job:execution_window:${s.id}` })
    if (r.status === 'ok') changed++
    else {
      refused++
      log.warn('transfers.job.execution_window.refused', { sliceId: s.id, code: r.status === 'refused' ? r.code : r.status })
    }
  }
  return summary('execution_window', consented.length, changed, refused)
}

/* 20 §3's clocks. `due` is computed in TypeScript with the business-day calendar
   (domain/clock, TR/US holidays); the breach row is written once per subject and SLA. */
const SLA_RULES = [
  { sla: 'attested_5bd', subject: 'listing', from: 'intake_at', done: 'attested_at', bd: 5 },
  { sla: 'kyb_cleared_5bd', subject: 'listing', from: 'attested_at', done: 'kyb_cleared_at', bd: 5 },
  { sla: 'consent_precheck_same_day', subject: 'listing', from: 'kyb_cleared_at', done: 'consent_precheck_at', bd: 0 },
  { sla: 'execution_10bd', subject: 'slice', from: 'consented_at', done: 'executed_at', bd: 10 },
  { sla: 'print_2bd', subject: 'slice', from: 'settled_at', done: 'printed_at', bd: 2 },
] as const

export async function slaBreach(): Promise<JobSummary> {
  const now = clock().iso()
  const today = clock().today()
  let examined = 0
  let written = 0
  await withSession(JOB_CTX('sla_breach'), async (tx) => {
    for (const rule of SLA_RULES) {
      const table = rule.subject === 'listing' ? raw.raw('market.listing') : raw.raw('market.slice')
      const candidates = await rows<{ id: string; started: string | Date }>(
        tx,
        raw`select t.id, t.${raw.raw(rule.from)} as started from ${table} t
             where t.${raw.raw(rule.from)} is not null and t.${raw.raw(rule.done)} is null and t.exited_at is null
               and not exists (select 1 from market.sla_breach b where b.subject_ref = t.id and b.sla = ${rule.sla})`,
      )
      for (const c of candidates) {
        examined++
        const started = toIso(c.started) as string
        const dueDate = rule.bd === 0 ? started.slice(0, 10) : addBusinessDays(started.slice(0, 10), rule.bd, 'US')
        const dueAt = `${dueDate}T23:59:59.000Z`
        if (dueDate >= today || dueAt >= now) continue
        await rows(
          tx,
          raw`insert into market.sla_breach (subject_type, subject_ref, sla, due_at, note)
              values (${rule.subject}, ${c.id}::uuid, ${rule.sla}, ${dueAt}::timestamptz, ${`20 §3 clock ${rule.sla} missed`})`,
        )
        written++
      }
    }
  })
  return summary('sla_breach', examined, written, 0)
}

export async function settlementRun(): Promise<JobSummary> {
  const due = await withSession(JOB_CTX('settlement_run'), (tx) =>
    rows<{ id: string }>(
      tx,
      raw`select s.id from market.slice s join market.settlement st on st.slice_id = s.id
           where s.state = 'executed' and st.payout_at is null and st.refunded_at is null
             and (st.first_settlement_hold_until is null or st.first_settlement_hold_until <= ops.now())
           order by st.funds_collected_at`,
    ),
  )
  let changed = 0
  let refused = 0
  const codes: string[] = []
  for (const s of due) {
    const r = await settle({ sliceId: s.id }, { ...jobActor('settlement_run'), idempotencyKey: `job:settlement_run:${s.id}:${clock().today()}` })
    if (r.status === 'ok') changed++
    else {
      refused++
      if (r.status === 'refused') codes.push(r.code)
    }
  }
  return summary('settlement_run', due.length, changed, refused, { codes: codes.join(',') || null })
}

export async function recon(): Promise<JobSummary> {
  const r = await runRecon()
  const o = r.obligation
  return summary('recon', r.slices, r.runs, r.breaks, {
    blocked: r.blocked.join(',') || null,
    // The obligation leg (lane L10): statements judged and how, those still inside their period, executions with none.
    obligation: `judged ${o.judged} · pass ${o.pass} · warn ${o.warn} · break ${o.break} · unobserved ${o.unobserved} · currency ${o.currencyMismatch} · observing ${o.observing} · unstated ${o.unstated}`,
  })
}

export const TRANSFER_JOBS: Record<TransferJobKind, () => Promise<JobSummary>> = {
  transfer_by_expiry: transferByExpiry,
  attestation_repoll: attestationRepoll,
  payout_holds: payoutHolds,
  execution_window: executionWindow,
  sla_breach: slaBreach,
  settlement_run: settlementRun,
  recon,
}

/** The order the runner should take them in when several are due at one instant: holds
 *  release before the settlement run; expiry before the re-poll so an expired listing is
 *  not polled; the window before the SLA sweep; the reconciliation last, over the day's
 *  movements. */
export const TRANSFER_JOB_ORDER: readonly TransferJobKind[] = [
  'payout_holds',
  'transfer_by_expiry',
  'attestation_repoll',
  'execution_window',
  'sla_breach',
  'settlement_run',
  'recon',
]

export async function runTransferJob(kind: TransferJobKind): Promise<JobSummary> {
  return TRANSFER_JOBS[kind]()
}
