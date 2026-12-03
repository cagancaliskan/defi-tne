/* What an account form's action answered, drawn: a refusal as the house <Refusal> (one
   sentence, the remedy, the Details fold), a failure as a red sentence with its reference,
   and a success as one plain line — or nothing, when the form moves on by itself.

   It is components/auth/form-parts.tsx `StateBanner` with one difference that matters here:
   the rule comes from ./refusals.ts `accountRule`, which knows the two-step and step-up codes.
   `StateBanner` reads `AUTH_REFUSALS`, which does not have them yet (W1-L3 adds them), and
   <Refusal> cannot render a refusal without a rule. The red is the words' ink, never an edge. */
'use client'

import { useEffect } from 'react'

import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { useRouter } from '@/i18n/navigation'
import type { CommonLabels } from './labels'
import { accountRule } from './refusals'

export type BannerState =
  | { readonly status: 'idle' }
  | { readonly status: 'ok'; readonly code?: string; readonly ref?: string; readonly to?: string }
  | { readonly status: 'invalid'; readonly fields: Readonly<Record<string, string>> }
  | { readonly status: 'error'; readonly code: string; readonly ref?: string }
  | { readonly status: 'refused'; readonly code: string; readonly ref?: string; readonly detail?: string }

export function AccountBanner({
  state,
  common,
  done,
  errors,
  remedies,
}: {
  state: BannerState
  common: CommonLabels
  /** The sentence for an `ok`, keyed by the action's code. An unnamed success draws nothing. */
  done?: Readonly<Record<string, string>>
  /** The sentence for an `error` code this form expects (`not_found`, …). */
  errors?: Readonly<Record<string, string>>
  /** The one next step a refusal offers, keyed by code. */
  remedies?: Readonly<Record<string, { label: string; href: string }>>
}) {
  if (state.status === 'idle' || state.status === 'invalid') return null

  if (state.status === 'refused') {
    return (
      <div className="mb-3">
        <Refusal
          code={state.code}
          rule={accountRule(state.code)}
          message={common.refusals[state.code]}
          auditId={state.ref}
          action={remedies?.[state.code]}
          labels={common.refusal}
        />
      </div>
    )
  }

  if (state.status === 'ok') {
    const text = state.code ? done?.[state.code] : undefined
    if (text === undefined) return null
    return (
      <p role="status" className="mt-0 mb-3 text-footnote text-foreground">
        {text}
      </p>
    )
  }

  return (
    <div role="alert" className="mb-3 text-footnote text-destructive">
      <p className="m-0">{errors?.[state.code] ?? common.fallback}</p>
      {state.ref ? (
        <Fold name="reference" summary={common.refusal.label} className="mt-1 text-foreground/70">
          <code>{state.ref}</code>
        </Fold>
      ) : null}
    </div>
  )
}

/** Follow an action's `to` once it answers ok: the server may have set or ended the session,
 *  so the next page is re-requested, not patched. `to` is locale-less; the router adds it. */
export function NavigateOnOk({ to }: { to: string }) {
  const router = useRouter()
  useEffect(() => {
    router.replace(to)
    router.refresh()
  }, [to, router])
  return null
}

/** The field-level sentence for a form the server answered `invalid`: this form's own words for
 *  the fields it names, never the validator's English. */
export function fieldMessage(state: BannerState, field: string, sentence: string): string | undefined {
  return state.status === 'invalid' && field in state.fields ? sentence : undefined
}
