/* The own-account statement's version in force (DECISIONS-SPEC J29; W2-L7): the TypeScript
   constant the statement is signed at and the literal 0049's `core.personal_identity_complete`
   compares with are the same, so T1 counts as complete exactly at the version the page asks for.
   A reworded statement bumps both in one change. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { OWN_ACCOUNT_VERSION, PERSONAL_ACKNOWLEDGEMENT_VERSION, acknowledgementVersionFor } from '@/components/auth/acknowledgement-versions'

describe('the own-account statement', () => {
  it('0049 compares with OWN_ACCOUNT_VERSION', () => {
    const sql = readFileSync(join(process.cwd(), 'db/migrations/0049_personal_identity.sql'), 'utf8')
    const body = sql.slice(sql.indexOf('FUNCTION core.personal_identity_complete'))
    const literal = /own_account_version = '([^']+)'/.exec(body)?.[1]
    expect(literal).toBe(OWN_ACCOUNT_VERSION)
  })
})

describe('the personal versions of the binding texts (D11)', () => {
  it('a personal account is asked for its own version; a company for the company one', () => {
    for (const kind of Object.keys(PERSONAL_ACKNOWLEDGEMENT_VERSION) as (keyof typeof PERSONAL_ACKNOWLEDGEMENT_VERSION)[]) {
      expect(acknowledgementVersionFor(kind, 'personal')).toMatch(/-personal$/)
      expect(acknowledgementVersionFor(kind, 'company')).not.toMatch(/-personal$/)
    }
    expect(acknowledgementVersionFor('contributor_code', 'personal')).toBe(acknowledgementVersionFor('contributor_code', 'company'))
  })
})
