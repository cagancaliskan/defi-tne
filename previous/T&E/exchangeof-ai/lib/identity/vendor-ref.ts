/* The identity vendor's reference for a case, as the app stores it (Round 4 · Part 3 · Stage A, lane L4; migration 0916;
   ADR-0017 §3 decision 6).

   A check's `vendor_ref` (and a video check's `video_liveness_ref`, a waitlist entry's representative refs) is
   `<source>:<id>` — `sumsub:<applicantId>` once Sumsub holds the case, `mock:<caseId>` while the mock does — so a
   reference is never read by the wrong vendor: a mock case left on a database after the switch to Sumsub is skipped,
   not sent to Sumsub as an applicant id. A reference with no prefix (written before this lane) is the mock's. Pure. */
import { isMock, type AdapterName } from '@/adapters/select'

export type IdentitySource = 'mock' | 'sumsub'
type Env = Readonly<Record<string, string | undefined>>

/** Which vendor answers an identity adapter in this process. */
export function identitySource(adapter: Extract<AdapterName, 'KYB' | 'LIVENESS' | 'SANCTIONS'>, env: Env = process.env): IdentitySource {
  return isMock(adapter, env) ? 'mock' : 'sumsub'
}

export function vendorRef(source: IdentitySource, id: string): string {
  return `${source}:${id}`
}

/** `{ source, id }` for a stored reference, or null for none. An unprefixed reference is the mock's (pre-0916). */
export function parseVendorRef(ref: string | null | undefined): { source: IdentitySource; id: string } | null {
  const v = (ref ?? '').trim()
  if (!v) return null
  const m = /^(mock|sumsub):(.+)$/.exec(v)
  if (m) return { source: m[1] as IdentitySource, id: m[2]! }
  // The pre-0916 company literal `mock-kyb:<tenant>:<tier>` named no case the vendor ever opened.
  if (v.startsWith('mock-kyb:')) return null
  return { source: 'mock', id: v }
}

/** The vendor id inside a reference, but only when the vendor answering now is the one that holds it. */
export function ownRef(ref: string | null | undefined, adapter: Extract<AdapterName, 'KYB' | 'LIVENESS' | 'SANCTIONS'>, env: Env = process.env): string | null {
  const p = parseVendorRef(ref)
  return p && p.source === identitySource(adapter, env) ? p.id : null
}
