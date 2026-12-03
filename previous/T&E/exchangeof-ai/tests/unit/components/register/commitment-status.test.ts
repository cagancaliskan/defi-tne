/* components/register/commitment-status.ts — a commitment's chip, its one action, and the provider's
   name beside its label (W3-L1, 26 Sep 2026; w3-register.md §4.1, §4.2, §9.1; BUILD-SPEC-W3-7 V6, §3.8).

   What is proved:
     · the chip's precedence: Terms not entered › On offer › Not checked yet › Checked, and "Terms
       not entered" means a term a transfer reads (`SELL_TERMS`) and needs you only when you can
       enter them (founder, 9 Oct 2026; plan 3a);
     · the one-action table of A3 §4.2, re-ordered 9 Oct 2026, row by row — Put it on offer with
       Finish the terms as its secondary link when a sell term is pending and the seat sells a
       listable record (the transfer walk Z4–Z8, 10 Oct 2026: Sell asks the missing sell terms),
       Finish the terms (to the FIRST pending sell term) when it cannot sell, Put it on offer
       (verified or not), Verify, Edit terms, or nothing;
     · V6: "may verify" is the server's `canVerify`. A seat that holds the verify verb but whom the
       server refuses (the author, an unconfirmed signer, T0) is shown no Verify, and nothing here
       reads the verb;
     · a personal account whose texts are pending is never offered Sell, however listable;
     · `providerSuffix`: the provider's name only when the label does not already say it. */
import { describe, expect, it } from 'vitest'

import { DETAIL_TERMS, SELL_TERMS } from '@/domain/register/terms'
import {
  ACTION_LABEL,
  COMMITMENT_STATUSES,
  commitmentAction,
  commitmentStatus,
  providerSuffix,
  statusChip,
  type ActionFacts,
  type ActionSeat,
} from '@/components/register/commitment-status'
import { routes, withQuery } from '@/lib/routes'

const ID = '11111111-1111-4111-8111-111111111111'

const facts = (over: Partial<ActionFacts> = {}): ActionFacts => ({ id: ID, termsPending: [], dataQuality: 'unverified', listable: false, ...over })
const seat = (over: Partial<ActionSeat> = {}): ActionSeat => ({ canWrite: false, canVerify: false, canSell: false, textsSignable: true, ...over })

describe('commitmentStatus: one chip, first that holds', () => {
  it('Terms not entered › On offer › Not checked yet › Checked', () => {
    expect(commitmentStatus({ termsPending: ['model_locked'], dataQuality: 'verified', listingState: 'listed' })).toBe('termsPending')
    // An optional detail never makes the chip.
    expect(commitmentStatus({ termsPending: ['rollover'], dataQuality: 'verified', listingState: 'listed' })).toBe('onOffer')
    expect(commitmentStatus({ termsPending: ['rollover'], dataQuality: 'unverified' })).toBe('notVerified')
    // An unchecked commitment can be on offer now.
    expect(commitmentStatus({ termsPending: [], dataQuality: 'unverified', listingState: 'listed' })).toBe('onOffer')
    expect(commitmentStatus({ termsPending: [], dataQuality: 'unverified', listingState: null })).toBe('notVerified')
    expect(commitmentStatus({ termsPending: [], dataQuality: 'derived' })).toBe('notVerified')
    expect(commitmentStatus({ termsPending: [], dataQuality: 'verified', listingState: 'listed' })).toBe('onOffer')
    expect(commitmentStatus({ termsPending: [], dataQuality: 'verified', listingState: 'withdrawn' })).toBe('verified')
    expect(commitmentStatus({ termsPending: [], dataQuality: 'verified', listingState: null })).toBe('verified')
  })

  it('each status has its gloss key and its group; "Terms not entered" needs you only when you enter terms', () => {
    for (const s of COMMITMENT_STATUSES) {
      const c = statusChip(s, { canWrite: true })
      expect(c.key).toBe(`register.commitments.status.${s}`)
      expect(c.code).toMatch(/^[a-z_]+$/)
    }
    expect(statusChip('termsPending', { canWrite: true }).tone).toBe('action')
    expect(statusChip('termsPending', { canWrite: false }).tone).toBe('progress')
    expect(statusChip('notVerified', { canWrite: true }).tone).toBe('progress')
    expect(statusChip('onOffer', { canWrite: true }).tone).toBe('progress')
    expect(statusChip('verified', { canWrite: true }).tone).toBe('done')
  })
})

describe('commitmentAction: the one-action table (A3 §4.2)', () => {
  it('walk Z4–Z8: a sell term pending, you enter terms and sell a listable record: Put it on offer, Finish the terms its secondary link', () => {
    const detail = DETAIL_TERMS[0]!
    const a = commitmentAction(facts({ termsPending: [detail, SELL_TERMS[1], SELL_TERMS[0]], listable: true }), seat({ canWrite: true, canVerify: true, canSell: true }))
    expect(a).toEqual({
      kind: 'sell',
      labelKey: ACTION_LABEL.sell,
      href: withQuery(routes.market.transferNew, { commitment: ID }),
      variant: 'default',
      secondary: { kind: 'finish', labelKey: ACTION_LABEL.finish, href: routes.register.commitmentTerm(ID, SELL_TERMS[0]) },
    })
    // Only the model lock pending: the same button, the link at the model lock.
    expect(commitmentAction(facts({ termsPending: ['model_locked'], listable: true }), seat({ canWrite: true, canSell: true }))?.secondary?.href).toBe(
      routes.register.commitmentTerm(ID, 'model_locked'),
    )
  })

  it('a sell term pending and you enter terms but cannot sell it now: Finish the terms, at the FIRST pending sell term', () => {
    const pending = [DETAIL_TERMS[0]!, SELL_TERMS[1], SELL_TERMS[0]]
    const finish = { kind: 'finish', labelKey: ACTION_LABEL.finish, href: routes.register.commitmentTerm(ID, SELL_TERMS[0]), variant: 'default' }
    // Not listable (tier, time left, promotional), no `listing.create`, or a personal account's texts pending.
    expect(commitmentAction(facts({ termsPending: pending, listable: false }), seat({ canWrite: true, canSell: true }))).toEqual(finish)
    expect(commitmentAction(facts({ termsPending: pending, listable: true }), seat({ canWrite: true, canVerify: true }))).toEqual(finish)
    expect(commitmentAction(facts({ termsPending: pending, listable: true }), seat({ canWrite: true, canSell: true, textsSignable: false }))).toEqual(finish)
  })

  it('a sell term pending and you do not enter terms: nothing — not Verify, not Sell', () => {
    expect(commitmentAction(facts({ termsPending: ['model_locked'], listable: true }), seat({ canVerify: true, canSell: true }))).toBeNull()
  })

  it('plan 3a: only optional details pending, unverified, listable: Put it on offer — and no Verify while a term is pending', () => {
    const a = commitmentAction(facts({ termsPending: ['rollover', 'region'], listable: true }), seat({ canSell: true, canWrite: true, canVerify: true }))
    expect(a?.kind).toBe('sell')
    expect(commitmentAction(facts({ termsPending: ['rollover'] }), seat({ canVerify: true, canWrite: true }))?.kind).toBe('edit')
  })

  it('plan 3a: unverified and listable, you sell: Put it on offer comes before Verify — no secondary link', () => {
    const a = commitmentAction(facts({ listable: true }), seat({ canSell: true, canVerify: true, canWrite: true }))
    expect(a).toEqual({ kind: 'sell', labelKey: ACTION_LABEL.sell, href: withQuery(routes.market.transferNew, { commitment: ID }), variant: 'default' })
    expect(a).not.toHaveProperty('secondary')
  })

  it('unverified, terms complete, the server says you can verify: Verify, into verify mode', () => {
    const a = commitmentAction(facts(), seat({ canVerify: true, canWrite: true }))
    expect(a).toEqual({ kind: 'verify', labelKey: ACTION_LABEL.verify, href: routes.register.verifyMode(ID), variant: 'default' })
  })

  it('V6: the verify verb without the server fact is no Verify (the author, an unconfirmed signer, T0)', () => {
    // A signing officer who wrote a term holds `register.commitment.verify`; `verifierStanding`
    // answers canVerify=false. The seat reads Edit terms if it enters terms, else nothing.
    expect(commitmentAction(facts(), seat({ canVerify: false, canWrite: true }))?.kind).toBe('edit')
    expect(commitmentAction(facts(), seat({ canVerify: false }))).toBeNull()
  })

  it('verified, listable, you sell, texts signable: Put it on offer, with this commitment chosen', () => {
    const a = commitmentAction(facts({ dataQuality: 'verified', listable: true }), seat({ canSell: true, canWrite: true }))
    expect(a).toEqual({ kind: 'sell', labelKey: ACTION_LABEL.sell, href: withQuery(routes.market.transferNew, { commitment: ID }), variant: 'default' })
  })

  it('a personal account whose texts are pending is never offered Sell', () => {
    const a = commitmentAction(facts({ dataQuality: 'verified', listable: true }), seat({ canSell: true, canWrite: true, textsSignable: false }))
    expect(a?.kind).toBe('edit')
    expect(commitmentAction(facts({ dataQuality: 'verified', listable: true }), seat({ canSell: true, textsSignable: false }))).toBeNull()
  })

  it('verified but not listable, or a seat that does not sell: Edit terms for a writer, else nothing', () => {
    expect(commitmentAction(facts({ dataQuality: 'verified', listable: false }), seat({ canSell: true, canWrite: true }))).toEqual({
      kind: 'edit',
      labelKey: ACTION_LABEL.edit,
      href: routes.register.commitmentEdit(ID),
      variant: 'outline',
    })
    expect(commitmentAction(facts({ dataQuality: 'verified', listable: true }), seat({ canWrite: true }))?.kind).toBe('edit')
    expect(commitmentAction(facts({ dataQuality: 'verified', listable: true }), seat())).toBeNull()
  })

  it('a verified record is never offered Verify, even when the server fact were true', () => {
    expect(commitmentAction(facts({ dataQuality: 'verified' }), seat({ canVerify: true }))).toBeNull()
  })

  it('every label is a full key under register.*', () => {
    for (const k of Object.values(ACTION_LABEL)) expect(k).toMatch(/^register\.[a-zA-Z.]+$/)
  })
})

describe('providerSuffix: the provider named once', () => {
  it('no suffix when the label already names the provider, by a word of its name or of its code', () => {
    expect(providerSuffix('OpenAI prepaid credits 2026', { code: 'openai', name: 'OpenAI' })).toBeNull()
    expect(providerSuffix('Anthropic enterprise minimum 2026–27', { code: 'anthropic', name: 'Anthropic' })).toBeNull()
    expect(providerSuffix('Microsoft Azure Consumption Commitment', { code: 'azure_foundry', name: 'Azure AI Foundry' })).toBeNull()
    expect(providerSuffix('Azure OpenAI PTU reservation — West Europe', { code: 'azure_foundry', name: 'Azure AI Foundry' })).toBeNull()
    expect(providerSuffix('AWS reserved throughput', { code: 'aws_bedrock', name: 'Amazon Bedrock' })).toBeNull()
  })

  it('the name when the label does not say it', () => {
    expect(providerSuffix('Reserved H100 cluster — named racks', { code: 'together', name: 'Together AI' })).toBe('Together AI')
  })

  it('a common word never counts as naming the provider, and case folding is locale-free', () => {
    expect(providerSuffix('Reserved cloud GPUs', { code: 'google_vertex', name: 'Google Vertex AI' })).toBe('Google Vertex AI')
    expect(providerSuffix('VERTEX committed use', { code: 'google_vertex', name: 'Google Vertex AI' })).toBeNull()
  })
})
