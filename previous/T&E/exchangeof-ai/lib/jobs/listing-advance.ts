/* The held-offer job — `listing_advance`, hourly (Round 3 · Stage 4, plan 3b; founder, 9 Oct 2026:
   "mostly full-autonomous"). Migration 1004 gives it its job-kind slot.

   An offer that stopped on its way to the market used to stay where it stopped until somebody
   moved it by hand. Selling is now one screen (lane B's `sellAction`): the offer is created at
   once and every hold that a person later clears simply parks it —
     · the seller's KYB tier or trusted payout account (g_kyb), raised or added by compliance;
     · the amber low-price review (g_listed: `amber_review_pending`), approved by compliance;
     · the source declaration's review (0402 g_listed: `provenance_review_pending`), cleared by
       compliance;
     · the desk's attestation (lane B's `held_for_desk`): the desk moves the offer out of
       `intake` itself (`attestListingAction`), and this job takes it on from `attested`.
   Nothing told the offer when its hold cleared. This job does: every run it looks at each offer
   past `intake` and short of `listed` and calls `advanceListing` (lib/actions/market-seller/
   advance.ts) for the ones that can now go all the way — through P5-E's transition service
   (ADR-01), which runs every guard again, re-polls the provider on entering `listed` (20 §8 A1),
   and writes one `listing.transition.<to>` audit row per move: the per-listing audit.

   IT REFUSES NOTHING. Before it moves an offer it asks the guards of EVERY remaining step
   (`preflight`, lib/actions/lifecycle/guards.ts: read-only, nothing locked, nothing written).
   An offer that still waits on anything is left exactly where it is and counted under the code
   it waits on — no transition is attempted, so no refusal row is written and nothing is
   rejected. Only the fresh-poll condition of `listed` is not asked in advance: the transition
   re-polls the provider itself. So a move is attempted only when the database is expected to
   allow it; an attempt that is still held (the re-poll came back stale, or a race) is logged
   once, in that run, with its code, and tried again only on a later run. `advanceListing` can
   reject only on a terminal refusal, and every terminal condition is among those asked first.

   What it does NOT touch: an offer at `intake` (the seller's own flow, and the desk, own it — a
   job attesting an offer would be the desk's act without the desk); an offer whose transfer-by
   date has passed (`transfer_by_expiry` owns endings); an exited offer.

   THE INDEX HOLD'S RELEASE rides on the same run (1004 §3, the simplest home the plan allowed):
   a print of an offer made on an unverified commitment (`market.listing.commitment_check =
   'auto'`, 0402) is held out of the series inputs at the print (1004 §2); once a person has
   verified that commitment, `index.release_commitment_holds()` lifts the hold. It runs in an
   app_index session — the index's own rows written by the index's own role (ADR-03) — and each
   row it touches gets its own `index.reference.release` audit row, reason
   `commitment_verified`.

   Idempotent: a second run in the same instant finds the moved offers at `listed` (out of the
   candidate set) and the released rows no longer held. Business time from `clock()` (rule 4). */
import type { ListingState } from '@/domain/enums'
import type { GuardResult } from '@/domain/lifecycle'
import { clock } from '@/lib/clock'
import { withSession } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { GUARD_REASON, preflight } from '@/lib/actions/lifecycle/guards'
import type { TransitionCtx } from '@/lib/actions/lifecycle/types'
import { advanceListing } from '@/lib/actions/market-seller/advance'
import { jobActor, systemCtx } from '@/lib/actions/transfers/actor'
import { tellFollowers } from '@/lib/market/wants'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asIndex } from '@/lib/queries/index/sql'
import { raw, rows } from '@/lib/queries/transfers/sql'

/** The chain `advanceListing` walks (advance.ts `CHAIN`). */
const CHAIN: readonly ListingState[] = ['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed']

/** The states this job takes an offer on from: past `intake`, short of `listed`. */
export const ADVANCE_FROM: readonly ListingState[] = ['attested', 'kyb_cleared', 'consent_precheck']

/** At most this many offers MOVED per run; the rest wait for the next hour. */
export const ADVANCE_BATCH = 200

/** How many offers one read pages over. Offers that still wait are passed over, never counted
 *  against ADVANCE_BATCH, so a backlog of old waiting offers cannot starve a newer cleared one. */
const ADVANCE_PAGE = 200

/** The steps left between `state` and `listed`, in order. Empty for a state the job never
 *  takes an offer on from. Pure. */
export function stepsAfter(state: ListingState): ListingState[] {
  if (!ADVANCE_FROM.includes(state)) return []
  return CHAIN.slice(CHAIN.indexOf(state) + 1)
}

/** The reason code a guard result carries — its own, else the catalogue's (guards.ts
 *  `firstFailure`). */
function codeOf(r: GuardResult): string {
  return r.reasonCode ?? GUARD_REASON[r.guard] ?? 'guard_unknown'
}

/**
 * What the offer still waits on: the first failing guard over the remaining steps, in chain
 * order, or null when every step would pass. The fresh-poll condition of `listed` is left out
 * — the transition re-polls the provider on entering `listed` (20 §8 A1), so a poll that is
 * merely old is not a hold. Pure.
 */
export function heldOn(steps: readonly { to: ListingState; results: readonly GuardResult[] }[]): { to: ListingState; code: string } | null {
  for (const step of steps) {
    for (const r of step.results) {
      if (r.passed) continue
      const code = codeOf(r)
      if (step.to === 'listed' && code === 'attestation_stale') continue
      return { to: step.to, code }
    }
  }
  return null
}

export type ListingAdvanceSummary = {
  kind: 'listing_advance'
  at: string
  /** Offers looked at (past intake, short of listed, transfer-by not passed). */
  examined: number
  /** Offers that reached `listed` this run. */
  changed: number
  detail: {
    /** Offers left alone, by the code each still waits on. */
    waiting: Record<string, number>
    /** Moves attempted that the transition service still held (logged once each). */
    stillHeld: number
    /** Moves that ended otherwise (a race ended in `rejected`, or an error). */
    other: number
    /** Index prints whose commitment hold was lifted this run (1004 §3). */
    released: number
    /** …of which still held for the outlier band. */
    releasedStillHeld: number
  }
}

/** The platform's database context for this job: the broker (`app_staff`), no person, and NO
 *  idempotency key — a key would replay a held move's stored answer for 24 hours, and the
 *  point of the job is to try again once the hold has cleared. The transition service is
 *  idempotent on its own (`alreadyThere`). */
function jobCtx(): TransitionCtx {
  return { ...systemCtx(jobActor('listing_advance')), idempotencyKey: undefined }
}

type Candidate = { id: string; state: ListingState; wait: { to: ListingState; code: string } | null }
type Row = { id: string; state: ListingState; intake_at: string }
type Cursor = { at: string; id: string }

/** Every offer past `intake` and short of `listed`, oldest first, read a page at a time (one
 *  session per page) and asked its guards (read-only). Stops once ADVANCE_BATCH offers that can
 *  move are found: the waiting ones before them are all examined and counted, so however many
 *  wait, every offer that has cleared is reached. */
async function candidates(ctx: TransitionCtx): Promise<Candidate[]> {
  const today = clock().today()
  const out: Candidate[] = []
  let movable = 0
  let after: Cursor | null = null
  for (;;) {
    const cursor: Cursor | null = after
    const page: { examined: Candidate[]; last: Row | null } = await withSession(ctx, async (tx) => {
      const found: Row[] = await rows<Row>(
        tx,
        raw`select l.id::text as id, l.state::text as state, l.intake_at::text as intake_at
              from market.listing l
             where l.state in ('attested', 'kyb_cleared', 'consent_precheck')
               and (l.transfer_by is null or l.transfer_by >= ${today}::date)
               ${cursor ? raw`and (l.intake_at, l.id) > (${cursor.at}::timestamptz, ${cursor.id}::uuid)` : raw``}
             order by l.intake_at, l.id
             limit ${ADVANCE_PAGE}`,
      )
      const examined: Candidate[] = []
      for (const c of found) {
        const steps: { to: ListingState; results: GuardResult[] }[] = []
        for (const to of stepsAfter(c.state)) steps.push({ to, results: await preflight(tx, 'listing', c.id, to, null) })
        examined.push({ id: c.id, state: c.state, wait: heldOn(steps) })
      }
      return { examined, last: found.length === ADVANCE_PAGE ? found[found.length - 1] : null }
    })
    for (const c of page.examined) {
      if (movable >= ADVANCE_BATCH) return out
      out.push(c)
      if (!c.wait) movable++
    }
    if (!page.last || movable >= ADVANCE_BATCH) return out
    after = { at: page.last.intake_at, id: page.last.id }
  }
}

/** 1004 §3: lift the commitment hold of every print whose commitment is now verified. */
async function releaseCommitmentHolds(): Promise<{ released: number; stillHeld: number }> {
  const touched = await asIndex(null, (tx) =>
    rows<{ reference_id: string; still_held: boolean }>(
      tx,
      raw`select reference_id::text as reference_id, still_held from index.release_commitment_holds()`,
    ),
  )
  for (const t of touched) {
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      actorRole: null,
      action: 'index.reference.release',
      resource: `market_reference:${t.reference_id}`,
      meta: { reason: 'commitment_verified', still_held: t.still_held },
    })
  }
  return { released: touched.length, stillHeld: touched.filter((t) => t.still_held).length }
}

export async function listingAdvance(): Promise<ListingAdvanceSummary> {
  const ctx = jobCtx()
  const found = await candidates(ctx)
  const waiting: Record<string, number> = {}
  let changed = 0
  let stillHeld = 0
  let other = 0

  for (const c of found) {
    if (c.wait) {
      waiting[c.wait.code] = (waiting[c.wait.code] ?? 0) + 1
      continue
    }
    try {
      const out = await advanceListing(c.id, c.state, ctx)
      if (out.kind === 'listed') {
        changed++
        // Stage 6 (0915): an offer first held (desk, amber or source-declaration review) is listed
        // here, not by the wizard — so this is the moment its buyers are told. The job runs outside
        // a request (no `after`), so the matcher is called directly; it never throws, and with no
        // actor it falls back to the lister, who is still never told.
        await tellFollowers({ kind: 'offered', listingId: c.id })
      } else if (out.kind === 'held') {
        stillHeld++
        log.info('jobs.listing_advance.held', { listingId: c.id, from: c.state, state: out.state, code: out.code })
      } else {
        other++
        log.warn('jobs.listing_advance.not_listed', { listingId: c.id, from: c.state, outcome: out.kind, state: out.state })
      }
    } catch (e) {
      other++
      log.error('jobs.listing_advance.failed', { listingId: c.id, error: e })
    }
  }

  const index = await releaseCommitmentHolds()

  return {
    kind: 'listing_advance',
    at: clock().iso(),
    examined: found.length,
    changed,
    detail: { waiting, stillHeld, other, released: index.released, releasedStillHeld: index.stillHeld },
  }
}
