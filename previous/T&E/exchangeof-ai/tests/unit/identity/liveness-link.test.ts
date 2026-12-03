/* The video check's door, mailed (SEAMS item 3; lib/identity/liveness-link.ts): the app's own door, never the vendor's
   page, keyed once per person per check per day, and declared in the catalogue with nothing to seal. */
import { describe, expect, it } from 'vitest'

import { LIVENESS_LINK_MAIL, livenessLinkMailKey, livenessLinkMailUrl } from '@/lib/identity/liveness-link'
import { mailTemplate } from '@/lib/mail/catalogue'
import enMail from '@/messages/en/mail.json'
import trMail from '@/messages/tr/mail.json'

const CHECK = '33333333-3333-4333-8333-333333333333'
const USER = '44444444-4444-4444-8444-444444444444'

describe('identity.liveness_link', () => {
  it('links the app’s own door in the reader’s language', () => {
    expect(livenessLinkMailUrl('https://app.example/', 'tr', CHECK)).toBe(`https://app.example/tr/go/liveness?id=${CHECK}`)
    expect(livenessLinkMailUrl('https://app.example', 'en', CHECK)).toBe(`https://app.example/en/go/liveness?id=${CHECK}`)
  })

  it('is keyed per check, person and day', () => {
    expect(livenessLinkMailKey(CHECK, USER, '2026-10-12')).toBe(`liveness_link:${CHECK}:${USER}:2026-10-12`)
    expect(livenessLinkMailKey(CHECK, USER, '2026-10-13')).not.toBe(livenessLinkMailKey(CHECK, USER, '2026-10-12'))
  })

  it('is a transactional template with name and url and nothing sealed, with a body in both languages', () => {
    const tpl = mailTemplate(LIVENESS_LINK_MAIL)
    expect(tpl).toMatchObject({ id: 'identity.liveness_link', class: 'transactional', vars: ['name', 'url'], sealedVars: [] })
    for (const m of [enMail, trMail]) {
      expect(m.identity.liveness_link.subject.trim()).not.toBe('')
      expect(m.identity.liveness_link.body).toContain('{url}')
      expect(m.identity.liveness_link.body).toContain('{name}')
    }
  })
})
