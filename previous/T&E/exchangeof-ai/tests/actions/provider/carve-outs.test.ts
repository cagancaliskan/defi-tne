/* `lib/actions/provider/carve-outs.ts`'s input shape — the REAL one.

   This file used to re-declare the schema, with a header explaining that the action module
   is `'use server'` (so it may export only async functions) and pulls in the database client
   at import time, and that "a drift here is caught by the real form failing validation in a
   live smoke test, not by this file". There was no drift: the copy matched the original, and
   both were wrong about what a browser actually posts — a blank `<select>` and a blank text
   input post `''`, and an unticked checkbox is not posted at all, so a class-wide proposal
   (no instrument, no cap, evidence box unticked — the commonest one there is) came back with
   four field errors and could not be submitted. A copy of a schema cannot catch that, because
   it is a copy of the mistake.

   The schemas now live in `lib/actions/provider/carve-out-form.ts`, which is not
   `'use server'` and imports nothing but zod, so this file judges the shape the form meets. */
import { describe, expect, it } from 'vitest'
import { ProposeCarveOut, SignCarveOut } from '@/lib/actions/provider/carve-out-form'

const VALID_KEY = 'idem-key-01'

describe('ProposeCarveOut — the class-wide standing carve-out proposal (19 §3)', () => {
  it('accepts the minimal shape: just a class and the idempotency key', () => {
    const r = ProposeCarveOut.safeParse({ idempotencyKey: VALID_KEY, class: 'intra_group', evidencePackAsConsentRecord: 'on' })
    expect(r.success).toBe(true)
  })

  it('refuses a class-less proposal', () => {
    expect(ProposeCarveOut.safeParse({ idempotencyKey: VALID_KEY, evidencePackAsConsentRecord: 'on' }).success).toBe(false)
  })

  it('refuses a non-numeric cap', () => {
    const r = ProposeCarveOut.safeParse({ idempotencyKey: VALID_KEY, class: 'intra_group', capPerQuarter: 'a lot', capCurrency: 'USD', evidencePackAsConsentRecord: 'on' })
    expect(r.success).toBe(false)
  })

  it('the checkbox coerces the same way every other form checkbox does — "on" is true, absent is false', () => {
    const on = ProposeCarveOut.parse({ idempotencyKey: VALID_KEY, class: 'intra_group', evidencePackAsConsentRecord: 'on' })
    expect(on.evidencePackAsConsentRecord).toBe(true)
    const off = ProposeCarveOut.parse({ idempotencyKey: VALID_KEY, class: 'intra_group', evidencePackAsConsentRecord: undefined })
    expect(off.evidencePackAsConsentRecord).toBe(false)
  })

  it('accepts a full proposal with cap, currency, instrument and note', () => {
    const r = ProposeCarveOut.safeParse({
      idempotencyKey: VALID_KEY,
      class: 'intra_group',
      instrument: 'azure_ptu',
      capPerQuarter: '500000.000000',
      capCurrency: 'USD',
      evidencePackAsConsentRecord: 'on',
      note: 'seed exhibit',
    })
    expect(r.success).toBe(true)
  })
})

describe('ProposeCarveOut — the cap currency is one <Money> can render (ADR-06)', () => {
  it('accepts USD and TRY', () => {
    for (const capCurrency of ['USD', 'TRY']) {
      expect(ProposeCarveOut.safeParse({ idempotencyKey: VALID_KEY, class: 'intra_group', capPerQuarter: '500000', capCurrency, evidencePackAsConsentRecord: 'on' }).success).toBe(true)
    }
  })
  it('refuses any other three-letter code', () => {
    expect(ProposeCarveOut.safeParse({ idempotencyKey: VALID_KEY, class: 'intra_group', capPerQuarter: '500000', capCurrency: 'EUR', evidencePackAsConsentRecord: 'on' }).success).toBe(false)
  })
})

describe('SignCarveOut — signing a specific proposal by id', () => {
  it('needs a real uuid, not an arbitrary string', () => {
    expect(SignCarveOut.safeParse({ idempotencyKey: VALID_KEY, proposalId: 'not-a-uuid' }).success).toBe(false)
  })
  it('accepts a well-formed request', () => {
    expect(SignCarveOut.safeParse({ idempotencyKey: VALID_KEY, proposalId: '11111111-1111-4111-8111-111111111111' }).success).toBe(true)
  })
})

describe('the idempotency key is never optional on a mutating form (COMMON.md §9)', () => {
  it('a request with a short/blank key is refused before the operation ever runs', () => {
    expect(ProposeCarveOut.safeParse({ idempotencyKey: 'short', class: 'intra_group', evidencePackAsConsentRecord: 'on' }).success).toBe(false)
  })
})

/* What a browser actually posts. These are the four fields `/provider/carve-outs` renders
   and the state they are in before anyone touches them (components/provider/
   carve-out-forms.tsx): the instrument `<select>` has a blank first option, the cap and its
   currency are empty text inputs, and the evidence checkbox is unticked and therefore absent
   from the FormData altogether. */
describe('the untouched form — the proposal a provider submits without filling anything optional in', () => {
  const untouched = { idempotencyKey: VALID_KEY, class: 'intra_group', instrument: '', capPerQuarter: '', capCurrency: '', note: '' }

  it('is accepted, and every blank optional field comes out undefined rather than ""', () => {
    const r = ProposeCarveOut.safeParse(untouched)
    expect(r.error?.issues.map((i) => i.path.join('.')) ?? []).toEqual([])
    expect(r.success).toBe(true)
    if (!r.success) return
    expect(r.data.instrument).toBeUndefined()
    expect(r.data.capPerQuarter).toBeUndefined()
    expect(r.data.capCurrency).toBeUndefined()
    expect(r.data.note).toBeUndefined()
  })

  it('reads an absent checkbox as false — an unticked box is not in the FormData at all', () => {
    const r = ProposeCarveOut.safeParse(untouched)
    expect(r.success && r.data.evidencePackAsConsentRecord).toBe(false)
  })

  it('still refuses a blank class — the one field the form marks required', () => {
    expect(ProposeCarveOut.safeParse({ ...untouched, class: '' }).success).toBe(false)
  })

  it('still refuses a cap that is not a decimal, and an instrument that is not one of the six', () => {
    expect(ProposeCarveOut.safeParse({ ...untouched, capPerQuarter: 'a lot', capCurrency: 'USD' }).success).toBe(false)
    expect(ProposeCarveOut.safeParse({ ...untouched, instrument: 'azure_reserved' }).success).toBe(false)
  })

  it('takes the currency the field is typed in, in either case, and no third currency', () => {
    const lower = ProposeCarveOut.safeParse({ ...untouched, capPerQuarter: '500000', capCurrency: 'try' })
    expect(lower.success && lower.data.capCurrency).toBe('TRY')
    expect(ProposeCarveOut.safeParse({ ...untouched, capPerQuarter: '500000', capCurrency: 'eur' }).success).toBe(false)
  })
})
