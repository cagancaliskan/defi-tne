/* Sign out. Audited, like everything else: the end of a session is as much a fact as its
   beginning, and the two together are what makes "who was signed in at 14:02?" answerable.

   AND IT LEAVES THE PAGE. It used to return `ok('signed_out')` and nothing else, so with
   JavaScript on — `useActionState` updates the client state and the server component does
   not re-render — the person stayed exactly where they were, looking at a sidebar, an org
   name and their own role, with no session behind any of it. The next click was a refusal.
   The redirect is issued after `guarded()` has returned, so the audit row is written first,
   and it works with JavaScript off. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { redirect } from '@/i18n/navigation'
import { guarded } from '@/lib/actions/auth/guard'
import { auth } from '@/lib/auth/server'
import { routes } from '@/lib/routes'

const SignOutInput = z.object({ idempotencyKey: z.string().min(8) })

export async function signOutAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const state = await guarded({ action: 'auth.sign_out', permission: null, schema: SignOutInput, form }, async ({ session, audit }) => {
    const h = await headers()
    await auth.api.signOut({ headers: h })
    await audit('auth.sign_out', `user:${session.userId}`, { sessionId: session.sessionId })
    return ok('signed_out')
  })
  // `/` is the one resolver for "where does this session belong now?" — signed out, it is
  // the sign-in page.
  if (state.status === 'ok') redirect({ href: routes.home, locale: form.get('locale') === 'tr' ? 'tr' : 'en' })
  return state
}
