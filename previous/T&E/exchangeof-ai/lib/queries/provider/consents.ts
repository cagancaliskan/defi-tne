/* View-model for `/provider/consents/[id]` (P5G-provider.md build item 1). The consent
   itself — letter/schedule, days since sent — plus, once consented, "funds collected" and
   the execution-window clock (20 §3). Signing/refusing is P5-E's `recordProviderResponse`
   (`lib/actions/transfers/consent.ts#recordProviderResponseAction`). The read is
   `market.v_provider_consent_request` (0016_provider_read_path.sql), never a join over
   `market.listing`, which no policy opens to a provider (P5-G#1). This package only
   reads and decides whether THIS session may see the form at all: an active,
   register-verified authority whose own user id is named on the request (19 §5), or an
   `account_owner` seat generally (the write itself is re-checked, precisely, inside the
   action — this is a UI nicety, never the security boundary).

   THE LETTER AND THE SCHEDULE (Wave 0, G4 — 24 Sep 2026). The page used to know only
   `hasLetter`/`hasSchedule` and asked the authority to consent without showing either. The
   view now carries each document's storage key and RECORDED sha256 (0802); this module reads
   the bytes from the blob store, re-hashes them, and returns a document's fields only when the
   bytes still hash to what was recorded when the request was sent. What it returns is a
   WHITELIST, never the parsed body: the letter's parties, instrument, units, dates, the
   per-transaction flag, the broker-not-principal sentence and, for a consent recorded under a
   standing carve-out, the letter's `consent_basis` and `notice`; the schedule's instrument, units
   and unit. The schedule also carries `price_per_unit`, `currency` and both tenant ids, and
   none of them reaches a provider (decision D3, default no). A document that is missing, whose
   bytes changed, or that is not the JSON shape this page can show makes the request
   unanswerable HERE: `documents.answerable` is false and the page does not draw Consent. */
import { createHash } from 'node:crypto'

import { adapters } from '@/adapters'
import { executionDeadline } from '@/domain/lifecycle'
import { asProvider, raw, rows, toIso } from './sql'
import type { AppSession } from '@/lib/auth/session'

/** Why a document can or cannot be shown. `intact` is the only state whose fields are returned. */
export type ConsentDocumentStatus = 'intact' | 'missing' | 'changed' | 'unreadable'

/** The consent letter's fields a provider may read (19 §5). Every field is optional in the
 *  stored JSON, so every field is nullable here; nothing outside this list is returned. */
export interface ConsentLetterFields {
  toAuthority: string | null
  provider: string | null
  seller: string | null
  buyer: string | null
  instrument: string | null
  /** A decimal string, validated — rendered through <Rate>, never parsed to a number. */
  units: string | null
  unit: string | null
  /** YYYY-MM-DD, validated. */
  expiresOn: string | null
  /** YYYY-MM-DD, validated. */
  transferBy: string | null
  perTransaction: boolean | null
  /** The letter's own sentence, as it was sent. */
  brokerNotPrincipal: string | null
  /** 'standing_carve_out' when the letter is the NOTICE of a consent recorded under the provider's
   *  standing carve-out (0609), else null: a letter written before 0609, or one that still asks. */
  consentBasis: 'standing_carve_out' | null
  /** The notice sentence the letter carries under a carve-out, as it was stored (EN only). The
   *  screen words it again in the reader's language; this is the document's own text. */
  notice: string | null
}

/** The slice schedule's fields a provider may read — never its price, currency or tenant ids. */
export interface ConsentScheduleFields {
  instrument: string | null
  units: string | null
  unit: string | null
}

/** The listing's constraints (model lock, region, data class, workload restriction). */
export interface ListingConstraints {
  modelLock: string[]
  region: string | null
  dataClass: string | null
  workloadRestriction: string | null
}

export interface ConsentDocument<T> {
  status: ConsentDocumentStatus
  /** The sha256 recorded when the request was sent (core.document.sha256). */
  recordedSha256: string | null
  /** The sha256 of the bytes in the blob store now; null when there are no bytes. */
  currentSha256: string | null
  /** The whitelisted fields — null unless `status` is `intact`. */
  fields: T | null
}

export interface ConsentDocuments {
  letter: ConsentDocument<ConsentLetterFields>
  schedule: ConsentDocument<ConsentScheduleFields>
  constraints: ListingConstraints | null
  /** Both documents intact: the only case in which the page may offer Consent. */
  answerable: boolean
}

const DECIMAL = /^-?\d+(\.\d+)?$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const decimal = (v: unknown): string | null => {
  const s = typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'string' ? v.trim() : null
  return s !== null && DECIMAL.test(s) ? s : null
}
const isoDate = (v: unknown): string | null => (typeof v === 'string' && ISO_DATE.test(v) ? v : null)

/** The letter's whitelist. Null when the body is not an object or names nothing the page can show. */
export function whitelistLetter(body: unknown): ConsentLetterFields | null {
  if (!isObj(body)) return null
  const out: ConsentLetterFields = {
    toAuthority: str(body.to_authority),
    provider: str(body.provider),
    seller: str(body.seller),
    buyer: str(body.buyer),
    instrument: str(body.instrument),
    units: decimal(body.units),
    unit: str(body.unit),
    expiresOn: isoDate(body.expires_on),
    transferBy: isoDate(body.transfer_by),
    perTransaction: typeof body.per_transaction === 'boolean' ? body.per_transaction : null,
    brokerNotPrincipal: str(body.broker_not_principal),
    // Only the one basis the letter can carry is a value; anything else reads as no basis.
    consentBasis: body.consent_basis === 'standing_carve_out' ? 'standing_carve_out' : null,
    notice: str(body.notice),
  }
  // A letter must at least name both parties and what moves; otherwise there is nothing to consent to.
  return out.seller && out.buyer && out.instrument && out.units ? out : null
}

/** The schedule's whitelist: instrument, units and unit. Price, currency and tenant ids are dropped. */
export function whitelistSchedule(body: unknown): ConsentScheduleFields | null {
  if (!isObj(body)) return null
  const out: ConsentScheduleFields = { instrument: str(body.instrument), units: decimal(body.units), unit: str(body.unit) }
  return out.instrument && out.units ? out : null
}

/** `market.listing.constraints` as the wizard writes it (lib/actions/market-seller/wizard.ts). */
export function readConstraints(v: unknown): ListingConstraints | null {
  if (!isObj(v)) return null
  const modelLock = Array.isArray(v.model_lock) ? v.model_lock.filter((m): m is string => typeof m === 'string' && m.trim() !== '') : []
  const out: ListingConstraints = {
    modelLock,
    region: str(v.region),
    dataClass: str(v.data_class),
    workloadRestriction: str(v.workload_restriction),
  }
  return out.modelLock.length || out.region || out.dataClass || out.workloadRestriction ? out : null
}

export function sha256Of(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/**
 * One document, judged: no pointer or no bytes → `missing`; bytes that no longer hash to the
 * recorded sha256 → `changed`; bytes that are not a JSON object the whitelist accepts →
 * `unreadable`; else `intact` with the whitelisted fields. Pure, so it is tested without a
 * database (tests/actions/provider/consent-documents.test.ts).
 */
export function judgeDocument<T>(recordedSha256: string | null, bytes: Uint8Array | null, whitelist: (body: unknown) => T | null): ConsentDocument<T> {
  const recorded = recordedSha256 ? recordedSha256.trim() : null
  if (!recorded || !bytes) return { status: 'missing', recordedSha256: recorded, currentSha256: bytes ? sha256Of(bytes) : null, fields: null }
  const current = sha256Of(bytes)
  if (current !== recorded) return { status: 'changed', recordedSha256: recorded, currentSha256: current, fields: null }
  let body: unknown
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return { status: 'unreadable', recordedSha256: recorded, currentSha256: current, fields: null }
  }
  const fields = whitelist(body)
  return fields ? { status: 'intact', recordedSha256: recorded, currentSha256: current, fields } : { status: 'unreadable', recordedSha256: recorded, currentSha256: current, fields: null }
}

async function readBlob(storageKey: string | null): Promise<Uint8Array | null> {
  if (!storageKey) return null
  const a = await adapters()
  return a.blobs.get(storageKey)
}

export interface ConsentDetail {
  consentRequestId: string
  sliceId: string
  listingId: string
  instrument: string
  sellerKybTier: string
  buyerKybTier: string
  units: string
  unit: string
  channel: string
  sentAt: string
  daysSinceSent: number
  transferBy: string | null
  state: 'sent' | 'consented' | 'refused' | 'expired'
  respondedAt: string | null
  daysToConsent: number | null
  hasLetter: boolean
  hasSchedule: boolean
  /** The letter, the schedule and the listing's constraints, re-hashed and whitelisted (G4). */
  documents: ConsentDocuments
  authorityId: string
  authorityUserId: string | null
  /** True when THIS session's user is the named, active, register-verified authority. */
  sessionIsAuthority: boolean
  /** The slice, once a response exists. */
  slice: {
    state: string
    fundsCollectedAt: string | null
    fundingPending: boolean
    consentedAt: string | null
    executionWindowDeadline: string | null
  }
}

export async function consentDetail(session: AppSession, consentRequestId: string): Promise<ConsentDetail | null> {
  return asProvider(session, async (tx) => {
    const row = (await rows<{
      id: string; slice_id: string; listing_id: string; instrument: string
      seller_kyb: string; buyer_kyb: string; units: string; unit: string
      channel: string; sent_at: unknown; days_since_sent: number; transfer_by: string | null
      state: string; responded_at: unknown; days_to_consent: number | null
      has_letter: boolean; has_schedule: boolean
      letter_storage_key: string | null; letter_sha256: string | null
      schedule_storage_key: string | null; schedule_sha256: string | null; listing_constraints: unknown
      authority_id: string; authority_user_id: string | null; authority_active: boolean; authority_verified: boolean
      slice_state: string; funds_collected_at: unknown; funding_pending: boolean; consented_at: unknown
    }>(
      tx,
      raw`
        select v.consent_request_id as id, v.slice_id, v.listing_id, v.instrument::text as instrument,
               v.seller_kyb_tier::text as seller_kyb, v.buyer_kyb_tier::text as buyer_kyb,
               v.units::text as units, v.unit, v.channel, v.sent_at,
               floor(extract(epoch from (ops.now() - v.sent_at)) / 86400)::int as days_since_sent,
               to_char(v.transfer_by, 'YYYY-MM-DD') as transfer_by, v.state, v.responded_at, v.days_to_consent,
               v.has_letter, v.has_schedule,
               v.letter_storage_key, v.letter_sha256, v.schedule_storage_key, v.schedule_sha256, v.listing_constraints,
               v.authority_id, v.authority_user_id, v.authority_active, v.authority_verified,
               v.slice_state::text as slice_state, v.funds_collected_at, v.funding_pending, v.consented_at
          from market.v_provider_consent_request v
         where v.consent_request_id = ${consentRequestId}::uuid
      `,
    ))[0]
    if (!row) return null

    // The blob store is outside the transaction (it always is — adapters/mock/reference.ts);
    // the pointers and the recorded hashes came from the view under this provider's session.
    const [letterBytes, scheduleBytes] = await Promise.all([readBlob(row.letter_storage_key), readBlob(row.schedule_storage_key)])
    const letter = judgeDocument(row.letter_storage_key ? row.letter_sha256 : null, letterBytes, whitelistLetter)
    const schedule = judgeDocument(row.schedule_storage_key ? row.schedule_sha256 : null, scheduleBytes, whitelistSchedule)
    const documents: ConsentDocuments = {
      letter,
      schedule,
      constraints: readConstraints(row.listing_constraints),
      answerable: letter.status === 'intact' && schedule.status === 'intact',
    }

    const consentedAt = toIso(row.consented_at as never)
    return {
      consentRequestId: row.id,
      sliceId: row.slice_id,
      listingId: row.listing_id,
      instrument: row.instrument,
      sellerKybTier: row.seller_kyb,
      buyerKybTier: row.buyer_kyb,
      units: row.units,
      unit: row.unit,
      channel: row.channel,
      sentAt: toIso(row.sent_at as never) ?? '',
      daysSinceSent: row.days_since_sent,
      transferBy: row.transfer_by,
      state: row.state as ConsentDetail['state'],
      respondedAt: toIso(row.responded_at as never),
      daysToConsent: row.days_to_consent,
      hasLetter: row.has_letter,
      hasSchedule: row.has_schedule,
      documents,
      authorityId: row.authority_id,
      authorityUserId: row.authority_user_id,
      sessionIsAuthority: row.authority_active && row.authority_verified && row.authority_user_id === session.userId,
      slice: {
        state: row.slice_state,
        fundsCollectedAt: toIso(row.funds_collected_at as never),
        fundingPending: row.funding_pending,
        consentedAt,
        executionWindowDeadline: consentedAt ? executionDeadline(consentedAt, 'US') : null,
      },
    }
  })
}
