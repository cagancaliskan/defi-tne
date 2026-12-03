/* AUDIT_ACTIONS catalogue — integrity.md §4.1, generated against domain/enums's LISTING_STATE. */
import { describe, expect, it } from 'vitest'
import { LISTING_STATE } from '@/domain/enums'
import { AUDIT_ACTIONS, AUDIT_ACTIONS_FIXED, isAuditAction, listingTransitionAction } from '@/domain/audit'

describe('domain/audit AUDIT_ACTIONS', () => {
  it('carries every fixed action named in integrity.md §4.1', () => {
    for (const a of ['auth.sign_in', 'auth.impersonate', 'auth.waitlist.approve', 'barrier_read', 'clock.override', 'print.enter']) {
      expect(AUDIT_ACTIONS_FIXED).toContain(a)
    }
  })
  it('has no duplicate entries', () => {
    expect(new Set(AUDIT_ACTIONS).size).toBe(AUDIT_ACTIONS.length)
  })
  it('templates one listing.transition.<to> action per LISTING_STATE value', () => {
    for (const s of LISTING_STATE) {
      expect(AUDIT_ACTIONS).toContain(`listing.transition.${s}`)
    }
    expect(listingTransitionAction('listed')).toBe('listing.transition.listed')
  })
  it('isAuditAction recognises a catalogue member and refuses an arbitrary string', () => {
    expect(isAuditAction('settlement.payout')).toBe(true)
    expect(isAuditAction('not.a.real.action')).toBe(false)
  })
})
