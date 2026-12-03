/* A standing carve-out stands as consent (Round 4 · Part 2, L-TRANSFERS; 0609; 19 §3 Phase B) — the
   pure rules and the wiring, without a database. The DB journeys (tests/db/transfers-integrity.test.ts,
   '0609 · a standing carve-out stands as consent') drive the real operations and the trigger.

   · the notice a covered slice's letter carries is the provider's own sentence
     (`transfers.consent.carveOutNotice`), with the signing date;
   · `sendConsentRequest` records the consent in its own transaction when a carve-out covers, tells
     the authority with `consent.recorded_by_carve_out` (never `consent.request`), and audits
     `transfers.consent.recorded {basis, proposal_id, terms_sha256, quarter_used}`; an uncovered
     carve-out leaves today's letter and the reason on the operation's own row;
   · the 0609 trigger requires coverage under the carve-out's lock, stamps the SIGNER as the
     recorder and keeps recorder ≠ sender; covers() is the definer the catalogue names;
   · the evidence pack cites the carve-out only when the consent stands on one;
   · the screens name the basis: the read model carries it, <ConsentStatus> draws the row and the
     sentence, and the desk's letter step says the provider gets a notice when a carve-out covers;
   · the refusal codes Round 4 added are catalogued with a rule and a sentence;
   · #49: the four transfer.* mails carry `audience`, the seller's ended notice does not;
   · the personal NDA version is one switch, read by every NDA reader. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import { CARVE_OUT_GAPS, carveOutNoticeText } from '@/lib/actions/transfers/core/consent'
import { AUDIENCE_MAILS, mailVars, type ConfirmationMail } from '@/lib/actions/transfers/core/buyer-confirmation'
import { REASON_RULES } from '@/lib/actions/lifecycle/types'
import { NDA_VERSION, NDA_VERSION_PERSONAL, ndaVersionFor } from '@/lib/actions/market-buyer/constants'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const sql = (p: string) => read(p).replace(/--.*$/gm, '')
const MIGRATION = 'db/migrations/0609_consent_by_standing_carve_out.sql'

describe('the notice a covered slice’s letter carries', () => {
  it('is the provider’s own sentence, with the date the carve-out was signed', () => {
    const en = JSON.parse(read('messages/en/transfers.json')) as { consent: { carveOutNotice: string } }
    expect(carveOutNoticeText('2026-09-04T10:00:00.000Z')).toBe(en.consent.carveOutNotice.replace('{date}', '2026-09-04'))
  })
})

describe('sendConsentRequest under a covering carve-out (0609)', () => {
  const consent = code('lib/actions/transfers/core/consent.ts')

  it('asks the database whether a carve-out covers, and never for a letter the desk uploaded itself', () => {
    expect(consent).toMatch(/const coverage = input\.letterDocId \? null : await carveOutCoverage\(tx, s\.id, s\.provider, s\.instrument\)/)
    expect(consent).toMatch(/select market\.carve_out_gap\(\$\{sliceId\}::uuid, \$\{r\.id\}::uuid\) as gap/)
  })

  it('records the consent in the same transaction, with the carve-out as its basis', () => {
    expect(consent).toMatch(/const recorded = await recordCarveOutConsent\(tx, s, covering/)
    expect(consent).toMatch(/per_transaction, basis, carve_out_proposal_id, carve_out_ref\)/)
    expect(consent).toMatch(/false, 'standing_carve_out', \$\{c\.id\}::uuid/)
    expect(consent).toMatch(/const funded = await fundOnConsent\(tx, s, actor\)/)
    expect(consent).toMatch(/transition\('slice', s\.id, 'consented'/)
  })

  it('tells the authority — consent.recorded_by_carve_out — instead of asking it', () => {
    expect(consent).toMatch(/template: 'consent\.recorded_by_carve_out'/)
    expect(consent).toMatch(/if \(sent\.recorded\) \{\s*await a\.mailer\.send/)
    const vars = read('lib/mail/catalogue.ts').match(/t\('consent\.recorded_by_carve_out'[^\n]*\[([^\]]*)\]/)?.[1] ?? ''
    for (const v of ['sliceRef', 'providerName', 'signedOn', 'instrument', 'units']) {
      expect(vars, v).toContain(`'${v}'`)
      expect(consent, v).toMatch(new RegExp(`\\b${v}:`))
    }
  })

  it('audits transfers.consent.recorded with the basis, the carve-out, its terms and the quarter used', () => {
    expect(consent).toMatch(/action: 'transfers\.consent\.recorded'/)
    for (const k of ['basis', 'proposal_id', 'terms_sha256', 'quarter_used']) expect(consent).toMatch(new RegExp(`\\b${k}:`))
    expect(read('domain/audit/actions.ts')).toMatch(/'transfers\.consent\.recorded'/)
  })

  it('an uncovered carve-out keeps today’s letter and names why on the operation’s own row', () => {
    expect(consent).toMatch(/note\(\{ carveOut: 'not_covering', carveOutReason: coverage\.reason/)
    expect(code('lib/actions/transfers/run.ts')).toMatch(/\.\.\.noted,\s*outcome: state\.status/)
  })

  it('the reasons are the database’s own codes', () => {
    const gap = sql(MIGRATION).match(/FUNCTION market\.carve_out_gap[\s\S]*?\$fn\$;/)?.[0] ?? ''
    const returned = [...gap.matchAll(/RETURN '([a-z_]+)'/g)].map((m) => m[1]).sort()
    expect(returned).toEqual([...CARVE_OUT_GAPS].sort())
  })
})

describe('the 0609 trigger and definer', () => {
  const m = sql(MIGRATION)

  it('adds the two columns the Drizzle mirror names, agreeing by CHECK', () => {
    expect(m).toMatch(/ADD COLUMN IF NOT EXISTS basis text NOT NULL DEFAULT 'per_transaction'/)
    expect(m).toMatch(/ADD COLUMN IF NOT EXISTS carve_out_proposal_id uuid/)
    expect(m).toMatch(/CHECK \(basis IN \('per_transaction', 'standing_carve_out'\)\)/)
    expect(m).toMatch(/CHECK \(\(basis = 'standing_carve_out'\) = \(carve_out_proposal_id IS NOT NULL\)/)
    const mirror = read('lib/db/schema/market.ts')
    expect(mirror).toMatch(/basis: text\('basis'\)\.notNull\(\)\.default\(sql`'per_transaction'::text`\)/)
    expect(mirror).toMatch(/carveOutProposalId: uuid\('carve_out_proposal_id'\)/)
  })

  it('covers() is SECURITY DEFINER with a pinned search_path, EXECUTE app_staff only — and catalogued', () => {
    const covers = m.match(/FUNCTION market\.carve_out_covers[\s\S]*?\$fn\$;/)?.[0] ?? ''
    expect(covers).toMatch(/SECURITY DEFINER/)
    expect(covers).toMatch(/SET search_path = pg_catalog, pg_temp/)
    expect(m).toMatch(/REVOKE EXECUTE ON FUNCTION market\.carve_out_covers\(uuid, uuid\) FROM PUBLIC;\s*GRANT EXECUTE ON FUNCTION market\.carve_out_covers\(uuid, uuid\) TO app_staff;/)
    expect(read('tests/db/definer-catalog.test.ts')).toMatch(/fn: 'market\.carve_out_covers\(uuid,uuid\)', execute: \['app_staff'\]/)
    expect(read('tests/db/tenant-read-perimeter.test.ts')).toMatch(/'market\.carve_out_covers\(uuid, uuid\)': \{ tenant: false, index: false \}/)
  })

  it('covers only a signed, applied, consent-record carve-out on a standing rule, within its cap in its currency', () => {
    const gap = m.match(/FUNCTION market\.carve_out_gap[\s\S]*?\$fn\$;/)?.[0] ?? ''
    expect(gap).toMatch(/p\.signed_at IS NULL/)
    expect(gap).toMatch(/p\.applied_at IS NULL THEN RETURN 'not_applied'/)
    expect(gap).toMatch(/NOT p\.consent_record THEN RETURN 'not_a_consent_record'/)
    expect(gap).toMatch(/s\.consent_status IS DISTINCT FROM 'standing'/)
    expect(gap).toMatch(/p\.cap_currency IS DISTINCT FROM s\.currency THEN RETURN 'currency_mismatch'/)
    expect(gap).toMatch(/used \+ abs\(s\.price_per_unit \* s\.units\) > p\.cap THEN RETURN 'cap_exceeded'/)
  })

  it('the trigger: coverage under the carve-out’s lock, the signer as recorder, recorder ≠ sender for both bases', () => {
    const trig = m.match(/FUNCTION market\.consent_instrument_second_person[\s\S]*?\$fn\$;/)?.[0] ?? ''
    expect(trig).toMatch(/pg_advisory_xact_lock\(hashtextextended\('market\.carve_out:'/)
    expect(trig).toMatch(/IF NOT market\.carve_out_covers\(NEW\.slice_id, NEW\.carve_out_proposal_id\) THEN[\s\S]*?market\.refuse\('carve_out_not_covering'/)
    expect(trig).toMatch(/NEW\.recorded_by := signer;/)
    expect(trig).toMatch(/NEW\.recorded_by := core\.current_user\(\);/)
    expect(trig).toMatch(/NEW\.recorded_by = sender THEN\s*PERFORM market\.refuse\('second_person_required'/)
  })
})

describe('the evidence pack cites the carve-out', () => {
  it('only when the consent stands on one, so every other pack hashes as before', () => {
    const ev = code('lib/actions/transfers/core/evidence.ts')
    expect(ev).toMatch(/items\.consent_basis === 'standing_carve_out' && items\.carve_out_id\s*\?\s*\{\s*consent_basis: 'standing_carve_out',\s*standing_carve_out:/)
    expect(ev).toMatch(/signed_document: \{ id: items\.carve_out_document_id/)
    expect(ev).toMatch(/: \{\}\),\s*\}/)
  })
})

describe('the screens name the basis (desk and customer; the provider sheet is W2’s)', () => {
  it('the read model carries the basis, the signing day and the advisory coverage', () => {
    const slice = code('lib/queries/transfers/slice.ts')
    expect(slice).toMatch(/basis: ConsentBasis \| null/)
    expect(slice).toMatch(/carveOutSignedAt: string \| null/)
    expect(slice).toMatch(/carveOutCovers: boolean/)
    expect(slice).toMatch(/left join market\.carve_out_proposal p on p\.id = ci\.carve_out_proposal_id/)
    expect(slice).toMatch(/ci\.basis, p\.signed_at as carve_out_signed_at/)
    // Coverage is asked only for a slice still waiting for its letter, through the one reader the send uses.
    expect(slice).toMatch(/!cr && s\.state === 'matched' \? await carveOutCoverage\(tx, sliceId, s\.provider, s\.instrument\) : null/)
  })

  it('<ConsentStatus> draws the basis row and, under a carve-out, the sentence — the desk in its own words', () => {
    const cs = code('components/transfers/consent-status.tsx')
    expect(cs).toMatch(/label: t\('consent\.basis'\)/)
    expect(cs).toMatch(/'data-consent-basis': view\.basis/)
    expect(cs).toMatch(/view\.basis === 'standing_carve_out' \? t\('consent\.basisCarveOut'\) : t\('consent\.basisPerTransaction'\)/)
    expect(cs).toMatch(/data-consent-carve-out=""[\s\S]*?\{carveOutSentence \?\? t\('consent\.recordedByCarveOut'\)\}/)
    const desk = code('app/[locale]/(staff)/desk/_sheets/transfer.tsx')
    expect(desk).toMatch(/<ConsentStatus view=\{consent\} methodHref=\{methodHref\} carveOutSentence=\{t\('consents\.recordedByCarveOut'\)\} \/>/)
    expect(desk).toMatch(/\{consent\?\.carveOutCovers \? \([\s\S]*?data-carve-out-letter-note=""[\s\S]*?t\('consents\.carveOutLetterNote'\)/)
    for (const locale of ['en', 'tr']) {
      const tj = JSON.parse(read(`messages/${locale}/transfers.json`)) as { consent: Record<string, string> }
      const dj = JSON.parse(read(`messages/${locale}/desk.json`)) as { consents: Record<string, string> }
      for (const k of ['basis', 'basisPerTransaction', 'basisCarveOut', 'recordedByCarveOut']) expect(tj.consent[k], `${locale} transfers.consent.${k}`).toBeTruthy()
      for (const k of ['recordedByCarveOut', 'carveOutLetterNote']) expect(dj.consents[k], `${locale} desk.consents.${k}`).toBeTruthy()
    }
  })
})

describe('the refusal codes Round 4 added are catalogued', () => {
  const en = JSON.parse(read('messages/en/transfers.json')) as { reason: Record<string, string> }
  const tr = JSON.parse(read('messages/tr/transfers.json')) as { reason: Record<string, string> }
  it.each(['authority_review_pending', 'carve_out_not_covering', 'not_built'])('%s has a rule and a sentence in both locales', (c) => {
    expect((REASON_RULES as Record<string, string>)[c]).toBeTruthy()
    expect(en.reason[c]).toBeTruthy()
    expect(tr.reason[c]).toBeTruthy()
  })
})

describe('#49 · the transfer.* mails speak to a person or an organisation', () => {
  const person = { userId: 'u', name: 'Ada', email: 'a@example.com', locale: 'en' as const }
  it('the four branching mails carry audience; the seller’s ended notice does not', () => {
    for (const t of ['transfer.matched', 'transfer.confirm_requested', 'transfer.confirm_due', 'transfer.confirm_lapsed'] as ConfirmationMail[]) {
      expect(AUDIENCE_MAILS.has(t)).toBe(true)
      expect(mailVars({ ...person, audience: 'personal' }, t, { instrument: 'azure_ptu' }).audience).toBe('personal')
      expect(mailVars({ ...person, audience: 'company' }, t, { instrument: 'azure_ptu' }).audience).toBe('company')
      expect(mailVars(person, t, { instrument: 'azure_ptu' }).audience, 'absent reads as the company').toBe('company')
    }
    expect(mailVars({ ...person, audience: 'personal' }, 'transfer.ended_before_consent', { instrument: 'azure_ptu' })).not.toHaveProperty('audience')
  })

  it('every template that branches declares the var; the people queries read the account kind', () => {
    const templates = read('lib/mail/catalogue.ts')
    for (const t of AUDIENCE_MAILS) expect(templates).toMatch(new RegExp(`t\\('${t.replace('.', '\\.')}'[^\\n]*'audience'`))
    const bc = code('lib/actions/transfers/core/buyer-confirmation.ts')
    expect(bc.match(/t\.account_kind::text as account_kind/g)?.length).toBe(3)
    expect(bc).toMatch(/const vars = mailVars\(p, template, facts\)/)
  })
})

describe('the personal NDA version is one switch, read everywhere', () => {
  it('a personal account accepts nda-v1-personal, a company nda-v1', () => {
    expect(NDA_VERSION).toBe('nda-v1')
    expect(NDA_VERSION_PERSONAL).toBe('nda-v1-personal')
    expect(ndaVersionFor('personal')).toBe(NDA_VERSION_PERSONAL)
    expect(ndaVersionFor('company')).toBe(NDA_VERSION)
    expect(ndaVersionFor(undefined)).toBe(NDA_VERSION)
  })

  it('the write and its audit row, the page gates and the match-time check all ask the same version', () => {
    const steps = code('lib/actions/market-buyer/steps.ts')
    expect(steps).toMatch(/const version = ndaVersionFor\(session\.accountKind\)/)
    expect(steps).toMatch(/values \(\$\{tenant\.tenantId\}::uuid, \$\{version\}/)
    expect(steps).toMatch(/version,\s*text: bindingTextKey/)
    expect(steps).not.toMatch(/\bNDA_VERSION\b/)
    expect(code('lib/queries/market-buyer/eligibility.ts')).toMatch(/n\.version = \$\{ndaVersionFor\(ctx\.accountKind\)\}/)
    expect(code('app/[locale]/(customer)/settings/_sheets/read.tsx')).toMatch(/kind === 'nda' \? ndaVersionFor\(tenant\.accountKind\)/)
    for (const f of ['lib/actions/transfers/core/match.ts', 'lib/queries/market-buyer/browse.ts']) {
      expect(code(f), f).toMatch(/account_kind::text = 'personal' then \$\{NDA_VERSION_PERSONAL\} else \$\{NDA_VERSION\} end/)
    }
  })
})
