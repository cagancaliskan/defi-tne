import { describe, expect, it } from 'vitest'

import { canOpen, hrefFor, type EntityKind, type Viewer } from '@/lib/entity'
import { AREAS_BY_ROLE } from '@/lib/queries/auth/shell'
import { ALL_ROLES } from '@/lib/auth/roles'
import { mayOpenRole } from '@/lib/auth/page-read'

const seat = (role: keyof typeof AREAS_BY_ROLE): Viewer => ({ areas: AREAS_BY_ROLE[role] })

const ID = '00000000-0000-4000-8000-000000000001'

describe('lib/entity — one thing, one address, per seat', () => {
  it('resolves the SAME slice to a different page for each side of the trade', () => {
    // The market's transfer sheet, the desk's transfer sheet, the provider's request sheet —
    // one row in market.slice, three addresses, and which one you get depends on your seat
    // (Wave 5: the desk and provider records are sheets, A5 §7.4).
    expect(hrefFor({ kind: 'slice', id: ID }, seat('buyer_officer'))).toBe(`/market?sheet=transfer&id=${ID}`)
    expect(hrefFor({ kind: 'slice', id: ID }, seat('desk'))).toBe(`/desk/transfers?sheet=transfer&id=${ID}`)
    expect(hrefFor({ kind: 'slice', id: ID }, seat('provider_engineer'))).toBe(`/provider?sheet=request&id=${ID}`)
  })

  it('resolves one organisation to admin OR compliance, and to nothing for a customer', () => {
    expect(hrefFor({ kind: 'org', id: ID }, seat('ops_admin'))).toBe(`/admin/orgs?sheet=org&id=${ID}`)
    expect(hrefFor({ kind: 'org', id: ID }, seat('compliance'))).toBe(`/compliance/members?sheet=member&id=${ID}`)
    expect(hrefFor({ kind: 'org', id: ID }, seat('owner'))).toBeNull()
  })

  /* THE BARRIER, AS A PROPERTY AND NOT AN EXAMPLE (CLAUDE.md rule 13, ADR-09/10).
     `0012_grants.sql:163` revokes the whole `desk` schema from `app_index`. The resolver
     must never hand an index or oversight seat an address it would be refused at — and it
     must not do so for ANY kind, including ones added later. */
  const INDEX_SEATS = ['index_admin', 'index_analyst', 'oversight_member', 'oversight_independent'] as const
  const KINDS: EntityKind[] = ['org', 'commitment', 'listing', 'slice', 'rfq', 'deal', 'consent', 'provider', 'series', 'evidence', 'document', 'report']

  it.each(INDEX_SEATS)('an %s seat is never given a staff or customer address', (role) => {
    for (const kind of KINDS) {
      const href = hrefFor({ kind, id: ID }, seat(role))
      if (href === null) continue
      // The one thing an index seat may open is its own series page.
      expect(href, `${kind} leaked to ${role}`).toMatch(/^\/index\//)
    }
  })

  it('every seat in the product resolves only inside the areas it may enter', () => {
    const AREA_OF = [
      // The market opens its records in a sheet over `/market` (M2): `/market?sheet=…`
      // is inside the market as surely as `/market/documents/:id` is.
      [/^\/register\//, 'register'], [/^\/market(\/|\?)/, 'market'], [/^\/desk\//, 'desk'],
      [/^\/compliance\//, 'compliance'], [/^\/index\//, 'index'], [/^\/provider\//, 'provider'],
      [/^\/admin\//, 'admin'],
    ] as const
    for (const role of ALL_ROLES) {
      const v = seat(role)
      for (const kind of KINDS) {
        const href = hrefFor({ kind, id: ID }, v)
        if (!href) continue
        const hit = AREA_OF.find(([re]) => re.test(href))
        // `/series/:id` is not an area root; it is checked elsewhere. (`/signatures/:id` was
        // the other; since M1 a document opens at `/market/documents/:id`, inside the market.)
        if (!hit) continue
        expect(v.areas, `${role} got ${href} for ${kind}`).toContain(hit[1])
      }
    }
  })

  /* M2 (22 Sep 2026): the market's records open as sheets over the workspace. A listing and
     a slice are one noun to the reader, so both reach the SAME transfer sheet, keyed by the
     id the caller holds (the sheet resolves which kind it was). The desk and the provider
     keep their own pages. */
  it('opens a listing and a slice in the transfer sheet, and an RFQ in the request sheet', () => {
    for (const role of ['signing_officer', 'buyer_officer', 'owner'] as const) {
      expect(hrefFor({ kind: 'listing', id: ID }, seat(role)), role).toBe(`/market?sheet=transfer&id=${ID}`)
      expect(hrefFor({ kind: 'slice', id: ID }, seat(role)), role).toBe(`/market?sheet=transfer&id=${ID}`)
      expect(hrefFor({ kind: 'rfq', id: ID }, seat(role)), role).toBe(`/market?sheet=request&id=${ID}`)
    }
    expect(hrefFor({ kind: 'listing', id: ID }, seat('desk'))).toBe(`/desk/transfers?sheet=transfer&id=${ID}`)
    expect(hrefFor({ kind: 'rfq', id: ID }, seat('desk'))).toBeNull()
    expect(hrefFor({ kind: 'rfq', id: ID }, seat('finance'))).toBeNull()
  })

  it('opens a document inside the market (M1: /market/documents/:id), and nowhere for a seat outside it', () => {
    expect(hrefFor({ kind: 'document', id: ID }, seat('signing_officer'))).toBe(`/market/documents/${ID}`)
    expect(hrefFor({ kind: 'document', id: ID }, seat('buyer_officer'))).toBe(`/market/documents/${ID}`)
    expect(hrefFor({ kind: 'document', id: ID }, seat('desk'))).toBeNull()
  })

  it('the public series page is the fallback when the seat is not the administrator', () => {
    expect(hrefFor({ kind: 'series', id: ID }, seat('index_admin'))).toBe(`/index/series/${ID}`)
    expect(hrefFor({ kind: 'series', id: ID }, seat('owner'))).toBe(`/series/${ID}`)
  })

  it('an empty id resolves to nothing rather than to a route ending in a slash', () => {
    expect(hrefFor({ kind: 'commitment', id: '' }, seat('owner'))).toBeNull()
    expect(canOpen({ kind: 'commitment', id: '' }, seat('owner'))).toBe(false)
  })

  it('the signed report has no in-app address for anyone — the link IS the audience', () => {
    for (const role of ALL_ROLES) expect(hrefFor({ kind: 'report', id: ID }, seat(role))).toBeNull()
  })

  /* AN AREA IS NOT A PAGE (25 Sep 2026, founder answer 5; ADR-0012). A viewer built for a
     session (`entityViewerOf`) carries `mayOpen` — the page's read rule — and the resolver skips
     an address the viewer would be refused at. Here it is the bare role's rule. */
  const reader = (role: keyof typeof AREAS_BY_ROLE): Viewer => ({ areas: AREAS_BY_ROLE[role], mayOpen: (href) => mayOpenRole(role, href) })

  it('a desk viewer gets no address for an organisation (F6: no Compliance area); ops_admin gets the admin record', () => {
    expect(hrefFor({ kind: 'org', id: ID }, reader('desk'))).toBeNull()
    expect(hrefFor({ kind: 'org', id: ID }, reader('desk_lead'))).toBeNull()
    expect(hrefFor({ kind: 'org', id: ID }, reader('ops_admin'))).toBe(`/admin/orgs?sheet=org&id=${ID}`)
    expect(hrefFor({ kind: 'org', id: ID }, reader('compliance'))).toBe(`/compliance/members?sheet=member&id=${ID}`)
  })

  it('an officer is in the compliance area but opens no KYB file: the name is plain text', () => {
    for (const role of ['officer_ceo', 'officer_cto', 'officer_fin'] as const) {
      expect(hrefFor({ kind: 'org', id: ID }, reader(role)), role).toBeNull()
      expect(hrefFor({ kind: 'deal', id: ID }, reader(role)), role).toBeNull()
      expect(hrefFor({ kind: 'slice', id: ID }, reader(role)), role).toBeNull()
    }
  })

  it('compliance opens the transfer records it investigates and not the desk CRM', () => {
    expect(hrefFor({ kind: 'slice', id: ID }, reader('compliance'))).toBe(`/desk/transfers?sheet=transfer&id=${ID}`)
    expect(hrefFor({ kind: 'consent', id: ID }, reader('head_compliance'))).toBe(`/desk/transfers?sheet=transfer&id=${ID}`)
    // A listing is a transfer too (W5): compliance prechecks it in the sheet over the pipeline.
    expect(hrefFor({ kind: 'listing', id: ID }, reader('compliance'))).toBe(`/desk/transfers?sheet=transfer&id=${ID}`)
    expect(hrefFor({ kind: 'deal', id: ID }, reader('compliance'))).toBeNull()
    expect(hrefFor({ kind: 'provider', id: 'azure_foundry' }, reader('compliance'))).toBeNull()
  })

  it('never resolves a viewer carrying mayOpen to an address it refuses — for any role and kind', () => {
    for (const role of ALL_ROLES) {
      const v = reader(role)
      for (const kind of KINDS) {
        const href = hrefFor({ kind, id: ID }, v)
        if (href === null || href.startsWith('/series/')) continue
        expect(v.mayOpen!(href), `${role} got ${href} for ${kind}`).toBe(true)
      }
    }
  })
})
