'use server'
/* Server Actions: the exits of 20 §3 — withdraw (free at listed; the buyer's documented
   costs after a match), expire, failed execution. */
import { z } from 'zod'
import { expire, failExecution, withdrawListing, withdrawSlice } from './core/exits'
import { runForm } from './form'
import type { TransferState } from './state'

type Out = Record<string, string | number | boolean | null>
const uuid = z.string().uuid()
const key = z.string().min(8)

const Withdraw = z.object({ idempotencyKey: key, kind: z.enum(['listing', 'slice']), id: uuid })

export async function withdrawAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(Withdraw, form, (i, actor) =>
    i.kind === 'listing' ? withdrawListing({ listingId: i.id }, actor) : withdrawSlice({ sliceId: i.id }, actor),
  )
}

const Expire = z.object({ idempotencyKey: key, kind: z.enum(['listing', 'slice']), id: uuid })

export async function expireAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(Expire, form, (i, actor) => expire(i, actor))
}

const FailExecution = z.object({ idempotencyKey: key, sliceId: uuid })

export async function failExecutionAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(FailExecution, form, (i, actor) => failExecution(i, actor))
}
