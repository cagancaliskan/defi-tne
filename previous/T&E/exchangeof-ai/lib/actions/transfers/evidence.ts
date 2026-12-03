'use server'
/* Server Actions: the settled-price signature, the evidence pack (20 §9) and the print
   across the barrier (ADR-03). */
import { z } from 'zod'
import { completeEvidencePack, enterPrint, signSettledPrice } from './core/evidence'
import { runForm } from './form'
import type { TransferState } from './state'

type Out = Record<string, string | number | boolean | null>
const SliceInput = z.object({ idempotencyKey: z.string().min(8), sliceId: z.string().uuid() })

export async function signSettledPriceAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(SliceInput, form, (i, actor) => signSettledPrice(i, actor))
}

export async function completeEvidencePackAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(SliceInput, form, (i, actor) => completeEvidencePack(i, actor))
}

/** Called by the index administrator's intake page (P5-F). */
export async function enterPrintAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(SliceInput, form, (i, actor) => enterPrint(i, actor))
}
