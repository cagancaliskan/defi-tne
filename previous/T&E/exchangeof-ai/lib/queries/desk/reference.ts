/* View-model for `/desk/authorities`, `/desk/instruments`,
   `/desk/reference/{price-points,instrument-rates,fx}` (P5B-desk.md build item 6).

   Every read names its verbs (lib/queries/staff-reads.ts; ADR-0012 staff least privilege):
   the register of consent authorities is also read by the compliance seats that confirm a
   name, the instrument rules and the signed carve-outs by IT, which puts them into effect. */
import { createHash } from 'node:crypto'

import { raw, readAsDesk, rows, toIso, toIsoDate } from './sql'
import { domainKnown } from './provider-domains'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { needOf } from '@/lib/queries/staff-reads'
import type { AppSession } from '@/lib/auth/session'

// ── consent authorities (19 §5) ─────────────────────────────────────────────────────────
/* Who registered each name and who verified it (SECURITY-R1 SEC-006, 0304): the page offers
   Confirm on an unverified row to a desk lead or a compliance seat who is not `createdBy`
   (lib/actions/desk/authorities.ts `confirmAuthorityAction` refuses anyone else), and asks for
   the channel document only when none is attached yet.

   WHAT THE SECOND PERSON CHECKS (SECURITY-R2 SEC2-003). The confirmer used to see a name, a role
   and two chips, and click one button: the letter then went to an address nobody had looked at.
   So the row now carries
     · `email` — where the consent letter goes ("Letters go to {email}."), also what the consent
       recorder sees on the transfer sheet's letter (lib/queries/desk/transfer.ts `letter.email`);
     · `domainKnown` — whether that address is on one of the provider's own domains
       (lib/queries/desk/provider-domains.ts); false draws "This address is not on a known
       {provider} domain.", null means there is no address;
     · `fingerprint` — sha256 of what the confirmer is shown (`authorityFingerprint`). The confirm
       form posts it, and the action recomputes it under `FOR UPDATE`: an entry edited between the
       page and the click is refused `authority_changed`, never confirmed as someone else;
     · the evidence itself opens through `authorityEvidence` (below), and the action refuses
       `evidence_not_opened` until this person has opened the document it is confirming. */
export interface AuthorityRow {
  id: string
  provider: string
  instrument: string | null
  personName: string
  role: string | null
  /** The address the consent letter goes to. */
  email: string | null
  /** True when `email` is on a known domain of `provider`; null when there is no address. */
  domainKnown: boolean | null
  /** sha256 of the facts the confirmer is shown; posted back by the confirm form. */
  fingerprint: string
  channelEstablishedIndependently: boolean
  verifiedAt: string | null
  active: boolean
  createdBy: string | null
  verifiedBy: string | null
  hasChannelEvidence: boolean
}

/** The facts a confirmer is shown, as the confirm action re-reads them. */
export type AuthorityFacts = {
  personName: string
  role: string | null
  email: string | null
  provider: string
  instrument: string | null
  evidenceDocumentId: string | null
}

/** sha256 (hex) over the confirmer's facts, in a fixed order: the page computes it from the row it
 *  drew, the action from the row it locked. Any difference is `authority_changed`. */
export function authorityFingerprint(a: AuthorityFacts): string {
  const canonical = JSON.stringify(['consent_authority:v1', a.personName, a.role ?? null, a.email ?? null, a.provider, a.instrument ?? null, a.evidenceDocumentId ?? null])
  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

export async function authorities(session: AppSession): Promise<AuthorityRow[]> {
  return readAsDesk(session, needOf('desk/reference.authorities'), (tx) =>
    rows<{
      id: string; provider: string; instrument: string | null; person_name: string; role: string | null; email: string | null; channel: boolean
      verified_at: unknown; active: boolean; created_by: string | null; verified_by: string | null; evidence_id: string | null
    }>(
      tx,
      raw`select id, provider::text, instrument::text, person_name, role, email, channel_established_independently as channel, verified_at, active,
                 created_by::text, verified_by::text, channel_evidence_document_id::text as evidence_id
            from market.consent_authority order by provider, person_name`,
    ).then((r) => r.map((x) => ({
      id: x.id, provider: x.provider, instrument: x.instrument, personName: x.person_name, role: x.role,
      email: x.email, domainKnown: domainKnown(x.provider, x.email),
      fingerprint: authorityFingerprint({ personName: x.person_name, role: x.role, email: x.email, provider: x.provider, instrument: x.instrument, evidenceDocumentId: x.evidence_id }),
      channelEstablishedIndependently: x.channel, verifiedAt: toIso(x.verified_at as never), active: x.active,
      createdBy: x.created_by, verifiedBy: x.verified_by, hasChannelEvidence: x.evidence_id !== null,
    }))),
  )
}

/* THE EVIDENCE, OPENED BY THE PERSON WHO CONFIRMS (SEC2-003). The channel-evidence document was
   stored and hashed at registration and served to nobody: the confirmer attested to a file it
   could not open. This is the one staff read of it, and it is narrow on purpose:
     · `desk.authority.confirm` only — a desk lead or a compliance seat; the desk seat that
       registers names does not read the evidence back through this door;
     · an UNVERIFIED, active entry only: once confirmed, the evidence is history, not a decision;
     · the bytes are re-hashed against `core.document.sha256` before anything is recorded — a blob
       that does not match what was stored is served to nobody (null, logged);
     · the read is audited FIRST and required (`desk.authorities.evidence_read`, the document id and
       its hash): `confirmAuthorityAction` reads that row back, so a read the chain cannot record is
       not served (SEC-033's rule).
   Null — the route answers 404 — for a malformed id, an unknown, verified or inactive entry, an
   entry with no evidence, or a missing blob. The route is a thin re-export of
   lib/actions/desk/authority-evidence-handler.ts (hand-off H-7): gate first, `no-store`,
   `attachment`, `nosniff`. */
export type AuthorityEvidence = { authorityId: string; documentId: string; sha256: string; mime: string; bytes: Uint8Array }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function authorityEvidence(session: AppSession, authorityId: string): Promise<AuthorityEvidence | null> {
  const need = needOf('desk/reference.authorityEvidence')
  if (!UUID.test(authorityId)) {
    // The belt still answers first: a seat without the verb is refused whatever id it sends.
    await readAsDesk(session, need, async () => null)
    return null
  }
  const found = await readAsDesk(session, need, (tx) =>
    rows<{ id: string; document_id: string; storage_key: string; sha256: string; mime: string | null }>(
      tx,
      raw`select a.id::text as id, d.id::text as document_id, d.storage_key, d.sha256, d.mime
            from market.consent_authority a
            join core.document d on d.id = a.channel_evidence_document_id
           where a.id = ${authorityId}::uuid and a.verified_at is null and a.active`,
    ),
  )
  const doc = found[0]
  if (!doc) return null
  const { adapters } = await import('@/adapters')
  const bytes = await (await adapters()).blobs.get(doc.storage_key)
  if (!bytes) return null
  const actual = createHash('sha256').update(bytes).digest('hex')
  if (actual !== doc.sha256.trim().toLowerCase()) {
    log.error('desk.authority_evidence.sha256_mismatch', { authority: doc.id, document: doc.document_id })
    return null
  }
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: 'desk.authorities.evidence_read',
    resource: `authority:${doc.id}`,
    ip: session.ip,
    meta: handlerAuditMeta(session, { document_id: doc.document_id, sha256: actual }),
    required: true,
  })
  return { authorityId: doc.id, documentId: doc.document_id, sha256: actual, mime: doc.mime || 'application/octet-stream', bytes }
}

// ── instruments (market.instrument_rule) ────────────────────────────────────────────────
export interface InstrumentRuleRow {
  id: string
  provider: string
  instrument: string
  region: string
  dataClass: string
  priceMode: string
  marketForm: string
  integrationDepth: string
  consentStatus: string
  consentCycleDaysP50: number | null
  effectiveFrom: string
  effectiveTo: string | null
}

export async function instrumentRules(session: AppSession): Promise<InstrumentRuleRow[]> {
  return readAsDesk(session, needOf('desk/reference.instrumentRules'), (tx) =>
    rows<{
      id: string; provider: string; instrument: string; region: string; data_class: string; price_mode: string
      market_form: string; integration_depth: string; consent_status: string; consent_cycle_days_p50: number | null
      effective_from: unknown; effective_to: unknown
    }>(
      tx,
      raw`select id, provider::text, instrument::text, region, data_class, price_mode::text, market_form::text,
                 integration_depth::text, consent_status::text, consent_cycle_days_p50, effective_from, effective_to
            from market.instrument_rule
           where effective_to is null or effective_to > ops.now()
           order by provider, instrument, region`,
    ).then((r) => r.map((x) => ({
      id: x.id, provider: x.provider, instrument: x.instrument, region: x.region, dataClass: x.data_class,
      priceMode: x.price_mode, marketForm: x.market_form, integrationDepth: x.integration_depth, consentStatus: x.consent_status,
      consentCycleDaysP50: x.consent_cycle_days_p50, effectiveFrom: toIso(x.effective_from as never) ?? '', effectiveTo: toIso(x.effective_to as never),
    }))),
  )
}

// ── signed carve-outs waiting to be put into effect ─────────────────────────────────────
/* A provider signs a standing carve-out on its own portal (market.carve_out_proposal, P5-G's
   0800); putting it into effect flips the provider's current instrument rules to `standing`
   (lib/actions/desk/providers.ts `applyCarveOutAction`, `desk.instrument_rule.write`, IT's
   verb alone). The control lived on /desk/providers/[p], a desk CRM page IT no longer opens
   (ADR-0012), so it moved here, beside the rules it changes: only the proposals that are
   signed and not yet applied, oldest signature first, and only what the decision needs: whose,
   which instrument (none named is every one), which class. */
export interface PendingCarveOutRow {
  id: string
  provider: string
  instrument: string | null
  class: string
}

export async function pendingCarveOuts(session: AppSession): Promise<PendingCarveOutRow[]> {
  return readAsDesk(session, needOf('desk/reference.pendingCarveOuts'), (tx) =>
    rows<{ id: string; provider: string; instrument: string | null; class: string }>(
      tx,
      raw`select id, provider::text, instrument::text, class
            from market.carve_out_proposal
           where signed_at is not null and applied_at is null
           order by signed_at, provider`,
    ).then((r) => r.map((x) => ({ id: x.id, provider: x.provider, instrument: x.instrument, class: x.class }))),
  )
}

// ── reference data: price points / instrument list rates / fx (bitemporal) ─────────────
export interface PricePointRow {
  id: string
  provider: string
  model: string
  class: string
  region: string
  unit: string
  rate: string
  currency: string
  rateBasis: string
  observedAt: string
  effectiveFrom: string
  effectiveTo: string | null
}

export async function pricePoints(session: AppSession): Promise<PricePointRow[]> {
  return readAsDesk(session, needOf('desk/reference.pricePoints'), (tx) =>
    rows<{ id: string; provider: string; model: string; class: string; region: string; unit: string; rate: string; currency: string; rate_basis: string; observed_at: unknown; effective_from: unknown; effective_to: unknown }>(
      tx,
      raw`select id, provider::text, model, class::text, region, unit, rate::text, currency, rate_basis::text, observed_at, effective_from, effective_to
            from register.price_point where tenant_id is null order by provider, model, effective_from desc limit 300`,
    ).then((r) => r.map((x) => ({
      id: x.id, provider: x.provider, model: x.model, class: x.class, region: x.region, unit: x.unit, rate: x.rate,
      currency: x.currency, rateBasis: x.rate_basis, observedAt: toIso(x.observed_at as never) ?? '',
      effectiveFrom: toIso(x.effective_from as never) ?? '', effectiveTo: toIso(x.effective_to as never),
    }))),
  )
}

export interface InstrumentListRateRow {
  id: string
  instrument: string
  region: string
  dataClass: string
  unit: string
  rate: string
  currency: string
  rateBasis: string
  observedAt: string
  effectiveFrom: string
  effectiveTo: string | null
}

export async function instrumentListRates(session: AppSession): Promise<InstrumentListRateRow[]> {
  return readAsDesk(session, needOf('desk/reference.instrumentListRates'), (tx) =>
    rows<{ id: string; instrument: string; region: string; data_class: string; unit: string; rate: string; currency: string; rate_basis: string; observed_at: unknown; effective_from: unknown; effective_to: unknown }>(
      tx,
      raw`select id, instrument::text, region, data_class, unit, rate::text, currency, rate_basis::text, observed_at, effective_from, effective_to
            from register.instrument_list_rate order by instrument, effective_from desc limit 300`,
    ).then((r) => r.map((x) => ({
      id: x.id, instrument: x.instrument, region: x.region, dataClass: x.data_class, unit: x.unit, rate: x.rate,
      currency: x.currency, rateBasis: x.rate_basis, observedAt: toIso(x.observed_at as never) ?? '',
      effectiveFrom: toIso(x.effective_from as never) ?? '', effectiveTo: toIso(x.effective_to as never),
    }))),
  )
}

export interface FxRateRow {
  id: string
  base: string
  quote: string
  rateDate: string
  rate: string
  source: string
}

export async function fxRates(session: AppSession): Promise<FxRateRow[]> {
  return readAsDesk(session, needOf('desk/reference.fxRates'), (tx) =>
    rows<{ id: string; base: string; quote: string; rate_date: unknown; rate: string; source: string }>(
      tx, raw`select id, base, quote, rate_date, rate::text, source from register.fx_rate order by rate_date desc limit 300`,
    ).then((r) => r.map((x) => ({ id: x.id, base: x.base, quote: x.quote, rateDate: toIsoDate(x.rate_date as never) ?? '', rate: x.rate, source: x.source }))),
  )
}
