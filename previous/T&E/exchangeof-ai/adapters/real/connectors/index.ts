/* The five real connectors, as the bundle takes them (Round 4 · Part 3 · Stage A, lane L10; REAL_FACTORIES.PROVIDERS.real
   in adapters/index.ts; CONNECT LIST rows 25–29).

   Chosen by `ADAPTER_PROVIDERS=real`. Two read a pasted ADMIN key through the secret store (Anthropic, OpenAI — F5's
   GET-only allowlist); three are keyless and read the account's 0211 grant (Azure Entra consent, AWS role with an
   ExternalId, GCP Workload Identity Federation). Every network call is `AdapterNotBuiltError` until stage H (F24): the
   requests and the mappings are built, unit-tested and replayed (tests/contract/<vendor>/), the send is not wired.

   `today` is the business day (lib/clock.ts), read here once per call and handed in: nothing under the connectors reads
   a clock of its own. */
import type { ProviderKind } from '@/domain/enums'
import type { ProviderConnector, SecretStore } from '@/adapters/types'
import { clock } from '@/lib/clock'
import { createAnthropicConnector } from './anthropic'
import { createAwsConnector } from './aws'
import { createAzureConnector } from './azure'
import { createGcpConnector } from './gcp'
import { createOpenAiConnector } from './openai'

type Env = Readonly<Record<string, string | undefined>>

export function createRealConnectors(secrets: SecretStore, env: Env = process.env): Partial<Record<ProviderKind, ProviderConnector>> {
  const today = () => clock().today()
  return {
    anthropic: createAnthropicConnector({ secrets, today }),
    openai: createOpenAiConnector({ secrets, today }),
    azure_foundry: createAzureConnector({ env, today }),
    aws_bedrock: createAwsConnector({ env, today }),
    google_vertex: createGcpConnector({ env, today }),
  }
}
