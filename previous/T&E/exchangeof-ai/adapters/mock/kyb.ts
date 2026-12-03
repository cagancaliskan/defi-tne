/* KYB (08 §2.1, §6), KYC-light for a person, and the registry path.

   The tiers are T0 (corporate domain proof) → T1 (registry + officers) → T2 (UBOs + signing
   officer liveness) → T3 (enhanced, adverse media). The mock does the part the app has to
   be able to act on:

     · an entity whose legal name contains FAIL-KYB fails, with findings;
     · the UBOs come back FROM THE SUBMITTED INPUT, so the sanctions screen downstream has
       real subjects — the mock does not invent people;
     · `bankAccountInOwnName` is false when the payout account's name differs from the
       entity name. 08 §6 makes that the control, and a false here is what puts a payout
       change into four-eyes and re-KYB;
     · the incorporation date comes from the input, because incorporation AGE is a risk
       input to the tier decision (08 §2.1), not decoration.

   25 Sep 2026 (W2-L7, DECISIONS-SPEC D9, D10) — TWO MORE CASES, THE SAME TABLE.
     · A PERSON (`subject: 'person'`): the ID document is matched to the person. `FAIL-ID` in
       the name fails the match (`identityMatched: false`, finding `identity_document_mismatch`);
       `FAIL-KYB` fails the case as for an entity. The person comes back as their own only
       beneficial owner, at 100 %, so the screen downstream has its subject.
     · THE REGISTRY PATH (`representative`): a company without its own email domain is admitted
       when its registry record names the applicant as a director or authorised signatory.
       `NOT-OFFICER` in the person's name fails (`officerMatch: false`); `FAIL-KYB` in the
       company's name fails the registry lookup itself.

   26 Sep 2026 (SECURITY-R2 SEC2-001) — THE REGISTRY PATH PROVES A PERSON, AND NAMES THE COMPANY.
     · The representative brings an ID document and a date of birth, matched to the officer the
       registry names (`officerIdentityMatched`). `FAIL-ID` in the name fails the match, as does a
       missing document; the case clears only when both the officer and the identity match.
     · The registry returns the company's legal name (`registryLegalName`, kept in the case's
       `legal_name`): the typed name, tidied — or another one when the typed name carries
       `REGISTRY-DIFFERS`.
     · The case id includes the date of birth and the document, so a second attempt with other
       papers is a second case, not the first one's answer.

   `poll` is a pure read of the case row: a case decided once stays decided, so a reload of
   `/compliance/kyb/[orgId]` cannot flip an outcome.

   12 Oct 2026 (Round 4 · Part 3 · Stage A, lane L1; migration 1205) — IDENTITY V2. `startCase` and `representative`
   answer `{ caseId, status: 'pending' }`, as an asynchronous vendor does, and `hostedLink` gives the vendor's page.
   Opened WITHOUT `hosted`, the mock still decides at once and `poll` reads the verdict straight away — every journey
   written so far. Opened WITH `hosted` (lane L4's "Continue verification" → `/go/verify`), the verdict is decided at
   start and kept in `decided_status`, and `poll` answers `pending` until the person finishes the mock hosted page
   (`completeHosted`, called only by app/[locale]/dev/mock-hosted through adapters/mock/hosted.ts). */
import { dec } from '@/domain/decimal'
import { UnknownCaseError } from '@/adapters/errors'
import { addSecondsToIsoZ, normaliseZ } from '@/adapters/shared/time'
import type { CaseOptions, EntityKybInput, KybPoll, KybVendor, Ubo } from '@/adapters/types'
import { backHref } from '@/lib/routes'
import { fromJsonb, isoOf, mockId, mockSql, nowIso } from './db'
import { mockHostedUrl } from './hosted-url'
import { bankAccountInOwnName, identityMatches, kybClears, kybFindings, officerMatches, registryLegalNameFor, representativeIdentityMatches } from './rules'

interface StoredUbo {
  name: string
  sharePct: string
  country: string
}

export interface MockKybInputExtras {
  /** The name on the payout account, when the onboarding step has collected one (08 §6). */
  bankAccountName?: string
  /** UBOs the tenant declared. Returned verbatim; the screen, not the store, is the control. */
  ubos?: { name: string; sharePct: string; country: string }[]
}

/** What a person's case finds: the vendor's failure, then the document match. */
export function personFindings(name: string): string[] {
  if (!kybClears(name)) return ['identity_document_mismatch', 'identity_not_verified']
  if (!identityMatches(name)) return ['identity_document_mismatch']
  return ['identity_document_matched']
}

/** What a representative case finds: the registry record, the officer on it, and whether the
 *  applicant's ID document is that officer's (SEC2-001). */
export function representativeFindings(
  companyName: string,
  person: { name: string; dateOfBirth?: string | null; idDocument?: { kind?: string; country?: string } | null },
): string[] {
  if (!kybClears(companyName)) return ['registry_record_not_found', 'officer_not_found']
  if (!officerMatches(person.name)) return ['registry_record_found', 'officer_not_found']
  return ['registry_record_found', 'officer_match', representativeIdentityMatches(person) ? 'officer_identity_matched' : 'officer_identity_mismatch']
}

/** The mock vendor's own hosted page, acting. */
export interface MockKyb extends KybVendor {
  completeHosted(caseId: string, outcome: 'complete' | 'cancel'): Promise<void>
}

/** A hosted case waits (`pending`, review `init`) with its verdict kept aside; any other case is decided now. */
function hostedColumns(verdict: 'cleared' | 'failed', opts: CaseOptions | undefined): { status: string; review: string; decided: string | null; externalRef: string | null } {
  return opts?.hosted
    ? { status: 'pending', review: 'init', decided: verdict, externalRef: opts.externalRef ?? null }
    : { status: verdict, review: 'completed', decided: null, externalRef: opts?.externalRef ?? null }
}

export function createMockKyb(): MockKyb {
  return {
    async startCase(input, tier, opts) {
      if (input.subject === 'person') {
        const findings = personFindings(input.legalName)
        const cleared = !findings.includes('identity_document_mismatch')
        const caseId = mockId('kyc_case', `${input.residence}:${input.dateOfBirth}:${input.legalName}:${tier}`)
        const ubos: StoredUbo[] = [{ name: input.legalName, sharePct: '100', country: input.nationality }]
        const h = hostedColumns(cleared ? 'cleared' : 'failed', opts)
        await mockSql()`
          INSERT INTO mock.kyb_case (id, legal_name, jurisdiction, tier, status, ubos, bank_account_in_own_name, incorporated_on, findings, input, started_at,
                                     external_ref, review_state, decided_status)
          VALUES (${caseId}, ${input.legalName}, ${input.residence}, ${tier}::core.kyb_tier,
                  ${h.status}::compliance.kyb_status,
                  ${JSON.stringify(ubos)}::jsonb, true, NULL, ${findings}::text[],
                  ${JSON.stringify(input)}::jsonb, ${nowIso()}::timestamptz,
                  ${h.externalRef}, ${h.review}, ${h.decided}::compliance.kyb_status)
          ON CONFLICT (id) DO NOTHING
        `
        return { caseId, status: 'pending' }
      }
      const entity: EntityKybInput = input
      const extras = entity as EntityKybInput & MockKybInputExtras
      const caseId = mockId('kyb_case', `${entity.jurisdiction}:${entity.registrationNumber}:${entity.legalName}:${tier}`)
      const clears = kybClears(entity.legalName)
      const ubos: StoredUbo[] = (extras.ubos ?? entity.officers.map((o) => ({ name: o.name, sharePct: '0', country: entity.jurisdiction }))).map((u) => ({
        name: u.name,
        sharePct: u.sharePct ?? '0',
        country: u.country ?? entity.jurisdiction,
      }))
      const h = hostedColumns(clears ? 'cleared' : 'failed', opts)
      await mockSql()`
        INSERT INTO mock.kyb_case (id, legal_name, jurisdiction, tier, status, ubos, bank_account_in_own_name, incorporated_on, findings, input, started_at,
                                   external_ref, review_state, decided_status)
        VALUES (${caseId}, ${entity.legalName}, ${entity.jurisdiction}, ${tier}::core.kyb_tier,
                ${h.status}::compliance.kyb_status,
                ${JSON.stringify(ubos)}::jsonb,
                ${bankAccountInOwnName(entity.legalName, extras.bankAccountName)},
                ${entity.incorporatedOn ?? null}::date,
                ${kybFindings(entity.legalName, tier)}::text[],
                ${JSON.stringify(entity)}::jsonb,
                ${nowIso()}::timestamptz,
                ${h.externalRef}, ${h.review}, ${h.decided}::compliance.kyb_status)
        ON CONFLICT (id) DO NOTHING
      `
      return { caseId, status: 'pending' }
    },

    async representative({ company, person }, opts) {
      const findings = representativeFindings(company.legalName, person)
      const matched = findings.includes('officer_match') && findings.includes('officer_identity_matched')
      const caseId = mockId(
        'kyb_representative',
        `${company.jurisdiction}:${company.registrationNumber}:${person.name}:${person.dateOfBirth}:${person.idDocument?.kind}:${person.idDocument?.country}`,
      )
      // The case's legal name is the registry's name for the company (SEC2-001).
      const h = hostedColumns(matched ? 'cleared' : 'failed', opts)
      await mockSql()`
        INSERT INTO mock.kyb_case (id, legal_name, jurisdiction, tier, status, ubos, bank_account_in_own_name, incorporated_on, findings, input, started_at,
                                   external_ref, review_state, decided_status)
        VALUES (${caseId}, ${registryLegalNameFor(company.legalName)}, ${company.jurisdiction}, 'T0'::core.kyb_tier,
                ${h.status}::compliance.kyb_status,
                '[]'::jsonb, true, NULL, ${findings}::text[],
                ${JSON.stringify({ subject: 'representative', company, person })}::jsonb,
                ${nowIso()}::timestamptz,
                ${h.externalRef}, ${h.review}, ${h.decided}::compliance.kyb_status)
        ON CONFLICT (id) DO NOTHING
      `
      return { caseId, status: 'pending' }
    },

    async hostedLink(caseId, opts) {
      const rows = await mockSql()<{ one: number }[]>`SELECT 1 AS one FROM mock.kyb_case WHERE id = ${caseId}`
      if (rows.length === 0) throw new UnknownCaseError('kyb', caseId)
      const back = opts.returnUrl ?? `/${opts.locale}${backHref('verify', { ref: caseId })}`
      return { url: mockHostedUrl('verify', caseId, back, opts.locale), expiresAt: addSecondsToIsoZ(normaliseZ(nowIso()), opts.ttlSec) }
    },

    async completeHosted(caseId, outcome) {
      if (outcome !== 'complete') return
      const done = await mockSql()`
        UPDATE mock.kyb_case
           SET status = decided_status, review_state = 'completed', hosted_completed_at = ${nowIso()}::timestamptz
         WHERE id = ${caseId} AND review_state = 'init'
      `
      if (done.count === 0) {
        const rows = await mockSql()<{ one: number }[]>`SELECT 1 AS one FROM mock.kyb_case WHERE id = ${caseId}`
        if (rows.length === 0) throw new UnknownCaseError('kyb', caseId)
      }
    },

    async poll(caseId): Promise<KybPoll> {
      const rows = await mockSql()<
        {
          status: KybPoll['status'] | 'expired'
          ubos: unknown
          bank_account_in_own_name: boolean
          incorporated_on: Date | string | null
          findings: string[]
          subject: string | null
          legal_name: string | null
          review_state: string | null
        }[]
      >`
        SELECT status::text AS status, ubos, bank_account_in_own_name, incorporated_on, findings,
               -- postgres.js serialises a string bound to a jsonb parameter as JSON, so the inserts above store the
               -- input as a JSON STRING; read through either shape (lane L4 found it: the person and representative
               -- answers were never read back).
               CASE WHEN jsonb_typeof(input) = 'string' THEN (input #>> '{}')::jsonb ->> 'subject' ELSE input ->> 'subject' END AS subject,
               legal_name, review_state
          FROM mock.kyb_case WHERE id = ${caseId}
      `
      const row = rows[0]
      if (!row) return { status: 'pending', ubos: [], bankAccountInOwnName: true, incorporatedOn: null, findings: [], review: { state: 'init', labels: [] } }
      const ubos: Ubo[] = fromJsonb<StoredUbo[]>(row.ubos, []).map((u) => ({ name: u.name, sharePct: dec(u.sharePct), country: u.country }))
      const poll: KybPoll = {
        // `expired` is an application state (annual re-verification), not a vendor one.
        status: row.status === 'expired' ? 'failed' : row.status,
        ubos,
        bankAccountInOwnName: row.bank_account_in_own_name,
        incorporatedOn: row.incorporated_on === null ? null : (isoOf(row.incorporated_on) ?? '').slice(0, 10) || null,
        findings: row.findings,
        // Identity v2 (lane L4): the review in the vendor's own terms. A hosted case waits at `init` until the mock hosted
        // page completes it; a decided case is `completed`, GREEN when cleared, RED (final) with its findings otherwise.
        review:
          row.review_state === 'init'
            ? { state: 'init', labels: [] }
            : row.status === 'pending'
              ? { state: 'pending', labels: [] }
              : row.status === 'cleared'
                ? { state: 'completed', answer: 'green', labels: [] }
                : { state: 'completed', answer: 'red', rejectType: 'final', labels: row.findings },
      }
      if (row.subject === 'person') poll.identityMatched = !row.findings.includes('identity_document_mismatch')
      if (row.subject === 'representative') {
        poll.officerMatch = row.findings.includes('officer_match')
        poll.officerIdentityMatched = row.findings.includes('officer_identity_matched')
        poll.registryLegalName = row.findings.includes('registry_record_found') ? row.legal_name : null
      }
      return poll
    },
  }
}
