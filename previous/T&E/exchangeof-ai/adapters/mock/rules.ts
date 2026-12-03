/* Every mock decision, as a pure function of its input.

   This file is the reason the mocks are testable and the walkthrough is reproducible: an
   outcome is a function of the STRING that was passed in, never of a random draw, a wall
   clock or a row's insertion order. `probeScopes` on `sk-write-abc` is refused here, not in
   the connector; `SANCTIONED HOLDINGS LLC` hits here, not in the vendor. The DB-backed
   mocks in this directory are then only state machines: they read a row, call one of these,
   and write a row.

   Nothing here does I/O, imports the database or reads the clock. `docs/design/mocks.md`
   is the table of every trigger string below. */
import { Decimal, dec } from '@/domain/decimal'
import type { KybTier, SanctionsList } from '@/domain/enums'
import type { IsoZ, ProbeResult, ScreenHit, ScreenSubject } from '@/adapters/types'
import { normaliseZ } from '@/adapters/shared/time'
import { READ_ONLY_SCOPES, type ConnectedProvider as MockProvider } from '@/adapters/shared/providers'

// ── secret classification (Invariant 16; 16 §10.3; PRD §2.2.1) ────────────────────────

/* The provider facts moved to adapters/shared/providers.ts (Round 4 · Part 3, lane L1; the planner's §2A): product
   code reads them there. Re-exported under their old names for the mocks and their tests. */
export {
  PROVIDER_ADAPTERS as MOCK_ADAPTERS, CONNECTED_PROVIDERS as MOCK_PROVIDERS, READ_ONLY_SCOPES, KNOWN_SECRET_PREFIXES, secretPrefix,
  secretNameFor, parseSecretName, type ConnectedProvider as MockProvider, type SecretName,
} from '@/adapters/shared/providers'

/** Write-capable prefixes. 16 §10.3: a key that can write, administer or bill is refused. */
const WRITE_CAPABLE = /^sk-write-/
/** Request-path (inference) key prefixes. Invariant 1: pasting one is a fraud signal — the
 *  prefix is logged to `register.connector_refusal`, the value is discarded. */
const REQUEST_PATH = /^(sk-ant-api03-|sk-proj-)/

/** What the mock vault's value means. The three cases of Invariant 16, in order. */
export function classifySecret(provider: MockProvider, value: string): ProbeResult {
  // The mock holds the value itself, so its classification IS the whole grant (`scopesVerified: true`).
  if (WRITE_CAPABLE.test(value)) return { scopes: ['write', 'admin'], writeCapable: true, requestPathKey: false, scopesVerified: true }
  if (REQUEST_PATH.test(value)) return { scopes: [], writeCapable: false, requestPathKey: true, scopesVerified: true }
  return { scopes: [...READ_ONLY_SCOPES[provider]], writeCapable: false, requestPathKey: false, scopesVerified: true }
}

// ── the secret-name convention: adapters/shared/providers.ts (`secretNameFor`, `parseSecretName`, SEC-047) ───────
// ── KYB (08 §2.1, §6) ─────────────────────────────────────────────────────────────────
export const KYB_FAIL_TRIGGER = 'FAIL-KYB'

export function kybClears(legalName: string): boolean {
  return !legalName.toUpperCase().includes(KYB_FAIL_TRIGGER)
}

/** 08 §6: a payout account not in the entity's own name is the fraud pattern. Deterministic
 *  comparison — case and legal-form suffixes folded, so "Northwind Systems Inc" matches
 *  "NORTHWIND SYSTEMS INC." and not "Northwind Treasury Services". */
export function bankAccountInOwnName(entityName: string, bankAccountName: string | null | undefined): boolean {
  if (!bankAccountName) return true
  return foldEntityName(entityName) === foldEntityName(bankAccountName)
}

export function foldEntityName(s: string): string {
  return s
    .toUpperCase()
    .replace(/[.,]/g, '')
    .replace(/\b(INC|LLC|LTD|LIMITED|CORP|CORPORATION|GMBH|BV|NV|SAS|AS|A\.S|LTD ŞTİ|ŞTİ|SANAYİ|A Ş)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A person's ID document fails to match them (DECISIONS-SPEC D10): `FAIL-ID` in the name. */
export const ID_FAIL_TRIGGER = 'FAIL-ID'

export function identityMatches(personName: string): boolean {
  return !personName.toUpperCase().includes(ID_FAIL_TRIGGER)
}

/** The registry does not name the applicant as a director or authorised signatory
 *  (DECISIONS-SPEC D9, the registry path): `NOT-OFFICER` in the person's name. */
export const NOT_OFFICER_TRIGGER = 'NOT-OFFICER'

export function officerMatches(personName: string): boolean {
  return !personName.toUpperCase().includes(NOT_OFFICER_TRIGGER)
}

/** SECURITY-R2 SEC2-001: the registry path proves a PERSON. The vendor matches the applicant's ID
 *  document and date of birth to the officer the registry names; `FAIL-ID` in the name fails the
 *  match (the same trigger as a person's own check), and so does a missing document or date. */
export function representativeIdentityMatches(person: { name: string; dateOfBirth?: string | null; idDocument?: { kind?: string; country?: string } | null }): boolean {
  if (!identityMatches(person.name)) return false
  if (!person.dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(person.dateOfBirth)) return false
  const doc = person.idDocument
  return !!doc && ['national_id', 'passport', 'residence_permit'].includes(doc.kind ?? '') && /^[A-Z]{2}$/.test(doc.country ?? '')
}

/** The registry holds the company under a different name (SEC2-001): `REGISTRY-DIFFERS` in the
 *  name the applicant typed. */
export const REGISTRY_DIFFERS_TRIGGER = 'REGISTRY-DIFFERS'

/** The company's legal name as the mock registry holds it: the typed name, tidied — or, with
 *  `REGISTRY-DIFFERS`, another name, so the approval's mismatch refusal can be shown on purpose. */
export function registryLegalNameFor(typedName: string): string {
  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()
  const token = /REGISTRY-DIFFERS/gi
  if (!token.test(typedName)) return tidy(typedName)
  const stripped = tidy(typedName.replace(token, ' '))
  return `${stripped || 'Registered Company'} Teknoloji`
}

/** The findings a tier asks for. T3 adds the adverse-media line so the compliance queue has
 *  something to disposition; a failing entity carries the reason. */
export function kybFindings(legalName: string, tier: KybTier): string[] {
  if (!kybClears(legalName)) return ['identity_document_mismatch', 'registry_record_not_found']
  const findings: string[] = []
  if (tier === 'T2' || tier === 'T3') findings.push('ubo_register_checked')
  if (tier === 'T3') findings.push('adverse_media_screened')
  return findings
}

// ── sanctions (08 §5) ─────────────────────────────────────────────────────────────────
export const SANCTIONS_HIT_TRIGGER = 'SANCTIONED'
export const SANCTIONS_NEAR_TRIGGER = 'SANCTION-NEAR'

/** Deterministic score. A containment hit scores 1.0000; a near miss scores by how much of
 *  the subject's name the trigger covers, so two different near misses score differently
 *  and the disposition queue has something to order by — but the same name always scores
 *  the same number. */
export function matchScore(subjectName: string, entryName: string, result: 'hit' | 'near_miss'): Decimal {
  if (result === 'hit') return dec('1.0000')
  const a = subjectName.toUpperCase()
  const b = entryName.toUpperCase()
  const shared = commonPrefixLength(a, b)
  const raw = dec(shared).div(dec(Math.max(a.length, b.length, 1)))
  // Bounded into the band a screening vendor would call "review", never into "clear".
  const bounded = Decimal.min(dec('0.94'), Decimal.max(dec('0.72'), raw))
  return bounded.toDP(4, Decimal.ROUND_HALF_EVEN)
}

function commonPrefixLength(a: string, b: string): number {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

export interface SanctionsEntry {
  list: SanctionsList
  entryName: string
  country: string | null
  listVersion: string
}

/** The screen, given the fixture list rows. Containment, upper-cased, both triggers. */
export function screenSubjects(subjects: ScreenSubject[], entries: SanctionsEntry[], screenedAt: IsoZ): { hits: ScreenHit[]; screenedAt: IsoZ; listVersion: string } {
  const hits: ScreenHit[] = []
  for (const subject of subjects) {
    const name = subject.name.toUpperCase()
    const isHit = name.includes(SANCTIONS_HIT_TRIGGER) && !name.includes(SANCTIONS_NEAR_TRIGGER)
    const isNear = name.includes(SANCTIONS_NEAR_TRIGGER)
    if (!isHit && !isNear) continue
    const result: 'hit' | 'near_miss' = isHit ? 'hit' : 'near_miss'
    const trigger = isHit ? SANCTIONS_HIT_TRIGGER : SANCTIONS_NEAR_TRIGGER
    const entry =
      entries.find((e) => e.entryName.toUpperCase() === name) ??
      entries.find((e) => e.entryName.toUpperCase().includes(trigger) && e.country === subject.country) ??
      entries.find((e) => e.entryName.toUpperCase().includes(trigger))
    if (!entry) continue
    hits.push({ subject, list: entry.list, matchScore: matchScore(subject.name, entry.entryName, result), result })
  }
  const listVersion = entries[0]?.listVersion ?? 'unseeded'
  return { hits, screenedAt, listVersion }
}

// ── liveness (critic C24) ─────────────────────────────────────────────────────────────
export const LIVENESS_FAIL_TRIGGER = 'FAIL-LIVENESS'

export function livenessPasses(subjectName: string): boolean {
  return !subjectName.toUpperCase().includes(LIVENESS_FAIL_TRIGGER)
}

// ── domain proof (critic C23) ─────────────────────────────────────────────────────────
/* The free-mail list moved to adapters/shared/free-mail.ts (the sign-up guard's list, one list). Re-exported. */
export { FREE_MAIL_DOMAINS, isFreeMailDomain } from '@/adapters/shared/free-mail'

/* The TXT value a tenant publishes is `domainProofRecord` (domain/identity/domain-proof.ts), an
   HMAC bound to the waitlist entry and the issue day, which adapters/mock/identity.ts issues and
   verifies. The old `te-verify=<hash of the domain>` helper that lived here was issued by nobody
   and verified by nothing, so it is gone (SECURITY-R1 SEC-048 follow-up). */

// ── attestation (08 §2.2) ─────────────────────────────────────────────────────────────
export const ATTESTATION_FAIL_TRIGGER = 'FAIL-ATTEST'

/** 19 §2, instrument table: OpenAI Guaranteed Capacity and Anthropic Priority Tier expose
 *  no read-only capacity surface, so the poll alone is WEAK evidence (08 §2.2). It is
 *  upgraded to `strong` only when the seller has uploaded a probe receipt (critic A1) —
 *  the app never sees the seller's key. */
export const WEAK_BY_DEFAULT_INSTRUMENTS = ['openai_gc', 'anthropic_pt'] as const

export function defaultStrength(instrument: string, hasProbeReceipt: boolean): 'strong' | 'weak' {
  if (!(WEAK_BY_DEFAULT_INSTRUMENTS as readonly string[]).includes(instrument)) return 'strong'
  return hasProbeReceipt ? 'strong' : 'weak'
}

/** The poll result. `fail_after` is an instant, not a probability: past it the poll fails,
 *  every time, so the 24h re-poll job suspends the listing within one cycle (Invariant 6). */
export function attestationResult(opts: { commitmentRef: string; failAfter: string | null; nowIso: string; status: string }): 'ok' | 'fail' {
  if (opts.commitmentRef.toUpperCase().includes(ATTESTATION_FAIL_TRIGGER)) return 'fail'
  if (opts.status !== 'active') return 'fail'
  if (opts.failAfter && opts.nowIso >= opts.failAfter) return 'fail'
  return 'ok'
}

// ── payments (20 §3; Invariant 2) ─────────────────────────────────────────────────────
/** The refusal that makes the 28-day rule demonstrable. Both arguments are ISO-Z strings,
 *  compared lexicographically — which is a total order on `Z` timestamps of equal shape. */
export function payoutRefusedForDeadline(deadline: IsoZ, nowIso: IsoZ): boolean {
  return normaliseZ(deadline) < normaliseZ(nowIso)
}

export function holdIsActive(holdUntil: IsoZ | null, nowIso: IsoZ): boolean {
  return holdUntil !== null && normaliseZ(nowIso) < normaliseZ(holdUntil)
}

/** The processor's decline trigger for a buyer's instrument (round 3, Part 4c): the last
 *  four digits `0000` never verify — `FAIL-KYB` for a card. Everything else verifies on the
 *  spot, which is what lets `addPaymentMethod` verify in the same request. */
export const PAYMENT_METHOD_FAIL_LAST4 = '0000'

export function instrumentVerifies(last4: string): boolean {
  return last4 !== PAYMENT_METHOD_FAIL_LAST4
}

// ── payments v2 (Round 4 · Part 3, 1204): the collect outcome, by the method's last four digits ──────────────────
/* The Stripe test cards' own convention, so a tester who knows Stripe reads the mock the same way:
     3155 → 3-D Secure: collect answers `pending` / `requires_action` until the payer finishes `actionLink`;
     9995 → `insufficient_funds`;  0002 → `card_declined`;  0000 → the method itself never verifies (above). */
export const PAYMENT_ACTION_LAST4 = '3155'
export const INSUFFICIENT_FUNDS_LAST4 = '9995'
export const CARD_DECLINED_LAST4 = '0002'

export type MockCollectOutcome = 'collected' | 'requires_action' | 'insufficient_funds' | 'card_declined'

export function collectOutcomeFor(last4: string): MockCollectOutcome {
  if (last4 === PAYMENT_ACTION_LAST4) return 'requires_action'
  if (last4 === INSUFFICIENT_FUNDS_LAST4) return 'insufficient_funds'
  if (last4 === CARD_DECLINED_LAST4) return 'card_declined'
  return 'collected'
}

// ── identity v2 (Round 4 · Part 3, 1205) ─────────────────────────────────────────────────────────────────────────
/** A sanctions screen of a subject whose name carries this answers `pending` (an AML-only applicant under review). */
export const SCREEN_PENDING_TRIGGER = 'SCREEN-PENDING'

export function screenWaits(subjects: readonly { name: string }[]): boolean {
  return subjects.some((x) => x.name.toUpperCase().includes(SCREEN_PENDING_TRIGGER))
}

// ── invoicing (20 §6; Invariant 7) ────────────────────────────────────────────────────
/** Stable, gap-free-looking invoice numbers derived from the idempotency key, so a retry
 *  produces the same number and the golden fixture can pin it. */
export function invoiceNumber(issuer: 'US' | 'TR', idempotencyKey: string): string {
  const n = parseInt(hashHex(idempotencyKey).slice(0, 8), 16) % 900000
  return `TE-${issuer}-${String(100000 + n)}`
}

// ── hashing ───────────────────────────────────────────────────────────────────────────
/* A small FNV-1a-based hash, used ONLY to derive stable display strings (an invoice number,
   a challenge token). Content hashes that anything depends on — blob sha256, document
   sha256, countersignature refs — use node:crypto sha256 in the adapters themselves. */
export function hashHex(s: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 + c + i, 0x85ebca6b) >>> 0
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}

// ── civil-date arithmetic without a Date ──────────────────────────────────────────────
/* Moved to adapters/shared/time.ts (Round 4 · Part 3, lane L1): the shared token bucket needs them, and shared code
   never imports a mock. Re-exported here, where every mock and its tests have always found them. */
export { addDaysToIsoDate, addDaysToIsoZ, civilFromDays, daysFromCivil, normaliseZ } from '@/adapters/shared/time'
