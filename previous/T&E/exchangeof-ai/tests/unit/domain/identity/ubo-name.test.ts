/* domain/identity/ubo-name.ts — one person, one hash (SECURITY-R1 SEC-029). The same-group
   check at match compares these hashes across organisations; the old
   `sha256(trim().toLowerCase())` gave "İsmail Yılmaz", "ISMAIL YILMAZ" and "Ismail  Yilmaz"
   three different values. */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { uboNameCanonical, uboNameHash } from '@/domain/identity/ubo-name'

const KEY = 'k'.repeat(32)

describe('the canonical form', () => {
  it('folds the Turkish I family, case, diacritics and spacing to one value', () => {
    const forms = ['İsmail Yılmaz', 'ISMAIL YILMAZ', 'Ismail  Yilmaz', 'ismail yılmaz', ' İSMAİL   YILMAZ ', 'Ｉｓｍａｉｌ Yilmaz']
    for (const f of forms) expect(uboNameCanonical(f), f).toBe('ismail yilmaz')
  })

  it('folds ş ğ ç ö ü and Latin accents to the base letter', () => {
    expect(uboNameCanonical('Şükrü Çağlar Öztürk')).toBe('sukru caglar ozturk')
    expect(uboNameCanonical('José Ñúñez')).toBe('jose nunez')
  })

  it('keeps two different people apart', () => {
    expect(uboNameCanonical('Ismail Yilmaz')).not.toBe(uboNameCanonical('Ismail Yilmazer'))
  })
})

describe('the hash', () => {
  it('is one value for every way of typing one name', () => {
    const a = uboNameHash('İsmail Yılmaz', KEY)
    expect(uboNameHash('ISMAIL YILMAZ', KEY)).toBe(a)
    expect(uboNameHash('Ismail  Yilmaz', KEY)).toBe(a)
  })

  it('is keyed: another key, another value, and not the old unkeyed sha256', () => {
    const a = uboNameHash('Imogen Hart', KEY)
    expect(uboNameHash('Imogen Hart', 'j'.repeat(32))).not.toBe(a)
    expect(a).not.toBe(createHash('sha256').update('imogen hart', 'utf8').digest('hex'))
  })

  it('fits compliance.kyb_ubo.name_hash (char(64), hex)', () => {
    expect(uboNameHash('Imogen Hart', KEY)).toMatch(/^[0-9a-f]{64}$/)
  })
})
