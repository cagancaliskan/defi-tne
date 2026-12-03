/* The form-facing half of every Transfers Server Action (COMMON.md §9).

   `runForm(schema, form, op)`:
     1. the session — first, before anything is parsed or read (no session ⇒ `not_signed_in`);
     2. zod v4 at the boundary (field errors come back as `invalid`, never thrown);
     3. the client-generated `idempotencyKey` is required — a mutating action without one
        is refused as an error, because a retry without a key is a second transfer;
     4. the operation runs with the person as the actor; the permission and the
        relationship to the slice are asserted inside it (`./actor.ts`), so a job and
        another package calling the core function get the same checks.

   AN IMPERSONATED SESSION IS REFUSED (Wave 0 round 4, 24 Sep 2026; 08 §6). The actor carries
   the session's `impersonatedBy`, and the operation it reaches answers
   `impersonation_refused` before it reads, locks or writes anything, with one audit row in
   the operation's own name that names the administrator (`refuseImpersonation`, ./run.ts).
   The refusal lives there and not here because this is not the only door: the desk, buyer,
   seller and index doors build the same Actor from a session and call the core directly, and
   the audit row belongs under the operation's action and subject, which only the operation
   knows. Every op handed to `runForm` is an `operation()` — this package's six door files and
   the provider's carve-out actions — and tests/actions/transfers/impersonation.test.ts drives
   each one under impersonation against a database that refuses to be opened.

   Not `"use server"` — the doors are the files that import this. */
import type { z } from 'zod'
import { NotSignedIn, requireSession } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { actorFromSession, type Actor } from './actor'
import { failed, invalid, type TransferState } from './state'

function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of form.entries()) {
    if (typeof v !== 'string') continue
    out[k] = v
  }
  return out
}

export async function runForm<TSchema extends z.ZodType, T>(
  schema: TSchema,
  form: FormData,
  op: (input: z.output<TSchema>, actor: Actor) => Promise<TransferState<T>>,
): Promise<TransferState<T>> {
  let actor: Actor
  try {
    const session = await requireSession()
    const key = form.get('idempotencyKey')
    actor = actorFromSession(session, typeof key === 'string' && key ? key : undefined)
  } catch (e) {
    if (e instanceof NotSignedIn) return failed('not_signed_in')
    throw e
  }
  const parsed = schema.safeParse(formToObject(form))
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const path = issue.path.join('.') || '_'
      fields[path] ??= issue.message
    }
    return invalid(fields)
  }
  if (!actor.idempotencyKey) {
    log.error('transfers.action.missing_idempotency_key', { user: actor.userId })
    return failed('missing_idempotency_key')
  }
  return op(parsed.data, actor)
}

/** `'on'` / `'true'` / `'1'` from a checkbox, as a boolean. */
export function checkbox(v: unknown): boolean {
  return v === 'on' || v === 'true' || v === '1' || v === true
}
