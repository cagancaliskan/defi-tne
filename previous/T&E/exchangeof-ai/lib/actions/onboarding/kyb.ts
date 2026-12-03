/* Step 2 — the know-your-business ladder, T0 → T3 (08 §2.1).

   What matters here, in order of how much fraud it removes:

   1. THE BANK ACCOUNT. T2 requires an account in the entity's OWN NAME and OWN
      JURISDICTION. "The T2 bank-account requirement eliminates most of the relay
      population on its own — relay operators do not hold banked corporate identities in
      the jurisdiction they claim." It is collected at T2 and checked again at payout.
   2. THE UBO SCREEN. Beneficial owners at or above the screening threshold, each screened
      against the sanctions and PEP lists. The SHARE is stored (kyb_ubo.share_pct, with a
      GENERATED `screening_required`), the NAME is not — only its hash — because the screen
      is the record that matters and a name list is a liability.
   3. INCORPORATION AGE IS A RISK INPUT, NOT A GATE. "A 30-day-old company can be
      legitimate, but enters with a lower listing cap and 25% collateral until 90 clean
      days." A gate would be easier and would be wrong.

   Submission opens a `compliance.kyb_check` and hands the case to the mock vendor. The tier
   is granted by compliance, within fifteen business days (09 §6(d)) — never by this form.

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D10, J29–J32) — A PERSON'S IDENTITY CHECK.

   A personal account climbs the same ladder with a person's checks (KYC-light):
     · T1 — the ID document, matched to the person by the KYB vendor
       (`KybVendor.startCase({ subject: 'person', … })`); a sanctions and PEP screen of the person
       (`subject_type = 'person'`); the own-account statement at the version in force; the tax
       identifier from their details. The person is recorded as their own only beneficial owner
       — one `kyb_ubo` row at 100 % — so SEC-029's same-group check still has its subject.
     · T2 — the video check (after the consent tick) and a bank account in their own name in
       their country of residence. NOT OFFERED while the personal texts are pending (D11): T2 is
       for selling, and a personal account cannot sell until counsel approves its texts.
     · No UBO form, no incorporation date, no T3.
   The screen's result reaches only the staff chain (Wave 0's tipping-off rule), and a
   `duplicate_identity` flag (0908) is never read back here (J31): the applicant reads "In review".

   `declareOwnAccountAction` records the own-account statement: its words, in the signer's
   language, as a `core.document`, stamped with OWN_ACCOUNT_VERSION through 0049's DEFINER. It is
   a declaration of fact, collected now — NOT one of the pending texts (J29).

   `runLivenessAction` starts a video check only after the explicit consent tick (J32,
   `liveness_consent_missing`), for companies and persons alike, and stamps the consent.

   26 Sep 2026 (SECURITY-R2 SEC2-033) — THE VIDEO CHECK ASKS THE ADAPTER, FOR AN OPEN CHECK. It
   decided on a substring of the session's name and stamped any check of the account, in any
   status — a cleared or declined one included. It now starts the Liveness adapter's session bound
   to the check (`referenceCaseId`), reads its result, keeps the session on the check
   (`video_liveness_ref`, 0909) and stamps a PENDING check only; a decided or foreign check is
   `not_found`, and nothing is started for it.

   12 Oct 2026 (Round 4 · Part 3 · Stage A, lane L4; ADR-0017 §3 decision 6; migration 0916) — THE VENDOR ANSWERS
   LATER. Sumsub reviews on its own page and says so by a signed webhook, so nothing here waits for a verdict:
     · `submitKybTierAction` (company AND person) writes the check — the intent row — and AFTER it commits opens the
       vendor's case for it (lib/identity/applicant.ts: `externalUserId` = the check id, `vendor_ref = sumsub:<id>`,
       `vendor_status = init`). A vendor that cannot be reached does not fail the submit: the sheet's "Continue
       verification" (`/go/verify?id=<checkId>`) opens the case then. The verdict arrives through
       lib/identity/record.ts `recordVendorVerdict` (webhook, the return from the vendor's page, `kyb_poll`), which also
       applies the founder's F6 default (a T1 check on GREEN with nothing to look at clears; anything else waits for
       compliance).
     · THE SCREEN IS THE ADAPTER'S. `screenOf()` and the substring checks on a name are gone: an owner and a person are
       screened by the SanctionsScreen adapter, called BEFORE the transaction that records the answer
       (lib/identity/screen.ts) — `complete` is a `sanctions_screen` row, `pending` a `screen_request` that `kyb_poll` and
       the webhook complete. The applicant's answer is the same either way (tipping off).
     · `runLivenessAction` is now the J32 consent tick ALONE: it stamps the consent and `liveness_status = consented` on
       this organisation's open check, starts nothing and calls no vendor. The video session is started by the door
       `/go/liveness?id=<checkId>` (lib/identity/doors.ts) — a link that can be opened on a phone — and its verdict is
       recorded like the case's. */
'use server'

import { z } from 'zod'

import { getTranslations } from 'next-intl/server'

import { adapters } from '@/adapters'
import type { ScreenOutcome, ScreenSubject } from '@/adapters/types'
import { OWN_ACCOUNT_VERSION } from '@/components/auth/acknowledgement-versions'
import { failed, invalid, ok, type ActionState } from '@/components/auth/action-state'
import { canonicalJson } from '@/domain/audit/canonical'
import { personName } from '@/domain/identity/names'
import { uboNameHash } from '@/domain/identity/ubo-name'
import { Refused, guarded } from '@/lib/actions/onboarding/guard'
import type { AppSession } from '@/lib/auth/session'
import { requirePersonalTextsSignable } from '@/lib/auth/personal-texts'
import { requireSecret } from '@/lib/env/secret'
import { openApplicant } from '@/lib/identity/applicant'
import { insertScreenRequest, insertScreenRows, type ScreenTarget } from '@/lib/identity/screen'
import { identitySource } from '@/lib/identity/vendor-ref'
import { LIVENESS_LINK_MAIL, livenessLinkMailKey, livenessLinkMailUrl } from '@/lib/identity/liveness-link'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, asTenant, raw, rows, toIsoDate, type Tx } from '@/lib/queries/auth/sql'

/** The UBO's name never lands in a column. The screen is the record.

    SECURITY-R1 SEC-029: it was `sha256(name.trim().toLowerCase())` — unkeyed, and three
    hashes for one person typed three ways ("İsmail Yılmaz", "ISMAIL YILMAZ", "Ismail  Yilmaz"),
    so the same-group check at match missed the shared owner it exists to find. It is
    HMAC-SHA256 under `UBO_NAME_KEY` over the canonical form now (domain/identity/ubo-name.ts).
    The key is required like every other signing secret (lib/env/secret.ts; L6 adds it to the
    boot check and `.env.example`). */
function nameHash(name: string): string {
  return uboNameHash(name, requireSecret('UBO_NAME_KEY'))
}

/* A question the applicant left unanswered is ABSENT, never a value (Wave 0 round 2,
   verdict-1 #8). A browser posts every field it renders, empty ones as `''`, and
   `.optional()` accepts `undefined` and nothing else — so a blank used to be either an
   `invalid` for a field the form does not mark required, or, on a select with no blank
   option, never blank at all: the bank question's first option was "Yes", and a form nobody
   touched stated that the company banks in its own name. The selects now open on a blank
   option and a blank becomes undefined here, which the insert stores as NULL — not stated.
   The same rule as `blank()` in lib/actions/compliance/input.ts, kept local because a
   'use server' module exports only actions. */
const unanswered = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const SubmitTierInput = z.object({
  tier: z.enum(['T1', 'T2', 'T3']),
  incorporationDate: z.preprocess(unanswered, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  bankAccountInOwnName: z.preprocess(unanswered, z.enum(['yes', 'no']).optional()),
  bankJurisdiction: z.preprocess(unanswered, z.string().length(2).optional()),
  // A person's T1 (D10): the ID document, where it was issued, and the PEP question — never
  // defaulted, the same rule as the owner form's.
  idDocumentKind: z.preprocess(unanswered, z.enum(['national_id', 'passport', 'residence_permit']).optional()),
  idDocumentCountry: z.preprocess(unanswered, z.string().regex(/^[A-Za-z]{2}$/).optional()),
  pep: z.preprocess(unanswered, z.enum(['yes', 'no']).optional()),
  idempotencyKey: z.string().min(8),
})

type PersonRow = {
  legal_name: string
  date_of_birth: Date | string | null
  nationality: string | null
  residence: string
  complete: boolean
}

/** One subject, screened by the SanctionsScreen adapter — OUTSIDE any transaction (the vendor call comes before the
 *  write that records it). */
async function screenOne(subject: ScreenSubject): Promise<ScreenOutcome> {
  return (await adapters()).sanctions.screen([subject], { reason: 'onboarding' })
}

/** The screen's answer and the owner row, in the caller's transaction: a complete answer is a screen row the owner
 *  points at; a pending one is a request that names the owner row (lib/identity/screen.ts). The result goes to the
 *  STAFF chain only. */
async function recordOwner(
  tx: Tx,
  target: ScreenTarget,
  outcome: ScreenOutcome,
  owner: { checkId: string; nameHash: string; sharePct: string; pep: boolean },
): Promise<{ screenId: string | null; result: 'clear' | 'near_miss' | 'hit' | 'pending' }> {
  const source = identitySource('SANCTIONS')
  const written = outcome.status === 'complete' ? await insertScreenRows(tx, target, outcome, source, { recordClear: true }) : null
  const ubo = await rows<{ id: string }>(
    tx,
    raw`insert into compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct, pep, sanctions_screen_id)
        select k.tenant_id, k.id, ${owner.nameHash}, ${owner.sharePct}::numeric, ${owner.pep}, ${written?.screenId ?? null}::uuid
          from compliance.kyb_check k
         where k.id = ${owner.checkId}::uuid and k.tenant_id = ${target.tenantId}::uuid
        returning id::text as id`,
  )
  if (outcome.status === 'pending') await insertScreenRequest(tx, { ...target, kybUboId: ubo[0]?.id ?? null }, outcome.caseRef, source)
  return { screenId: written?.screenId ?? null, result: written?.result ?? 'pending' }
}

/** The vendor's case for a check just written: opened now, or — when the vendor cannot be reached — by "Continue
 *  verification" later. Never fails the submit (the check is in review either way). */
async function openCase(session: AppSession, tenantId: string, checkId: string | null): Promise<'opened' | 'deferred'> {
  if (!checkId) return 'deferred'
  try {
    const opened = await openApplicant(session, tenantId, checkId)
    return 'caseId' in opened ? 'opened' : 'deferred'
  } catch (e) {
    log.warn('onboarding.kyb.vendor_case_deferred', { error: e instanceof Error ? e.name : 'unknown' })
    return 'deferred'
  }
}

/* A PERSON'S T1 OR T2 (D10). The identity is read in the TENANT session (J30) — the staff-shaped
   transaction that writes the check cannot read it, and must not. */
async function submitPersonalTier(
  session: AppSession,
  tenantId: string,
  input: z.output<typeof SubmitTierInput>,
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>,
): Promise<ActionState> {
  if (input.tier === 'T3') throw new Refused('tier_required', 'a personal account climbs to T2 at most')
  // T2 is for selling, and a personal account's texts are pending (D11).
  if (input.tier === 'T2') requirePersonalTextsSignable(session, (code) => {
    throw new Refused(code)
  })

  const missing: Record<string, string> = {}
  if (input.tier === 'T1') {
    if (!input.idDocumentKind) missing.idDocumentKind = 'required'
    if (!input.idDocumentCountry) missing.idDocumentCountry = 'required'
    if (!input.pep) missing.pep = 'required'
  }
  if (Object.keys(missing).length > 0) return invalid(missing)

  const found = await asTenant({ tenantId, userId: session.userId, orgType: 'customer', role: session.role }, (tx) =>
    rows<PersonRow & { line1: string | null; city: string | null; postal: string | null }>(
      tx,
      raw`select p.legal_name, p.date_of_birth, p.nationality, p.residence,
                 core.personal_identity_complete(p.tenant_id) as complete,
                 t.registered_address->>'line1' as line1, t.registered_address->>'city' as city,
                 t.registered_address->>'postalCode' as postal
            from core.personal_identity p join core.tenant t on t.id = p.tenant_id
           where p.tenant_id = ${tenantId}::uuid`,
    ),
  )
  const person = found[0]
  // The details, and the own-account statement at the version in force, come first (J29).
  if (!person || !person.complete) throw new Refused('profile_incomplete', 'the details and the own-account statement come first')
  const dob = toIsoDate(person.date_of_birth) as string

  /* The person is screened by name, as their own only beneficial owner (100 %) — by the adapter, before the transaction
     that records it. The ID document is matched by the vendor on its own page, AFTER the check exists (below). */
  const nameHash = uboNameHash(person.legal_name, requireSecret('UBO_NAME_KEY'))
  const outcome =
    input.tier === 'T1'
      ? await screenOne({ name: person.legal_name, country: (person.nationality ?? person.residence).toUpperCase(), dob, kind: 'person' })
      : null

  const written = await asStaff(session.userId, async (tx) => {
    const check = await rows<{ id: string }>(
      tx,
      raw`insert into compliance.kyb_check
            (tenant_id, tier_requested, vendor_ref, status, subject_kind, id_document_kind, id_document_country,
             bank_account_in_own_name, bank_jurisdiction)
          values (${tenantId}::uuid, ${input.tier}::core.kyb_tier, null, 'pending', 'person',
                  ${input.idDocumentKind ?? null}, ${input.idDocumentCountry ? input.idDocumentCountry.toUpperCase() : null},
                  ${input.bankAccountInOwnName ? input.bankAccountInOwnName === 'yes' : null},
                  ${input.bankJurisdiction ? input.bankJurisdiction.toUpperCase() : null})
          returning id::text as id`,
    )
    const checkId = check[0]?.id ?? null
    if (!checkId || !outcome) return { checkId, result: null as string | null }
    const owner = await recordOwner(
      tx,
      { tenantId, subjectType: 'person', subjectRef: `person:${tenantId}`, reason: 'onboarding', kybCheckId: checkId },
      outcome,
      { checkId, nameHash, sharePct: '100', pep: input.pep === 'yes' },
    )
    return { checkId, result: owner.result as string | null }
  })

  // After the commit: the vendor's case, for the ID document match on the vendor's own page.
  const vendorCase = input.tier === 'T1' ? await openCase(session, tenantId, written.checkId) : null

  // Compliance's copy (the staff chain): the screen's result. Never the applicant's chain, and never a word about
  // another account (J31). The document match is the vendor's, recorded with its verdict (lib/identity/record.ts).
  await writeAudit({
    tenantId: null,
    actorUserId: session.userId,
    actorRole: session.role,
    action: 'onboarding.kyb.submit',
    resource: written.checkId ? `kyb_check:${written.checkId}` : `tenant:${tenantId}`,
    ip: session.ip,
    meta: {
      tenantId,
      personal: true,
      tier: input.tier,
      screen: input.tier === 'T1' ? written.result : null,
      vendorCase,
      pep: input.pep ? input.pep === 'yes' : null,
      impersonatedBy: session.impersonatedBy ?? null,
    },
  })
  // The applicant's copy: what they submitted, nothing any check found.
  await audit('onboarding.kyb.submit', written.checkId ? `kyb_check:${written.checkId}` : `tenant:${tenantId}`, {
    tier: input.tier,
    personal: true,
    idDocumentKind: input.idDocumentKind ?? null,
  })
  return ok('kyb_submitted')
}

export async function submitKybTierAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.kyb.submit', permission: 'settings.org.write', schema: SubmitTierInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      if (session.orgType !== 'customer') throw new Refused('tier_required', 'only a customer climbs KYB tiers')
      if (session.accountKind === 'personal') return submitPersonalTier(session, tenantId, input, audit)

      /* Step 1 before step 2. A T0 tenant is created from the application, which declares a
         country and nothing else (lib/actions/auth/create-tenant.ts#AddressInput): the
         registered address arrives here, from the organisation, at /onboarding/profile.
         Opening a KYB case against an entity whose registered address nobody has stated is
         asking a vendor to verify a blank, so the ladder does not start until it is there
         (08 §2.1). `lib/queries/auth/onboarding.ts` already refuses to tick the profile
         step without `line1`; this refuses the submit, which is the half that binds. */
      const profile = await asStaff(session.userId, (tx) =>
        rows<{ line1: string | null }>(
          tx,
          raw`select registered_address->>'line1' as line1 from core.tenant where id = ${tenantId}::uuid`,
        ),
      )
      if (!profile[0]?.line1) throw new Refused('profile_incomplete', 'the registered address is not declared yet')

      /* The check is the intent row; the vendor's case is opened after it commits (lib/identity/applicant.ts), with
         the check's id as the vendor's own reference for it — `vendor_ref = sumsub:<applicantId>` (the mock's in dev). */
      const inserted = await asStaff(session.userId, (tx) =>
        rows<{ id: string }>(
          tx,
          raw`insert into compliance.kyb_check
                (tenant_id, tier_requested, vendor_ref, status, bank_account_in_own_name, bank_jurisdiction, incorporation_date)
              values (${tenantId}::uuid, ${input.tier}::core.kyb_tier, null, 'pending',
                      ${input.bankAccountInOwnName ? input.bankAccountInOwnName === 'yes' : null},
                      ${input.bankJurisdiction ? input.bankJurisdiction.toUpperCase() : null},
                      ${input.incorporationDate ?? null}::date)
              returning id::text as id`,
        ),
      )
      const checkId = inserted[0]?.id ?? null
      const vendorCase = await openCase(session, tenantId, checkId)

      await audit('onboarding.kyb.submit', checkId ? `kyb_check:${checkId}` : `tenant:${tenantId}`, {
        tier: input.tier,
        bankAccountInOwnName: input.bankAccountInOwnName ?? null,
        bankJurisdiction: input.bankJurisdiction?.toUpperCase() ?? null,
        incorporationDate: input.incorporationDate ?? null,
        vendorCase,
      })
      return ok('kyb_submitted')
    },
  )
}

const UboInput = z.object({
  kybCheckId: z.string().uuid(),
  // A person's name (SEC-039): no line break, no control character. It reaches the sanctions
  // screen and is then kept only as its keyed hash.
  name: personName,
  sharePct: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, 'a percentage'),
  country: z.string().length(2),
  /* Required, and never defaulted. It used to default to "no" behind a select whose first
     option was "No", so an owner nobody asked about was recorded as not politically exposed
     — the same silent statement as the bank question above. */
  pep: z.preprocess(unanswered, z.enum(['yes', 'no'])),
  idempotencyKey: z.string().min(8),
})

/** Adding a beneficial owner screens them, through the SanctionsScreen adapter (Sumsub's AML-only applicant; the
 *  mock hits on a name containing `SANCTIONED` and near-misses on `SANCTION-NEAR`, and answers `pending` on
 *  `SCREEN-PENDING`); the row records the result, the lists and the moment — or, while the vendor reviews, a screen
 *  request that `kyb_poll` completes — which is what a reviewer needs and all of what we keep.
 *
 *  THE ANSWER IS THE SAME WHATEVER THE SCREEN SAID (Wave 0, 24 Sep 2026). This used to return
 *  `ubo_clear` or `ubo_flagged`, and the form printed "Possible match" to the person who had
 *  just typed the owner's name — telling the applicant that the owner hit a sanctions list,
 *  which is tipping off. The idempotency cache stores this return value, so a replay cannot
 *  tell the two apart either (tests/actions/onboarding/kyb.test.ts).
 *
 *  AND THE APPLICANT'S AUDIT CHAIN DOES NOT CARRY IT (Wave 0 round 2, verdict-0 #2). The add
 *  was audited into the tenant's own chain with `{ result, pep, country }`. No page printed
 *  that detail, but /register/audit and its CSV export print every row's hash, the hash is
 *  a commitment to the detail (lib/queries/auth/audit.ts), and every other input to it — the
 *  actor, the organisation, the moment, the previous hash — is on the same row or in the
 *  owner's own session. Hashing the three possible results against the exported hash found
 *  the one that matched: `hit`. A hash is not a redaction.
 *
 *  So the result now goes where only compliance reads: `compliance.sanctions_screen` (the
 *  record), and one row in the STAFF chain (`tenantId: null`, the organisation named in the
 *  detail), which row-level security keeps from every tenant (0013_rls.sql, ops.audit_event).
 *  The applicant's chain keeps the add itself and the country the applicant typed — nothing
 *  it did not already know. Both rows are written for a clear, a near miss and a hit alike,
 *  so the number of rows in the applicant's chain cannot tell them apart either
 *  (tests/perimeter/tenant-audit-no-screening.test.ts). */
export async function addUboAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.kyb.ubo.add', permission: 'settings.org.write', schema: UboInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')

      const country = input.country.toUpperCase()

      /* THE CHECK IS THIS ORGANISATION'S, OR NOTHING IS WRITTEN — OR SCREENED (Wave 0 round 3, verdict2-0 #5).
         `kybCheckId` is a hidden field, and the inserts below run as staff, past row-level security — so an owner who
         posted another organisation's check id attached an owner and its screen to THAT case, and the staff queue
         counted it in the other organisation's `ubo_flagged`. The check is read with the session's own tenant BEFORE the
         vendor is asked (a screen is a vendor call, made outside any transaction), and again in the transaction that
         records it; a check that is not found is `not_found` whether it belongs to somebody else or to nobody: the
         answer does not say which. The screen's record, the owner and the check commit together or not at all. */
      const ownCheck = (tx: Tx) =>
        rows<{ id: string }>(
          tx,
          raw`select id::text as id from compliance.kyb_check where id = ${input.kybCheckId}::uuid and tenant_id = ${tenantId}::uuid`,
        )
      if (!(await asStaff(session.userId, ownCheck))[0]) return failed('not_found')

      // The screen is the SanctionsScreen adapter's (Round 4 · Part 3, L4): never a substring of the name.
      const outcome = await screenOne({ name: input.name, country, kind: 'person' })
      const hash = nameHash(input.name)
      const written = await asStaff(session.userId, async (tx) => {
        if (!(await ownCheck(tx))[0]) return null
        return recordOwner(
          tx,
          { tenantId, subjectType: 'ubo', subjectRef: hash, reason: 'onboarding', kybCheckId: input.kybCheckId },
          outcome,
          { checkId: input.kybCheckId, nameHash: hash, sharePct: input.sharePct, pep: input.pep === 'yes' },
        )
      })
      if (written === null) return failed('not_found')
      const screenId = written.screenId

      // Compliance's copy: the staff chain, never the applicant's.
      await writeAudit({
        tenantId: null,
        actorUserId: session.userId,
        actorRole: session.role,
        action: 'onboarding.kyb.ubo.add',
        resource: screenId ? `sanctions_screen:${screenId}` : `kyb_check:${input.kybCheckId}`,
        ip: session.ip,
        meta: { tenantId, kybCheckId: input.kybCheckId, result: written.result, pep: input.pep === 'yes', country, impersonatedBy: session.impersonatedBy ?? null },
      })
      // The applicant's copy: that an owner was added, and what the applicant typed.
      await audit('onboarding.kyb.ubo.add', `kyb_check:${input.kybCheckId}`, { country })
      return ok('ubo_added')
    },
  )
}

const LivenessInput = z.object({
  kybCheckId: z.string().uuid(),
  /** J32: the explicit consent tick, directly before the button. `on` or absent. */
  livenessConsent: z.preprocess(unanswered, z.literal('on').optional()),
  idempotencyKey: z.string().min(8),
})

/** T2 video liveness on the person who signs (a company) or the account holder (a person): THE CONSENT TICK (J32).
 *
 *  Round 4 · Part 3 (lane L4): the video check runs on the identity vendor's own page, so this action no longer starts
 *  it. It refuses without the explicit tick (`liveness_consent_missing`), and on this organisation's OPEN check stamps
 *  the consent (`liveness_consent_at`) and `liveness_status = 'consented'` — nothing is started and no vendor is called.
 *  The way on is the door `/go/liveness?id=<checkId>` (lib/identity/doors.ts), which refuses without this stamp, starts
 *  the vendor's session bound to the check and sends the person to the vendor's page — on this device, or on a phone
 *  the link is opened on. The verdict is recorded later (lib/identity/record.ts `recordLivenessVerdict`).
 *
 *  The check it stamps is this organisation's (Wave 0 round 3, verdict2-0 #5): a check that is not found under the
 *  session's own tenant, or no longer pending, is `not_found`, and nothing is written or audited against it. A check
 *  whose video check already passed keeps its stamps. */
export async function runLivenessAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.kyb.liveness', permission: 'settings.org.write', schema: LivenessInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      // J32: no video check of a face without the person's explicit consent, first.
      if (input.livenessConsent !== 'on') throw new Refused('liveness_consent_missing')

      const found = await asStaff(session.userId, (tx) =>
        rows<{ id: string; consent_at: string }>(
          tx,
          raw`update compliance.kyb_check set liveness_consent_at = ops.now(),
                     liveness_status = case when liveness_status is null or liveness_status = 'failed' then 'consented' else liveness_status end
               where id = ${input.kybCheckId}::uuid and tenant_id = ${tenantId}::uuid and status = 'pending'
               returning id::text as id, ops.now()::text as consent_at`,
        ),
      )
      if (!found[0]) return failed('not_found')
      await audit('onboarding.kyb.liveness', `kyb_check:${input.kybCheckId}`, { outcome: 'consented', consentAt: found[0].consent_at })
      return ok('liveness_consented')
    },
  )
}

const LivenessLinkInput = z.object({
  kybCheckId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

/** "Send the link to my phone" (Round 4 · Part 3 · Stage A, the SEAMS lane, item 3; lane L4's hand-over). After the J32
 *  consent tick, the verify sheet's video step offers the door `/go/liveness?id=<checkId>` on this device and this button,
 *  which queues `identity.liveness_link` to the signed-in person's OWN address (lib/identity/liveness-link.ts) — never
 *  to anyone else, and never the vendor's page: the door signs the person in and checks the check before anything
 *  starts, so the mail carries no secret. The check must be this organisation's, still in review, with the consent on
 *  file and the video not yet decided (`liveness_status` consented | started); otherwise nothing is queued. One mail per
 *  person per check per day: a second press the same day is the same outbox row. */
export async function sendLivenessLinkAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.kyb.liveness_link', permission: 'settings.org.write', schema: LivenessLinkInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      const found = await asStaff(session.userId, (tx) =>
        rows<{ liveness_status: string | null; day: string }>(
          tx,
          raw`select liveness_status, to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD') as day
                from compliance.kyb_check
               where id = ${input.kybCheckId}::uuid and tenant_id = ${tenantId}::uuid and status = 'pending'`,
        ),
      )
      const check = found[0]
      if (!check) return failed('not_found')
      // The door refuses without the J32 tick; the mail is never sent for a door that would refuse.
      if (check.liveness_status !== 'consented' && check.liveness_status !== 'started') throw new Refused('liveness_consent_missing')

      const { appUrl } = await import('@/lib/auth/server')
      await enqueueOutbox({
        to: session.email,
        template: LIVENESS_LINK_MAIL,
        locale: session.locale,
        vars: { name: session.name, url: livenessLinkMailUrl(appUrl(), session.locale, input.kybCheckId) },
        idempotencyKey: livenessLinkMailKey(input.kybCheckId, session.userId, check.day),
      })
      await audit('onboarding.kyb.liveness_link', `kyb_check:${input.kybCheckId}`, { outcome: 'queued' })
      return ok('liveness_link_sent')
    },
  )
}

const OwnAccountInput = z.object({
  /** The legal act's tick (X1): `on` or absent. The button is never disabled; the form stops an
   *  unticked press, and this refuses one that got through. */
  ownAccount: z.preprocess(unanswered, z.literal('on').optional()),
  locale: z.enum(['en', 'tr']).default('en'),
  idempotencyKey: z.string().min(8),
})

/** The own-account statement (D10, J29): "I act for myself. Nobody else owns or controls this
 *  account or my trades here." A personal account's answer to "acting for someone else". Its
 *  words, in the signer's language, are kept as a document; the stamp, the version and the
 *  document id go on the person's row through 0049's DEFINER. NOT gated by the pending personal
 *  texts: a declaration of fact is collected now. */
export async function declareOwnAccountAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.kyb.own_account', permission: 'settings.org.write', schema: OwnAccountInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      if (session.orgType !== 'customer' || session.accountKind !== 'personal') {
        throw new Refused('org_creation_refused', 'only a personal account signs the own-account statement')
      }
      if (input.ownAccount !== 'on') return invalid({ ownAccount: 'required' })

      const t = await getTranslations({ locale: input.locale, namespace: 'onboarding' })
      const text = t('kyb.personal.ownAccount')
      const bytes = new TextEncoder().encode(
        canonicalJson({
          kind: 'own_account_statement',
          version: OWN_ACCOUNT_VERSION,
          locale: input.locale,
          text,
          tenantId,
          signedBy: session.userId,
          signedByName: session.name,
        }),
      )
      const a = await adapters()
      const put = await a.blobs.put(`own-account/${tenantId}/${OWN_ACCOUNT_VERSION}/${session.userId}.json`, bytes, 'application/json')

      let documentId: string | null = null
      try {
        documentId = await asStaff(session.userId, async (tx) => {
          const doc = await rows<{ id: string }>(
            tx,
            raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
                values (${tenantId}::uuid, 'own_account_statement', ${put.storageKey}, ${put.sha256}, ${put.byteSize},
                        'application/json', ${session.userId}::uuid)
                returning id::text as id`,
          )
          const id = doc[0]?.id ?? null
          await tx.execute(raw`select core.declare_own_account(${tenantId}::uuid, ${OWN_ACCOUNT_VERSION}, ${id}::uuid)`)
          return id
        })
      } catch (e) {
        // 0049: the statement follows the person's details.
        const err = e as { message?: unknown; cause?: { message?: unknown } } | null
        if (`${String(err?.message ?? '')} ${String(err?.cause?.message ?? '')}`.includes('personal_details_first')) {
          throw new Refused('profile_incomplete', 'the details come first')
        }
        throw e
      }

      await audit('onboarding.kyb.own_account', documentId ? `document:${documentId}` : `tenant:${tenantId}`, {
        version: OWN_ACCOUNT_VERSION,
        locale: input.locale,
      })
      return ok('own_account_declared')
    },
  )
}
