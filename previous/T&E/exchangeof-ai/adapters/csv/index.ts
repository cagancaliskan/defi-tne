/* CSV_ADAPTERS — the registry keyed by adapter id (16 §5.2's own names). No auto-detection
   anywhere: "Adapter selection is manual... No sniffing, no auto-detect — guessing wrong
   about which column is cost is exactly the failure you cannot detect downstream." A
   caller (the register area's `/register/sources/csv` upload flow, `pnpm te ...`, or
   `adapters/index.ts`'s bundle assembly) picks the id explicitly; this file only
   assembles the map. */
import { anthropicConsoleCsv } from './anthropic-console'
import { awsCurV2 } from './aws-cur'
import { azureCostManagementExport } from './azure-cm'
import { gcpBillingExportCsv } from './gcp-billing'
import { liteLlmSpendLogs } from './litellm-spend-logs'
import { openAiUsageExport } from './openai-usage'
import { openRouterActivity } from './openrouter-activity'
import { passthroughCsv } from './passthrough'
import type { CsvAdapter } from './types'

export const CSV_ADAPTERS: Record<string, CsvAdapter> = {
  anthropic_console_csv: anthropicConsoleCsv,
  openai_usage_export: openAiUsageExport,
  azure_cost_management_export: azureCostManagementExport,
  aws_cur_v2: awsCurV2,
  gcp_billing_export_csv: gcpBillingExportCsv,
  // Gateways (debt-register row 8): the gateway is `provider`, the upstream `served_provider`.
  litellm_spend_logs: liteLlmSpendLogs,
  openrouter_activity: openRouterActivity,
  passthrough: passthroughCsv,
}

export type CsvAdapterId = keyof typeof CSV_ADAPTERS

export * from './types'
export { anthropicConsoleCsv, awsCurV2, azureCostManagementExport, gcpBillingExportCsv, liteLlmSpendLogs, openAiUsageExport, openRouterActivity, passthroughCsv }
