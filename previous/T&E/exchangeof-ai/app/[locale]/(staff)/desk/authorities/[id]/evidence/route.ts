/* GET /[locale]/desk/authorities/[id]/evidence — one unverified consent authority's channel
   evidence, for the person who confirms it (SECURITY-R2 SEC2-003, hand-off H-7). The handler is
   lib/actions/desk/authority-evidence-handler.ts: the desk area and its read rule
   (`desk.authority.confirm`), then `authorityEvidence` — unverified entries only, the bytes
   re-hashed, a REQUIRED `desk.authorities.evidence_read` row before they leave. This file only
   mounts it. */
export { GET } from '@/lib/actions/desk/authority-evidence-handler'

export const runtime = 'nodejs'
