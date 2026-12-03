/* The invitation link's proof of mailbox (lib/auth/invitation-link.ts; SECURITY-R1 fix round,
   SEC-002 residual): a bare id names the invitation but proves nothing; `<id>.<proof>` from the
   mail proves it; a proof for another id, a truncated one or garbage is a miss. */
import { describe, expect, it } from 'vitest'

import { invitationLinkToken, parseInvitationLink } from '@/lib/auth/invitation-link'
import { redactSecretLinks, SECRET_MASK } from '@/lib/queries/auth/redact-links'

const ID = '7f0c1e5a-1111-4111-8111-111111111111'
const OTHER = '7f0c1e5a-2222-4222-8222-222222222222'

describe('parseInvitationLink', () => {
  it('reads a bare id as the invitation, not proven', () => {
    expect(parseInvitationLink(ID)).toEqual({ id: ID, proven: false })
    expect(parseInvitationLink(ID.toUpperCase())).toEqual({ id: ID, proven: false })
  })

  it('reads the mailed token as the invitation, proven', () => {
    const token = invitationLinkToken(ID)
    expect(token.startsWith(`${ID}.`)).toBe(true)
    expect(parseInvitationLink(token)).toEqual({ id: ID, proven: true })
  })

  it('refuses a proof made for another invitation, a truncated or altered one, and garbage', () => {
    const foreign = invitationLinkToken(OTHER).split('.')[1]
    expect(parseInvitationLink(`${ID}.${foreign}`)).toBeNull()
    const good = invitationLinkToken(ID)
    expect(parseInvitationLink(good.slice(0, -1))).toBeNull()
    expect(parseInvitationLink(good.slice(0, -1) + (good.endsWith('A') ? 'B' : 'A'))).toBeNull()
    for (const t of ['', 'walkthrough-unknown-invitation', '../../etc/passwd', `${ID}.`, `.${good.split('.')[1]}`, null, undefined]) {
      expect(parseInvitationLink(t as string), String(t)).toBeNull()
    }
  })

  it('the outbox mask still hides the whole token — the proof never reaches a row', () => {
    const url = `http://localhost:3000/en/invite/${invitationLinkToken(ID)}`
    expect(redactSecretLinks(url)).toBe(`http://localhost:3000/en/invite/${SECRET_MASK}`)
  })
})
