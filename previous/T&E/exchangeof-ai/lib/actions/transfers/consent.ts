'use server'
/* Server Actions: consent (19 §5; 20 §3) and funding on consent (ADR-04). */
import { z } from 'zod'
import { recordProviderResponse, retryFunding, sendConsentRequest } from './core/consent'
import { runForm } from './form'
import type { TransferState } from './state'

type Out = Record<string, string | number | boolean | null>
const uuid = z.string().uuid()
const key = z.string().min(8)

const SendConsentRequest = z.object({
  idempotencyKey: key,
  sliceId: uuid,
  authorityId: uuid,
  letterDocId: uuid.optional(),
  scheduleDocId: uuid.optional(),
})

export async function sendConsentRequestAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(SendConsentRequest, form, (i, actor) => sendConsentRequest(i, actor))
}

const ProviderResponse = z.object({
  idempotencyKey: key,
  sliceId: uuid,
  outcome: z.enum(['consented', 'refused']),
  documentId: uuid.optional(),
  authorityUserId: uuid.optional(),
  reason: z.string().max(2000).optional(),
})

export async function recordProviderResponseAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(ProviderResponse, form, (i, actor) => recordProviderResponse(i, actor))
}

const RetryFunding = z.object({ idempotencyKey: key, sliceId: uuid })

export async function retryFundingAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(RetryFunding, form, (i, actor) => retryFunding(i, actor))
}
