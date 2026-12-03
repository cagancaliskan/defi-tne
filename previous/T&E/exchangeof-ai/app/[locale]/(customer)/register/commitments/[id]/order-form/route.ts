/* GET /[locale]/register/commitments/[id]/order-form — one commitment's Order Form, read back by its
   own organisation (B1-S N-3; SECURITY-R2 SEC2-021, hand-off H-13). The handler is
   lib/queries/register/order-form.ts: the register area and its read rule, `register.read`, the
   stored sha256 checked again, a REQUIRED `register.document.read` row before the bytes, and an
   attachment that is never cached or sniffed. This file only mounts it. */
export { GET } from '@/lib/queries/register/order-form'

export const runtime = 'nodejs'
