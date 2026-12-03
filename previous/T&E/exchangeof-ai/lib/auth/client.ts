/* The browser-side Better Auth client.

   It is deliberately thin, and it carries no access-control statements at all. Every
   mutation in this application goes through a Server Action so the guard, the zod
   boundary, the idempotency key and the audit row sit on one path — an action reachable
   from the browser as well is an action with two authorization stories, and the second one
   is always the weaker. Client-side `checkRolePermission` would be a third: a copy of the
   matrix, shipped to the machine that is asking. The matrix stays on the server
   (lib/auth/access.ts).

   What the client is for is what genuinely belongs to the browser: ending a session and
   reading it. Switching the active organisation (ADR-08) left the browser in Wave 2 (SEC-070,
   25 Sep 2026): the org switcher posts `setActiveOrganizationAction`, so every switch is
   audited, and the client helper it replaced was deleted at the W2 closing gate.

   No `adminClient()` (Wave 0 round 4). Impersonation starts and stops through Server Actions
   (lib/actions/auth/impersonate.ts) and every `/admin/*` endpoint answers 404 over HTTP
   (lib/auth/server.ts), so the plugin's client half had no caller and described doors that
   are closed. The browser's Better Auth calls are the ones lib/auth/server.ts leaves open —
   get-session and sign-out — and, for an impersonated session, only those. `/organization/
   set-active` closed with debt register #51 (Round 4 · Part 2): the switcher posts
   `setActiveOrganizationAction`. No `passkeyClient` either (#3): every `/passkey/*` endpoint is
   closed, and the browser runs only the WebAuthn ceremony (components/auth/passkey-ceremony.ts)
   between the Server Actions of lib/actions/auth/passkey.ts. `organizationClient()` stays for
   its types; it calls nothing by itself. */
'use client'

import { createAuthClient } from 'better-auth/react'
import { organizationClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  plugins: [organizationClient()],
})

export const { signOut, useSession } = authClient
