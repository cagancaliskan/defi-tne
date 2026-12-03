/* The action register, the zod boundary and the database-refusal reader — asserted without
   a database. Claims about DATA: every exported Server Action is registered with a
   permission some customer seat holds; every mutating schema demands the client key; the
   message catalogue covers every code in both locales. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), authSql: () => ({}), loadClockOverride: async () => null }))

import { PERMS, type Role } from '@/lib/auth/roles'
import { dbRefusalCode } from '@/lib/actions/market-seller/guard'
import { MARKET_SELLER_REFUSALS } from '@/lib/actions/market-seller/refusals'
import { CHECK_AUDIT, MARKET_SELLER_ACTIONS, SELL_AUDIT } from '@/lib/actions/market-seller/registry'
import { AskSchema, CountersignSchema, DeliveryStartSchema, QuoteSchema, SellSchema, UNUSUAL_CHIPS, WithdrawSchema } from '@/lib/actions/market-seller/schemas'

const ROOT = process.cwd()
const DIR = join(ROOT, 'lib/actions/market-seller')
const KEY = 'k-0123456789'
const UUID = '2f1c7b4e-4a3b-5c6d-8e9f-0a1b2c3d4e5f'

function serverActions(): string[] {
  const out: string[] = []
  for (const f of readdirSync(DIR)) {
    const src = readFileSync(join(DIR, f), 'utf8')
    if (!/^'use server'/.test(src)) continue
    for (const m of src.matchAll(/export async function (\w+)/g)) out.push(`market-seller/${f.replace(/\.ts$/, '')}.${m[1]}`)
  }
  return out.sort()
}

describe('market-seller action registry', () => {
  it('every exported Server Action is registered, and nothing else is', () => {
    expect(MARKET_SELLER_ACTIONS.map((a) => a.name).sort()).toEqual(serverActions())
  })

  it('every action asserts a permission that a customer seat holds', () => {
    const customerRoles: Role[] = ['owner', 'admin', 'finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer']
    for (const a of MARKET_SELLER_ACTIONS) {
      expect(a.permission, a.name).not.toBeNull()
      expect(customerRoles.some((r) => (PERMS[r] as readonly string[]).includes(a.permission!)), `${a.name} → ${a.permission}`).toBe(true)
    }
  })

  it('listing and quoting are the signing officer’s; a viewer or engineer can do none of it', () => {
    for (const a of MARKET_SELLER_ACTIONS) {
      expect((PERMS.signing_officer as readonly string[]).includes(a.permission!), a.name).toBe(true)
      expect((PERMS.viewer as readonly string[]).includes(a.permission!), a.name).toBe(false)
      expect((PERMS.engineer as readonly string[]).includes(a.permission!), a.name).toBe(false)
    }
  })

  it('no seller verb leaks into a staff, index or regulator role (T&E never principal)', () => {
    const verbs = new Set<string>(MARKET_SELLER_ACTIONS.map((a) => a.permission ?? '').filter((p) => p !== 'signature.sign'))
    const others: Role[] = ['desk', 'desk_lead', 'compliance', 'head_compliance', 'ops_admin', 'index_admin', 'oversight_member', 'index_analyst', 'reader']
    for (const r of others) for (const p of PERMS[r]) expect(verbs.has(p), `${r} → ${p}`).toBe(false)
  })

  it('audit actions are unique, dotted identifiers', () => {
    const seen = new Set<string>()
    for (const a of MARKET_SELLER_ACTIONS) {
      expect(a.auditAction).toMatch(/^[a-z_]+(\.[a-z_]+)+$/)
      expect(seen.has(a.auditAction), a.auditAction).toBe(false)
      seen.add(a.auditAction)
    }
  })

  it('the seven one-button steps (W2 R19) and the three-screen actions (Round 3 · Stage 4) are gone', () => {
    const names = MARKET_SELLER_ACTIONS.map((a) => a.name)
    for (const gone of [
      'chooseCommitmentAction', 'createSliceAction', 'pollAttestationAction', 'uploadProbeReceiptAction', 'computeCorridorAction', 'runScreenAction', 'precheckAction',
      'declareProvenanceAction', 'checkPriceAction', 'signDistressAttestationAction', 'signAndSubmitAction',
    ]) {
      expect(names, gone).not.toContain(`market-seller/wizard.${gone}`)
    }
  })

  it('the declaration and the transfer terms are two acts with two audit rows', () => {
    expect(SELL_AUDIT.declaration).toBe('listing.provenance.declare')
    expect(SELL_AUDIT.offer).toBe('listing.schedule.sign')
    expect(SELL_AUDIT.declaration).not.toBe(SELL_AUDIT.offer)
  })

  it('Sell in one screen (Round 3 · Stage 4): one action, `listing.create` at the guard, its own audit action', () => {
    expect(MARKET_SELLER_ACTIONS.find((a) => a.name === 'market-seller/wizard.sellAction')).toEqual({ name: 'market-seller/wizard.sellAction', permission: 'listing.create', auditAction: 'listing.sell' })
    // The handler also asks the listing verb, because the one button lists the offer.
    const src = readFileSync(join(DIR, 'wizard.ts'), 'utf8')
    const sell = src.slice(src.indexOf('export async function sellAction'))
    expect(sell).toMatch(/can\(session, 'listing\.transition\.listed'\)/)
    expect(sell).toMatch(/requireSignableTexts\(tenant\)/)
  })

  it('SELL_AUDIT: sellAction\'s sub-steps keep the rows they always wrote, in the act order', () => {
    expect(Object.values(SELL_AUDIT)).toEqual([
      'register.commitment.save', 'listing.create', 'listing.provenance.declare',
      'attestation.probe_receipt', 'attestation.poll', 'spread.compute', 'screen.run', 'listing.wizard.precheck',
      'screen.distress_attestation', 'listing.schedule.sign',
    ])
    const src = readFileSync(join(DIR, 'wizard.ts'), 'utf8')
    for (const v of Object.values(SELL_AUDIT)) expect(src, v).toContain(`'${v}'`)
    expect(Object.values(SELL_AUDIT)).not.toContain('listing.sell')
  })

  it('nothing in the seller actions writes market.listing.commitment_check — the database derives it (0402)', () => {
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.ts'))) {
      const body = readFileSync(join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(body, f).not.toMatch(/commitment_check\s*=/)
      expect(body, f).not.toMatch(/insert into market\.listing[^;]*commitment_check/)
    }
  })

  it('CHECK_AUDIT: the checks keep their own audit rows — dotted, unique, in the act order', () => {
    const values = Object.values(CHECK_AUDIT)
    for (const v of values) expect(v).toMatch(/^[a-z_]+(\.[a-z_]+)+$/)
    expect(new Set(values).size).toBe(values.length)
    expect(values).toEqual(['attestation.probe_receipt', 'attestation.poll', 'spread.compute', 'screen.run', 'listing.wizard.precheck'])
    for (const v of values) expect(MARKET_SELLER_ACTIONS.map((a) => a.auditAction), v).not.toContain(v)
  })
})

describe('the zod boundary (COMMON §9; Invariant 23)', () => {
  const mutating = [
    [SellSchema, { commitmentId: UUID, units: '10', price: '95', unusual: 'no', confirm: 'on' }],
    [SellSchema, { listingId: UUID, confirm: 'on' }],
    [DeliveryStartSchema, { requestedOn: '2026-09-20' }],
    [WithdrawSchema, { listingId: UUID }],
    [AskSchema, { listingId: UUID, ask: '10' }],
    [QuoteSchema, { rfqId: UUID, pricePerUnit: '1', units: '1', confirm: 'on' }],
    [CountersignSchema, { envelopeId: UUID }],
  ] as const

  it('every mutating schema refuses a submit without the client idempotency key', () => {
    for (const [schema, body] of mutating) {
      expect(schema.safeParse(body).success).toBe(false)
      expect(schema.safeParse({ ...body, idempotencyKey: KEY }).success).toBe(true)
    }
  })

  it('prices are signed decimal strings — a negative quote is legal (20 §5 the sign), U+2212 accepted', () => {
    expect(QuoteSchema.parse({ idempotencyKey: KEY, rfqId: UUID, pricePerUnit: '−0.25', units: '5', confirm: 'on' }).pricePerUnit).toBe('-0.25')
    const resume = { idempotencyKey: KEY, listingId: UUID, confirm: 'on' }
    expect(SellSchema.parse({ ...resume, price: '+12.5' }).price).toBe('12.5')
    expect(SellSchema.parse({ ...resume, price: '−3.5' }).price).toBe('-3.5')
    expect(SellSchema.safeParse({ ...resume, price: '1e3' }).success).toBe(false)
  })

  it('a blank receipt is none', () => {
    expect(SellSchema.parse({ idempotencyKey: KEY, listingId: UUID, confirm: 'on', receipt: '' }).receipt).toBeUndefined()
  })

  it('units are positive decimals with at most six places', () => {
    const base = { idempotencyKey: KEY, commitmentId: UUID, price: '95', unusual: 'no', confirm: 'on' }
    expect(SellSchema.safeParse({ ...base, units: '-1' }).success).toBe(false)
    expect(SellSchema.safeParse({ ...base, units: '1.0000001' }).success).toBe(false)
    expect(SellSchema.safeParse({ ...base, units: '1.5' }).success).toBe(true)
  })

  it('without a draft the offer must start one: the commitment, the units, the price and the answer are required', () => {
    const base = { idempotencyKey: KEY, confirm: 'on' }
    const noDraft = SellSchema.safeParse(base)
    expect(noDraft.success).toBe(false)
    expect(noDraft.error?.issues.map((i) => i.path.join('.')).sort()).toEqual(['commitmentId', 'price', 'units', 'unusual'])
    expect(SellSchema.safeParse({ ...base, commitmentId: UUID }).success).toBe(false)
    expect(SellSchema.safeParse({ ...base, listingId: UUID }).success).toBe(true)
  })

  it('no free-text terms exist: an answer is yes or no, and the one note is the declaration\'s', () => {
    const offer = { idempotencyKey: KEY, commitmentId: UUID, units: '1', price: '95', confirm: 'on' }
    expect(SellSchema.safeParse({ ...offer, unusual: 'maybe' }).success).toBe(false)
    expect(Object.keys(SellSchema.parse({ ...offer, unusual: 'no', terms: 'net 30' })), 'terms').not.toContain('terms')
  })

  describe('SellSchema — the one screen', () => {
    const offer = { idempotencyKey: KEY, commitmentId: UUID, units: '10', price: '95', unusual: 'no', confirm: 'on' }

    it('a new offer needs the commitment, the units, the price, the answer and the tick', () => {
      expect(SellSchema.safeParse(offer).success).toBe(true)
      for (const k of ['commitmentId', 'units', 'price', 'unusual', 'confirm'] as const) {
        expect(SellSchema.safeParse({ ...offer, [k]: undefined }).success, k).toBe(false)
      }
    })

    it('"Anything unusual?" has no default, and a Yes must say what: a chip or a note', () => {
      const r = SellSchema.safeParse({ ...offer, unusual: undefined })
      expect(r.success).toBe(false)
      expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('unusual')
      expect(SellSchema.safeParse({ ...offer, unusual: 'yes' }).success).toBe(false)
      expect(SellSchema.safeParse({ ...offer, unusual: 'yes', note: '   ' }).success).toBe(false)
      for (const chip of UNUSUAL_CHIPS) expect(SellSchema.safeParse({ ...offer, unusual: 'yes', [chip]: 'on' }).success, chip).toBe(true)
      expect(SellSchema.safeParse({ ...offer, unusual: 'yes', note: 'Bought from a former partner in 2025.' }).success).toBe(true)
      expect(SellSchema.safeParse({ ...offer, unusual: 'maybe' }).success).toBe(false)
    })

    it('the note is at most 500 characters, trimmed, and blank is none', () => {
      expect(SellSchema.safeParse({ ...offer, unusual: 'yes', note: 'x'.repeat(501) }).success).toBe(false)
      expect(SellSchema.parse({ ...offer, unusual: 'yes', note: `  ${'x'.repeat(500)}  ` }).note).toHaveLength(500)
      expect(SellSchema.parse({ ...offer, note: '' }).note).toBeUndefined()
    })

    it('one chip per declaration column: seven, exactly', () => {
      expect([...UNUSUAL_CHIPS]).toEqual(['promotional', 'granted', 'thirdParty', 'creditBroker', 'dispute', 'notPermitted', 'pledged'])
    })

    it('a draft resumes on its id alone; the price may be fixed already, the answer filed already', () => {
      expect(SellSchema.safeParse({ idempotencyKey: KEY, listingId: UUID, confirm: 'on' }).success).toBe(true)
      expect(SellSchema.safeParse({ idempotencyKey: KEY, listingId: UUID, confirm: 'on', lowPrice: 'on' }).success).toBe(true)
      expect(SellSchema.safeParse({ idempotencyKey: KEY, listingId: UUID }).success).toBe(false)
    })

    it('a committed rate is a positive decimal; how it is paid is never read (SEC-024)', () => {
      expect(SellSchema.safeParse({ ...offer, committedRate: '0.0240' }).success).toBe(true)
      expect(SellSchema.safeParse({ ...offer, committedRate: '-1' }).success).toBe(false)
      expect('economicStructure' in SellSchema.parse({ ...offer, economicStructure: 'prepaid' })).toBe(false)
    })

    it('the receipt is at most 20,000 characters; the price a signed decimal', () => {
      expect(SellSchema.safeParse({ ...offer, receipt: 'x'.repeat(20_001) }).success).toBe(false)
      expect(SellSchema.parse({ ...offer, price: '−3.5' }).price).toBe('-3.5')
      expect(SellSchema.safeParse({ ...offer, price: '1e3' }).success).toBe(false)
    })
  })

  it('a delivery start is a calendar date — the tripwire reads it, it is never stored on a listing', () => {
    expect(DeliveryStartSchema.safeParse({ idempotencyKey: KEY, requestedOn: 'next quarter' }).success).toBe(false)
  })
})

describe('database refusals', () => {
  it('only a guard’s deliberate refusal (23514 with reason=<code>) is read back as a refusal', () => {
    expect(dbRefusalCode({ code: '23514', detail: 'reason=credit_broker' })).toBe('credit_broker')
    expect(dbRefusalCode({ code: '23514', detail: 'Failing row contains (…)' })).toBeNull()
    expect(dbRefusalCode({ code: '23505', detail: 'reason=credit_broker' })).toBeNull()
    expect(dbRefusalCode(new Error('x'))).toBeNull()
  })
})

describe('messages — both locales, same keys, every code', () => {
  const en = JSON.parse(readFileSync(join(ROOT, 'messages/en/market-seller.json'), 'utf8'))
  const tr = JSON.parse(readFileSync(join(ROOT, 'messages/tr/market-seller.json'), 'utf8'))
  const keys = (o: unknown, p = ''): string[] =>
    typeof o === 'object' && o !== null ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]

  it('en and tr carry exactly the same keys', () => {
    expect(keys(tr).sort()).toEqual(keys(en).sort())
  })

  it('every refusal code has a sentence in both locales', () => {
    for (const code of Object.keys(MARKET_SELLER_REFUSALS)) {
      expect(en.refusals[code], `en ${code}`).toBeTruthy()
      expect(tr.refusals[code], `tr ${code}`).toBeTruthy()
    }
  })
})
