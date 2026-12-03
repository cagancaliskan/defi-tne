/* THE transition service. ADR-01: one file performs every lifecycle move on
   `market.listing` and `market.slice`, and no other file in the application writes a
   `state` column. Every other package calls `transition(...)`.

   Why one file and not a method on each area:

     A state machine enforced in six places is six state machines. The matrix
     (`domain/lifecycle`), the guards (`./guards`), the DB trigger
     (`db/migrations/0007_market.sql`) and the audit row all have to agree about one move,
     and the only way to be sure they do is to have exactly one caller.

   What one call does, in order, inside one transaction:

     1. load the row FOR UPDATE — a guard read against an unlocked row is a guard read
        against a state that may already have changed;
     2. already at `to`? return `alreadyThere` — a double-click is one transition;
     3. is `from → to` in the matrix (`domain/lifecycle.canTransition`)? if not, REFUSE
        with `transition_not_in_matrix`, never an exception;
     4. re-poll the attestation where 20 §8 A1 requires it (entering `listed`, and at the
        consent request): "an attestation older than 24 hours is not an attestation". The
        poll row is the BROKER's (08 §2.5, 19 §2; 0031): on a broker session it joins this
        transaction, and on the seller's own move it is recorded by `app_staff` in its own
        session just before step 1 — the only step that happens outside the lock;
     5. run the TypeScript entry guards; every one of them, so the reader sees all the
        reasons and not only the first;
     6. UPDATE the state. The DB trigger runs the matrix and the guards AGAIN — this is
        not belt and braces, it is the authority: a refusal raised there is lifted back
        into the same `{reasonCode, corpusRule}` shape by `reasonOf()`;
     7. write `audit_event(action = '<kind>.transition.<to>')`, with the guard results and
        the reason in the detail;
     8. return `{ok, state, guardResults}` or `{ok:false, reasonCode, corpusRule}`.

   Idempotency (Invariant 23): `ctx.idempotencyKey` replays the stored result for 24 hours,
   so a retried form post cannot make a second move. The replay wraps the whole call.

   ADR-04 note: `opts.tx` joins a transaction the caller already opened, which is how
   `fundOnConsent` gets "consent instrument → collect → consented" to be atomic. When it is
   passed, THIS function does not commit — the caller's transaction does.

   NOT `"use server"`, deliberately. A `"use server"` export is a public RPC endpoint, and
   this function asserts no permission of its own — it enforces the lifecycle, not the
   permission matrix. The Server Actions in `lib/actions/transfers/**` are the doors: each
   one asserts its `slice.transition.<to>` permission (lib/auth/roles.ts) and then calls
   in here. Exporting this as an action would let any signed-in browser move any slice. */
import {
  gPrinted,
  printDeadline,
  canTransitionListing,
  canTransitionSlice,
  guardFor,
  LISTING_TRANSITIONS as LISTING_TRANSITION_TABLE,
  SLICE_TRANSITIONS as SLICE_TRANSITION_TABLE,
  type GuardResult,
} from '@/domain/lifecycle'
import { LISTING_STATE, SLICE_STATE, type ListingState, type SliceState } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'
import { inTx, raw, rows, toIso } from '@/lib/queries/transfers/sql'
import { repollAttestation, repollAttestationAsBroker } from '@/lib/actions/transfers/attestation'
import { firstFailure, listingGuards, loadListing, loadSlice, sliceGuards } from './guards'
import {
  corpusRule,
  reasonOf,
  transitionAuditAction,
  type AnyState,
  type LifecycleKind,
  type TransitionCtx,
  type TransitionOptions,
  type TransitionResult,
} from './types'

/** The states entering which 20 §8 A1 requires a fresh attestation poll. */
const REPOLL_ON: Partial<Record<LifecycleKind, readonly string[]>> = {
  listing: ['listed'],
  slice: ['consent_requested'],
}

function isKnownState(kind: LifecycleKind, to: string): boolean {
  return kind === 'listing'
    ? (LISTING_STATE as readonly string[]).includes(to)
    : (SLICE_STATE as readonly string[]).includes(to)
}

/**
 * Move one row to `to`. The only writer of `market.listing.state` and
 * `market.slice.state` in the application.
 */
export async function transition(
  kind: LifecycleKind,
  id: string,
  to: AnyState,
  ctx: TransitionCtx,
  opts: TransitionOptions = {},
): Promise<TransitionResult> {
  if (!isKnownState(kind, to)) {
    return refuse(kind, id, null, 'transition_not_in_matrix', [], `${to} is not a ${kind} state`)
  }

  const run = () => perform(kind, id, to, ctx, opts)

  // A transition that joins the caller's transaction cannot also take the idempotency
  // lock: `withIdempotency` opens its own session, and a nested independent transaction
  // would commit the replay row before the caller's work is known to have succeeded. The
  // caller (an action in lib/actions/transfers) holds the key for the whole unit of work
  // instead — which is the right granularity anyway: "collect and consent" is one intent.
  if (opts.tx || !ctx.idempotencyKey) return run()

  const scope = ctx.tenantId ?? ctx.userId
  const { value } = await withIdempotency(
    `${ctx.idempotencyKey}:${kind}:${id}:${to}`,
    transitionAuditAction(kind, to),
    run,
    scope ? { id: scope, tenantId: ctx.tenantId } : null,
  )
  return value
}

/** `transition('slice', …)` with the kind fixed — the form most callers want. */
export async function transitionSlice(
  id: string,
  to: SliceState,
  ctx: TransitionCtx,
  opts: TransitionOptions = {},
): Promise<TransitionResult> {
  return transition('slice', id, to, ctx, opts)
}

/** `transition('listing', …)` with the kind fixed. */
export async function transitionListing(
  id: string,
  to: ListingState,
  ctx: TransitionCtx,
  opts: TransitionOptions = {},
): Promise<TransitionResult> {
  return transition('listing', id, to, ctx, opts)
}

/* ── the body ────────────────────────────────────────────────────────────────────────── */

type AuditIntent = Parameters<typeof writeAudit>[0]

async function perform(
  kind: LifecycleKind,
  id: string,
  to: AnyState,
  ctx: TransitionCtx,
  opts: TransitionOptions,
): Promise<TransitionResult> {
  // Audit rows are written AFTER the transaction commits when this call owns it: an
  // `ok` row for a move whose COMMIT then failed (a deferred constraint) would be a record
  // of something that did not happen. A caller that passed `opts.tx` receives the intents
  // in `opts.auditSink` and writes them after its own commit; without a sink they are
  // written at once, which is the honest fallback for a refusal.
  const intents: AuditIntent[] = []

  // 4a — 20 §8 A1: the re-poll at listing, at match and at the consent request. The
  // attestation is the PROVIDER's statement (08 §2.5, 19 §2), so the row is the broker's:
  // app_tenant holds no INSERT on `market.attestation_poll` (0031). When the move is the
  // seller's own (Invariant 10 keeps `listing.transition.*` with the seller), the broker
  // records the poll in its own session, BEFORE step 1 takes `FOR UPDATE` on the listing —
  // an app_staff INSERT needs FOR KEY SHARE on that row through the foreign key and would
  // block on the lock. The poll is committed by the time the guards read it, which is what
  // they did before; a broker session does it inside the move instead (4b).
  const repollNeeded = !opts.skipRepoll && (REPOLL_ON[kind] ?? []).includes(to)
  const brokerSession = ctx.orgType === 'te_staff'
  if (repollNeeded && !brokerSession) {
    await repollAttestationAsBroker(kind, id).catch((e: unknown) => {
      // A poll that cannot run leaves the previous row in place; the guard then fails on
      // staleness, which is the honest outcome — never a silent pass.
      log.warn('transfers.attestation.repoll_failed', { kind, id, error: e })
    })
  }

  const result = await inTx(ctx, opts.tx, async (tx) => {
    if (kind === 'slice' && to === 'printed') return performPrint(tx, id, ctx, opts, intents)

    // 1 — the locked row.
    const row = kind === 'listing' ? await loadListing(tx, id) : await loadSlice(tx, id)
    if (!row) return refuse(kind, id, null, 'row_not_found', [], `no ${kind} ${id}`)
    const auditTenant = ctx.tenantId ?? row.tenant_id
    const auditIp = await ipForChain(tx, ctx, auditTenant)

    const from = row.state as AnyState

    // 2 — already there: one intent, one move.
    if (from === to) {
      return { ok: true as const, kind, id, state: to, guardResults: [], auditId: null, alreadyThere: true }
    }

    // 3 — the matrix. `domain/lifecycle` is the single source; the DB trigger reads the
    // same rows out of `market.{listing,slice}_transition`, seeded from it.
    const legal = kind === 'listing'
      ? canTransitionListing(from as ListingState, to as ListingState)
      : canTransitionSlice(from as SliceState, to as SliceState)
    if (!legal) {
      const code = kind === 'slice' && (['executed', 'settled', 'printed'] as string[]).includes(from)
        ? 'no_exit_after_executed'
        : (['rejected', 'withdrawn', 'expired', 'refused', 'refunded'] as string[]).includes(from)
          ? 'terminal_state'
          : 'transition_not_in_matrix'
      intents.push(auditIntent(ctx, auditTenant, auditIp, kind, id, to, 'refused', { from, to, reason: code }))
      return refuse(kind, id, from, code, [], `${from} → ${to}`)
    }

    // 4b — the broker's own move records the poll on THIS transaction, so the poll and the
    // move are one unit of work. A stale poll is not an attestation, and the poll row is
    // what the guard in step 5 (and the trigger in step 6) reads.
    if (repollNeeded && brokerSession) {
      const listingId = kind === 'listing' ? id : (row as { listing_id: string }).listing_id
      await repollAttestation(tx, listingId).catch((e: unknown) => {
        log.warn('transfers.attestation.repoll_failed', { listingId, error: e })
      })
    }

    // 5 — the TypeScript mirror of the guards. Every condition, not the first.
    const guardResults: GuardResult[] =
      kind === 'listing'
        ? await listingGuards(tx, row as never, to as ListingState, opts.reason)
        : await sliceGuards(tx, row as never, to as SliceState, ctx.role)

    const failure = firstFailure(guardResults)
    if (failure) {
      intents.push(auditIntent(ctx, auditTenant, auditIp, kind, id, to, 'refused', { from, to, reason: failure.code, guard_detail: failure.detail }))
      return refuse(kind, id, from, failure.code, guardResults, failure.detail)
    }

    // 6 — the write. The trigger is the authority and runs everything again. `state` and
    // `exit_reason` move in ONE statement: the `*_exit_reason_pairs` CHECK ties
    // exit_reason to exited_at, which the trigger stamps on the same row.
    const guardName = guardFor(
      kind === 'listing' ? LISTING_TRANSITION_TABLE : SLICE_TRANSITION_TABLE,
      from,
      to,
    )
    try {
      await rows(tx, raw`savepoint transition_write`)
      if (kind === 'listing') {
        await rows(tx, raw`update market.listing
                              set state = ${to}::market.listing_state,
                                  exit_reason = coalesce(${opts.reason ?? null}::text, exit_reason)
                            where id = ${id}::uuid`)
      } else {
        await rows(tx, raw`update market.slice
                              set state = ${to}::market.slice_state,
                                  exit_reason = coalesce(${opts.reason ?? null}::text, exit_reason)
                            where id = ${id}::uuid`)
      }
      await rows(tx, raw`release savepoint transition_write`)
    } catch (e) {
      const refusal = reasonOf(e)
      if (!refusal) throw e
      await rows(tx, raw`rollback to savepoint transition_write`)
      intents.push(auditIntent(ctx, auditTenant, auditIp, kind, id, to, 'refused', { from, to, reason: refusal.code, source: 'db_trigger' }))
      return refuse(kind, id, from, refusal.code, guardResults, refusal.detail)
    }

    // 7 — the audit row. `<kind>.transition.<to>`, with the guard names that passed.
    intents.push(
      auditIntent(ctx, auditTenant, auditIp, kind, id, to, 'ok', {
        from,
        to,
        guard: guardName,
        guards_passed: guardResults.length,
        ...(opts.reason ? { reason: opts.reason } : {}),
        ...(opts.payload ?? {}),
      }),
    )

    return { ok: true as const, kind, id, state: to, guardResults, auditId: null, alreadyThere: false }
  })

  if (opts.tx && opts.auditSink) {
    opts.auditSink.push(...intents)
    return result
  }
  let auditId: string | null = null
  for (const intent of intents) auditId = (await writeAudit(intent)) ?? auditId
  return result.ok ? { ...result, auditId } : result
}

/* `printed` is the one move made from the index side of the barrier (ADR-03). The index
   role cannot read `market.slice` (0012), so the row is read through
   `market.v_slice_for_index` — the window it is granted — and the move is made by
   `market.print()`, which verifies the pack, inserts the reference and moves the slice
   through the same trigger as every other transition. */
async function performPrint(
  tx: Parameters<Parameters<typeof inTx>[2]>[0],
  id: string,
  ctx: TransitionCtx,
  opts: TransitionOptions,
  intents: AuditIntent[],
): Promise<TransitionResult> {
  const view = (
    await rows<{ state: string; evidence_complete: boolean | null; settled_at: Date | string | null }>(
      tx,
      raw`select state::text as state, evidence_complete, settled_at from market.v_slice_for_index where slice_id = ${id}::uuid`,
    )
  )[0]
  if (!view) return refuse('slice', id, null, 'not_settled', [], 'the slice is not visible to the index as settled')
  if (view.state === 'printed') {
    return { ok: true as const, kind: 'slice', id, state: 'printed', guardResults: [], auditId: null, alreadyThere: true }
  }
  const settledAt = toIso(view.settled_at) ?? clock().iso()
  const guardResults = gPrinted({
    evidencePackComplete: view.evidence_complete === true,
    marketReferenceExists: true,
    actorRole: ctx.role ?? '',
    settledAt,
    printedAt: clock().iso(),
    deadline: printDeadline(settledAt, 'US'),
  })
  const failure = firstFailure(guardResults)
  const tenant = ctx.tenantId
  if (failure) {
    intents.push(auditIntent(ctx, tenant, ctx.ip ?? null, 'slice', id, 'printed', 'refused', { from: view.state, to: 'printed', reason: failure.code }))
    return refuse('slice', id, view.state as AnyState, failure.code, guardResults, failure.detail)
  }
  try {
    await rows(tx, raw`savepoint transition_write`)
    await rows(tx, raw`select market.print(${id}::uuid) as reference_id`)
    await rows(tx, raw`release savepoint transition_write`)
  } catch (e) {
    const refusal = reasonOf(e)
    if (!refusal) throw e
    await rows(tx, raw`rollback to savepoint transition_write`)
    intents.push(auditIntent(ctx, tenant, ctx.ip ?? null, 'slice', id, 'printed', 'refused', { from: view.state, to: 'printed', reason: refusal.code, source: 'market.print' }))
    return refuse('slice', id, view.state as AnyState, refusal.code, guardResults, refusal.detail)
  }
  intents.push(
    auditIntent(ctx, tenant, ctx.ip ?? null, 'slice', id, 'printed', 'ok', { from: view.state, to: 'printed', guard: 'g_printed', via: 'market.print', ...(opts.payload ?? {}) }),
  )
  return { ok: true as const, kind: 'slice', id, state: 'printed', guardResults, auditId: null, alreadyThere: false }
}

/* WHOSE ADDRESS GOES ON WHOSE CHAIN (SECURITY-R1 SEC-037, 25 Sep 2026).

   A transfer's rows go on the SELLER's chain (`auditTenant` above) whoever moved the slice —
   and every one of them carried the mover's address. So the desk's staff, the provider's consent
   authority and the buyer's officer left their network address in another company's audit
   trail, readable by that company and exported in its CSV, for ever (the chain is append-only).
   A row now carries an address only when the person is a member of the organisation whose chain
   it goes on: their own session's organisation (`ctx.tenantId`), or — when the move runs as the
   broker (`systemCtx`, no tenant) — a seat in that organisation, read on this transaction. Anyone
   else is still named (`actor_user_id`); their address stays in their own session and nowhere
   else. A membership read that fails answers "not a member": the private answer, never the
   leaking one. */
async function ipForChain(tx: Parameters<Parameters<typeof inTx>[2]>[0], ctx: TransitionCtx, chainTenant: string | null): Promise<string | null> {
  const ip = ctx.ip ?? null
  if (ip === null) return null
  if (ctx.tenantId !== null) return ctx.tenantId === chainTenant ? ip : null
  if (chainTenant === null || ctx.userId === null) return null
  try {
    await rows(tx, raw`savepoint audit_ip_member`)
    const found = await rows<{ member: boolean }>(
      tx,
      raw`select exists (select 1 from auth.member m where m.user_id = ${ctx.userId}::uuid and m.organization_id = ${chainTenant}::uuid) as member`,
    )
    await rows(tx, raw`release savepoint audit_ip_member`)
    return found[0]?.member === true ? ip : null
  } catch (e) {
    await rows(tx, raw`rollback to savepoint audit_ip_member`)
    log.warn('lifecycle.audit_ip.member_read_failed', { error: e })
    return null
  }
}

function refuse(
  kind: LifecycleKind,
  id: string,
  state: AnyState | null,
  reasonCode: string,
  guardResults: readonly GuardResult[],
  detail?: string,
): TransitionResult {
  return { ok: false, kind, id, state, reasonCode, corpusRule: corpusRule(reasonCode), guardResults, detail }
}

function auditIntent(
  ctx: TransitionCtx,
  tenantId: string | null,
  ip: string | null,
  kind: LifecycleKind,
  id: string,
  to: AnyState,
  outcome: 'ok' | 'refused',
  meta: Record<string, string | number | boolean | null>,
): AuditIntent {
  return {
    tenantId,
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: transitionAuditAction(kind, to),
    resource: `${kind}:${id}`,
    ip,
    meta: { outcome, ...meta },
  }
}
