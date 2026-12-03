/* The idempotency key's lifetime — one key per INTENT (plan v4.1 §1.1 "Idempotency",
   22 Sep 2026).

   A market form mints its key on the client (Invariant 23: the key must survive a lost
   response, so the server cannot mint it) and posts it with every submit. The server stores
   the first answer under the key and REPLAYS it for any later submit carrying the same one.
   So the key has to change the moment an answer comes back — otherwise the reader's next,
   different intent (the same form with the units edited) is answered with the stored reply
   to the previous one.

   Four forms rotated on a STATUS CHANGE (`state.status !== prevStatus`): the inline bid button
   (since deleted),
   rfq-form.tsx and sealed-quotes.tsx (twice). A refusal followed by a refusal is no status
   change, so the key stayed; the buyer who was refused `tier_required`, fixed nothing and
   edited the units was replayed the stored refusal forever, and the buyer who DID fix the
   cause was replayed it too. `useActionState` hands back a NEW object for every answer —
   even an identical one — so identity is the signal that an answer arrived. Status is not.

   `shouldRotate` is the rule, pure and unit-tested (tests/unit/components/market/
   idempotency.test.ts); `useIdempotencyKey` is the one place the React half lives, written
   as the "adjust state while rendering" pattern (react.dev, "Storing information from
   previous renders") rather than an effect, so no render ever posts a spent key.
   components/market/listing-wizard.tsx's MarketForm already compares by identity and is the
   model this generalises. */
import { useState } from 'react'

/** Anything a Server Action form answers with: the four action-state shapes all carry `status`. */
export type ActionAnswer = { readonly status: string }

/** A new answer arrived — a different object, whatever its status — and it is not the idle
 *  seed. Rotate the key: the next submit is a new intent. */
export function shouldRotate<S extends ActionAnswer>(prev: S, next: S): boolean {
  return next !== prev && next.status !== 'idle'
}

/* ⌘↵ / Ctrl↵ — submit from anywhere in the form (plan v4.1 §1.1: "⌘↵ lives on the ticket's
   <form onKeyDown> (requestSubmit()), not the document listener (which is inert while
   typing)"). Lives beside the key because the two are one contract: a keyboard submit is a
   submit like any other — `requestSubmit()` runs constraint validation and fires the form's
   own submit, so the action, the pending state and the key rotation are the button's. A
   submit already in flight (the button is `disabled` while `useFormStatus` is pending) is
   not doubled: the keystroke is swallowed and nothing is posted. IME composition (a Turkish
   or CJK input method confirming a word with Enter) never submits. */
type KeyLike = {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  nativeEvent?: { isComposing?: boolean }
  currentTarget: { closest?: (s: string) => unknown } & Partial<FormLike>
  preventDefault: () => void
}
type FormLike = { requestSubmit: () => void; querySelector: (s: string) => unknown }

export function isCommandEnter(e: Pick<KeyLike, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'nativeEvent'>): boolean {
  return e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && !e.nativeEvent?.isComposing
}

/** `onKeyDown` for a <form> (or any element inside one): ⌘↵ / Ctrl↵ → `form.requestSubmit()`. */
export function submitOnCommandEnter(e: KeyLike): void {
  if (!isCommandEnter(e)) return
  const t = e.currentTarget
  const form = (typeof t.requestSubmit === 'function' ? t : t.closest?.('form')) as FormLike | null | undefined
  if (!form || typeof form.requestSubmit !== 'function') return
  e.preventDefault()
  if (form.querySelector('[type="submit"]:disabled')) return
  form.requestSubmit()
}

/** The current idempotency key for a form (or a pair of forms sharing one intent, like a
 *  quote's Accept and Decline): a fresh UUID after every answer from any of `answers`. */
export function useIdempotencyKey(...answers: readonly ActionAnswer[]): string {
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [seen, setSeen] = useState<readonly ActionAnswer[]>(answers)
  if (answers.length !== seen.length || answers.some((a, i) => a !== seen[i])) {
    const rotate = answers.some((a, i) => i < seen.length && shouldRotate(seen[i]!, a))
    setSeen(answers)
    if (rotate) setKey(crypto.randomUUID())
  }
  return key
}
