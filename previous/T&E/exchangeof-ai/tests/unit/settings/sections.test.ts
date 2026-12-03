/* The Settings page's model (B1-C0, 26 Sep 2026; w4-settings-front.md §2.3, §3.1–3.2, §5, §9.1).

   Who reads which section is a golden table (A4 §3.2), taken from the roles' own verbs: a row
   that changes here changes who sees a money or an agreements page, so it must change on
   purpose. Then the account-shape rules (personal, texts pending), the URL's fixed parameter
   order, the Home setup keys and the side predicate Home's setup rows share. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { CUSTOMER_ROLES, PERMISSIONS, hasPermission, type Permission, type Role } from '@/lib/auth/roles'
import { TABS } from '@/lib/nav/tabs'
import { routes } from '@/lib/routes'
import { EXPERIENCES } from '@/lib/ui/audience'
import {
  SECTIONS_BY_EXPERIENCE,
  SECTION_READ,
  SETTINGS_SECTIONS,
  SETTINGS_SHEETS,
  experienceOfAudience,
  isSheetOf,
  maySignOnSide,
  peopleViewOf,
  mayReadSectionRole,
  resolveSection,
  sectionExists,
  sectionLabelKey,
  sectionsFor,
  settingsHref,
  setupKeyOf,
  type SettingsSection,
} from '@/lib/settings/sections'

const holdsOf = (role: Role) => (p: Permission) => hasPermission(role, p)
const TEAM = { personal: false, textsPending: false }
const PERSONAL = { personal: true, textsPending: true }

/** A4 §3.2, as the verbs give it: the sections each customer role reads on a team account. */
const GOLDEN: Record<(typeof CUSTOMER_ROLES)[number], SettingsSection[]> = {
  owner: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
  admin: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
  finops: ['company', 'people', 'connections', 'payments', 'security'],
  finance: ['company', 'people', 'connections', 'payments', 'security'],
  engineer: ['company', 'people', 'connections', 'security'],
  viewer: ['company', 'people', 'connections', 'security'],
  signing_officer: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
  buyer_officer: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
  trader: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
}

describe('SECTION_READ — who reads which section (A4 §3.2)', () => {
  it('equals the golden table for every customer role', () => {
    for (const role of CUSTOMER_ROLES) {
      expect(sectionsFor(holdsOf(role), TEAM), role).toEqual(GOLDEN[role])
      for (const s of SETTINGS_SECTIONS) expect(mayReadSectionRole(role, s), `${role} ${s}`).toBe(GOLDEN[role].includes(s))
    }
  })

  it('names only verbs that exist', () => {
    for (const verbs of Object.values(SECTION_READ)) for (const v of verbs) expect(PERMISSIONS, v).toContain(v)
  })

  it('no staff, provider, index or regulator role reads any section', () => {
    for (const role of ['desk', 'compliance', 'ops_admin', 'account_owner', 'index_admin', 'reader'] as Role[]) {
      expect(sectionsFor(holdsOf(role), TEAM), role).toEqual([])
    }
  })

  it('a seat asks with its own `can`: an owner holding the buy grant reads the same sections as ever', () => {
    const ownerWithBuy = (p: Permission) => hasPermission('owner', p) || hasPermission('buyer_officer', p)
    expect(sectionsFor(ownerWithBuy, TEAM)).toEqual(GOLDEN.owner)
  })
})

describe('sections an account has at all', () => {
  it('a personal account has no People, and no Agreements while its texts are pending', () => {
    expect(sectionExists('people', PERSONAL)).toBe(false)
    expect(sectionExists('agreements', PERSONAL)).toBe(false)
    expect(sectionExists('agreements', { personal: true, textsPending: false })).toBe(true)
    expect(sectionsFor(holdsOf('owner'), PERSONAL)).toEqual(['company', 'connections', 'payments', 'security'])
  })

  it('a team account has all six; its Company reads "Company", a personal one "Your details"', () => {
    for (const s of SETTINGS_SECTIONS) expect(sectionExists(s, TEAM), s).toBe(true)
    expect(sectionLabelKey('company')).toBe('settings.sections.company')
    expect(sectionLabelKey('company', true)).toBe('settings.sections.companyPersonal')
    expect(sectionLabelKey('people', true)).toBe('settings.sections.people')
  })
})

describe('sections per experience (Round 3 Stage 2; plan Part 2)', () => {
  const owner = holdsOf('owner')
  it('the table: Personal five, Just me + People, Team and Departments + People', () => {
    expect(SECTIONS_BY_EXPERIENCE).toEqual({
      personal: ['company', 'connections', 'payments', 'agreements', 'security'],
      solo: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
      team: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
      departments: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
    })
    for (const e of EXPERIENCES) expect([...SECTIONS_BY_EXPERIENCE[e]], e).toEqual(SETTINGS_SECTIONS.filter((s) => SECTIONS_BY_EXPERIENCE[e].includes(s)))
  })

  it('an owner reads every section its experience has (texts in force)', () => {
    expect(sectionsFor(owner, { personal: true, textsPending: false, experience: 'personal' })).toEqual(['company', 'connections', 'payments', 'agreements', 'security'])
    expect(sectionsFor(owner, { personal: false, textsPending: false, experience: 'solo' })).toEqual(GOLDEN.owner)
    expect(sectionsFor(owner, { personal: false, textsPending: false, experience: 'team' })).toEqual(GOLDEN.owner)
    expect(sectionsFor(owner, { personal: false, textsPending: false, experience: 'departments' })).toEqual(GOLDEN.owner)
  })

  it('Agreements stays for every experience; only pending personal texts keep it off', () => {
    for (const e of EXPERIENCES) expect(sectionExists('agreements', { personal: e === 'personal', textsPending: false, experience: e }), e).toBe(true)
    expect(sectionExists('agreements', { personal: true, textsPending: true, experience: 'personal' })).toBe(false)
  })

  it('People: none for Personal, the invitation for Just me, the members for Team and Departments', () => {
    expect(peopleViewOf('personal')).toBeNull()
    expect(peopleViewOf('solo')).toBe('invite')
    expect(peopleViewOf('team')).toBe('members')
    expect(peopleViewOf('departments')).toBe('members')
    expect(sectionExists('people', { personal: true, textsPending: false, experience: 'personal' })).toBe(false)
  })

  it('no experience given: personal from the kind, else a team', () => {
    expect(experienceOfAudience(PERSONAL)).toBe('personal')
    expect(experienceOfAudience(TEAM)).toBe('team')
    expect(experienceOfAudience({ ...TEAM, experience: 'solo' })).toBe('solo')
  })
})

describe('resolveSection — what ?section= opens', () => {
  const engineer = holdsOf('engineer')
  it('absent or unknown: Company, never a refusal', () => {
    expect(resolveSection(undefined, engineer, TEAM)).toEqual({ kind: 'show', section: 'company' })
    expect(resolveSection('billing', engineer, TEAM)).toEqual({ kind: 'show', section: 'company' })
  })
  it('a section this account does not have: Company, never a refusal', () => {
    expect(resolveSection('people', holdsOf('owner'), PERSONAL)).toEqual({ kind: 'show', section: 'company' })
  })
  it('a known section the seat cannot read: the section refusal', () => {
    expect(resolveSection('payments', engineer, TEAM)).toEqual({ kind: 'refuse', section: 'payments' })
    expect(resolveSection('agreements', holdsOf('finops'), TEAM)).toEqual({ kind: 'refuse', section: 'agreements' })
  })
  it('a section the seat reads: that section', () => {
    expect(resolveSection('security', engineer, TEAM)).toEqual({ kind: 'show', section: 'security' })
    expect(resolveSection('payments', holdsOf('finance'), TEAM)).toEqual({ kind: 'show', section: 'payments' })
  })
})

describe('settingsHref — one URL per state, parameters in a fixed order', () => {
  it('section · sheet · id · edit · from, whatever order the caller names them in', () => {
    expect(settingsHref('company')).toBe('/settings?section=company')
    expect(settingsHref('agreements', { from: 'home', id: 'nda', sheet: 'read' })).toBe('/settings?section=agreements&sheet=read&id=nda&from=home')
    expect(settingsHref('company', { from: 'home', edit: 'details' })).toBe('/settings?section=company&edit=details&from=home')
    expect(settingsHref('connections')).toBe(routes.settings.section('connections'))
  })

  it('reproduces A4 §5.1, the Home setup targets', () => {
    expect(settingsHref('people', { sheet: 'authority', from: 'home' })).toBe('/settings?section=people&sheet=authority&from=home')
    expect(settingsHref('company', { sheet: 'verify', from: 'home' })).toBe('/settings?section=company&sheet=verify&from=home')
    expect(settingsHref('connections', { sheet: 'connect', from: 'home' })).toBe('/settings?section=connections&sheet=connect&from=home')
    expect(settingsHref('payments', { sheet: 'payment-method', from: 'home' })).toBe('/settings?section=payments&sheet=payment-method&from=home')
    expect(settingsHref('agreements', { sheet: 'read', id: 'mirror_intermediation_ban', from: 'home' })).toBe('/settings?section=agreements&sheet=read&id=mirror_intermediation_ban&from=home')
  })

  it('a sheet belongs to its own section only', () => {
    expect(isSheetOf('people', 'invite')).toBe(true)
    expect(isSheetOf('company', 'invite')).toBe(false)
    expect(isSheetOf('security', 'verify')).toBe(false)
    const all = Object.values(SETTINGS_SHEETS).flat()
    expect(new Set(all).size, 'no sheet name is shared by two sections').toBe(all.length)
  })
})

describe('setupKeyOf — the Home row a save made from Home completes (A4 §5.2)', () => {
  it('maps each §5.1 target back to its setup key', () => {
    expect(setupKeyOf({ section: 'company', edit: 'details' })).toBe('company')
    expect(setupKeyOf({ section: 'people', sheet: 'authority' })).toBe('people')
    expect(setupKeyOf({ section: 'company', sheet: 'verify' })).toBe('verification')
    expect(setupKeyOf({ section: 'connections', sheet: 'connect' })).toBe('data')
    expect(setupKeyOf({ section: 'payments', sheet: 'payout' })).toBe('payout')
    expect(setupKeyOf({ section: 'agreements', sheet: 'read', id: 'finality' })).toBe('finality')
    expect(setupKeyOf({ section: 'connections', sheet: 'provider-account' })).toBe('provider_account')
    expect(setupKeyOf({ section: 'payments', sheet: 'payment-method' })).toBe('payment_method')
    expect(setupKeyOf({ section: 'agreements', sheet: 'read', id: 'mirror_intermediation_ban' })).toBe('mirror_ack')
    expect(setupKeyOf({ section: 'agreements', sheet: 'read', id: 'nda' })).toBe('nda')
    expect(setupKeyOf({ section: 'agreements' })).toBe('agreements')
  })

  it('a sheet that completes nothing, or a sheet named under the wrong section, is null', () => {
    expect(setupKeyOf({ section: 'people', sheet: 'roles' })).toBeNull()
    expect(setupKeyOf({ section: 'security' })).toBeNull()
    expect(setupKeyOf({ section: 'company', sheet: 'payout' })).toBeNull()
    expect(setupKeyOf({ section: 'agreements', sheet: 'read', id: 'unknown_text' })).toBeNull()
  })
})

describe('maySignOnSide — the predicate Home and Agreements share', () => {
  it('nothing gated: everyone; the organisation runner: every side', () => {
    expect(maySignOnSide(holdsOf('viewer'), null)).toBe(true)
    expect(maySignOnSide(holdsOf('admin'), 'sell')).toBe(true)
    expect(maySignOnSide(holdsOf('owner'), 'buy')).toBe(true)
  })
  it('a side: only its own seats', () => {
    expect(maySignOnSide(holdsOf('signing_officer'), 'sell')).toBe(true)
    expect(maySignOnSide(holdsOf('signing_officer'), 'buy')).toBe(false)
    expect(maySignOnSide(holdsOf('buyer_officer'), 'buy')).toBe(true)
    expect(maySignOnSide(holdsOf('buyer_officer'), 'sell')).toBe(false)
    expect(maySignOnSide(holdsOf('finance'), 'sell')).toBe(false)
  })
})

describe('TABS.settings — the section strip, as the sweep and the page read it', () => {
  it('is /settings on ?section=, the six sections, Company first', () => {
    expect(TABS.settings).toMatchObject({ path: routes.settings.root, param: 'section', default: 'company' })
    expect(TABS.settings.values).toEqual(SETTINGS_SECTIONS)
  })

  it('every section name exists in English and Turkish', () => {
    for (const locale of ['en', 'tr'] as const) {
      const settings = JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'settings.json'), 'utf8')) as { sections: Record<string, string> }
      for (const s of SETTINGS_SECTIONS) expect(settings.sections[s], `${locale} ${s}`).toBeTruthy()
      expect(settings.sections.companyPersonal, `${locale} companyPersonal`).toBeTruthy()
      expect(TABS.settings.labelKey('people')).toBe('settings.sections.people')
    }
  })
})
