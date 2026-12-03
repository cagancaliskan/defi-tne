/* `pnpm db:seed --only <name[,name]>` (WAVE2-COMMON; P5-G report request 2). The flag was
   documented and never built: every package that ran `--only` ran every seed file. Pure
   argument parsing and file selection, no database. Lives beside the job-runner tests
   because both are the ordered "run these scripts" machinery. */
import { describe, expect, it } from 'vitest'
import { SEED_ORDER } from '@/db/seed/registry'
import { orderSeedFiles, parseSeedArgs, selectSeedFiles, UnknownSeedError } from '@/db/seed/index'

describe('parseSeedArgs', () => {
  it('reads --scenario in both spellings (P6 passes --scenario=walkthrough)', () => {
    expect(parseSeedArgs(['--scenario=walkthrough'])).toEqual({ scenario: 'walkthrough' })
    expect(parseSeedArgs(['--scenario', 'default'])).toEqual({ scenario: 'default' })
  })

  it('reads --only as a comma list, repeatable, in both spellings', () => {
    expect(parseSeedArgs(['--only', 'register'])).toEqual({ only: ['register'] })
    expect(parseSeedArgs(['--only=register,desk'])).toEqual({ only: ['register', 'desk'] })
    expect(parseSeedArgs(['--only', 'register', '--only=desk', '--scenario=walkthrough'])).toEqual({ only: ['register', 'desk'], scenario: 'walkthrough' })
  })

  it('refuses a flag with no value', () => {
    expect(() => parseSeedArgs(['--only'])).toThrow(/needs a value/)
    expect(() => parseSeedArgs(['--only', '--scenario=default'])).toThrow(/needs a value/)
    expect(() => parseSeedArgs(['--only='])).toThrow(/at least one/)
  })

  it('reads nothing from an empty argv (the full seed)', () => {
    expect(parseSeedArgs([])).toEqual({})
  })
})

describe('selectSeedFiles', () => {
  const present = ['zeta-extra', 'register', 'reference', 'desk', 'tenants', 'auth']
  const ordered = orderSeedFiles(present)

  it('orders by SEED_ORDER, then everything else alphabetically', () => {
    expect(ordered).toEqual(['reference', 'tenants', 'auth', 'register', 'desk', 'zeta-extra'])
    expect(SEED_ORDER.indexOf('register')).toBeLessThan(SEED_ORDER.indexOf('desk'))
  })

  it('runs everything without --only', () => {
    expect(selectSeedFiles(ordered)).toEqual(ordered)
    expect(selectSeedFiles(ordered, [])).toEqual(ordered)
  })

  it('narrows to the named files and keeps dependency order, whatever order they were named in', () => {
    expect(selectSeedFiles(ordered, ['desk', 'register'])).toEqual(['register', 'desk'])
    expect(selectSeedFiles(ordered, ['zeta-extra'])).toEqual(['zeta-extra'])
  })

  it('refuses an unknown name instead of silently running nothing (or everything)', () => {
    expect(() => selectSeedFiles(ordered, ['register', 'regster'])).toThrow(UnknownSeedError)
    expect(() => selectSeedFiles(ordered, ['regster'])).toThrow(/regster/)
  })
})
