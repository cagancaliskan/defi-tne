/* The attestation re-poll. 08 §2.5; 19 §2; 20 §8 threat A1; Invariant 6.

   A1 is the threat where a seller lists capacity it has already spent: the attestation was
   true when it was taken and is not true now. The corpus answers it with frequency, not
   with a stronger single check — poll at listing, at match, at the consent request, and
   every 24 hours (the `attestation_repoll` job in `lib/jobs/transfers.ts`) — and with the
   rule that a poll older than 24 hours does not count at all. This writes the row;
   `market.has_fresh_attestation()` reads it with the 24-hour window.

   WHO MAY WRITE IT. The attestation is the PROVIDER's statement about the commitment
   (08 §2.5, 19 §2), so the row is the broker's to record and never the tenant's to author:
   a seller that can insert `result = 'ok'` is a seller answering the question `g_attested`
   and `g_listed` ask about it. `db/migrations/0031_attestation_poll_is_the_brokers.sql`
   takes app_tenant's INSERT away, and `recordAttestationPoll` below is the one writer in
   the application. It stores exactly what the adapter returned — the caller chooses
   nothing, not the result, not the strength, not the instant.

   Two shapes, because of one lock. Where the move is already the broker's own transaction
   (`transfers/core/*`, the desk, the jobs) the poll joins it and stays atomic with the
   move. Where the seller drives its own listing (the wizard, and `transition()` entering
   `listed` — Invariant 10 keeps `listing.transition.*` with the seller), the broker
   records the poll in a session of its own that COMMITS FIRST: an app_staff INSERT here
   needs FOR KEY SHARE on `market.listing` through the foreign key, and the seller's
   transaction holding `FOR UPDATE` on that row would block it. The guards then read a
   committed row, with the same query as before.

   The commitment ref handed to the adapter is `register.commitment.id` (the seed arms
   `mock.attestation` under the same string). The adapter never sees a credential: the poll
   names a `secret_name` pointer and nothing else (Invariant 1).

   What this function does NOT do is suspend anyone. A failed poll at a transition simply
   leaves the guard to refuse (`attestation_stale`); the SUSPENSION that 08 §2.5 attaches
   to a hard fail is the 24-hour job's decision (`suspendOnHardFail`), because it is a
   sanction step against the seller and the job is where the ladder is walked. */
import { dec, type Decimal } from '@/domain/decimal'
import { adapters } from '@/adapters'
import { log } from '@/lib/log'
import { asStaff } from '@/lib/queries/auth/sql'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'

export interface RepollOutcome {
  polled: boolean
  result: 'ok' | 'fail'
  status: string
  strength: 'strong' | 'weak'
  remainingUnits: string | null
  sellerTenantId: string | null
}

/** What the Attestation adapter said, in the shape `market.attestation_poll` stores. It is
 *  built from a snapshot by `readingOf` and by nothing else: no call site composes one. */
export interface AttestationReading {
  polledAt: string
  strength: 'strong' | 'weak'
  remainingUnits: string | null
  result: 'ok' | 'fail'
  raw: Record<string, unknown>
}

/** The snapshot `adapters.attestation.poll()` returns, restated structurally. */
export interface AttestationSnapshotRead {
  polledAt: string
  strength: 'strong' | 'weak'
  remaining?: Decimal
  result: 'ok' | 'fail'
  raw: Record<string, unknown>
  status: string
}

/** The adapter's answer, and only the adapter's answer. */
export function readingOf(snap: AttestationSnapshotRead): AttestationReading {
  return {
    polledAt: snap.polledAt,
    strength: snap.strength,
    remainingUnits: snap.remaining ? dec(snap.remaining).toDP(6).toString() : null,
    result: snap.result,
    raw: snap.raw,
  }
}

/**
 * Write one `market.attestation_poll` row and stamp the listing's two attestation columns,
 * as the broker. `tx` is joined only when it is already an app_staff transaction; without
 * it the broker opens its own session and commits, which is what a tenant-driven move
 * needs (see the header). A tenant transaction passed here is refused by the grant (42501),
 * which is the point.
 */
export async function recordAttestationPoll(listingId: string, reading: AttestationReading, tx?: Tx): Promise<void> {
  const write = async (t: Tx): Promise<void> => {
    await rows(
      t,
      raw`insert into market.attestation_poll (listing_id, polled_at, strength, remaining_units, result, raw)
          values (${listingId}::uuid, ${reading.polledAt}::timestamptz, ${reading.strength}::market.attestation_strength,
                  ${reading.remainingUnits}::numeric, ${reading.result}, ${JSON.stringify(reading.raw)}::jsonb)`,
    )
    await rows(
      t,
      raw`update market.listing
             set attestation_polled_at = ${reading.polledAt}::timestamptz,
                 attestation_strength = ${reading.strength}::market.attestation_strength
           where id = ${listingId}::uuid`,
    )
  }
  if (tx) return write(tx)
  await asStaff(null, write)
}

/** Ask the provider's read-only surface about the commitment behind `listingId`. Reads
 *  only — `tx` may be any session that can see the listing. */
async function pollFor(tx: Tx, listingId: string): Promise<{ reading: AttestationReading; status: string; sellerTenantId: string } | null> {
  const l = await one<{ tenant_id: string; commitment_id: string; secret_name: string | null }>(
    tx,
    raw`select l.tenant_id, l.commitment_id, pa.secret_name
          from market.listing l
          join register.commitment c on c.id = l.commitment_id
          left join register.provider_account pa on pa.id = c.provider_account_id
         where l.id = ${listingId}::uuid`,
  )
  if (!l) return null

  const a = await adapters()
  const snap = await a.attestation.poll(l.commitment_id, l.secret_name)
  return {
    reading: readingOf({ ...snap, raw: { status: snap.status, commitmentRef: snap.commitmentRef, ...snap.raw } }),
    status: snap.status,
    sellerTenantId: l.tenant_id,
  }
}

function outcomeOf(r: { reading: AttestationReading; status: string; sellerTenantId: string }): RepollOutcome {
  return {
    polled: true,
    result: r.reading.result,
    status: r.status,
    strength: r.reading.strength,
    remainingUnits: r.reading.remainingUnits,
    sellerTenantId: r.sellerTenantId,
  }
}

const NOT_POLLED: RepollOutcome = { polled: false, result: 'fail', status: 'not_found', strength: 'weak', remainingUnits: null, sellerTenantId: null }

/**
 * Poll the provider and record the row on `tx` — for a caller whose transaction is already
 * the broker's (app_staff). `transfers/core/match.ts`, the desk's moves and
 * `lib/jobs/transfers.ts` are those callers.
 */
export async function repollAttestation(tx: Tx, listingId: string): Promise<RepollOutcome> {
  const polled = await pollFor(tx, listingId)
  if (!polled) return NOT_POLLED
  await recordAttestationPoll(listingId, polled.reading, tx)
  if (polled.reading.result === 'fail') log.warn('transfers.attestation.poll_failed', { listingId, status: polled.status })
  return outcomeOf(polled)
}

/**
 * The same poll for a move a TENANT session drives: the broker reads, polls and records in
 * its own transaction, which commits before the caller locks the listing. Used by
 * `transition()` (entering `listed`) and by the seller's wizard.
 */
export async function repollAttestationAsBroker(kind: 'listing' | 'slice', id: string): Promise<RepollOutcome> {
  return asStaff(null, async (tx) => {
    const listingId = kind === 'listing' ? id : await listingOfSlice(tx, id)
    if (!listingId) return NOT_POLLED
    return repollAttestation(tx, listingId)
  })
}

async function listingOfSlice(tx: Tx, sliceId: string): Promise<string | null> {
  const row = await one<{ listing_id: string }>(tx, raw`select listing_id from market.slice where id = ${sliceId}::uuid`)
  return row?.listing_id ?? null
}

/** 08 §2.5: "a hard failure suspends the seller's listings within one cycle". The ladder
 *  step is the mechanism — `market.seller_is_suspended()` reads it, so `g_listed` and
 *  `createMatch` refuse without anyone remembering to act on the poll. One open suspension
 *  per seller is enough; a second failed poll does not stack another. */
export async function suspendOnHardFail(tx: Tx, sellerTenantId: string, listingId: string, status: string): Promise<boolean> {
  const open = await one<{ id: string }>(
    tx,
    raw`select id from compliance.sanction_event
         where tenant_id = ${sellerTenantId}::uuid and lifted_at is null and step in ('suspended', 'delisted') limit 1`,
  )
  if (open) return false
  await rows(
    tx,
    raw`insert into compliance.sanction_event (tenant_id, step, trigger, evidence, at)
        values (${sellerTenantId}::uuid, 'suspended', 'attestation_hard_fail',
                ${JSON.stringify({ listingId, status, rule: '08 §2.5' })}::jsonb, ops.now())`,
  )
  log.warn('transfers.attestation.suspended', { listingId, sellerTenantId })
  return true
}
