/* THE SIGNING ACT (Round 4 · Part 3 · Stage A, lane L5; plan "PART 3", "First-party e-signature": "`lib/auth/
   signing-act.ts` `signingActOf(session, role)`"; ADR-0017 §3 decision 8; CONNECT LIST row 23).

   A first-party simple electronic signature is a person's own act in an authenticated session (deviation 7: there is no
   vendor). What makes it evidence is what is recorded with the click (core.esign_signature, migration 0053):

     · who      the session's own person (`userId`) and the organisation they act for (`tenantId`) — never someone on
                whose behalf: an impersonated session signs nothing (`impersonation_refused`), and core.esign_sign
                refuses a person who is not the session's (`app.user_id`);
     · where    the NETWORK (lib/auth/client-ip.ts `coarsenIp`: IPv4 /24, IPv6 /48 — the audit chain's rule, founder
                question 12; the exact address lives only in auth.session) and the browser's user agent (≤ 512);
     · which session, by its sha256 (`esign-session/v1:<session id>`) — never the id, which is a bearer secret;
     · when the person last proved it was them: the session's step-up instant (`AppSession.stepUpAt`: the password,
                and the code when two-step is on);
     · what they agreed to: the consent words by key and sha256 (`ESIGN_CONSENT` unless the act names its own), and the
                document sha256 they were shown (`documentSha256`; core.esign_sign refuses a mismatch).

   THE WORDS A SCREEN SHOWED. A signing screen with a tick names the tick's own words through `consentWordsOf`: the
   message key of the label and the language the form posted, read straight from the message files (the house rule of
   lib/transfers/confirmation-text.ts: an action's words must not depend on which request asked; `next/root-params`
   is unavailable inside a server action, so the form carries the locale, as the onboarding and buyer forms do). The
   key stored is `<namespace>.<path>@<locale>` — the same sentence in two languages is two keys, each with its own
   sha256 — and a personal account's own text (lib/auth/personal-texts.ts `bindingTextKey`) is its own key too. A
   screen with no tick (the document page's Sign button, the ask sheet, the broker statement) signs under
   `ESIGN_CONSENT`, the general words of a first-party signature.

   `signingActOf(session, role, opts)` builds it from an `AppSession` or anything carrying the same fields (the
   transfers' `Actor` — lib/actions/transfers/core/signing.ts). The user agent comes from the request's headers when the
   caller does not pass one, and is null outside a request (a job, the seed, a test). Pure apart from that header read;
   tests/unit/auth/signing-act.test.ts. */
import { createHash } from 'node:crypto'

import { EsignRefusedError } from '@/adapters/errors'
import type { IsoZ, SigningAct, SigningRole } from '@/adapters/types'
import { coarsenIp } from '@/lib/auth/client-ip'

export type { SigningAct, SigningRole }

/** The consent words a first-party signature is given under, by default. The key is what core.esign_signature stores;
 *  the sha256 is over these exact words, so a later change of wording is a new key, never a silent edit. */
export const ESIGN_CONSENT = {
  key: 'esign.consent.first_party.v1',
  text:
    'I sign this document electronically, as myself, in my own signed-in session. I have read it as shown. ' +
    'My signature records the document’s SHA-256 fingerprint, the time, the organisation I sign for, ' +
    'the network and browser I sign from, and when I last confirmed it was me.',
} as const

/** A consent key: `esign.consent.first_party.v1`, or a message key with its locale, `market-seller.sell.act.confirmPersonal@tr`
 *  (the same shape core.esign_signature checks, migration 0053). */
const CONSENT_KEY = /^[a-zA-Z][a-zA-Z0-9_.@-]{2,119}$/
const SHA256 = /^[0-9a-f]{64}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const USER_AGENT_MAX = 512

export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** The session, as far as a signature needs it. `AppSession` satisfies it; so does the transfers' `Actor` mapped by
 *  lib/actions/transfers/core/signing.ts. */
export interface SigningSession {
  userId: string | null
  /** The active organisation (`AppSession.organizationId`). */
  organizationId?: string | null
  ip?: string | null
  sessionId?: string | null
  /** Wall-clock ISO instant of the last confirmation (`AppSession.stepUpAt`). */
  stepUpAt?: string | null
  /** The administrator's id when the session is an impersonation: such a session signs nothing. */
  impersonatedBy?: string | null
  userAgent?: string | null
}

export interface SigningActOptions {
  /** The document sha256 the person was shown (refused by core.esign_sign when it is not the envelope's). */
  documentSha256?: string
  /** The act's own consent words, when the screen showed others than `ESIGN_CONSENT` (`consentWordsOf`). */
  consent?: ConsentWords
  /** The browser's user agent; read from the request's headers when absent. */
  userAgent?: string | null
}

export type ConsentWords = { key: string; text: string }
export type ConsentLocale = 'en' | 'tr'

/** One message namespace in both languages, as the call site imports it (`messages/<locale>/<namespace>.json`). */
export type ConsentCatalogue = { namespace: string; en: unknown; tr: unknown }

/** The value under a dotted path in a message tree, when it is a string. */
function messageAt(tree: unknown, path: string): string | null {
  let node: unknown = tree
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object' || !Object.prototype.hasOwnProperty.call(node, part)) return null
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : null
}

/** The consent words a screen showed — its tick label — by FULL message key (`<namespace>.<path>`, the key the page
 *  rendered, a personal text's included) in the language the form posted. `values` fills the label's simple `{name}`
 *  arguments with what the screen showed (an organisation's name); a placeholder left unfilled, or a key the
 *  catalogue does not hold, is refused `invalid` before anything is written — the record names words nobody saw
 *  otherwise. Pure: the catalogue is the call site's static import. */
export function consentWordsOf(catalogue: ConsentCatalogue, fullKey: string, locale: ConsentLocale, values: Readonly<Record<string, string>> = {}): ConsentWords {
  const prefix = `${catalogue.namespace}.`
  if (!fullKey.startsWith(prefix)) throw new EsignRefusedError('invalid', `consent key ${fullKey} is not in ${catalogue.namespace}`)
  const lang: ConsentLocale = locale === 'tr' ? 'tr' : 'en'
  const template = messageAt(catalogue[lang], fullKey.slice(prefix.length))
  if (template === null) throw new EsignRefusedError('invalid', `no consent words under ${fullKey} (${lang})`)
  let text = template
  for (const [name, value] of Object.entries(values)) text = text.split(`{${name}}`).join(value)
  if (/\{[A-Za-z_][A-Za-z0-9_]*\}/.test(text)) throw new EsignRefusedError('invalid', `consent words ${fullKey} leave an argument unfilled`)
  const key = `${fullKey}@${lang}`
  if (!CONSENT_KEY.test(key) || text.trim() === '') throw new EsignRefusedError('invalid', 'consent words')
  return { key, text: text.normalize('NFC') }
}

/** sha256 of a session id, under its own label — never the id itself. */
export function sessionSha256(sessionId: string): string {
  return sha256Text(`esign-session/v1:${sessionId}`)
}

/** The request's user agent, trimmed to `USER_AGENT_MAX`; null outside a request (a job, the seed, a test). */
export async function requestUserAgent(): Promise<string | null> {
  try {
    const { headers } = await import('next/headers')
    const ua = (await headers()).get('user-agent')
    return clampUserAgent(ua)
  } catch {
    return null
  }
}

export function clampUserAgent(ua: string | null | undefined): string | null {
  if (typeof ua !== 'string') return null
  // Control characters out; one line.
  const clean = ua.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()
  return clean === '' ? null : clean.slice(0, USER_AGENT_MAX)
}

/** A wall-clock ISO instant, or null when it is not one (a missing stamp only makes the record poorer, never wrong). */
function isoOrNull(v: string | null | undefined): IsoZ | null {
  if (typeof v !== 'string' || v === '') return null
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(v) ? v : null
}

/** The act from what the session already knows, plus the request's user agent. Throws EsignRefusedError
 *  (`impersonation_refused`, `not_the_signer`, `invalid`) before anything is written. */
export async function signingActOf(session: SigningSession, role: SigningRole, opts: SigningActOptions = {}): Promise<SigningAct> {
  const userAgent = opts.userAgent !== undefined ? clampUserAgent(opts.userAgent) : session.userAgent !== undefined ? clampUserAgent(session.userAgent) : await requestUserAgent()
  return buildSigningAct(session, role, { ...opts, userAgent })
}

/** `signingActOf` without the header read — the pure core (the unit test's subject). */
export function buildSigningAct(session: SigningSession, role: SigningRole, opts: SigningActOptions = {}): SigningAct {
  if ((session.impersonatedBy ?? null) !== null) throw new EsignRefusedError('impersonation_refused', 'an impersonated session signs nothing')
  if (!session.userId || !UUID.test(session.userId)) throw new EsignRefusedError('not_the_signer', 'a signature needs the signed-in person')
  if (role !== 'signer' && role !== 'countersigner') throw new EsignRefusedError('invalid', 'role')
  const consent = opts.consent ?? ESIGN_CONSENT
  if (!CONSENT_KEY.test(consent.key) || consent.text.trim() === '') throw new EsignRefusedError('invalid', 'consent words')
  const documentSha256 = opts.documentSha256?.trim().toLowerCase()
  if (documentSha256 !== undefined && !SHA256.test(documentSha256)) throw new EsignRefusedError('invalid', 'document sha256')
  const tenantId = session.organizationId && UUID.test(session.organizationId) ? session.organizationId : null
  return {
    userId: session.userId,
    role,
    tenantId,
    ip: coarsenIp(session.ip ?? null),
    userAgent: clampUserAgent(opts.userAgent ?? null),
    sessionSha256: session.sessionId ? sessionSha256(session.sessionId) : null,
    mfaAt: isoOrNull(session.stepUpAt),
    consentTextKey: consent.key,
    consentTextSha256: sha256Text(consent.text),
    ...(documentSha256 !== undefined ? { documentSha256 } : {}),
  }
}
