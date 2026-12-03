/* The mask for a link that opens an account (Wave 0 round 4; verdict3-0 #1, verdict3-1 #1).

   Pure — no database, no adapter — so the mock mailer (adapters/mock/mailer.ts, which masks on
   WRITE since Round 4 · Part 2, debt register #79), the /admin/mocks reader
   (lib/queries/admin/mocks.ts, which masks again on READ for older rows) and a test can all load
   it without opening a connection. Why it exists is written in lib/queries/auth/outbox.ts. */

/** What stands where a link's secret was. Language-free on purpose: the row is rendered in
 *  the message's own locale, and a mask needs no translation. */
export const SECRET_MASK = '••••••'

/* Each pattern keeps the part of the link that says what it is and masks the part that
   opens it. Written against the shapes this app actually sends — Better Auth's reset URL
   (node_modules/better-auth/dist/api/routes/password.mjs: `/reset-password/${token}`), the
   app's own reset and invitation routes (lib/routes.ts `auth.reset`, `auth.invite`), the email
   confirmation link (`auth.verifyEmail`, SEC-L2, 29 Sep 2026) — and a `token=` / `invitationId=`
   query parameter, the form Better Auth's callback redirect uses.

   Round 4 · Part 2 (debt register #79, the C0b hand-off): the weekly prices mails' one-time
   links (`auth.subscribe` → `/subscribe/<token>`, `auth.unsubscribe` → `/unsubscribe/<token>`,
   L-PRICES) and the lost-phone recovery's cancel link (`/mfa?cancel=<token>`, lib/actions/auth/
   recovery.ts `cancelUrlFor`) — each a bearer secret that acts for the person who holds it. */
const SECRET_IN_LINK: readonly RegExp[] = [
  /(\/reset-password\/)[^\s?#/"'<>]+/g,
  /(\/reset\/)[^\s?#/"'<>]+/g,
  /(\/invite\/)[^\s?#/"'<>]+/g,
  /(\/verify\/)[^\s?#/"'<>]+/g,
  /(\/subscribe\/)[^\s?#/"'<>]+/g,
  /(\/unsubscribe\/)[^\s?#/"'<>]+/g,
  /([?&](?:token|invitationId|invitation_id|cancel)=)[^\s&#"'<>]+/gi,
]

/** The text with every account-opening secret in a link replaced by `SECRET_MASK`. */
export function redactSecretLinks(text: string): string {
  return SECRET_IN_LINK.reduce((out, re) => out.replace(re, `$1${SECRET_MASK}`), text)
}

/** A message's variables with every link secret masked (the rendered subject and body are
 *  built from these, so the row never holds the token). */
export function redactVars(vars: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, redactSecretLinks(v)]))
}
