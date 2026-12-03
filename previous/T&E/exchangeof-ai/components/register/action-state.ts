/* The one shape every Register Server Action returns. Same four states as P2's
   `components/auth/action-state.ts` (COMMON.md §9) with this area's refusal codes, so the
   two catalogues cannot bleed into each other: a refusal code a reader quotes back must
   resolve to exactly one corpus rule. */
import type { RegisterRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

export type RegisterState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string; readonly detail?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: RegisterRefusalCode; readonly ref?: string; readonly detail?: string }

export const IDLE: RegisterState = { status: 'idle' }

export function ok(code?: string, ref?: string, detail?: string): RegisterState {
  return { status: 'ok', code, ref, detail }
}

export function invalid(fields: FieldErrors): RegisterState {
  return { status: 'invalid', fields }
}

export function failed(code: string, ref?: string): RegisterState {
  return { status: 'error', code, ref }
}

export function refused(code: RegisterRefusalCode, ref?: string, detail?: string): RegisterState {
  return { status: 'refused', code, ref, detail }
}

export function fieldError(state: RegisterState, name: string): string | undefined {
  return state.status === 'invalid' ? state.fields[name] : undefined
}
