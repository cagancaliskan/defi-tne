/* <AuthForm> — the client half of every form in this package.

   It does three things and nothing else, so each page's form component can be about its own
   fields: it holds the `useActionState` result, it mints the client-side idempotency key
   (Invariant 23 — the key has to survive a lost response, so the SERVER cannot generate it:
   a server-generated key is a new key on the retry), and it carries the locale so a Server
   Action can redirect into the right language.

   Progressive enhancement is deliberate: `<form action={…}>` with a Server Action posts and
   works with JavaScript off, which is how a form that asks legal questions should behave.

   IT ALSO MOVES THE READER ON. `ActionState`'s ok carries `to` — "where the page goes next,
   when the action decided it" — and for a long time exactly one form honoured it, by
   hand-rolling its own effect: the sign-in form. Everything else ignored it, which is why
   onboarding was a dead end. Its submit button said "Save and continue", the action returned
   `ok('saved')` with no destination, the next step in the rail was an `aria-disabled` span
   because it was not complete yet, and the sidebar was empty. A new customer filled in twelve
   fields, saw a green Saved box, and had no control anywhere on the page that reached step 2.

   So the redirect lives here now, once, for every form in the package: return a `to` and the
   reader is taken there. `fallbackTo` is for the sign-in case, where a `?next=` on the URL
   should win if the action names nothing.

   `returnTo` (B1-C0, 26 Sep 2026; w4-settings-front.md §5.2) is for a Settings sheet opened from
   a Home setup row (`from=home`): on ANY ok the reader goes back there — Home with
   `?done=<setupKey>` — instead of wherever the action would send them. It yields only to
   `preferTo`, which stays sign-in's. Without JavaScript the form posts and the page re-renders
   in place, as before. A form that passes no `returnTo` behaves exactly as it did. */
'use client'

import { useActionState, useEffect, useId, useState, type ReactNode } from 'react'
import { useRouter } from '@/i18n/navigation'
import { IDLE, type ActionState } from './action-state'

export type AuthAction = (prev: ActionState, form: FormData) => Promise<ActionState>

export function AuthForm({
  action,
  locale,
  hidden,
  children,
  onDone,
  fallbackTo,
  preferTo,
  returnTo,
}: {
  action: AuthAction
  locale: 'en' | 'tr'
  /** Extra hidden fields the action needs (a token, an entry id). */
  hidden?: Readonly<Record<string, string>>
  /** The form's fields. `formId` is the <form>'s own id, for a submit drawn outside it — a sheet's
   *  footer strip (<SheetFooter>, components/app/route-sheet.tsx), which names its form with `form=`. */
  children: (state: ActionState, formId: string) => ReactNode
  /** Rendered once the action returns `ok`; the page decides what that means. */
  onDone?: (state: ActionState) => ReactNode
  /** Where to go on `ok` when the action named no `to` of its own. */
  fallbackTo?: string
  /** Where to go INSTEAD of the action's own `to`, but only on the one ok code named — the
   *  sign-in page's validated `?next=` (SEC-066: "Sign in to accept" comes back to the
   *  invitation). Any other ok code keeps the action's destination: `mfa_required` still goes
   *  to the code step first. */
  preferTo?: { onCode: string; to: string }
  /** Where to go on ANY `ok`, instead of the action's own `to` — after `preferTo`. The Settings
   *  sheets pass Home's `?done=` URL when they were opened from Home. */
  returnTo?: string
}) {
  const [state, formAction] = useActionState(action, IDLE)
  const formId = useId()
  /* A SETTLED RESPONSE IS THE END OF ONE INTENT (21 Sep 2026).

     The key was minted once per MOUNT, so every later submit replayed the first one under
     Invariant 23's idempotency. Mistype a password once and the form was dead for that page
     load: the correct password came back with the same "Sign in failed", and only a full
     reload — which remounts and mints a new key — escaped it. The same freeze held a
     `sign_in_locked` refusal past the end of the lockout.

     A double click BEFORE the response arrives still replays under one key, which is the
     whole point of the invariant. components/desk/desk-form.tsx:66-74 already does this. */
  const [idempotencyKey, setKey] = useState(() => newKey())
  const [lastState, setLastState] = useState(state)
  if (state !== lastState) {
    setLastState(state)
    if (state.status !== 'idle') setKey(newKey())
  }

  const named = state.status === 'ok' ? (state.to ?? fallbackTo) : undefined
  const preferred = state.status === 'ok' && preferTo && state.code === preferTo.onCode ? preferTo.to : undefined
  const to = preferred ?? (state.status === 'ok' && returnTo ? returnTo : named)

  if (state.status === 'ok' && onDone) {
    // With `returnTo` the reader still leaves; `onDone` is what shows while they do.
    return returnTo && to ? (
      <>
        <NavigateOnOk to={to} />
        {onDone(state)}
      </>
    ) : (
      <>{onDone(state)}</>
    )
  }

  return (
    <form action={formAction} id={formId} noValidate>
      {to ? <NavigateOnOk to={to} /> : null}
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="locale" value={locale} />
      {hidden
        ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)
        : null}
      {children(state, formId)}
    </form>
  )
}

function newKey(): string {
  return crypto.randomUUID()
}

/* A Server Action may have set a cookie (the session) or written the row the next step reads,
   so the browser has to re-request rather than patch. `useRouter` is @/i18n/navigation's, so
   `to` is an internal locale-less path and the prefix is put back on for us (rule 11). */
function NavigateOnOk({ to }: { to: string }) {
  const router = useRouter()
  useEffect(() => {
    router.replace(to)
    router.refresh()
  }, [to, router])
  return null
}
