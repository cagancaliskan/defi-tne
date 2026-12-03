/* lib/ui/audience.ts — who a sentence is for (DECISIONS-SPEC D6, D12, J16; solo.md §4.1). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { AUDIENCE_KEYS, EXPERIENCES, accountKindOf, experienceOf, isOnePerson, isSolo, signingAsKey, variant, type Experience, endWithOneStop } from '@/lib/ui/audience'

describe('accountKindOf and isSolo', () => {
  it('only a customer is personal; everything else is a company', () => {
    expect(accountKindOf({ orgType: 'customer', accountKind: 'personal' })).toBe('personal')
    expect(accountKindOf({ orgType: 'customer', accountKind: 'company' })).toBe('company')
    expect(accountKindOf({ orgType: 'customer' })).toBe('company')
    expect(accountKindOf({ orgType: 'provider', accountKind: 'personal' })).toBe('company')
  })

  it('a one-person account is a customer with exactly one active member — derived, never stored', () => {
    expect(isSolo({ orgType: 'customer', activeMembers: 1 })).toBe(true)
    expect(isSolo({ orgType: 'customer', activeMembers: 2 })).toBe(false)
    expect(isSolo({ orgType: 'customer', activeMembers: 0 })).toBe(false)
    expect(isSolo({ orgType: 'te_staff', activeMembers: 1 })).toBe(false)
  })
})

describe('experienceOf — account size, derived, never stored (Round 3 Stage 2; plan Part 2)', () => {
  /* The truth table: kind × active members × departments → experience. Personal wins over every
     count; any live department makes a company "departments"; one active member is "Just me". */
  const TRUTH: [accountKind: 'personal' | 'company', active: number, departments: number, experience: Experience][] = [
    ['personal', 1, 0, 'personal'],
    ['personal', 0, 0, 'personal'],
    ['personal', 3, 0, 'personal'],
    ['personal', 1, 2, 'personal'],
    ['company', 1, 0, 'solo'],
    ['company', 2, 0, 'team'],
    ['company', 12, 0, 'team'],
    ['company', 0, 0, 'team'],
    ['company', 1, 1, 'departments'],
    ['company', 2, 1, 'departments'],
    ['company', 40, 6, 'departments'],
  ]
  it.each(TRUTH)('%s, %i active, %i departments → %s', (accountKind, activeMembers, departments, experience) => {
    expect(experienceOf({ accountKind, activeMembers, departments })).toBe(experience)
  })

  it('every experience is reachable, and the list is the four the plan names', () => {
    expect(EXPERIENCES).toEqual(['personal', 'solo', 'team', 'departments'])
    expect(new Set(TRUTH.map((r) => r[3]))).toEqual(new Set(EXPERIENCES))
  })

  it('agrees with isSolo for a customer company: one active member is "Just me"', () => {
    for (const n of [0, 1, 2, 5]) {
      const solo = isSolo({ orgType: 'customer', activeMembers: n })
      expect(experienceOf({ accountKind: 'company', activeMembers: n, departments: 0 }) === 'solo', `${n}`).toBe(solo)
    }
  })

  it('a team that shrinks to one is "Just me" again', () => {
    expect(experienceOf({ accountKind: 'company', activeMembers: 3, departments: 0 })).toBe('team')
    expect(experienceOf({ accountKind: 'company', activeMembers: 1, departments: 0 })).toBe('solo')
  })

  it('isOnePerson: Personal and Just me only', () => {
    expect(EXPERIENCES.filter(isOnePerson)).toEqual(['personal', 'solo'])
  })
})

describe('variant — the most specific wording that exists', () => {
  const KEYS = new Set(['ns.a', 'ns.aSelf', 'ns.aPersonal', 'ns.aPersonalSelf', 'ns.bSelf', 'ns.cPersonal'])

  it('resolves personal+canFix → PersonalSelf · Personal · Self · key', () => {
    expect(variant('ns.a', { personal: true, canFix: true }, KEYS)).toBe('ns.aPersonalSelf')
    expect(variant('ns.c', { personal: true, canFix: true }, KEYS)).toBe('ns.cPersonal')
    expect(variant('ns.b', { personal: true, canFix: true }, KEYS)).toBe('ns.bSelf')
    expect(variant('ns.d', { personal: true, canFix: true }, KEYS)).toBe('ns.d')
  })

  it('personal alone never takes a Self wording; canFix alone never a Personal one', () => {
    expect(variant('ns.a', { personal: true, canFix: false }, KEYS)).toBe('ns.aPersonal')
    expect(variant('ns.b', { personal: true, canFix: false }, KEYS)).toBe('ns.b')
    expect(variant('ns.a', { personal: false, canFix: true }, KEYS)).toBe('ns.aSelf')
    expect(variant('ns.c', { personal: false, canFix: true }, KEYS)).toBe('ns.c')
    expect(variant('ns.a', { personal: false, canFix: false }, KEYS)).toBe('ns.a')
  })

  it('answers relative to a namespace when the translator is bound to one', () => {
    expect(variant('header.sellTier', { personal: false, canFix: true, ns: 'market-common' })).toBe('header.sellTierSelf')
    expect(variant('header.sellTier', { personal: true, canFix: true, ns: 'market-common' })).toBe('header.sellTierPersonal')
    expect(variant('header.sellPayout', { personal: false, canFix: true, ns: 'market-common' })).toBe('header.sellPayout')
    expect(variant('market-common.capacity.bookClosed', { personal: true, canFix: false })).toBe('market-common.capacity.bookClosedPersonal')
  })
})

describe('signingAsKey (J16)', () => {
  it('a team names the role; a one-person company drops it; a personal account signs for itself', () => {
    expect(signingAsKey({ orgType: 'customer', accountKind: 'company', activeMembers: 3 })).toBe('common.sign.signingAs')
    expect(signingAsKey({ orgType: 'customer', accountKind: 'company', activeMembers: 1 })).toBe('common.sign.signingAsSolo')
    expect(signingAsKey({ orgType: 'customer', accountKind: 'personal', activeMembers: 1 })).toBe('common.sign.signingAsSelf')
  })
})

describe('endWithOneStop (walk loop 3: "A.Ş..")', () => {
  it('closes a sentence that ends in a name ending in a stop with one stop', () => {
    expect(endWithOneStop('Signing as Zeynep Arslan, for Bosphorus Yazılım A.Ş..')).toBe('Signing as Zeynep Arslan, for Bosphorus Yazılım A.Ş.')
    expect(endWithOneStop('Signing as Ayşe Demir, for Northwind.')).toBe('Signing as Ayşe Demir, for Northwind.')
  })

  it('leaves a name in the middle of a sentence, and an ellipsis, alone', () => {
    expect(endWithOneStop('Bosphorus Yazılım A.Ş. adına imzalıyorsunuz.')).toBe('Bosphorus Yazılım A.Ş. adına imzalıyorsunuz.')
    expect(endWithOneStop('Waiting…')).toBe('Waiting…')
  })
})

describe('every AUDIENCE_KEYS variant exists in EN and TR', () => {
  type Tree = { [k: string]: string | Tree }
  const load = (l: string, ns: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', l, `${ns}.json`), 'utf8')) as Tree
  const at = (t: Tree, key: string): unknown => key.split('.').reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Tree)[k] : undefined), t)

  it.each([...AUDIENCE_KEYS])('%s', (full) => {
    const [ns, ...rest] = full.split('.')
    for (const l of ['en', 'tr']) expect(typeof at(load(l, ns), rest.join('.')), `${l}: ${full}`).toBe('string')
  })

  it('the signing-as family exists in both locales too', () => {
    for (const l of ['en', 'tr']) {
      for (const k of ['sign.signingAs', 'sign.signingAsSolo', 'sign.signingAsSelf']) expect(typeof at(load(l, 'common'), k), `${l}: ${k}`).toBe('string')
    }
  })
})
