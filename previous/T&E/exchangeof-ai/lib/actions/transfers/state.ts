/* The shape every Transfers operation returns — to a Server Action form, to a job, to
   another package's action that calls the core function directly.

   Same four states as P2's `components/auth/action-state.ts` (COMMON.md §9): a REFUSAL is
   the rules working and carries a reason CODE plus the corpus rule from the one catalogue
   in `lib/actions/lifecycle/types.ts` (`REASON_RULES`) — so a refusal raised by the
   transition service, by a database trigger or by an operation's own pre-check renders
   the same `<Refusal reasonCode corpusRule>` and cannot describe one rule two ways. An
   ERROR is the system failing: logged with a code, never an empty result.

   Not `"use server"`: this module exports types and plain helpers. */
import { corpusRule, type TransitionResult } from '@/lib/actions/lifecycle/types'

export type TransferState<T = Record<string, string | number | boolean | null>> =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code: string; readonly ref?: string; readonly data?: T }
  | { readonly status: 'invalid'; readonly fields: Readonly<Record<string, string>> }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: string; readonly rule: string; readonly ref?: string; readonly detail?: string }

export const IDLE: TransferState = { status: 'idle' }

export function ok<T>(code: string, data?: T, ref?: string): TransferState<T> {
  return { status: 'ok', code, data, ref }
}

export function refused<T = never>(code: string, detail?: string, ref?: string): TransferState<T> {
  return { status: 'refused', code, rule: corpusRule(code), detail, ref }
}

export function failed<T = never>(code: string, ref?: string): TransferState<T> {
  return { status: 'error', code, ref }
}

export function invalid<T = never>(fields: Record<string, string>): TransferState<T> {
  return { status: 'invalid', fields }
}

/** A transition refusal as an operation refusal — the same code, the same rule. */
export function fromTransition<T = never>(r: Extract<TransitionResult, { ok: false }>): TransferState<T> {
  return { status: 'refused', code: r.reasonCode, rule: r.corpusRule, detail: r.detail }
}

/** Thrown inside an operation to stop it with a refusal (rolled back with the transaction). */
export class TransferRefusal extends Error {
  readonly code: string
  readonly detail?: string
  constructor(code: string, detail?: string) {
    super(code)
    this.name = 'TransferRefusal'
    this.code = code
    this.detail = detail
  }
}

export function isOk<T>(s: TransferState<T>): s is Extract<TransferState<T>, { status: 'ok' }> {
  return s.status === 'ok'
}
