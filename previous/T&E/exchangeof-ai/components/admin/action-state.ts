/* The one shape every admin Server Action returns. Mirrors components/desk/action-state.ts
   (COMMON.md §9) but typed against the admin refusal catalogue and owned here. */
import type { AdminRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

export type AnyRefusalCode = AdminRefusalCode | (string & {})

export type AdminActionState =
  | { readonly status: 'idle' }
  /** `value`: something the reader asked to see — the one address `revealEmailAction` reads
   *  (LP-3). It is returned once and never stored: that action's `persist` drops it. */
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string; readonly value?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: AnyRefusalCode; readonly ref?: string; readonly detail?: string }

export const IDLE: AdminActionState = { status: 'idle' }

export function ok(code?: string, ref?: string): AdminActionState {
  return { status: 'ok', code, ref }
}
export function invalid(fields: FieldErrors): AdminActionState {
  return { status: 'invalid', fields }
}
export function failed(code: string, ref?: string): AdminActionState {
  return { status: 'error', code, ref }
}
export function refused(code: AnyRefusalCode, ref?: string, detail?: string): AdminActionState {
  return { status: 'refused', code, ref, detail }
}
export function fieldError(state: AdminActionState, name: string): string | undefined {
  return state.status === 'invalid' ? state.fields[name] : undefined
}
