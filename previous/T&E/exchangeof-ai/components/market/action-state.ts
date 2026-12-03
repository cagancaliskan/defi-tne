/* The one shape every Market (buyer side) Server Action returns. Same four states as
   P2's `components/auth/action-state.ts` and A-register's `components/register/
   action-state.ts` (COMMON.md §9), with this area's own refusal codes so no catalogue can
   answer for another area's rule. */
import type { MarketBuyerRefusalCode } from './refusals'

export type FieldErrors = Readonly<Record<string, string>>

export type MarketBuyerState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string; readonly detail?: string }
  | { readonly status: 'invalid'; readonly fields: FieldErrors }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: MarketBuyerRefusalCode; readonly ref?: string; readonly detail?: string }

export const IDLE: MarketBuyerState = { status: 'idle' }

export function ok(code?: string, ref?: string, detail?: string): MarketBuyerState {
  return { status: 'ok', code, ref, detail }
}

export function invalid(fields: FieldErrors): MarketBuyerState {
  return { status: 'invalid', fields }
}

export function failed(code: string, ref?: string): MarketBuyerState {
  return { status: 'error', code, ref }
}

export function refused(code: MarketBuyerRefusalCode, ref?: string, detail?: string): MarketBuyerState {
  return { status: 'refused', code, ref, detail }
}

export function fieldError(state: MarketBuyerState, name: string): string | undefined {
  return state.status === 'invalid' ? state.fields[name] : undefined
}
