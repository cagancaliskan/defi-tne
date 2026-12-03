/* "Your support view ended" (Round 4 · Part 2, debt register #31; lib/auth/server.ts "THE SUPPORT
   VIEW MARKER").

   An operator whose impersonation lapsed used to meet a plain signed-out page — "Sign in to see
   this organisation's register." — with nothing saying why. The sign-in card now says it in one
   line when the browser still carries a valid `te_support_view` marker and there is no session:
   the support view ended, sign in again. The one audit row is lib/auth/session.ts's, written the
   first time any page found the marker without a session; this line only reads.

   The sentence is a staff one (`admin.supportView.ended`): only an operator ever holds the
   marker. Server-rendered, so the admin namespace never reaches the browser (SEC-019). */
import { cookies } from 'next/headers'
import { getTranslations } from 'next-intl/server'

/** The marker's literal name (lib/auth/server.ts SUPPORT_VIEW_COOKIE; tests/unit/auth/
 *  passkey-policy.test.ts holds them equal). Literal here so the sign-in card — every signed-out
 *  page's frame — loads Better Auth's instance only when the marker is actually there. */
const MARKER = 'te_support_view'

export async function SupportViewEnded() {
  let value: string | undefined
  try {
    value = (await cookies()).get(MARKER)?.value
  } catch {
    return null
  }
  if (!value) return null
  const { readSupportView } = await import('@/lib/auth/server')
  if (!readSupportView(value)) return null
  const { getSession } = await import('@/lib/auth/session')
  if (await getSession()) return null
  const t = await getTranslations('admin')
  return (
    <p role="status" className="mt-0 mb-4 font-medium" data-support-view-ended="">
      {t('supportView.ended')}
    </p>
  )
}
