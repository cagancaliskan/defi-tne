/* The invitation link's proof of mailbox (SECURITY-R1 fix round, SEC-002 residual).

   An invitation's id is not a secret from the organisation that made it: an owner or admin
   reads it in the members list (`pendingInvitations`, which the revoke button needs) and over
   `/organization/list-invitations`. Until this round `acceptInvitationAction`'s new-account
   branch took that id, a name and a password, created the account for the invited address and
   marked the address VERIFIED — so an owner could invite any corporate address to their own
   organisation, "accept" it themselves, and hold a verified account under somebody else's name
   whose password they chose. A verified account is exactly the pre-registration SEC-002 set out
   to remove: the next organisation to invite that address would seat whoever held it.

   What the mailed link carries now is `<invitation id>.<proof>`, the proof an HMAC of the id
   under the auth secret. Only the mail has it: the members list, Better Auth's invitation reads
   and the outbox (whose `/invite/…` segment is masked before the row is written,
   lib/queries/auth/redact-links.ts) show the bare id. The new-account branch needs the proof;
   an EXISTING account accepts with the bare id as before, because Better Auth then checks that
   the signed-in person is the recipient and that their address is verified.

   The proof is keyed on the id alone and does not expire on its own — the invitation does
   (48 h, and once used it is no longer `pending`). A domain label keeps this HMAC from ever
   equalling one the auth secret signs for another purpose. */
import { createHmac, timingSafeEqual } from 'node:crypto'

import { requireSecret } from '@/lib/env/secret'

const LABEL = 'exchangeof-ai:invitation-link:v1:'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PROOF = /^[A-Za-z0-9_-]{43}$/

function proofOf(id: string): string {
  return createHmac('sha256', requireSecret('BETTER_AUTH_SECRET')).update(LABEL + id.toLowerCase()).digest('base64url')
}

/** The token the invitation mail links to: `<id>.<proof>`. */
export function invitationLinkToken(id: string): string {
  return `${id.toLowerCase()}.${proofOf(id)}`
}

export type InvitationLink = {
  /** The invitation's uuid. */
  id: string
  /** True when the token carried a valid proof — i.e. it came from the mail. */
  proven: boolean
}

/** Reads a `/invite/[token]` segment or a posted `invitationId`: a bare uuid (not proven), a
 *  `<uuid>.<proof>` whose proof is right (proven), or anything else — including a uuid with a
 *  WRONG proof — as null, a miss. */
export function parseInvitationLink(token: string | null | undefined): InvitationLink | null {
  if (typeof token !== 'string') return null
  const t = token.trim()
  if (UUID.test(t)) return { id: t.toLowerCase(), proven: false }
  const dot = t.indexOf('.')
  if (dot < 0) return null
  const id = t.slice(0, dot)
  const proof = t.slice(dot + 1)
  if (!UUID.test(id) || !PROOF.test(proof)) return null
  const expected = Buffer.from(proofOf(id), 'utf8')
  const presented = Buffer.from(proof, 'utf8')
  if (expected.length !== presented.length || !timingSafeEqual(expected, presented)) return null
  return { id: id.toLowerCase(), proven: true }
}
