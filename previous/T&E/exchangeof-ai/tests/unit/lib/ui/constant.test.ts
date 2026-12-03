/* A column that is the same on every row says it once (lib/ui/constant.ts, Wave 1 quiet pass;
   BUILD-SPEC §2.2 item 16), and a provider or region reads as its name (lib/ui/labels.ts). */
import { describe, expect, it } from 'vitest'

import { constantValue } from '@/lib/ui/constant'
import { providerLabel, regionLabel } from '@/lib/ui/labels'
import enCommon from '@/messages/en/common.json'
import trCommon from '@/messages/tr/common.json'

describe('constantValue', () => {
  const rows = [{ c: 'email' }, { c: 'email' }, { c: 'email' }]
  it('the one value every row shares', () => {
    expect(constantValue(rows, (r) => r.c)).toBe('email')
  })
  it('two rows at least: one row is not a pattern', () => {
    expect(constantValue([{ c: 'email' }], (r) => r.c)).toBeNull()
    expect(constantValue([] as { c: string }[], (r) => r.c)).toBeNull()
  })
  it('any difference, and any missing value, is not constant', () => {
    expect(constantValue([...rows, { c: 'portal' }], (r) => r.c)).toBeNull()
    expect(constantValue([{ c: null }, { c: null }], (r) => r.c)).toBeNull()
    expect(constantValue([{ c: 'email' }, { c: null }], (r) => r.c)).toBeNull()
  })
})

/** A root translator over one locale's common.json, shaped like next-intl's (call + has). */
function translator(common: Record<string, unknown>) {
  const get = (key: string) => key.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), { common })
  const t = (key: string) => String(get(key))
  t.has = (key: string) => typeof get(key) === 'string'
  return t
}

describe('providerLabel / regionLabel', () => {
  it('a code reads as its name, in both locales', () => {
    expect(providerLabel(translator(enCommon), 'aws_bedrock')).toBe('Amazon Bedrock')
    expect(providerLabel(translator(trCommon), 'manual_csv')).toBe('CSV yükleme')
    expect(regionLabel(translator(enCommon), 'us-east-1')).toBe('US East (N. Virginia)')
    expect(regionLabel(translator(trCommon), 'westeurope')).toBe('Batı Avrupa')
  })
  it('an unknown code comes back as itself, never blank', () => {
    expect(providerLabel(translator(enCommon), 'new_provider')).toBe('new_provider')
    expect(regionLabel(translator(enCommon), 'eu-north-9')).toBe('eu-north-9')
    expect(providerLabel(undefined, 'openai')).toBe('openai')
  })
  it('EN and TR name the same codes', () => {
    expect(Object.keys(trCommon.provider)).toEqual(Object.keys(enCommon.provider))
    expect(Object.keys(trCommon.region)).toEqual(Object.keys(enCommon.region))
  })
})
