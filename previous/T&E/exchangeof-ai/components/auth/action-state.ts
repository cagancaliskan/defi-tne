/* The one shape every auth / onboarding Server Action returns.

   Rule (COMMON.md §9, mirroring İşler/LISEUP/management_app/lib/actions/arama.ts): an
   action never turns an error into an empty result. It returns one of four discriminated
   states, each carrying a CODE the caller can render and the audit row can quote. `ref` is
   the `audit_event` id, so a reader can quote the exact row back to us.

   `refused` is not `error`. A refusal is the product working — a rule the corpus wrote,
   applied — and it renders in --critical with its rule beside it. An error is the product
   failing. Collapsing the two is how a venue loses the ability to say no in public. */
import type { AuthRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

export type ActionState =
  | { readonly status: 'idle' }
  /** `to`: where the page goes next, when the action decided it (the sign-in landing). */
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string; readonly to?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: AuthRefusalCode; readonly ref?: string; readonly detail?: string }

export const IDLE: ActionState = { status: 'idle' }

export function ok(code?: string, ref?: string, to?: string): ActionState {
  return to === undefined ? { status: 'ok', code, ref } : { status: 'ok', code, ref, to }
}

export function invalid(fields: FieldErrors): ActionState {
  return { status: 'invalid', fields }
}

export function failed(code: string, ref?: string): ActionState {
  return { status: 'error', code, ref }
}

export function refused(code: AuthRefusalCode, ref?: string, detail?: string): ActionState {
  return { status: 'refused', code, ref, detail }
}

export function fieldError(state: ActionState, name: string): string | undefined {
  return state.status === 'invalid' ? state.fields[name] : undefined
}
