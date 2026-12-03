/* The provider reads what it consents to — Wave 0, G4, 24 Sep 2026.

   `sendConsentRequest` (lib/actions/transfers/core/consent.ts) records a hashed letter and a
   hashed slice schedule on every request, and `/provider/consents/[id]` used to draw neither.
   lib/queries/provider/consents.ts now opens both through the provider view (0802), re-hashes
   the bytes, and returns WHITELISTED fields only when the bytes still hash to what was recorded.
   This file proves the pure half without a database (the view half is
   tests/db/provider-read-path.test.ts):

     · the schedule's `price_per_unit`, `currency` and both tenant ids never come out (D3);
     · the letter's fields come out, and nothing outside the whitelist does;
     · a changed, missing or unreadable document is reported as such and carries no fields;
     · the page draws Consent only when both documents are intact, and the action refuses the
       same case on its own (source-level, so a later edit cannot drop either half). */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: the module imports the query layer and the adapters, whose
// clients open a pool at first use. The functions exercised here never touch either.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
vi.mock('@/adapters', () => ({ adapters: async () => ({ blobs: { get: async () => null } }) }))

import { canonicalJson, type Json } from '@/domain/audit'
import { judgeDocument, readConstraints, whitelistLetter, whitelistSchedule } from '@/lib/queries/provider/consents'

const SELLER_TENANT = '6f1c1f9e-2a5b-4c1e-9d0a-111111111111'
const BUYER_TENANT = '6f1c1f9e-2a5b-4c1e-9d0a-222222222222'
const SLICE = '6f1c1f9e-2a5b-4c1e-9d0a-333333333333'

/** The schedule exactly as `sendConsentRequest` records it. */
const SCHEDULE = {
  slice_id: SLICE,
  instrument: 'azure_ptu',
  units: '100.000000',
  unit: 'PTU-month',
  price_per_unit: '92.0000000000',
  currency: 'USD',
  seller: SELLER_TENANT,
  buyer: BUYER_TENANT,
}

/** The letter exactly as `sendConsentRequest` records it. */
const LETTER = {
  slice_id: SLICE,
  to_authority: 'Reservations Program Manager, EMEA',
  provider: 'azure_foundry',
  seller: 'Design Partner Ltd',
  buyer: 'Buyer Four Ltd',
  instrument: 'azure_ptu',
  units: '100.000000',
  unit: 'PTU-month',
  expires_on: '2027-06-30',
  transfer_by: '2027-02-11',
  per_transaction: true,
  broker_not_principal: 'T&E is broker and not principal to this transfer.',
}

const bytesOf = (body: Json) => new TextEncoder().encode(canonicalJson(body))
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

const ROOT = join(__dirname, '..', '..', '..')
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('the whitelist (D3: the provider never sees the price or a tenant id)', () => {
  it('the schedule gives instrument, units and unit — and drops price, currency and both tenant ids', () => {
    const out = whitelistSchedule(SCHEDULE)
    expect(out).toEqual({ instrument: 'azure_ptu', units: '100.000000', unit: 'PTU-month' })
    const flat = JSON.stringify(out)
    for (const leaked of ['92.0000000000', 'USD', SELLER_TENANT, BUYER_TENANT, SLICE, 'price', 'currency']) expect(flat, leaked).not.toContain(leaked)
  })

  it('the letter gives its named fields and nothing else', () => {
    const out = whitelistLetter({ ...LETTER, price_per_unit: '92.0000000000', seller_tenant_id: SELLER_TENANT })
    expect(out).toEqual({
      toAuthority: 'Reservations Program Manager, EMEA',
      provider: 'azure_foundry',
      seller: 'Design Partner Ltd',
      buyer: 'Buyer Four Ltd',
      instrument: 'azure_ptu',
      units: '100.000000',
      unit: 'PTU-month',
      expiresOn: '2027-06-30',
      transferBy: '2027-02-11',
      perTransaction: true,
      brokerNotPrincipal: 'T&E is broker and not principal to this transfer.',
      // 0609: a letter that is the notice of a consent under a standing carve-out carries these two.
      consentBasis: null,
      notice: null,
    })
    const flat = JSON.stringify(out)
    for (const leaked of ['92.0000000000', SELLER_TENANT, SLICE]) expect(flat, leaked).not.toContain(leaked)
  })

  it('a malformed value is dropped, never passed through to a formatter that would throw', () => {
    const out = whitelistLetter({ ...LETTER, expires_on: '30/06/2027', transfer_by: null, per_transaction: 'yes', unit: 42 })
    expect(out).toMatchObject({ seller: 'Design Partner Ltd', expiresOn: null, transferBy: null, perTransaction: null, unit: null })
    // …and a letter that no longer names both parties and what moves is not a letter at all.
    expect(whitelistLetter({ ...LETTER, units: '1e9' })).toBeNull()
    expect(whitelistLetter({ ...LETTER, buyer: '' })).toBeNull()
    expect(whitelistLetter([LETTER])).toBeNull()
    expect(whitelistSchedule({ ...SCHEDULE, units: 'lots' })).toBeNull()
  })

  it('the listing constraints read as the wizard writes them', () => {
    expect(readConstraints({ model_lock: ['gpt-4o', 7], region: 'westeurope', data_class: 'D2', workload_restriction: null })).toEqual({
      modelLock: ['gpt-4o'],
      region: 'westeurope',
      dataClass: 'D2',
      workloadRestriction: null,
    })
    expect(readConstraints({})).toBeNull()
    expect(readConstraints(null)).toBeNull()
  })
})

describe('the integrity check: fields only for bytes that still hash to what was sent', () => {
  it('intact: the recorded hash matches, and the whitelisted fields come back', () => {
    const b = bytesOf(SCHEDULE)
    const d = judgeDocument(sha(b), b, whitelistSchedule)
    expect(d.status).toBe('intact')
    expect(d.recordedSha256).toBe(sha(b))
    expect(d.currentSha256).toBe(sha(b))
    expect(d.fields).toEqual({ instrument: 'azure_ptu', units: '100.000000', unit: 'PTU-month' })
  })

  it('a char(64) hash with padding still compares as the same hash', () => {
    const b = bytesOf(LETTER)
    expect(judgeDocument(`${sha(b)} `, b, whitelistLetter).status).toBe('intact')
  })

  it('changed: the bytes no longer hash to the recorded sha256 — reported, and no field is shown', () => {
    const sent = bytesOf(LETTER)
    const now = bytesOf({ ...LETTER, buyer: 'Someone Else Ltd' })
    const d = judgeDocument(sha(sent), now, whitelistLetter)
    expect(d.status).toBe('changed')
    expect(d.recordedSha256).toBe(sha(sent))
    expect(d.currentSha256).toBe(sha(now))
    expect(d.fields).toBeNull()
  })

  it('missing: no pointer, or a pointer with no bytes behind it', () => {
    expect(judgeDocument(null, null, whitelistLetter)).toMatchObject({ status: 'missing', fields: null })
    expect(judgeDocument(sha(bytesOf(LETTER)), null, whitelistLetter)).toMatchObject({ status: 'missing', fields: null, currentSha256: null })
  })

  it('unreadable: intact bytes that are not a JSON letter (a PDF, a list, a body naming nobody)', () => {
    const pdf = new TextEncoder().encode('%PDF-1.7 binary')
    expect(judgeDocument(sha(pdf), pdf, whitelistLetter)).toMatchObject({ status: 'unreadable', fields: null })
    const list = bytesOf([1, 2, 3])
    expect(judgeDocument(sha(list), list, whitelistLetter)).toMatchObject({ status: 'unreadable', fields: null })
    const bad = new Uint8Array([0xff, 0xfe, 0x00])
    expect(judgeDocument(sha(bad), bad, whitelistSchedule)).toMatchObject({ status: 'unreadable', fields: null })
  })
})

describe('both halves of the rule: no Consent without both documents intact', () => {
  it('consentDetail is answerable only when the letter AND the schedule are intact', () => {
    const c = code('lib/queries/provider/consents.ts')
    expect(c).toContain("answerable: letter.status === 'intact' && schedule.status === 'intact'")
    // the price never enters the query at all, not even to be dropped later
    expect(c).not.toMatch(/price_per_unit|committed_rate|\bask\b/)
  })

  it('the request sheet draws the documents above the answer, and Consent only when answerable (W5-L4)', () => {
    const c = code('app/[locale]/(provider)/provider/_sheets/request.tsx')
    expect(c).toContain('const documents = <ConsentDocuments documents={cr.documents} />')
    // Rendered order inside the action block: the documents, then the answer.
    const block = c.slice(c.indexOf('data-sheet-actions'))
    expect(block.indexOf('{documents}')).toBeGreaterThan(-1)
    expect(block.indexOf('{documents}')).toBeLessThan(block.indexOf('{action}'))
    expect(c).toMatch(/maySign && cr\.documents\.answerable \? <SignConsentForm/)
    // Refuse needs no document and stays.
    expect(c).toMatch(/\{mayRefuse \? \(\s*<RefuseConsentForm/)
  })

  it('recordProviderResponse refuses a consent whose letter or schedule is absent or changed, before any row is written', () => {
    const c = code('lib/actions/transfers/core/consent.ts')
    const guard = c.indexOf('await requireConsentDocuments(cr)')
    expect(guard).toBeGreaterThan(-1)
    // The instrument row is the write the guard must precede (SEC-L3 moved it from a
    // `kind: 'consent_instrument'` document to the market.consent_instrument insert). The file has
    // two such inserts since 0609 — the carve-out's, which needs no provider answer and so no
    // guard, and this answer's — so the ones asked about are those AFTER the guard, in this function.
    const insert = c.indexOf('insert into market.consent_instrument', guard)
    const consented = c.indexOf("set state = 'consented'", guard)
    expect(insert).toBeGreaterThan(guard)
    expect(consented).toBeGreaterThan(guard)
    expect(c.lastIndexOf('export async function', guard)).toBe(c.indexOf('export async function recordProviderResponse'))
    expect(c).toMatch(/async function requireConsentDocuments[\s\S]*a\.blobs\.get\([\s\S]*createHash\('sha256'\)/)
  })
})
