'use server'
/* Server Actions: settlement, refunds and fees (Invariant 2; 20 §6; 05 §4.4). */
import { z } from 'zod'
import { refund, settle } from './core/settlement'
import { runForm } from './form'
import type { TransferState } from './state'

type Out = Record<string, string | number | boolean | null>
const uuid = z.string().uuid()

const Settle = z.object({ idempotencyKey: z.string().min(8), sliceId: uuid })

/** Payout, ledger postings, fee finalisation and the separate fee invoice, then `settled`. */
export async function settleAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(Settle, form, (i, actor) => settle(i, actor))
}

const Refund = z.object({
  idempotencyKey: z.string().min(8),
  sliceId: uuid,
  reason: z.enum(['expired', 'refused', 'failed_execution', 'withdrawn']),
})

export async function refundAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(Refund, form, (i, actor) => refund(i, actor))
}
