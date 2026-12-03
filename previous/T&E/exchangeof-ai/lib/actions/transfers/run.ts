/* One runner for every Transfers operation, so none of them can skip a step.

   COMMON.md §9 asks five things of a mutating action — guard first, zod at the boundary, a
   client idempotency key, an audit row, and errors logged with a code and never turned
   into an empty result. The form-facing half (session, zod) is in `./form.ts`; this is the
   half every caller shares, including a job and another package's action:

     · Invariant 23 — `actor.idempotencyKey` replays the stored response for 24 hours, keyed
       on (key, action, subject), so a double-submitted consent collects once;
     · a `TransferRefusal`, a database refusal (`market.refuse`, a named CHECK) or a mock
       processor refusal all become `refused` with the reason code and its corpus rule;
     · anything else is logged with its code and returned as `error`, never as success;
     · one audit row per operation, written AFTER the work committed, carrying the outcome.

   AND ONE REFUSAL BEFORE ALL OF IT (Wave 0 round 4, 24 Sep 2026; 08 §6). An impersonated
   actor (`actor.impersonatedBy`, ./actor.ts) is refused `impersonation_refused` here, first:
   before the idempotency replay, before the work opens a transaction, before any row is read
   or written. Every Transfers operation writes — a match, a consent, a collection, an
   execution, a payout, a refund, a signature, an evidence pack, a print, an exit — so there
   is no operation an impersonated session may run. Gating here rather than in each door means
   every caller meets it: this package's form actions (`runForm`), the desk's, the buyer's,
   the seller's and the index's doors that build an Actor from a session, and the provider's
   carve-out actions. The refusal is audited under the operation's own action and subject, in
   the chain it would have joined, with `impersonatedBy` naming the administrator — and every
   other row this runner writes carries the same stamp whenever the actor has one.

   Not `"use server"` — the doors are the form actions, which assert permissions first. */
import { InvoiceCurrencyError, PayoutRefusedError } from '@/adapters/errors'
import { LedgerError } from '@/lib/ledger'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'
import { reasonOf, type AuditIntentLike } from '@/lib/actions/lifecycle/types'
import { actorHoldRefusal, IMPERSONATION_REFUSED, isImpersonated, type Actor } from './actor'
import { failed, refused, TransferRefusal, type TransferState } from './state'

export interface OperationSpec {
  /** The `audit_event.action` (catalogue in domain/audit/actions.ts). */
  action: string
  actor: Actor
  /** `slice:<id>` — the subject; part of the idempotency key. */
  resource: string
  /** Which tenant chain the audit row joins. Defaults to the actor's org. */
  auditTenantId?: string | null
}

export interface OperationHelpers {
  /** Audit rows from inner steps (transitions), written after the outer commit. */
  sink: AuditIntentLike[]
  /** Set the chain the operation's own audit row joins, once the subject is loaded. */
  setAuditTenant: (tenantId: string | null) => void
  /** Round 4 · Part 2 (L-TRANSFERS): add facts to the operation's OWN audit row — why a standing
   *  carve-out did not cover a slice, which settled price a re-freeze replaced. Written only when
   *  the operation's row is (never on a replay); `outcome`, `code` and `actor` always win. */
  note: (meta: AuditMeta) => void
}

const PAYOUT_REASON: Record<string, string> = {
  past_deadline: 'payout_past_deadline',
  hold_active: 'payout_held',
  already_paid: 'already_paid_out',
  refunded: 'state_mismatch',
  unknown_payment: 'settlement_missing',
}

/** Lift any refusal-shaped error into a refused state; null when it is a real error. */
export function refusalOf<T>(e: unknown): TransferState<T> | null {
  if (e instanceof TransferRefusal) return refused(e.code, e.detail)
  if (e instanceof PayoutRefusedError) return refused(PAYOUT_REASON[e.code] ?? 'state_mismatch', e.message)
  if (e instanceof InvoiceCurrencyError) return refused('invoice_currency_refused', e.message)
  if (e instanceof LedgerError) return refused(e.code === 'ledger_currency_mixed' ? 'ledger_unbalanced' : 'ledger_unbalanced', e.message)
  const db = reasonOf(e)
  if (db) return refused(db.code, db.detail)
  return null
}

type AuditMeta = Record<string, string | number | boolean | null>

/** The administrator behind an impersonated actor, added LAST so no inner detail can
 *  overwrite it; a person's own session and a job write exactly the detail they always did. */
function stamped(actor: Actor, meta: AuditMeta | undefined): AuditMeta | undefined {
  const by = actor.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

/** W2-L1 (F1): the grants an owner acted under (`sign`, `buy`), on the operation's own row, so the
 *  chain says the act rode on an owner's grant rather than an officer seat. Absent for everyone
 *  else — a person's officer seat and a job write exactly the detail they always did. */
function granted(actor: Actor, meta: AuditMeta | undefined): AuditMeta | undefined {
  const g = actor.grants ?? []
  return g.length === 0 ? meta : { ...(meta ?? {}), grants: [...g].sort().join(',') }
}

/**
 * The answer an impersonated actor gets from every Transfers operation: `impersonation_refused`
 * with its corpus rule, and ONE audit row — the operation's own action and subject, in the chain
 * it would have joined, naming the administrator. Nothing is read, locked, replayed or written
 * before it. `operation()` calls it first; a core function that reads before opening its
 * operation (`acceptQuoteAndMatch`) calls it before that read.
 */
export async function refuseImpersonation<T>(spec: OperationSpec): Promise<TransferState<T>> {
  const state = refused<T>(IMPERSONATION_REFUSED)
  const ref = await writeAudit({
    tenantId: spec.auditTenantId ?? spec.actor.tenantId,
    actorUserId: spec.actor.userId,
    actorRole: spec.actor.role,
    action: spec.action,
    resource: spec.resource,
    ip: spec.actor.ip ?? null,
    meta: stamped(spec.actor, { outcome: 'refused', code: IMPERSONATION_REFUSED, actor: 'person' }),
  })
  return ref ? ({ ...state, ref } as TransferState<T>) : state
}

export async function operation<T>(
  spec: OperationSpec,
  fn: (h: OperationHelpers) => Promise<TransferState<T>>,
): Promise<TransferState<T>> {
  if (isImpersonated(spec.actor)) return refuseImpersonation<T>(spec)
  const held = actorHoldRefusal(spec.actor)
  if (held) {
    const state = refused<T>(held)
    const ref = await writeAudit({
      tenantId: spec.auditTenantId ?? spec.actor.tenantId,
      actorUserId: spec.actor.userId,
      actorRole: spec.actor.role,
      action: spec.action,
      resource: spec.resource,
      ip: spec.actor.ip ?? null,
      meta: stamped(spec.actor, { outcome: 'refused', code: held, actor: 'person' }),
    })
    return ref ? ({ ...state, ref } as TransferState<T>) : state
  }

  const sink: AuditIntentLike[] = []
  let auditTenant: string | null = spec.auditTenantId ?? spec.actor.tenantId
  let noted: AuditMeta = {}
  const helpers: OperationHelpers = {
    sink,
    setAuditTenant: (t) => (auditTenant = spec.actor.tenantId ?? t),
    note: (meta) => (noted = { ...noted, ...meta }),
  }

  const work = async (): Promise<TransferState<T>> => {
    try {
      return await fn(helpers)
    } catch (e) {
      const r = refusalOf<T>(e)
      if (r) return r
      const cause = (e as { cause?: { message?: string; code?: string } } | null)?.cause
      log.error('transfers.operation.failed', {
        action: spec.action,
        resource: spec.resource,
        error: e,
        cause: cause?.message ?? null,
        pg: cause?.code ?? null,
      })
      return failed<T>('action_failed')
    }
  }

  let state: TransferState<T>
  let replayed = false
  if (spec.actor.idempotencyKey) {
    const scope = spec.actor.tenantId ?? spec.actor.userId
    const out = await withIdempotency(
      `${spec.actor.idempotencyKey}:${spec.action}:${spec.resource}`,
      spec.action,
      work,
      scope ? { id: scope, tenantId: spec.actor.tenantId } : null,
    )
    state = out.value
    replayed = out.replayed
  } else {
    state = await work()
  }
  if (replayed) return state

  for (const intent of sink) await writeAudit({ ...intent, meta: stamped(spec.actor, intent.meta) })
  const ref = await writeAudit({
    tenantId: auditTenant,
    actorUserId: spec.actor.userId,
    actorRole: spec.actor.role,
    action: spec.action,
    resource: spec.resource,
    ip: spec.actor.ip ?? null,
    meta: granted(spec.actor, stamped(spec.actor, {
      ...noted,
      outcome: state.status,
      code: state.status === 'ok' || state.status === 'refused' || state.status === 'error' ? state.code : null,
      actor: spec.actor.userId ? 'person' : (spec.actor.idempotencyKey ?? 'job'),
    })),
  })
  if ((state.status === 'ok' || state.status === 'refused' || state.status === 'error') && ref) {
    return { ...state, ref } as TransferState<T>
  }
  return state
}
