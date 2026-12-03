/* Round 3 · Stage 5 (ADR-0015) — the pure rules of the lift → letter chain, without a database.

   · the letter of a posted lift goes to ONE person: instrument-specific first, then provider-wide;
     two people at the first scope that has any are the desk's choice, never a guess;
   · the buyer sends the letter on a posted slice only; every other letter is the desk's;
   · the buyer's confirmation applies to desk deals only — on a posted offer pressing Buy IS it;
   · the buyer's order agrees with a trade by decimal value, units and currency;
   · and, at the source, `sendConsentRequest` admits the buyer relation for posted slices only, and
     `createMatch` opens a confirmation window through `buyerConfirmationApplies` alone.

   The DB journeys (tests/db/consent-lift.test.ts) drive the same chain through the real
   operations. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: the core modules import the query layer, whose client opens a
// pool at import. The functions exercised here never touch it.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import { buyerConfirmationApplies } from '@/lib/actions/transfers/core/buyer-confirmation'
import { chooseAuthority, consentSentByBuyer } from '@/lib/actions/transfers/core/consent'
import { BUYER_ORDER_DOCUMENT_KIND, buyerOrderKey, offerKey, orderMatchesTrade } from '@/lib/actions/transfers/core/documents'

const code = (p: string) => readFileSync(join(process.cwd(), p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('the one person a lift’s letter goes to (19 §5)', () => {
  it('takes the single instrument-specific authority over a provider-wide one', () => {
    expect(chooseAuthority([{ id: 'wide', instrument: null }, { id: 'ptu', instrument: 'azure_ptu' }], 'azure_ptu')).toEqual({ kind: 'one', id: 'ptu', scope: 'instrument' })
  })

  it('falls back to the single provider-wide authority', () => {
    expect(chooseAuthority([{ id: 'wide', instrument: null }, { id: 'other', instrument: 'vertex_gsu' }], 'azure_ptu')).toEqual({ kind: 'one', id: 'wide', scope: 'provider' })
  })

  it('nobody on the register is `none` — the slice waits at matched for the desk (no_person)', () => {
    expect(chooseAuthority([], 'azure_ptu')).toEqual({ kind: 'none' })
    expect(chooseAuthority([{ id: 'other', instrument: 'vertex_gsu' }], 'azure_ptu')).toEqual({ kind: 'none' })
  })

  it('two people at the first scope that has any is the desk’s choice, never a guess', () => {
    expect(chooseAuthority([{ id: 'a', instrument: 'azure_ptu' }, { id: 'b', instrument: 'azure_ptu' }, { id: 'wide', instrument: null }], 'azure_ptu')).toEqual({ kind: 'ambiguous', count: 2, scope: 'instrument' })
    expect(chooseAuthority([{ id: 'a', instrument: null }, { id: 'b', instrument: null }], 'azure_ptu')).toEqual({ kind: 'ambiguous', count: 2, scope: 'provider' })
  })
})

describe('who sends the letter, and who confirms', () => {
  it('the buyer sends the letter on a posted slice only', () => {
    expect(consentSentByBuyer('posted')).toBe(true)
    for (const mode of ['desk', 'rfq', null, undefined]) expect(consentSentByBuyer(mode)).toBe(false)
  })

  it('the buyer’s confirmation applies to desk deals only: on a posted offer pressing Buy is the confirmation', () => {
    expect(buyerConfirmationApplies('desk')).toBe(true)
    for (const mode of ['posted', 'rfq', null, undefined]) expect(buyerConfirmationApplies(mode)).toBe(false)
  })

  it('createMatch opens a window and the notice mails only through buyerConfirmationApplies', () => {
    const match = code('lib/actions/transfers/core/match.ts')
    expect(match).toMatch(/buyerConfirmationApplies\(input\.priceMode\)\s*\?\s*await buyerConfirmationGate/)
    const bc = code('lib/actions/transfers/core/buyer-confirmation.ts')
    expect(bc).toMatch(/if \(!buyerConfirmationApplies\(a\.priceMode\)\) return \{ required: false \}/)
    expect(bc).toMatch(/if \(!buyerConfirmationApplies\(notice\.priceMode\)\) return/)
  })

  it('sendConsentRequest admits the buyer relation only when the slice is posted', () => {
    const consent = code('lib/actions/transfers/core/consent.ts')
    expect(consent).toMatch(/posted \? \['desk', 'buyer'\] : \['desk'\]/)
    expect(consent).toMatch(/const posted = consentSentByBuyer\(s\.price_mode\)/)
  })
})

describe('the buyer’s order', () => {
  it('is filed as `buyer_order` under the slice’s key, beside the offer’s convention', () => {
    expect(BUYER_ORDER_DOCUMENT_KIND).toBe('buyer_order')
    expect(buyerOrderKey('s-1')).toBe('slice/s-1/buyer-order')
    expect(offerKey('l-1')).toBe('listing/l-1/seller-schedule')
  })

  it('agrees with a trade by decimal value, units and currency', () => {
    const order = { price_per_unit: '50.0000000000', units: '10.000000', currency: 'USD' }
    expect(orderMatchesTrade(order, { price: '50', units: '10', currency: 'USD' })).toBe(true)
    expect(orderMatchesTrade(order, { price: '50.01', units: '10', currency: 'USD' })).toBe(false)
    expect(orderMatchesTrade(order, { price: '50', units: '11', currency: 'USD' })).toBe(false)
    expect(orderMatchesTrade(order, { price: '50', units: '10', currency: 'TRY' })).toBe(false)
  })
})
