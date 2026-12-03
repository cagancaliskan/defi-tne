/* POST /[locale]/register/commitments/order-form — the Order Form upload (B1-S N-3; BUILD-SPEC-W3-7
   V4; SECURITY-R2 SEC2-021, hand-off H-13). The handler is lib/actions/register/order-form-handler.ts:
   the session and `register.commitment.write` before a byte of the body, a streamed size cap, the
   PDF by its own bytes, one audited `core.document`. This file only mounts it. */
export { POST } from '@/lib/actions/register/order-form-handler'

export const runtime = 'nodejs'
