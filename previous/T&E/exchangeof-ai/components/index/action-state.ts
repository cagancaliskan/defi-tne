/* The one shape every index Server Action returns. Mirrors components/auth/action-state.ts
   (COMMON.md §9): refusal is not error, both carry a code and the audit row id. */
import type { IndexRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

export type IndexActionState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: IndexRefusalCode; readonly ref?: string; readonly detail?: string }

export const IDLE: IndexActionState = { status: 'idle' }

export function ok(code?: string, ref?: string): IndexActionState {
  return { status: 'ok', code, ref }
}
export function invalid(fields: FieldErrors): IndexActionState {
  return { status: 'invalid', fields }
}
export function failed(code: string, ref?: string): IndexActionState {
  return { status: 'error', code, ref }
}
export function refused(code: IndexRefusalCode, ref?: string, detail?: string): IndexActionState {
  return { status: 'refused', code, ref, detail }
}
