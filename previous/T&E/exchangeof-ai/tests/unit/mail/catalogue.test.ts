/* The mail catalogue (critic B19; moved from tests/unit/adapters/mock/templates.test.ts with the catalogue itself,
   Round 4 · Part 3 · Stage A, lane L2). What this guards is not prose — the prose is P5-J's, in
   `messages/{en,tr}/mail.json`. It guards the LIST: every rule that says "and we tell them" has a template id, ids are
   unique and stable, no body text has leaked into code where the copy gate could not see it — and, since Part 3, each
   template's class and sealed variables (lib/mail/catalogue.ts): every bearer link is sealed, the masked rendering
   really hides it, and only the weekly prices email is commercial (pending counsel, F31). */
import { describe, expect, it } from 'vitest'
import { ALERT_TYPE } from '@/domain/enums'
import { MAIL_TEMPLATES, MAIL_TEMPLATE_IDS, mailTemplate, templatesOfClass } from '@/lib/mail/catalogue'
import { carriesSecret, maskVars } from '@/lib/mail/rules'
import { SECRET_MASK } from '@/lib/queries/auth/redact-links'

describe('the mail template catalogue', () => {
  it('has unique, dotted, lower-case ids', () => {
    expect(new Set(MAIL_TEMPLATE_IDS).size).toBe(MAIL_TEMPLATE_IDS.length)
    for (const id of MAIL_TEMPLATE_IDS) expect(id, id).toMatch(/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/)
  })

  it('covers all eight PRD §2.8 alert types plus the weekly digest', () => {
    for (const type of ALERT_TYPE) expect(MAIL_TEMPLATE_IDS, `alert.${type}`).toContain(`alert.${type}`)
    expect(MAIL_TEMPLATE_IDS).toContain('digest.weekly')
  })

  it('covers the market letters the lifecycle sends', () => {
    for (const id of [
      'consent.request', 'consent.received', 'consent.refused', 'quote.revealed',
      'funds.collected', 'payout.sent', 'payout.refunded', 'fee.invoice_issued', 'execution.failed',
    ]) {
      expect(MAIL_TEMPLATE_IDS, id).toContain(id)
    }
  })

  it('covers the governance letters (four-eyes, the CB4 four-hour halt notice, report links)', () => {
    for (const id of ['four_eyes.requested', 'four_eyes.approved', 'halt.notice', 'report.link_issued', 'report.link_revoked']) {
      expect(MAIL_TEMPLATE_IDS, id).toContain(id)
    }
  })

  it('cites a source for every template, so a reviewer can find the rule', () => {
    for (const t of MAIL_TEMPLATES) expect(t.source.length, t.id).toBeGreaterThan(3)
  })

  it('declares variables but never a body — copy lives in messages/*/mail.json (ADR-19)', () => {
    for (const t of MAIL_TEMPLATES) {
      expect(Object.keys(t).filter((k) => k !== 'unsubscribe')).toEqual(['id', 'source', 'vars', 'class', 'sealedVars'])
      for (const v of t.vars) expect(v, `${t.id}.${v}`).toMatch(/^[a-zA-Z][a-zA-Z0-9]*$/)
    }
  })

  it('looks a template up by id and returns undefined for anything else', () => {
    expect(mailTemplate('payout.sent')?.id).toBe('payout.sent')
    expect(mailTemplate('payout.definitely_not')).toBeUndefined()
  })
})

/* What each bearer link looks like when the app sends it (lib/routes.ts, lib/auth/server.ts, lib/actions/**): the shape
   the masked rendering must hide. */
const SAMPLE_LINK: Record<string, string> = {
  verifyUrl: 'http://localhost:3000/en/verify/q3Jd0_Vb7XwYk-2mLp9Zr4Tn6Hs8Gf1Ea5Uc0Oi7PyA',
  inviteUrl: 'http://localhost:3000/en/invite/3f0c6a2e-7b1d-4c55-9a0e-2d8b1f4e6a90',
  resetUrl: 'http://localhost:3000/en/reset/sDp2qmLhQSzOmPqi15ddzYX5',
  confirmUrl: 'http://localhost:3000/en/subscribe/p9Qk3_Lm2Xw-Vb7Yz1Tn6Hs8Gf4Ea0Uc5Oi2PyRj3A',
  unsubscribeUrl: 'http://localhost:3000/en/unsubscribe/p9Qk3_Lm2Xw-Vb7Yz1Tn6Hs8Gf4Ea0Uc5Oi2PyRj3A',
  cancelUrl: 'http://localhost:3000/en/mfa?cancel=p9Qk3_Lm2Xw-Vb7Yz1Tn6Hs8Gf4Ea0Uc5Oi2PyRj3A',
  url: 'http://localhost:3000/r/7c2e1f0a-1111-4222-8333-944445555666?t=report-token-abcdef',
}

describe('the class and the sealed variables (Part 3, lane L2)', () => {
  it('declares a class for every template, and a sealed variable only among its own variables', () => {
    for (const t of MAIL_TEMPLATES) {
      expect(['transactional', 'commercial'], t.id).toContain(t.class)
      for (const v of t.sealedVars) expect(t.vars, `${t.id}.${v}`).toContain(v)
      if (t.unsubscribe) {
        expect(t.class, t.id).toBe('commercial')
        expect(t.sealedVars, t.id).toContain(t.unsubscribe)
      }
    }
  })

  it('seals every link that opens something for the addressee', () => {
    const sealed = Object.fromEntries(MAIL_TEMPLATES.filter((t) => t.sealedVars.length).map((t) => [t.id, [...t.sealedVars]]))
    expect(sealed).toEqual({
      'waitlist.received': ['verifyUrl'],
      'auth.verify_email': ['verifyUrl'],
      'invitation.sent': ['inviteUrl'],
      'password.reset': ['resetUrl'],
      'report.link_issued': ['url'],
      'prices.confirm': ['confirmUrl'],
      'prices.weekly': ['unsubscribeUrl'],
      'two_step.recovery_started': ['cancelUrl'],
    })
  })

  it('the masked copy of every sealed variable hides its secret, and the row has something to seal', () => {
    for (const t of MAIL_TEMPLATES) {
      for (const v of t.sealedVars) {
        const link = SAMPLE_LINK[v]
        expect(link, `${t.id}.${v} has a sample`).toBeDefined()
        const vars = Object.fromEntries(t.vars.map((k) => [k, k === v ? link! : 'Dana']))
        const masked = maskVars(t, vars)
        expect(masked[v], `${t.id}.${v}`).not.toBe(link)
        expect(masked[v], `${t.id}.${v}`).toContain(SECRET_MASK)
        expect(carriesSecret(vars, masked), t.id).toBe(true)
      }
    }
  })

  it('leaves a mail with no secret alone: nothing to seal', () => {
    const t = mailTemplate('waitlist.approved')!
    const vars = { name: 'Dana', inviteUrl: 'http://localhost:3000/en/login' }
    expect(maskVars(t, vars)).toEqual(vars)
    expect(carriesSecret(vars, maskVars(t, vars))).toBe(false)
  })

  it('only the weekly prices email is commercial, with its one-click unsubscribe (pending counsel, F31)', () => {
    expect(templatesOfClass('commercial').map((t) => t.id)).toEqual(['prices.weekly'])
    expect(mailTemplate('prices.weekly')?.unsubscribe).toBe('unsubscribeUrl')
  })
})
