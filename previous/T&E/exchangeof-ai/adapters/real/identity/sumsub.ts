/* SUMSUB — KYC, KYB, the video check and the AML screen (Round 4 · Part 3 · Stage A, lane L4; plan "PART 3", "Identity
   (Sumsub)"; deviation 5; ADR-0017 §3 decision 6; CONNECT LIST rows 12–15). `REAL_FACTORIES.KYB/LIVENESS/SANCTIONS.real`
   (adapters/index.ts) build these when `ADAPTER_KYB|ADAPTER_LIVENESS|ADAPTER_SANCTIONS=real`.

   THE SHAPE OF THE INTEGRATION.
     · A CASE IS A SUMSUB APPLICANT. `startCase` creates one at the level the tier asks for (SUMSUB_LEVEL_*), with the
       app's own id for the subject as `externalUserId` (the KYB check id — Sumsub echoes it on every webhook), and
       answers `{ caseId: <applicantId>, status: 'pending' }`. The person then completes Sumsub's own page — reached by a
       top-level navigation through `/go/verify?id=<checkId>` (`hostedLink`: a WebSDK link), never an embed. A company's
       beneficial owners are entered there too (deviation 5); `poll` reads them back and the app keeps only the keyed name
       hash, the share and the screen (lib/identity/record.ts).
     · THE VERDICT ARRIVES LATER: a signed webhook (lib/webhooks/handlers/sumsub.ts) or the `kyb_poll` job, both of which
       RE-FETCH the applicant here (`poll`) — the webhook's payload is a hint, the applicant is the record.
     · THE VIDEO CHECK is an applicant at SUMSUB_LEVEL_PERSON_T2 bound to the case it is evidence for
       (`externalUserId = liveness:<referenceCaseId>`), started only after the J32 consent tick (the caller's rule);
       `start` answers the WebSDK link, `result` reads the applicant's review.
     · THE SCREEN is one AML-only applicant per subject (SUMSUB_LEVEL_AML_ONLY), keyed by a hash of the subject so a second
       screen of the same subject reads the SAME applicant — which Sumsub keeps under ongoing monitoring. That is what
       makes the nightly and monthly jobs reconciliations rather than fresh screens: `screen` answers the subject's
       current monitored state (`complete`), or `pending` while Sumsub reviews it.
     · SIGNED REQUESTS: `X-App-Token`, `X-App-Access-Ts` (seconds, the WALL clock — Sumsub checks it against its own) and
       `X-App-Access-Sig` = hex HMAC-SHA256(SUMSUB_SECRET_KEY, ts + METHOD + path-with-query + body).

   STAGE A. Every request below is BUILT and tested (tests/unit/identity/sumsub.test.ts) and replayed through the one
   network path against hand-written fixtures (tests/contract/sumsub/, labelled SYNTHETIC); the adapters the factories
   build send through `notBuiltSend`, which throws `AdapterNotBuiltError` — there is no sandbox to prove against until
   F21. Stage E swaps ONE line (`STAGE_E_SEND` below → `sumsubFetch`), records the scenarios against the sandbox with
   scripts/record-vendor.ts, and confirms the first drafts named "first draft" here against Sumsub's sandbox: the
   WebSDK link body, the externalUserId lookup path, the AML check's list names, the beneficiaries' shape.

   NO NAME LEAVES IN A LOG OR AN ID: `externalUserId` is the app's own uuid or a hash; http.ts logs no body. */
import { createHash, createHmac } from 'node:crypto'

import { AdapterNotBuiltError, UnknownCaseError } from '@/adapters/errors'
import { ALLOWLIST, vendorFetch, vendorHttpError } from '@/adapters/shared/http'
import type {
  EntityKybInput,
  HostedLink,
  KybInput,
  KybPoll,
  KybReview,
  KybVendor,
  Liveness,
  PersonKycInput,
  RepresentativePerson,
  SanctionsScreen,
  ScreenHit,
  ScreenOutcome,
  ScreenSubject,
  Ubo,
} from '@/adapters/types'
import { dec } from '@/domain/decimal'
import type { KybTier, SanctionsList } from '@/domain/enums'
import { addSecondsToIsoZ, normaliseZ } from '@/adapters/shared/time'
import { SystemClock, type Clock } from '@/lib/clock'

type Env = Readonly<Record<string, string | undefined>>

export const SUMSUB_DEFAULT_BASE_URL = 'https://api.sumsub.com'

/** The wall clock: a signature's timestamp and a link's expiry are Sumsub's clock, never the demo clock. */
const wall = new SystemClock()

// ── the request, signed ────────────────────────────────────────────────────────────────────────────────────────────

/** One request to Sumsub: the method, the path WITH its query (the signature covers both), the JSON body or null. */
export type SumsubRequest = { method: 'GET' | 'POST'; path: string; body: string | null }

/** What a send answers: the status and the parsed JSON (null when the body is empty or not JSON). */
export type SumsubAnswer = { status: number; json: unknown; requestId: string | null }

export type SumsubSend = (req: SumsubRequest) => Promise<SumsubAnswer>

/** A configured value, or null for an unset or empty one (`.env.example` ships empty values). */
function setting(env: Env, name: string): string | null {
  const v = (env[name] ?? '').trim()
  return v === '' ? null : v
}

/** The base URL: SUMSUB_BASE_URL, or the public API host. The allowlist (http.ts) still decides which hosts may answer. */
export function sumsubBaseUrl(env: Env = process.env): string {
  return (setting(env, 'SUMSUB_BASE_URL') ?? SUMSUB_DEFAULT_BASE_URL).replace(/\/+$/, '')
}

/** hex HMAC-SHA256(secret, ts + METHOD + path-with-query + body). Pure. */
export function sumsubSignature(secret: string, ts: number, method: string, pathWithQuery: string, body: string | null): string {
  return createHmac('sha256', secret).update(`${ts}${method.toUpperCase()}${pathWithQuery}${body ?? ''}`).digest('hex')
}

/** The three auth headers for one request. Refuses (AdapterNotBuiltError, naming the switch) without a token or secret:
 *  a real adapter with no key cannot answer, and says which configuration is missing rather than calling. Pure. */
export function signedHeaders(req: SumsubRequest, env: Env, nowSec: number): Record<string, string> {
  const token = setting(env, 'SUMSUB_APP_TOKEN')
  const secret = setting(env, 'SUMSUB_SECRET_KEY')
  if (!token || !secret) throw new AdapterNotBuiltError('ADAPTER_KYB', 'real (SUMSUB_APP_TOKEN and SUMSUB_SECRET_KEY are not set)')
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-App-Token': token,
    'X-App-Access-Ts': String(nowSec),
    'X-App-Access-Sig': sumsubSignature(secret, nowSec, req.method, req.path, req.body),
  }
  if (req.body !== null) headers['Content-Type'] = 'application/json'
  return headers
}

/** THE NETWORK HALF, for stage E: through adapters/shared/http.ts (allowlist, timeouts, retries on GET only, no body
 *  logged). Sumsub has no idempotency header; its writes are made idempotent by `externalUserId` (a second create of the
 *  same subject answers 409 and the adapter reads the existing applicant). */
export function sumsubFetch(env: Env = process.env): SumsubSend {
  return async (req) => {
    const nowSec = Math.floor(wall.now().getTime() / 1000)
    const res = await vendorFetch({
      vendor: 'sumsub',
      method: req.method,
      url: `${sumsubBaseUrl(env)}${req.path}`,
      headers: signedHeaders(req, env, nowSec),
      ...(req.body !== null ? { body: req.body } : {}),
    })
    let json: unknown = null
    try {
      json = res.bytes.length > 0 ? res.json() : null
    } catch {
      json = null
    }
    return { status: res.status, json, requestId: res.requestId }
  }
}

/** Stage A: the adapters refuse before the network. Stage E replaces `STAGE_E_SEND` with `sumsubFetch`. */
export const notBuiltSend: SumsubSend = async () => {
  throw new AdapterNotBuiltError('ADAPTER_KYB', 'real (Sumsub is connected in stage E, F21)')
}
const STAGE_E_SEND: (env: Env) => SumsubSend = () => notBuiltSend

// ── levels ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export type LevelKind = 'person' | 'company' | 'aml' | 'representative' | 'liveness'

/** The level a case is opened at (SUMSUB_LEVEL_*). Missing → AdapterNotBuiltError naming the variable. Pure. */
export function levelFor(kind: LevelKind, tier: KybTier | null, env: Env): string {
  const name =
    kind === 'aml'
      ? 'SUMSUB_LEVEL_AML_ONLY'
      : kind === 'representative'
        ? 'SUMSUB_LEVEL_REPRESENTATIVE'
        : kind === 'liveness'
          ? 'SUMSUB_LEVEL_PERSON_T2'
          : kind === 'person'
            ? tier === 'T2' || tier === 'T3'
              ? 'SUMSUB_LEVEL_PERSON_T2'
              : 'SUMSUB_LEVEL_PERSON_T1'
            : tier === 'T3'
              ? 'SUMSUB_LEVEL_COMPANY_T3'
              : tier === 'T2'
                ? 'SUMSUB_LEVEL_COMPANY_T2'
                : 'SUMSUB_LEVEL_COMPANY_T1'
  const level = setting(env, name)
  if (!level) throw new AdapterNotBuiltError(kind === 'aml' ? 'ADAPTER_SANCTIONS' : kind === 'liveness' ? 'ADAPTER_LIVENESS' : 'ADAPTER_KYB', `real (${name} is not set)`)
  return level
}

// ── the request builders (pure) ────────────────────────────────────────────────────────────────────────────────────

/* Sumsub speaks ISO 3166-1 alpha-3. The app's jurisdictions are the thirteen of components/auth/countries.ts; a
   country outside this table is left out of the request and the person states it on Sumsub's page. */
const ALPHA3: Readonly<Record<string, string>> = {
  US: 'USA', TR: 'TUR', GB: 'GBR', DE: 'DEU', NL: 'NLD', FR: 'FRA', IE: 'IRL', SE: 'SWE', CH: 'CHE', CA: 'CAN', AU: 'AUS', SG: 'SGP', AE: 'ARE',
}
export function alpha3(country: string | null | undefined): string | null {
  return ALPHA3[(country ?? '').trim().toUpperCase()] ?? null
}

/** A person's one legal name as Sumsub's two fields: the last word is the last name. */
export function nameParts(legalName: string): { firstName: string; lastName: string } {
  const words = legalName.trim().split(/\s+/).filter(Boolean)
  if (words.length <= 1) return { firstName: words[0] ?? '', lastName: words[0] ?? '' }
  return { firstName: words.slice(0, -1).join(' '), lastName: words[words.length - 1]! }
}

const json = (o: unknown): string => JSON.stringify(o)
const q = (v: string): string => encodeURIComponent(v)

/** POST /resources/applicants?levelName=… — an applicant for a KYB/KYC case. */
export function createApplicantRequest(input: KybInput, tier: KybTier, externalUserId: string, env: Env): SumsubRequest {
  if (input.subject === 'person') {
    const p: PersonKycInput = input
    const country = alpha3(p.nationality)
    const fixedInfo: Record<string, unknown> = { ...nameParts(p.legalName), dob: p.dateOfBirth }
    if (country) fixedInfo.country = country
    if (alpha3(p.nationality)) fixedInfo.nationality = alpha3(p.nationality)
    return { method: 'POST', path: `/resources/applicants?levelName=${q(levelFor('person', tier, env))}`, body: json({ externalUserId, type: 'individual', fixedInfo }) }
  }
  const e: EntityKybInput = input
  const companyInfo: Record<string, unknown> = { companyName: e.legalName, registrationNumber: e.registrationNumber }
  const country = alpha3(e.jurisdiction)
  if (country) companyInfo.country = country
  if (e.incorporatedOn) companyInfo.incorporatedOn = e.incorporatedOn
  return { method: 'POST', path: `/resources/applicants?levelName=${q(levelFor('company', tier, env))}`, body: json({ externalUserId, type: 'company', fixedInfo: { companyInfo } }) }
}

/** POST /resources/applicants?levelName=<representative> — the registry path: the PERSON is the applicant; the company
 *  the registry must name them for travels as metadata (first draft — confirm against the level's set-up in stage E). */
export function representativeApplicantRequest(company: EntityKybInput, person: RepresentativePerson, externalUserId: string, env: Env): SumsubRequest {
  const fixedInfo: Record<string, unknown> = { ...nameParts(person.name), dob: person.dateOfBirth }
  return {
    method: 'POST',
    path: `/resources/applicants?levelName=${q(levelFor('representative', null, env))}`,
    body: json({
      externalUserId,
      type: 'individual',
      fixedInfo,
      metadata: [
        { key: 'companyName', value: company.legalName },
        { key: 'registrationNumber', value: company.registrationNumber },
        { key: 'companyCountry', value: alpha3(company.jurisdiction) ?? company.jurisdiction },
        { key: 'idDocType', value: person.idDocument.kind },
        { key: 'idDocCountry', value: alpha3(person.idDocument.country) ?? person.idDocument.country },
      ],
    }),
  }
}

/** POST /resources/applicants?levelName=<AML-only> — one subject, keyed by its hash. */
export function amlApplicantRequest(subject: ScreenSubject, externalUserId: string, env: Env): SumsubRequest {
  const path = `/resources/applicants?levelName=${q(levelFor('aml', null, env))}`
  const country = alpha3(subject.country)
  if (subject.kind === 'entity') {
    const companyInfo: Record<string, unknown> = { companyName: subject.name }
    if (country) companyInfo.country = country
    return { method: 'POST', path, body: json({ externalUserId, type: 'company', fixedInfo: { companyInfo } }) }
  }
  const fixedInfo: Record<string, unknown> = { ...nameParts(subject.name) }
  if (subject.dob) fixedInfo.dob = subject.dob
  if (country) fixedInfo.country = country
  return { method: 'POST', path, body: json({ externalUserId, type: 'individual', fixedInfo }) }
}

/** POST /resources/applicants?levelName=<person T2> — the video check, bound to the case it is evidence for. */
export function livenessApplicantRequest(subject: { name: string }, externalUserId: string, env: Env): SumsubRequest {
  return { method: 'POST', path: `/resources/applicants?levelName=${q(levelFor('liveness', null, env))}`, body: json({ externalUserId, type: 'individual', fixedInfo: nameParts(subject.name) }) }
}

/** GET /resources/applicants/<id>/one — the applicant as it is now (the record every verdict is re-fetched from). */
export function applicantRequest(applicantId: string): SumsubRequest {
  if (!/^[A-Za-z0-9]+$/.test(applicantId)) throw new UnknownCaseError('kyb', applicantId)
  return { method: 'GET', path: `/resources/applicants/${applicantId}/one`, body: null }
}

/** GET /resources/applicants/-;externalUserId=<id>/one — the applicant a second create collided with (first draft). */
export function applicantByExternalIdRequest(externalUserId: string): SumsubRequest {
  return { method: 'GET', path: `/resources/applicants/-;externalUserId=${q(externalUserId)}/one`, body: null }
}

/** POST /resources/applicants/<id>/status/pending — ask Sumsub to review an applicant the person never sees (AML). */
export function requestReviewRequest(applicantId: string): SumsubRequest {
  return { method: 'POST', path: `/resources/applicants/${applicantId}/status/pending`, body: null }
}

/** POST /resources/sdkIntegrations/levels/-/websdkLink — a WebSDK link for a top-level navigation (first draft of the
 *  body; Sumsub returns `{ url }`). `redirect` sends the person back to `/back/<purpose>` when they finish. */
export function websdkLinkRequest(o: { levelName: string; userId: string; ttlSec: number; locale: 'en' | 'tr'; returnUrl?: string }): SumsubRequest {
  const body: Record<string, unknown> = { levelName: o.levelName, userId: o.userId, ttlInSecs: o.ttlSec, lang: o.locale }
  if (o.returnUrl) body.redirect = { successUrl: o.returnUrl, rejectUrl: o.returnUrl }
  return { method: 'POST', path: '/resources/sdkIntegrations/levels/-/websdkLink', body: json(body) }
}

/** GET /resources/checks/latest?applicantId=<id>&type=AML — the AML check behind a RED screen: which lists hit. */
export function amlCheckRequest(applicantId: string): SumsubRequest {
  return { method: 'GET', path: `/resources/checks/latest?applicantId=${q(applicantId)}&type=AML`, body: null }
}

/** The externalUserId of an AML subject: a hash, so no name travels in an id or a URL. Pure. */
export function amlExternalUserId(subject: ScreenSubject): string {
  const key = [subject.kind ?? 'person', subject.name.trim().toUpperCase(), subject.country.trim().toUpperCase(), subject.dob ?? ''].join('|')
  return `aml-${createHash('sha256').update(key).digest('hex').slice(0, 32)}`
}

// ── the answer, mapped (pure) ──────────────────────────────────────────────────────────────────────────────────────

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const strOf = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Sumsub's `review` as the app's KybReview: init · pending (pending, prechecked, queued, awaitingService) · on_hold ·
 *  completed with GREEN or RED (FINAL or RETRY) and the reject labels. */
export function reviewOf(applicant: unknown): KybReview {
  const review = obj(obj(applicant).review)
  const status = strOf(review.reviewStatus) ?? 'init'
  const result = obj(review.reviewResult)
  const labels = arr(result.rejectLabels).filter((x): x is string => typeof x === 'string' && /^[A-Z0-9_]{1,64}$/.test(x))
  if (status === 'completed') {
    const answer = result.reviewAnswer === 'GREEN' ? 'green' : result.reviewAnswer === 'RED' ? 'red' : null
    if (answer === 'green') return { state: 'completed', answer, labels }
    if (answer === 'red') return { state: 'completed', answer, rejectType: result.reviewRejectType === 'RETRY' ? 'retry' : 'final', labels }
    return { state: 'pending', labels }
  }
  if (status === 'onHold') return { state: 'on_hold', labels }
  if (status === 'init') return { state: 'init', labels }
  return { state: 'pending', labels }
}

/** The beneficial owners Sumsub collected on its KYB page (`info.companyInfo.beneficiaries`, first draft). */
export function ubosOf(applicant: unknown): Ubo[] {
  const company = obj(obj(obj(applicant).info).companyInfo)
  const out: Ubo[] = []
  for (const b of arr(company.beneficiaries)) {
    const info = obj(obj(b).info)
    const first = strOf(info.firstName) ?? ''
    const last = strOf(info.lastName) ?? ''
    const name = `${first} ${last}`.trim()
    const share = obj(b).shareSize
    if (!name) continue
    const sharePct = typeof share === 'number' || (typeof share === 'string' && /^\d{1,3}(\.\d{1,2})?$/.test(share)) ? dec(String(share)) : dec('0')
    out.push({ name, sharePct, country: (strOf(info.country) ?? strOf(company.country) ?? '').slice(0, 3) })
  }
  return out
}

/** A Sumsub applicant as the app's KybPoll. `kind` says which questions the case answers. */
export function pollOf(applicant: unknown, kind: 'entity' | 'person' | 'representative'): KybPoll {
  const review = reviewOf(applicant)
  const status: KybPoll['status'] = review.state !== 'completed' ? 'pending' : review.answer === 'green' ? 'cleared' : 'failed'
  const company = obj(obj(obj(applicant).info).companyInfo)
  const poll: KybPoll = {
    status,
    ubos: kind === 'entity' ? ubosOf(applicant) : [],
    // The bank account is collected and checked by the app (08 §2.1, T2), not by Sumsub.
    bankAccountInOwnName: true,
    incorporatedOn: strOf(company.incorporatedOn)?.slice(0, 10) ?? null,
    findings: review.labels.map((l) => l.toLowerCase()),
    review,
  }
  if (kind === 'person') poll.identityMatched = status === 'cleared'
  if (kind === 'representative') {
    poll.officerMatch = status === 'cleared'
    poll.officerIdentityMatched = status === 'cleared'
    poll.registryLegalName = strOf(company.companyName)
  }
  return poll
}

/** The vendor's name for a sanctions source, as the app's list. A source the table does not know is NOT guessed:
 *  `null`, and the caller keeps the screen pending (a list is never invented — CLAUDE.md rule 2). First draft. */
export function listOfSource(source: string): SanctionsList | null {
  const s = source.toUpperCase()
  if (/OFAC|SDN|US TREASURY/.test(s)) return 'OFAC'
  if (/BIS|ENTITY LIST|COMMERCE/.test(s)) return 'BIS'
  if (/6415/.test(s)) return 'TR_6415'
  if (/7262/.test(s)) return 'TR_7262'
  if (/HM TREASURY|OFSI|\bUK\b|UNITED KINGDOM/.test(s)) return 'UK'
  if (/\bEU\b|EUROPEAN UNION/.test(s)) return 'EU'
  if (/\bUN\b|UNITED NATIONS|UNSC/.test(s)) return 'UN'
  return null
}

/** An AML hit Sumsub returned under a source the app cannot name. Code-only; the screen stays pending. */
export class UnmappedSanctionsListError extends Error {
  readonly code = 'sumsub_unmapped_list'
  constructor() {
    super('sumsub: an AML hit names a source the app does not map to a sanctions list')
    this.name = 'UnmappedSanctionsListError'
  }
}

/** A completed AML review as a ScreenComplete: GREEN → no hits; RED with the AML check's hits → one hit per list (a
 *  `SANCTIONS` label → hit; a match Sumsub marks as a possible match → near miss). Throws UnmappedSanctionsListError on a
 *  source it cannot map. `check` is the AML check (amlCheckRequest), or null on GREEN. */
export function screenOf(subject: ScreenSubject, applicant: unknown, check: unknown, screenedAt: string): ScreenOutcome & { status: 'complete' } {
  const review = reviewOf(applicant)
  const listVersion = strOf(obj(check).createdAt) ?? strOf(obj(obj(applicant).review).reviewDate) ?? 'sumsub'
  if (review.answer !== 'red') return { status: 'complete', hits: [], screenedAt, listVersion }
  const hits: ScreenHit[] = []
  const seen = new Set<string>()
  for (const h of arr(obj(obj(check).amlData).hits ?? obj(check).hits)) {
    const hit = obj(h)
    const source = strOf(hit.listName) ?? strOf(hit.source) ?? ''
    const list = listOfSource(source)
    if (!list) throw new UnmappedSanctionsListError()
    const result: 'hit' | 'near_miss' = hit.matchStatus === 'possible' || hit.matchStatus === 'potential' ? 'near_miss' : 'hit'
    const key = `${list}:${result}`
    if (seen.has(key)) continue
    seen.add(key)
    const score = typeof hit.score === 'number' && hit.score >= 0 && hit.score <= 1 ? dec(String(hit.score)).toDP(4) : dec(result === 'hit' ? '1.0000' : '0.8000')
    hits.push({ subject, list, matchScore: score, result })
  }
  // RED with a sanctions label and no hit the check names: the source is unknown — never a silent clear.
  if (hits.length === 0 && review.labels.some((l) => l === 'SANCTIONS' || l === 'AML')) throw new UnmappedSanctionsListError()
  return { status: 'complete', hits, screenedAt, listVersion }
}

/** A liveness applicant's review as the Liveness result. */
export function livenessOf(applicant: unknown, at: string): { status: 'pending' | 'passed' | 'failed'; at: string } {
  const review = reviewOf(applicant)
  if (review.state !== 'completed') return { status: 'pending', at }
  return { status: review.answer === 'green' ? 'passed' : 'failed', at }
}

// ── the adapters ───────────────────────────────────────────────────────────────────────────────────────────────────

type Deps = { env?: Env; send?: SumsubSend; clock?: Pick<Clock, 'now' | 'iso'> }

function client(deps: Deps) {
  const env = deps.env ?? process.env
  const send = deps.send ?? STAGE_E_SEND(env)
  const time = deps.clock ?? wall

  async function call(req: SumsubRequest, okStatuses: readonly number[] = [200, 201]): Promise<SumsubAnswer> {
    const res = await send(req)
    if (!okStatuses.includes(res.status)) throw vendorHttpError('sumsub', res)
    return res
  }

  /** Create the applicant, or — when Sumsub says the externalUserId exists (409) — read the existing one. */
  async function createOrRead(req: SumsubRequest, externalUserId: string): Promise<Obj> {
    const res = await call(req, [200, 201, 409])
    if (res.status !== 409) return obj(res.json)
    return obj((await call(applicantByExternalIdRequest(externalUserId))).json)
  }

  async function applicant(id: string): Promise<Obj> {
    const res = await call(applicantRequest(id), [200, 404])
    if (res.status === 404) throw new UnknownCaseError('kyb', id)
    return obj(res.json)
  }

  function idOf(a: Obj, ref: string): string {
    const id = strOf(a.id)
    if (!id || !/^[A-Za-z0-9]+$/.test(id)) throw new UnknownCaseError('kyb', ref)
    return id
  }

  async function link(o: { levelName: string; userId: string; ttlSec: number; locale: 'en' | 'tr'; returnUrl?: string }): Promise<HostedLink> {
    const res = await call(websdkLinkRequest(o))
    const url = strOf(obj(res.json).url)
    if (!url) throw vendorHttpError('sumsub', { status: 502, requestId: res.requestId })
    return { url, expiresAt: addSecondsToIsoZ(normaliseZ(time.iso()), o.ttlSec) }
  }

  const iso = () => time.iso()
  return { env, call, createOrRead, applicant, idOf, link, iso }
}

/** Which questions a case answers, from the applicant's own type and metadata (`representative` cases carry the
 *  company in metadata). */
function caseKind(a: Obj): 'entity' | 'person' | 'representative' {
  if (a.type === 'company') return 'entity'
  return arr(a.metadata).some((m) => obj(m).key === 'registrationNumber') ? 'representative' : 'person'
}

export function createSumsubKyb(deps: Deps = {}): KybVendor {
  const c = client(deps)
  return {
    async startCase(input, tier, opts) {
      const externalUserId = opts?.externalRef ?? `kyb-${createHash('sha256').update(json(input)).digest('hex').slice(0, 32)}`
      const a = await c.createOrRead(createApplicantRequest(input, tier, externalUserId, c.env), externalUserId)
      return { caseId: c.idOf(a, externalUserId), status: 'pending' }
    },
    async representative({ company, person }, opts) {
      const externalUserId = opts?.externalRef ?? `rep-${createHash('sha256').update(json({ company, person })).digest('hex').slice(0, 32)}`
      const a = await c.createOrRead(representativeApplicantRequest(company, person, externalUserId, c.env), externalUserId)
      return { caseId: c.idOf(a, externalUserId), status: 'pending' }
    },
    async hostedLink(caseId, opts) {
      const a = await c.applicant(caseId)
      const userId = strOf(a.externalUserId)
      const levelName = strOf(a.levelName) ?? strOf(obj(a.review).levelName)
      if (!userId || !levelName) throw new UnknownCaseError('kyb', caseId)
      return c.link({ levelName, userId, ttlSec: opts.ttlSec, locale: opts.locale, ...(opts.returnUrl ? { returnUrl: opts.returnUrl } : {}) })
    },
    async poll(caseId) {
      const a = await c.applicant(caseId)
      return pollOf(a, caseKind(a))
    },
  }
}

export function createSumsubLiveness(deps: Deps = {}): Liveness {
  const c = client(deps)
  return {
    async start(subject, opts) {
      const externalUserId = `liveness-${subject.referenceCaseId ?? subject.userId}`.replace(/[^A-Za-z0-9_:.-]/g, '-').slice(0, 120)
      const a = await c.createOrRead(livenessApplicantRequest(subject, externalUserId, c.env), externalUserId)
      const sessionId = c.idOf(a, externalUserId)
      const hosted = await c.link({ levelName: levelFor('liveness', null, c.env), userId: externalUserId, ttlSec: 1800, locale: opts?.locale ?? 'en', ...(opts?.returnUrl ? { returnUrl: opts.returnUrl } : {}) })
      return { sessionId, hostedUrl: hosted.url }
    },
    async result(sessionId) {
      return livenessOf(await c.applicant(sessionId), c.iso())
    },
  }
}

/** The screen of one subject: its AML applicant (created once, then monitored), reviewed. */
async function screenOne(c: ReturnType<typeof client>, subject: ScreenSubject): Promise<{ id: string; outcome: ScreenOutcome }> {
  const externalUserId = amlExternalUserId(subject)
  const a = await c.createOrRead(amlApplicantRequest(subject, externalUserId, c.env), externalUserId)
  const id = c.idOf(a, externalUserId)
  const review = reviewOf(a)
  if (review.state === 'init') {
    await c.call(requestReviewRequest(id))
    return { id, outcome: { status: 'pending', caseRef: id } }
  }
  if (review.state !== 'completed') return { id, outcome: { status: 'pending', caseRef: id } }
  return { id, outcome: await completed(c, subject, a, id) }
}

async function completed(c: ReturnType<typeof client>, subject: ScreenSubject, a: Obj, id: string): Promise<ScreenOutcome> {
  const check = reviewOf(a).answer === 'red' ? (await c.call(amlCheckRequest(id), [200, 404])).json : null
  try {
    return { ...screenOf(subject, a, check, c.iso()), caseRef: id }
  } catch (e) {
    // A list the app cannot name keeps the screen pending: compliance sees it waiting, never a clear (rule 2).
    if (e instanceof UnmappedSanctionsListError) return { status: 'pending', caseRef: id }
    throw e
  }
}

/** The subject behind an AML applicant, as the app screened it (the applicant's own fixed info). */
function subjectOf(a: Obj): ScreenSubject {
  const fixed = obj(a.fixedInfo)
  const company = obj(fixed.companyInfo)
  if (a.type === 'company') return { name: strOf(company.companyName) ?? '', country: strOf(company.country) ?? '', kind: 'entity' }
  const name = `${strOf(fixed.firstName) ?? ''} ${strOf(fixed.lastName) ?? ''}`.trim()
  return { name, country: strOf(fixed.country) ?? '', ...(strOf(fixed.dob) ? { dob: strOf(fixed.dob)! } : {}), kind: 'person' }
}

export function createSumsubSanctions(deps: Deps = {}): SanctionsScreen {
  const c = client(deps)
  return {
    async screen(subjects) {
      const answers = []
      for (const s of subjects) answers.push(await screenOne(c, s))
      const pending = answers.filter((x) => x.outcome.status === 'pending')
      // Several subjects, one of them still under review: the case reference names every applicant, in order.
      if (pending.length > 0) return { status: 'pending', caseRef: answers.map((x) => x.id).join(',') }
      const done = answers.map((x) => x.outcome as Extract<ScreenOutcome, { status: 'complete' }>)
      return { status: 'complete', hits: done.flatMap((d) => d.hits), screenedAt: c.iso(), listVersion: done[0]?.listVersion ?? 'sumsub', caseRef: answers.map((x) => x.id).join(',') }
    },
    async result(caseRef) {
      const ids = caseRef.split(',').filter((x) => /^[A-Za-z0-9]+$/.test(x))
      if (ids.length === 0) throw new UnknownCaseError('sanctions', caseRef)
      const done: Extract<ScreenOutcome, { status: 'complete' }>[] = []
      for (const id of ids) {
        const a = await c.applicant(id)
        if (reviewOf(a).state !== 'completed') return { status: 'pending', caseRef }
        const outcome = await completed(c, subjectOf(a), a, id)
        if (outcome.status === 'pending') return { status: 'pending', caseRef }
        done.push(outcome)
      }
      return { status: 'complete', hits: done.flatMap((d) => d.hits), screenedAt: c.iso(), listVersion: done[0]?.listVersion ?? 'sumsub', caseRef }
    },
  }
}

/** The routes this adapter calls, for tests/unit/identity/sumsub.test.ts to hold against http.ts's allowlist. */
export const SUMSUB_ROUTES = ALLOWLIST.sumsub.routes
