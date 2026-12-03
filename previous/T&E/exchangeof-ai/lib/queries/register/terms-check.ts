/* THE TERMS CHECK, AS THE CUSTOMER SEES IT (DECISIONS-SPEC D8; decisions/solo.md §3.2; W2-L6).

   A commitment's terms are verified by a SECOND person who entered or changed none of them
   (16 §4.4; 0033; 0101). A customer with no such colleague — a one-person company, a personal
   account, a team whose only other signer wrote a term — asks Exchange of AI instead: a
   compliance seat compares the two sell terms (`SELL_TERMS`: the committed rate and the model
   lock), and the party named, with the Order Form (0204; 0209 since 9 Oct 2026 — the other terms
   may still be "Not entered yet"). A colleague verifies the whole record, so a commitment with
   any term not entered has no colleague verifier: only we can check it (`colleagues` is empty).

   `termsCheckView(tenantId, commitmentIds)` answers, per commitment, who else could verify it
   (`colleagues`, names only) and where the request stands:

     unverified commitment    an entry: its `colleagues` (the active `sign` holders who authored
                              none of its terms — the viewer too, when that is them) and the
                              state of its latest request — `open`; `returned` (with the reason)
                              while the terms are the ones returned; otherwise `none` (nothing
                              asked, withdrawn, superseded by an edit, or returned and since
                              corrected). `superseded` says the last one ended by an edit.
     verified by our check    an entry, `state: 'verified'`, `decidedAt` the day we confirmed.
     verified by a colleague  NO ENTRY — not applicable; the caller draws nothing.

   Home (W2-L2's `terms_check` row: none/open/returned, only when `colleagues` is empty), the
   Sell checklist (W2-L4) and the commitment page (W2-L6) read it. The checker's name is never
   part of it: the customer reads "Exchange of AI".

   ITS OWN READS, AND THE SESSION EACH ONE NEEDS (tests/perimeter/inbox-sessions.test.ts).
     · the commitments, the requests and each commitment's term authors — in a TENANT session for
       `tenantId` (RLS: its own rows only; `register.commitment_term_authors()` is an invoker
       function over its own revisions, and the save audit rows are on its own chain);
     · the colleagues who hold `sign` — STAFF-SHAPED, the tenant filter first, names only:
       `authorityHoldersOf` (lib/queries/auth/authority.ts), because `core.v_member_authority` and
       a colleague's user row are not readable by app_tenant. Read only when an unverified
       commitment is asked about.
   A caller passes its own session's organisation, never one from input.

   CONFIRMED COLLEAGUES ONLY (SECURITY-R2 SEC2-006; 0106, 0205 clause b‴). A `sign` holder whose
   authority compliance has not seen — a seat or grant given after the organisation's T1 clear,
   still under its `authority_change` review — is not a colleague who can verify: the database
   refuses them (`verifier_unconfirmed`), so the customer is not pointed at them either.

   WHO MAY VERIFY, AND WHO MAY ASK US (SEC2-006, 023, 027; BUILD-SPEC-W3-7 V6). `verifierStanding`
   answers both for one commitment and the session's person — `canVerify`, `mayAskUs` and the
   first refusal each would meet — from the same facts and in the same order the two actions
   refuse in (`verifyRefusalOf`, `askRefusalOf`), so a page never offers what the action refuses. */
import type { AppSession } from '@/lib/auth/session'
import type { KybTier } from '@/domain/enums'
import { sellTermsPending, type SellTerm } from '@/domain/register/terms'
import { withSession, type Tx } from '@/lib/db/withSession'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { termAuthorsIn } from '@/lib/queries/register/computations'
import { asRegisterTenant, one, raw, rows, toIso } from '@/lib/queries/register/sql'

/** Why compliance returned a request (0204's closed list; `common.work.termsCheck.returned.*`). */
export const RETURN_REASONS = [
  'rate_mismatch', 'amount_mismatch', 'dates_mismatch', 'structure_mismatch', 'party_mismatch', 'order_form_unreadable', 'other',
] as const
export type ReturnReason = (typeof RETURN_REASONS)[number]

export function isReturnReason(v: unknown): v is ReturnReason {
  return typeof v === 'string' && (RETURN_REASONS as readonly string[]).includes(v)
}

export type TermsCheckView = {
  /** Colleagues who could verify it themselves (active `sign` holders who authored none of its
   *  terms): when there is one, the customer is pointed at them, not at us. */
  colleagues: { userId: string; name: string }[]
  state: 'none' | 'open' | 'returned' | 'verified'
  returnReason: ReturnReason | null
  requestedAt: string | null
  decidedAt: string | null
  /** The open request's id — what "Withdraw the request" posts. Null unless `state` is `open`. */
  requestId?: string | null
  /** The last request ended because a term moved while we were checking ("Ask again."). */
  superseded?: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A `cardinality()` read back from the driver (a number or its string), null as none. */
const pendingCount = (v: unknown): number => {
  const n = Number.parseInt(String(v ?? 0), 10)
  return Number.isFinite(n) ? n : 0
}

/** A tenant session for `tenantId` with no person: the reads here are the organisation's own
 *  rows, answered by its RLS, and write nothing. */
function asOrganisation<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId, userId: null, orgType: 'customer', role: null }, fn)
}

type CommitmentFact = { id: string; data_quality: string; version: number; verified_by: string | null; pending?: number | string | null }
type RequestFact = {
  id: string
  commitment_id: string
  commitment_version: number
  state: string
  return_reason: string | null
  requested_at: string | Date
  decided_at: string | Date | null
  decided_by: string | null
}

/** Drizzle expands a JS array into a parameter LIST, so ids travel as one comma-joined string
 *  (the chartableSeriesIn idiom); only well-formed uuids are ever joined. */
const idList = (ids: readonly string[]) => ids.join(',')

async function factsIn(tx: Tx, ids: readonly string[]): Promise<{ commitments: CommitmentFact[]; requests: Map<string, RequestFact>; authors: Map<string, string[]> }> {
  const commitments = await rows<CommitmentFact>(
    tx,
    raw`select c.id::text as id, c.data_quality::text as data_quality, c.version, c.verified_by::text as verified_by,
               cardinality(c.terms_pending) as pending
          from register.commitment c
         where c.tenant_id = core.current_tenant()
           and c.id = any(string_to_array(${idList(ids)}, ',')::uuid[])`,
  )
  // The latest request per commitment: the one that says where it stands now.
  const latest = await rows<RequestFact>(
    tx,
    raw`select distinct on (r.commitment_id)
               r.id::text as id, r.commitment_id::text as commitment_id, r.commitment_version, r.state,
               r.return_reason, r.requested_at, r.decided_at, r.decided_by::text as decided_by
          from register.verification_request r
         where r.tenant_id = core.current_tenant()
           and r.commitment_id = any(string_to_array(${idList(ids)}, ',')::uuid[])
         order by r.commitment_id, r.requested_at desc, r.id desc`,
  )
  const authors = new Map<string, string[]>()
  for (const c of commitments) if (c.data_quality !== 'verified') authors.set(c.id, await termAuthorsIn(tx, c.id))
  return { commitments, requests: new Map(latest.map((r) => [r.commitment_id, r])), authors }
}

export async function termsCheckView(tenantId: string, commitmentIds: readonly string[]): Promise<Map<string, TermsCheckView>> {
  const out = new Map<string, TermsCheckView>()
  const ids = [...new Set(commitmentIds)].filter((id) => UUID.test(id))
  if (!UUID.test(tenantId) || ids.length === 0) return out

  const facts = await asOrganisation(tenantId, (tx) => factsIn(tx, ids))
  const unverified = facts.commitments.some((c) => c.data_quality !== 'verified')
  const signers = unverified ? (await authorityHoldersOf(tenantId, { confirmedOnly: true })).sign : []

  for (const c of facts.commitments) {
    const req = facts.requests.get(c.id) ?? null
    if (c.data_quality === 'verified') {
      // Ours only when the person who closed our request is the one who verified it.
      if (req && req.state === 'verified' && req.decided_by !== null && req.decided_by === c.verified_by) {
        out.set(c.id, { colleagues: [], state: 'verified', returnReason: null, requestedAt: toIso(req.requested_at), decidedAt: toIso(req.decided_at), requestId: null, superseded: false })
      }
      continue
    }
    const authors = new Set(facts.authors.get(c.id) ?? [])
    // 0209: a colleague verifies every term, so with one not entered yet only we can check it.
    const colleagues = pendingCount(c.pending) > 0 ? [] : signers.filter((s) => !authors.has(s.userId)).map((s) => ({ userId: s.userId, name: s.name }))
    let view: TermsCheckView = { colleagues, state: 'none', returnReason: null, requestedAt: null, decidedAt: null, requestId: null, superseded: false }
    if (req?.state === 'open') {
      view = { ...view, state: 'open', requestedAt: toIso(req.requested_at), requestId: req.id }
    } else if (req?.state === 'returned' && req.commitment_version === c.version && isReturnReason(req.return_reason)) {
      // Returned, and the terms are still the ones we returned: say why. Once corrected (a new
      // version), it is simply asked again.
      view = { ...view, state: 'returned', returnReason: req.return_reason, requestedAt: toIso(req.requested_at), decidedAt: toIso(req.decided_at) }
    } else if (req?.state === 'superseded') {
      view = { ...view, superseded: true }
    }
    out.set(c.id, view)
  }
  return out
}

/** Who could verify this commitment themselves: the organisation's active, CONFIRMED `sign`
 *  holders who authored none of its terms — names only. Empty means "only Exchange of AI can
 *  check it". (`requestTermsCheckAction` refuses `colleague_can_verify` naming them.) A
 *  commitment nobody is recorded as entering has no colleague verifier at all (SEC2-027), and
 *  neither has one with a term not entered yet (0209): a colleague verifies every term
 *  (`verifyRefusalOf` refuses `terms_not_entered`), while our check needs only the sell terms —
 *  so the seller is pointed at us, never at a colleague who would be refused. */
export async function colleagueVerifiers(tenantId: string, commitmentId: string): Promise<{ userId: string; name: string }[]> {
  if (!UUID.test(tenantId) || !UUID.test(commitmentId)) return []
  const found = await asOrganisation(tenantId, async (tx) => {
    const row = await one<{ authored: boolean; pending?: number | string | null }>(
      tx,
      raw`select ${AUTHORED} as authored, cardinality(c.terms_pending) as pending from register.commitment c where c.id = ${commitmentId}::uuid`,
    )
    return { authors: await termAuthorsIn(tx, commitmentId), authored: row?.authored === true, pending: pendingCount(row?.pending) }
  })
  if (!found.authored || found.pending > 0) return []
  const authors = new Set(found.authors)
  return (await authorityHoldersOf(tenantId, { confirmedOnly: true })).sign.filter((s) => !authors.has(s.userId)).map((s) => ({ userId: s.userId, name: s.name }))
}

/* ── who may verify, who may ask ─────────────────────────────────────────────────────────── */

/** SEC2-027: the commitment names the person who entered it (revision 0, 0033). The same test as
 *  0205's `verification_needs_compliance`. Reads `c` = the commitment row. */
const AUTHORED = raw`exists (select 1 from register.commitment_revision r0 where r0.commitment_id = c.id and r0.version = 0 and r0.changed_by is not null)`

/** Everything the two refusal orders read about one commitment and one person, from the
 *  organisation's own session (RLS: its own rows only). `lock` takes the row lock the verify
 *  action holds until its update. */
export type StandingFacts = {
  dataQuality: string
  version: number
  evidenced: boolean
  /** How many terms are still "Not entered yet" (0206 `terms_pending`) — the colleague's verify
   *  waits for all of them. */
  pending: number
  /** The sell terms (`SELL_TERMS`) still "Not entered yet", in that order — the only terms the
   *  ask, and our check, wait for (0209). Optional only so a fixture written before 0209 reads as
   *  "none pending"; `standingFactsIn` always answers it. */
  sellPending?: SellTerm[]
  authored: boolean
  /** The person authored a term (0101: revision 0 or any revision that moved a term, plus the
   *  save audit rows — lib/queries/register/computations.ts `termAuthorsIn`). */
  isAuthor: boolean
  /** SEC-024: the committed rate is zero or below. */
  rateNotPositive: boolean
  /** P5-A#4: the per-unit rate is not smaller than the amount in the same currency. */
  rateImplausible: boolean
  openRequest: boolean
  /** SEC2-022: returned for its party or another reason, at this version, under this name. */
  returnedUnchanged: boolean
  /** 0106 `core.authority_confirmed` for the person (0205 clause b‴). */
  confirmed: boolean
  /** The person opened the Order Form (the upload handler's `register.document.read`,
   *  `what: 'order_form'`) after the version they are verifying was written — or there is none. */
  orderFormOpened: boolean
}

export async function standingFactsIn(tx: Tx, commitmentId: string, userId: string, lock = false): Promise<StandingFacts | null> {
  const f = await one<{
    data_quality: string
    version: number
    evidenced: boolean
    pending: number
    terms_pending: string[] | null
    authored: boolean
    rate_not_positive: boolean
    rate_implausible: boolean
    open_request: boolean
    returned_unchanged: boolean
    confirmed: boolean
    order_form_opened: boolean
  }>(
    tx,
    raw`select c.data_quality::text as data_quality, c.version, c.source_document_id is not null as evidenced,
               cardinality(c.terms_pending) as pending, c.terms_pending, ${AUTHORED} as authored,
               (c.committed_rate is not null and c.committed_rate <= 0) as rate_not_positive,
               (c.committed_rate is not null and c.committed_rate_currency = c.currency and c.committed_rate >= c.amount) as rate_implausible,
               exists (select 1 from register.verification_request r where r.commitment_id = c.id and r.state = 'open') as open_request,
               exists (select 1 from register.verification_request r join core.tenant t on t.id = c.tenant_id
                        where r.commitment_id = c.id and r.state = 'returned' and r.return_reason in ('party_mismatch', 'other')
                          and r.commitment_version = c.version
                          and coalesce(r.party_name, t.display_name) is not distinct from t.display_name) as returned_unchanged,
               core.authority_confirmed(c.tenant_id, ${userId}::uuid) as confirmed,
               (c.source_document_id is null or exists (
                  select 1 from ops.audit_event a
                   where a.tenant_id = c.tenant_id and a.actor_user_id = ${userId}::uuid
                     and a.action = 'register.document.read' and a.resource_type = 'commitment' and a.resource_id = c.id::text
                     and a.detail ->> 'what' = 'order_form' and a.at >= c.updated_at)) as order_form_opened
          from register.commitment c
         where c.id = ${commitmentId}::uuid
         ${lock ? raw`for update of c` : raw``}`,
  )
  if (!f) return null
  const authors = await termAuthorsIn(tx, commitmentId)
  return {
    dataQuality: f.data_quality,
    version: Number.parseInt(String(f.version), 10),
    evidenced: f.evidenced === true,
    pending: Number.parseInt(String(f.pending ?? 0), 10),
    sellPending: sellTermsPending(Array.isArray(f.terms_pending) ? f.terms_pending.map(String) : []),
    authored: f.authored === true,
    isAuthor: authors.includes(userId),
    rateNotPositive: f.rate_not_positive === true,
    rateImplausible: f.rate_implausible === true,
    openRequest: f.open_request === true,
    returnedUnchanged: f.returned_unchanged === true,
    confirmed: f.confirmed === true,
    orderFormOpened: f.order_form_opened === true,
  }
}

/** Why this person may not verify this commitment, first reason first — the order
 *  `verifyCommitmentAction` refuses in. `atSubmit` adds the one reason a page cannot know ahead:
 *  the Order Form was not opened (N-11: the colleague path, like the terms check). */
export type VerifyRefusal =
  | 'permission_denied'
  | 'already_verified'
  | 'terms_not_entered'
  | 'committed_rate_not_positive'
  | 'attested_rate_implausible'
  | 'verifier_must_differ'
  | 'verification_needs_compliance'
  | 'tier_required'
  | 'verifier_unconfirmed'
  | 'order_form_not_opened'

export function verifyRefusalOf(f: StandingFacts, who: { holdsVerb: boolean; tier: KybTier | null }, opts: { atSubmit: boolean }): VerifyRefusal | null {
  if (!who.holdsVerb) return 'permission_denied'
  if (f.dataQuality === 'verified') return 'already_verified'
  if (f.pending > 0) return 'terms_not_entered'
  if (f.rateNotPositive) return 'committed_rate_not_positive'
  if (f.rateImplausible) return 'attested_rate_implausible'
  if (f.isAuthor) return 'verifier_must_differ'
  if (!f.authored) return 'verification_needs_compliance'
  if (who.tier === null || who.tier === 'T0') return 'tier_required'
  if (!f.confirmed) return 'verifier_unconfirmed'
  if (opts.atSubmit && !f.orderFormOpened) return 'order_form_not_opened'
  return null
}

/** Why this person may not ask us to check this commitment, first reason first — the order
 *  `requestTermsCheckAction` refuses in, up to the colleague question (which needs the staff-shaped
 *  names read, `colleagueVerifiers`) and the day's ask limit (which spends a token). */
export type AskRefusal =
  | 'permission_denied'
  | 'tier_required'
  | 'already_verified'
  | 'terms_not_entered'
  | 'order_form_required'
  | 'already_requested'
  | 'terms_check_returned_unchanged'
  | 'colleague_can_verify'

/* THE EXCEPTION PATH WITHOUT PAPERWORK (founder 9 Oct 2026; Round 3 · Stage 5 lane D; 0209).
   This ask is the remedy for `committed_rate_out_of_range` — the automatic check of an unverified
   commitment's committed rate refused it — so it waits only for what the checker compares: the
   two sell terms (`SELL_TERMS`, `terms_not_entered`) and the Order Form the rate is compared with
   (`order_form_required`, "To check the rate we need the contract. Upload it and ask again." —
   the one place the Order Form is required). The other terms may still be "Not entered yet";
   0209's request guard and `verified` trigger say the same, and a verified commitment's other
   terms keep saying "Not entered yet" until someone enters them (which re-opens it, 0205). */
export function askRefusalOf(f: StandingFacts, who: { holdsVerb: boolean; tier: KybTier | null }): AskRefusal | null {
  if (!who.holdsVerb) return 'permission_denied'
  if (who.tier === null || who.tier === 'T0') return 'tier_required'
  if (f.dataQuality === 'verified') return 'already_verified'
  if ((f.sellPending?.length ?? 0) > 0) return 'terms_not_entered'
  if (!f.evidenced) return 'order_form_required'
  if (f.openRequest) return 'already_requested'
  if (f.returnedUnchanged) return 'terms_check_returned_unchanged'
  return null
}

export type VerifierStanding = {
  /** This person can verify it themselves now (the Order Form still to be opened at submit). */
  canVerify: boolean
  /** The first reason they cannot, or null. */
  verifyRefusal: VerifyRefusal | null
  /** This person can ask Exchange of AI to check it now. */
  mayAskUs: boolean
  /** The first reason they cannot ask — `tier_required` draws "Verify your company first." — or null. */
  askRefusal: AskRefusal | 'not_found' | null
}

const NOT_FOUND: VerifierStanding = { canVerify: false, verifyRefusal: null, mayAskUs: false, askRefusal: 'not_found' }

/** One commitment, the session's person: may they verify it, may they ask us (V6; hand-off H-9,
 *  W3-L2 verify mode). The session's own organisation only; another's id reads as not found. */
export async function verifierStanding(session: AppSession, commitmentId: string): Promise<VerifierStanding> {
  // Loaded here, not at the top: this module is imported by pages, jobs and tests that never ask
  // the session question, and lib/auth/{access,session} pull the whole auth graph in with them.
  const [{ can }, { activeTenant }] = await Promise.all([import('@/lib/auth/access'), import('@/lib/auth/session')])
  const tenant = activeTenant(session)
  if (!tenant || tenant.orgType !== 'customer' || !UUID.test(commitmentId)) return NOT_FOUND
  const facts = await asRegisterTenant(tenant, (tx) => standingFactsIn(tx, commitmentId, session.userId))
  if (!facts) return NOT_FOUND
  const verifyRefusal = verifyRefusalOf(facts, { holdsVerb: can(session, 'register.commitment.verify'), tier: tenant.kybTier }, { atSubmit: false })
  let askRefusal: VerifierStanding['askRefusal'] = askRefusalOf(facts, { holdsVerb: can(session, 'register.commitment.write'), tier: tenant.kybTier })
  if (askRefusal === null && (await colleagueVerifiers(tenant.tenantId, commitmentId)).length > 0) askRefusal = 'colleague_can_verify'
  return { canVerify: verifyRefusal === null, verifyRefusal, mayAskUs: askRefusal === null, askRefusal }
}
