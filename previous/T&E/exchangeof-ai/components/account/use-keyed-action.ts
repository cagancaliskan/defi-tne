/* `useActionState` plus the idempotency key the account forms post (Invariant 23).

   The same rule as <AuthForm> (components/auth/auth-form.tsx): the key is minted in the
   browser, so a lost response replays under it; and a SETTLED response ends one intent, so the
   next submit gets a new key — a mistyped code must not freeze the form on its first refusal.
   A double click before the response arrives still shares one key, which is the point.

   The account forms need this bare, not wrapped in <AuthForm>, because two of them keep what
   the action answered (the QR payload and the recovery codes, shown once and never stored)
   across later steps of the same card. `pending` is `useActionState`'s own: true while a request is in
   flight (Settings' payout forms draw their button in the sheet's footer, outside the form, where
   `useFormStatus` cannot see it). Imported by client components only. */
import { useActionState, useState } from 'react'

export function useKeyedAction<S extends { readonly status: string }>(
  action: (prev: S, form: FormData) => Promise<S>,
  initial: S,
): { state: S; formAction: (form: FormData) => void; key: string; pending: boolean } {
  // `Awaited<S>` is S for every state object here; TypeScript cannot see that through a generic.
  const [awaited, formAction, pending] = useActionState<S, FormData>(action as (prev: Awaited<S>, form: FormData) => Promise<S>, initial as Awaited<S>)
  const state = awaited as S
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [last, setLast] = useState(state)
  if (state !== last) {
    setLast(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }
  return { state, formAction, key, pending }
}
