/* UBO_NAME_KEY beside UBO_NAME_KEY_PREVIOUS (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; the
   runbook docs/runbooks/secret-rotation.md). lib/env/ubo-name-key.ts: the previous key is optional, empty is unset,
   weak is refused, equal to the current key is ignored; a name's hashes come current-first; and the re-hash script's
   pure parts (scripts/rotate-ubo-name-key.ts) tell which key a stored hash is under. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { uboNameHash } from '@/domain/identity/ubo-name'
import { previousUboNameKey, uboNameHashes, uboNameKeys, WeakPreviousKeyError } from '@/lib/env/ubo-name-key'
import { classify, personHashInput } from '../../../scripts/rotate-ubo-name-key'

const CURRENT = 'c'.repeat(40)
const PREVIOUS = 'p'.repeat(40)

describe('the previous key', () => {
  it('is null when unset or empty', () => {
    expect(previousUboNameKey(CURRENT, {})).toBeNull()
    expect(previousUboNameKey(CURRENT, { UBO_NAME_KEY_PREVIOUS: '' })).toBeNull()
    expect(previousUboNameKey(CURRENT, { UBO_NAME_KEY_PREVIOUS: '   ' })).toBeNull()
  })
  it('is refused when set but weak, by the same rule as the current key', () => {
    expect(() => previousUboNameKey(CURRENT, { UBO_NAME_KEY_PREVIOUS: 'short' })).toThrow(WeakPreviousKeyError)
    expect(() => previousUboNameKey(CURRENT, { UBO_NAME_KEY_PREVIOUS: 'change-me' })).toThrow(/UBO_NAME_KEY_PREVIOUS/)
  })
  it('is ignored when it equals the current key (the rotation is over)', () => {
    expect(previousUboNameKey(CURRENT, { UBO_NAME_KEY_PREVIOUS: CURRENT })).toBeNull()
    expect(previousUboNameKey(CURRENT, { UBO_NAME_KEY_PREVIOUS: ` ${CURRENT} ` })).toBeNull()
  })
  it('is the trimmed value otherwise', () => {
    expect(previousUboNameKey(CURRENT, { UBO_NAME_KEY_PREVIOUS: ` ${PREVIOUS}\n` })).toBe(PREVIOUS)
  })
})

describe('uboNameKeys reads the process environment', () => {
  let saved: { key?: string; previous?: string }
  beforeEach(() => {
    saved = { key: process.env.UBO_NAME_KEY, previous: process.env.UBO_NAME_KEY_PREVIOUS }
    process.env.UBO_NAME_KEY = CURRENT
  })
  afterEach(() => {
    if (saved.key === undefined) delete process.env.UBO_NAME_KEY
    else process.env.UBO_NAME_KEY = saved.key
    if (saved.previous === undefined) delete process.env.UBO_NAME_KEY_PREVIOUS
    else process.env.UBO_NAME_KEY_PREVIOUS = saved.previous
  })
  it('pairs the current key with the previous one when both are set', () => {
    process.env.UBO_NAME_KEY_PREVIOUS = PREVIOUS
    expect(uboNameKeys()).toEqual({ current: CURRENT, previous: PREVIOUS })
    delete process.env.UBO_NAME_KEY_PREVIOUS
    expect(uboNameKeys()).toEqual({ current: CURRENT, previous: null })
  })
})

describe('a name under every key it may be stored under', () => {
  it('is one hash outside a rotation and two during one, the current key first', () => {
    const outside = uboNameHashes('İsmail Yılmaz', { current: CURRENT, previous: null })
    expect(outside).toEqual([uboNameHash('İsmail Yılmaz', CURRENT)])
    const during = uboNameHashes('İsmail Yılmaz', { current: CURRENT, previous: PREVIOUS })
    expect(during).toEqual([uboNameHash('İsmail Yılmaz', CURRENT), uboNameHash('ismail yilmaz', PREVIOUS)])
    expect(during[0]).not.toBe(during[1])
  })
})

describe('the re-hash script tells which key a stored hash is under', () => {
  const keys = { current: CURRENT, previous: PREVIOUS }
  it('composes the person hash as profile.ts does: name ‖ ISO date ‖ upper-cased nationality', () => {
    expect(personHashInput('Deniz Kaya', '1990-05-04', 'tr')).toBe('Deniz Kaya | 1990-05-04 | TR')
  })
  it('names current, previous or unknown, and never guesses without a previous key', () => {
    const input = personHashInput('Deniz Kaya', '1990-05-04', 'TR')
    expect(classify(uboNameHash(input, CURRENT), input, keys)).toBe('current')
    expect(classify(`${uboNameHash(input, PREVIOUS)}  `, input, keys)).toBe('previous')
    expect(classify('a'.repeat(64), input, keys)).toBe('unknown')
    expect(classify(uboNameHash(input, PREVIOUS), input, { current: CURRENT, previous: null })).toBe('unknown')
  })
})
