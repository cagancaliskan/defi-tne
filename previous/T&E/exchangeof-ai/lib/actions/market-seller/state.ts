/* The one shape every market-seller Server Action returns.

   The same four discriminated states P2's `components/auth/action-state.ts` defines, with
   this package's own refusal codes (`./refusals`). A refusal is not an error: it is the
   product working — a rule the corpus wrote, applied — and it renders in `--critical`
   with its rule beside it. An error is the product failing. Collapsing the two is how a
   venue loses the ability to say no in public.

   `ref` is the `audit_event` id, so a seller can quote the exact row back to us.
   `detail` carries the one number a refusal needs to be actionable (the corridor gap, the
   remaining days, the units still available). */
import type { MarketSellerRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

export type MarketActionState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string; readonly next?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: MarketSellerRefusalCode; readonly ref?: string; readonly detail?: string }

export const IDLE: MarketActionState = { status: 'idle' }

export function ok(code?: string, ref?: string, next?: string): MarketActionState {
  return { status: 'ok', code, ref, next }
}

export function invalid(fields: FieldErrors): MarketActionState {
  return { status: 'invalid', fields }
}

export function failed(code: string, ref?: string): MarketActionState {
  return { status: 'error', code, ref }
}

export function refused(code: MarketSellerRefusalCode, ref?: string, detail?: string): MarketActionState {
  return { status: 'refused', code, ref, detail }
}

export function fieldError(state: MarketActionState, name: string): string | undefined {
  return state.status === 'invalid' ? state.fields[name] : undefined
}
