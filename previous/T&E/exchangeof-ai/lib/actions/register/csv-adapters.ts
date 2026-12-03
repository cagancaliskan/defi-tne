/* The CSV adapters the upload form offers, with the header each declares (16 §5.2; check 1).
   The two gateway adapters (LiteLLM spend logs, OpenRouter activity; debt-register row 8) sit
   before `passthrough`, which stays last.
   Kept out of the `"use server"` module, which may export only async functions. */
import { HEADER as ANTHROPIC_HEADER } from '@/adapters/csv/anthropic-console'
import { HEADER as AWS_HEADER } from '@/adapters/csv/aws-cur'
import { HEADER as AZURE_HEADER } from '@/adapters/csv/azure-cm'
import { HEADER as GCP_HEADER } from '@/adapters/csv/gcp-billing'
import { HEADER as LITELLM_HEADER } from '@/adapters/csv/litellm-spend-logs'
import { HEADER as OPENAI_HEADER } from '@/adapters/csv/openai-usage'
import { HEADER as OPENROUTER_HEADER } from '@/adapters/csv/openrouter-activity'
import { HEADER as PASSTHROUGH_HEADER } from '@/adapters/csv/passthrough'
import type { ValidationCheck } from '@/domain/ingest'

export const CSV_ADAPTER_HEADERS = {
  anthropic_console_csv: ANTHROPIC_HEADER,
  openai_usage_export: OPENAI_HEADER,
  azure_cost_management_export: AZURE_HEADER,
  aws_cur_v2: AWS_HEADER,
  gcp_billing_export_csv: GCP_HEADER,
  litellm_spend_logs: LITELLM_HEADER,
  openrouter_activity: OPENROUTER_HEADER,
  passthrough: PASSTHROUGH_HEADER,
} as const satisfies Record<string, readonly string[]>

export const CSV_ADAPTER_IDS = Object.keys(CSV_ADAPTER_HEADERS) as (keyof typeof CSV_ADAPTER_HEADERS)[]

export type CsvResult = {
  step: 'validate' | 'load'
  adapter: string
  storageKey: string
  sha256: string
  rowsIn: number
  blocked: boolean
  checks: ValidationCheck[]
  warnings: string[]
  runId?: string | null
  rowsNew?: number
  costDelta?: string
  currency?: string
  status?: string
}
