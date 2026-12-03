/* The one shape every desk Server Action returns. Mirrors components/auth/action-state.ts
   (COMMON.md §9) but typed against the desk refusal catalogue and owned here. */
import type { DeskRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

/* WHAT THE PERSON TYPED.

   React 19 resets a <form> on every submit, unconditionally. Nothing here echoed the
   submitted values back, so a refusal silently wiped the answers: a desk operator who typed
   a recovery amount, a currency, a date and an evidence URI and met `evidence_required` got
   four empty boxes and had to type all of it again from memory. Every non-ok state now
   carries the sanitised input, and each control reads its own value back through
   `fieldValue`. The boxes are the reader's work; the product does not get to throw it away
   because the server said no. */
export type SubmittedValues = Readonly<Record<string, string>>

/* A refusal's code is usually this package's own `DeskRefusalCode`, but a desk action that
   calls through to P5-E's `transition()` (lib/actions/lifecycle/transition.ts) surfaces
   ITS reason catalogue too (`attestation_stale`, `kyb_failed`, …) — the same widened-string
   pattern `lib/actions/lifecycle/types.ts`'s own `ReasonCode` already uses, so a lifecycle
   refusal renders through the same `<Refusal>` without a cast that lies about the type. */
export type AnyRefusalCode = DeskRefusalCode | (string & {})

export type DeskActionState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors; readonly values?: SubmittedValues }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string; readonly values?: SubmittedValues }
  | { readonly status: 'refused'; readonly code: AnyRefusalCode; readonly ref?: string; readonly detail?: string; readonly values?: SubmittedValues }

export const IDLE: DeskActionState = { status: 'idle' }

export function ok(code?: string, ref?: string): DeskActionState {
  return { status: 'ok', code, ref }
}
export function invalid(fields: FieldErrors, values?: SubmittedValues): DeskActionState {
  return { status: 'invalid', fields, values }
}
export function failed(code: string, ref?: string, values?: SubmittedValues): DeskActionState {
  return { status: 'error', code, ref, values }
}
export function refused(code: AnyRefusalCode, ref?: string, detail?: string, values?: SubmittedValues): DeskActionState {
  return { status: 'refused', code, ref, detail, values }
}
export function fieldError(state: DeskActionState, name: string): string | undefined {
  return state.status === 'invalid' ? state.fields[name] : undefined
}

/** What this control held when the form was submitted, so it can be put back. `undefined`
 *  on `idle` and on `ok` — a fresh form and a committed one both start empty. */
export function fieldValue(state: DeskActionState, name: string): string | undefined {
  return state.status === 'invalid' || state.status === 'refused' || state.status === 'error' ? state.values?.[name] : undefined
}

/** True when this checkbox was ticked on the submit that came back non-ok. */
export function fieldChecked(state: DeskActionState, name: string): boolean {
  return fieldValue(state, name) !== undefined
}
