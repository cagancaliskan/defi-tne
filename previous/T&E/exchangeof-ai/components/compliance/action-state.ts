/* The one shape every Compliance Server Action returns. Mirrors components/desk/
   action-state.ts (COMMON.md §9) but typed against the compliance refusal catalogue and
   owned here. */
import type { ComplianceRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

/* A refusal's code is usually this package's own `ComplianceRefusalCode`, but an action
 * that reads a four-eyes verdict from lib/auth/access.ts surfaces that reason too — same
 * widened-string pattern lib/actions/lifecycle/types.ts's own ReasonCode already uses. */
export type AnyRefusalCode = ComplianceRefusalCode | (string & {})

export type ComplianceActionState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: AnyRefusalCode; readonly ref?: string; readonly detail?: string }

export const IDLE: ComplianceActionState = { status: 'idle' }

export function ok(code?: string, ref?: string): ComplianceActionState {
  return { status: 'ok', code, ref }
}
export function invalid(fields: FieldErrors): ComplianceActionState {
  return { status: 'invalid', fields }
}
export function failed(code: string, ref?: string): ComplianceActionState {
  return { status: 'error', code, ref }
}
export function refused(code: AnyRefusalCode, ref?: string, detail?: string): ComplianceActionState {
  return { status: 'refused', code, ref, detail }
}
export function fieldError(state: ComplianceActionState, name: string): string | undefined {
  return state.status === 'invalid' ? state.fields[name] : undefined
}
