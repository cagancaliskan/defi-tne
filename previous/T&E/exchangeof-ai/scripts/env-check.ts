#!/usr/bin/env tsx
/* `pnpm env:check [--tier dev|staging|production]` — which environment-variable NAMES are present and which are
   missing for the tier this process runs as (`APP_ENV`: dev, staging or production; unset means dev). Round 4 · Part 3 ·
   Stage A, lane L0; plan "PART 3", "Env var NAMES"; docs/adr/0017-round4.md §3; docs/connect-list.md.

   NAMES ONLY. The script reads a variable to learn whether it is set, whether a secret is the right size, and whether an
   adapter switch says `real`; it prints the NAME and a verdict, never a value, a length or a prefix (the adapter switch
   is printed as the word `mock` or `real` it was classified as, never the text it held). A key goes into Vercel or
   GitHub Environments or the local `.env` and nowhere else (CLAUDE.md rule 14).

   HOW A NAME IS JUDGED.
     · A group that belongs to a vendor is gated by the adapter(s) that use it: it is REQUIRED only when one of its
       adapters is `real` (`ADAPTER_<NAME>=real`), and SKIPPED while they are mocks. A name inside a group can narrow the
       gate to one adapter (`real`). `MOCK_*=1` is read as the dev-only alias for `mock`.
     · Everything else carries a requirement per tier: required, optional or unused. In dev the adapter switches may be
       absent (the default is the mock); in staging and production every `ADAPTER_*` is set explicitly, and `APP_ENV` is too.
     · A secret (`BETTER_AUTH_SECRET`, `REPORT_TOKEN_PEPPER`, `CRON_SECRET`, `UBO_NAME_KEY`) that is set but weak (shorter
       than 32 characters, or a published placeholder: lib/env/secret.ts) is reported as `weak`, which fails like a
       missing one.
     · A switch with one meaningful value (`TWO_STEP_ON_ALL_MOCK`: `off`, exactly, staging only) is `invalid` when it
       holds anything else, and `invalid` when it is set at all in a tier that refuses it (production; the boot check
       in lib/env/secret.ts refuses it there too).
     · CI-only names (the Vercel and Neon tokens) are listed and never checked here.
   Exit code 0: nothing required is missing. 1: something is missing, weak or invalid. `ENV_GROUPS` is the one table the
   names in `.env.example` and in the CONNECT LIST are checked against (tests/perimeter/env-names.test.ts). */
import { fileURLToPath } from 'node:url'

import { isWeakSecret } from '../lib/env/secret'

export const TIERS = ['dev', 'staging', 'production'] as const
export type Tier = (typeof TIERS)[number]

/** The fourteen adapters of ADR-0017 §3 decision 1, with the dev-only `MOCK_*` alias each one still reads. */
export const ADAPTERS = [
  ['ADAPTER_PROVIDERS', 'MOCK_PROVIDERS'], ['ADAPTER_SECRETS', 'MOCK_SECRET_STORE'], ['ADAPTER_KYB', 'MOCK_KYB'],
  ['ADAPTER_SANCTIONS', 'MOCK_SANCTIONS'], ['ADAPTER_DOMAIN_PROOF', 'MOCK_DOMAIN_PROOF'], ['ADAPTER_LIVENESS', 'MOCK_LIVENESS'],
  ['ADAPTER_ESIGN', 'MOCK_ESIGN'], ['ADAPTER_PAYMENTS', 'MOCK_PAYMENTS'], ['ADAPTER_INVOICING', 'MOCK_INVOICING'],
  ['ADAPTER_MAILER', 'MOCK_MAILER'], ['ADAPTER_PAGER', 'MOCK_PAGER'], ['ADAPTER_FX', 'MOCK_FX'],
  ['ADAPTER_BLOBS', 'MOCK_BLOBS'], ['ADAPTER_ATTESTATION', 'MOCK_ATTESTATION'],
] as const
export type AdapterName = (typeof ADAPTERS)[number][0]

type Req = 'required' | 'optional' | 'unused'
type PerTier = Readonly<Record<Tier, Req>>
const T = (dev: Req, staging: Req, production: Req): PerTier => ({ dev, staging, production })
const ALWAYS = T('required', 'required', 'required')
const HARDENED = T('optional', 'required', 'required')
const OPTIONAL = T('optional', 'optional', 'optional')

export type EnvName = {
  name: string
  /** Narrows the group's gate to these adapters (any of them `real` makes the name required). */
  real?: readonly AdapterName[]
  /** The per-tier requirement of an ungated name; on a gated name only `optional` counts (required when the gate is on, optional here). */
  tiers?: PerTier
  /** A floor that holds whatever the gate says (the audit archive ships to S3 in production even while documents are a mock). */
  also?: PerTier
  /** A floor that holds once any of `names` is set (the audit bucket signs with the role and seals with the documents
   *  key even while documents are a mock: adapters/real/aws/s3.ts s3Config, lib/jobs/audit.ts shipTarget). */
  whenSet?: { names: readonly string[]; tiers: PerTier }
  /** A value kept secret-sized: set but weak is a failure. */
  secret?: boolean
  /** Written as a commented line in `.env.example`: an empty value would change what existing code reads, or the name
   *  is set by hand on one project only and a copied file must never carry it. */
  commented?: boolean
  /** The one value the name may hold where it is read, compared exactly (no trim, no case): anything else is `invalid`. */
  exact?: string
  /** The tiers that refuse the name when it is set at all (lib/env/secret.ts refuses it at boot there too): `invalid`. */
  refusedIn?: readonly Tier[]
}
export type EnvGroup = {
  id: string
  title: string
  /** The founder's checklist row(s) that supply it (docs/adr/0017-round4.md §3). */
  f: string
  /** The CONNECT LIST row(s). */
  rows: string
  /** One line for `.env.example`. */
  note: string
  /** The adapter(s) whose `real` makes the group required; absent: the group is judged by `tiers`. */
  real?: readonly AdapterName[]
  tiers?: PerTier
  /** Names that only a pipeline reads (listed, never checked here). */
  ciOnly?: boolean
  names: readonly EnvName[]
}

const n = (name: string, rest: Omit<EnvName, 'name'> = {}): EnvName => ({ name, ...rest })
/** The audit bucket set in a hardened tier: the ship signs with the role and seals with the documents key. */
const AUDIT_BUCKET_SET = { names: ['S3_BUCKET_AUDIT'], tiers: T('unused', 'required', 'required') } as const

export const ENV_GROUPS: readonly EnvGroup[] = [
  {
    id: 'tier', title: 'tier', f: 'F12', rows: '2', tiers: HARDENED,
    note: 'dev | staging | production. Leave it COMMENTED in a dev .env: existing code reads `APP_ENV ?? NODE_ENV`, so an empty APP_ENV would read as a tier of its own. Set explicitly on the Vercel projects. TWO_STEP_ON_ALL_MOCK=off, exactly, turns two-step sign-in off in staging while every ADAPTER_* is mock (lib/auth/mfa.ts; the founder, 19 Oct 2026); production refuses it at boot.',
    names: [
      n('APP_ENV', { commented: true }),
      // lib/auth/mfa.ts TWO_STEP_ALL_MOCK_SWITCH / TWO_STEP_ALL_MOCK_OFF; dev ignores it (the `mfa` flag decides there).
      n('TWO_STEP_ON_ALL_MOCK', { tiers: T('unused', 'optional', 'unused'), commented: true, exact: 'off', refusedIn: ['production'] }),
    ],
  },
  {
    id: 'adapters', title: 'adapter switches', f: 'F11', rows: '1-38', tiers: HARDENED,
    note: 'mock | real, per adapter. Empty or unset is the mock in dev; staging and production set every one explicitly (a vendor not yet connected is `mock`, said out loud). MOCK_* above stays a dev-only alias.',
    names: ADAPTERS.map(([a]) => n(a)),
  },
  {
    id: 'database', title: 'database', f: 'F13', rows: '1', tiers: ALWAYS,
    note: 'Neon (aws-eu-central-1): the pooled URL for app_login and app_auth, the direct URL for the migrator and the admin owner (sslmode=verify-full). The Docker-local values at the top of this file are the dev ones.',
    names: [
      n('DATABASE_URL'), n('DATABASE_AUTH_URL'), n('DB_POOL_MAX', { tiers: OPTIONAL }),
      n('DATABASE_MIGRATOR_URL', { tiers: T('required', 'optional', 'optional') }),
      n('DATABASE_ADMIN_URL', { tiers: OPTIONAL }),
      n('DB_PASSWORD_APP_LOGIN', { tiers: HARDENED }), n('DB_PASSWORD_APP_AUTH', { tiers: HARDENED }), n('DB_PASSWORD_APP_MIGRATOR', { tiers: HARDENED }),
      n('PGHOST', { tiers: OPTIONAL, commented: true }), n('PGHOST_UNPOOLED', { tiers: OPTIONAL, commented: true }), n('PGDATABASE', { tiers: OPTIONAL, commented: true }),
    ],
  },
  {
    id: 'app-secrets', title: 'app secrets', f: 'F12', rows: '2, 5', tiers: ALWAYS,
    note: 'Each its own value, made with `openssl rand -hex 32` (32 characters or more, never a placeholder). UBO_NAME_KEY_PREVIOUS is the old key, side by side during a rotation. OUTBOX_SEAL_KEY is the dev-only key that seals outbox variables where there is no KMS.',
    names: [
      n('BETTER_AUTH_SECRET', { secret: true }), n('BETTER_AUTH_URL'), n('REPORT_TOKEN_PEPPER', { secret: true }),
      n('CRON_SECRET', { secret: true, tiers: HARDENED }), n('UBO_NAME_KEY', { secret: true }),
      n('UBO_NAME_KEY_PREVIOUS', { tiers: OPTIONAL }), n('OUTBOX_SEAL_KEY', { tiers: T('optional', 'unused', 'unused') }),
    ],
  },
  {
    id: 'aws', title: 'AWS: documents, audit archive, secret envelope', f: 'F17', rows: '3, 4, 5', real: ['ADAPTER_BLOBS', 'ADAPTER_SECRETS'],
    note: 'Reached by Vercel OIDC through a role, never a static key. S3_ENDPOINT points at MinIO in CI and local runs. The audit archive (Object Lock) ships to S3 in the hardened tiers; once S3_BUCKET_AUDIT is set it needs S3_AUDIT_RETENTION_DAYS, AWS_REGION, AWS_ROLE_ARN and KMS_KEY_ID_DOCUMENTS too.',
    names: [
      n('AWS_REGION', { also: T('unused', 'unused', 'required'), whenSet: AUDIT_BUCKET_SET }),
      n('AWS_ROLE_ARN', { also: T('unused', 'unused', 'required'), whenSet: AUDIT_BUCKET_SET }),
      n('KMS_KEY_ID_SECRETS', { real: ['ADAPTER_SECRETS'] }),
      n('KMS_KEY_ID_DOCUMENTS', { real: ['ADAPTER_BLOBS'], also: T('unused', 'unused', 'required'), whenSet: AUDIT_BUCKET_SET }),
      n('S3_BUCKET_DOCUMENTS', { real: ['ADAPTER_BLOBS'] }),
      n('S3_BUCKET_AUDIT', { real: [], also: T('unused', 'optional', 'required') }),
      n('S3_AUDIT_RETENTION_DAYS', { real: [], also: T('unused', 'optional', 'required'), whenSet: AUDIT_BUCKET_SET }),
      n('S3_ENDPOINT', { tiers: OPTIONAL }),
    ],
  },
  {
    id: 'stripe', title: 'Stripe: payments in USD, invoicing, tax', f: 'F22, F23', rows: '17, 20, 21', real: ['ADAPTER_PAYMENTS', 'ADAPTER_INVOICING'],
    note: 'Test-mode keys in staging, live keys only in production (the key-mode guard refuses the other way round). STRIPE_TAX_ENABLED is a switch for Stripe Tax.',
    names: [
      n('STRIPE_SECRET_KEY'), n('STRIPE_WEBHOOK_SECRET_PLATFORM', { real: ['ADAPTER_PAYMENTS'] }),
      n('STRIPE_WEBHOOK_SECRET_CONNECT', { real: ['ADAPTER_PAYMENTS'] }), n('STRIPE_TAX_ENABLED', { real: ['ADAPTER_INVOICING'], tiers: OPTIONAL }),
    ],
  },
  {
    id: 'iyzico', title: 'iyzico: payments in TRY', f: 'F22, F27', rows: '18, 19', real: ['ADAPTER_PAYMENTS'],
    note: 'Sandbox in staging; the live marketplace contract is F27.',
    names: [n('IYZICO_API_KEY'), n('IYZICO_SECRET_KEY'), n('IYZICO_BASE_URL')],
  },
  {
    id: 'sumsub', title: 'Sumsub: KYC, KYB, liveness, sanctions', f: 'F21, F28', rows: '12-15', real: ['ADAPTER_KYB', 'ADAPTER_LIVENESS', 'ADAPTER_SANCTIONS'],
    note: 'Hosted pages and signed webhooks only. One level name per check; the sandbox levels are set up on the F21 call. The sanctions coverage letter decides whether a fallback list is needed (CSL_API_KEY below).',
    names: [
      n('SUMSUB_APP_TOKEN'), n('SUMSUB_SECRET_KEY'), n('SUMSUB_WEBHOOK_SECRET'), n('SUMSUB_BASE_URL'),
      n('SUMSUB_LEVEL_PERSON_T1', { real: ['ADAPTER_KYB'] }), n('SUMSUB_LEVEL_PERSON_T2', { real: ['ADAPTER_KYB'] }),
      n('SUMSUB_LEVEL_COMPANY_T1', { real: ['ADAPTER_KYB'] }), n('SUMSUB_LEVEL_COMPANY_T2', { real: ['ADAPTER_KYB'] }),
      n('SUMSUB_LEVEL_COMPANY_T3', { real: ['ADAPTER_KYB'] }), n('SUMSUB_LEVEL_REPRESENTATIVE', { real: ['ADAPTER_KYB'] }),
      n('SUMSUB_LEVEL_AML_ONLY', { real: ['ADAPTER_SANCTIONS'] }),
    ],
  },
  {
    id: 'postmark', title: 'Postmark: mail', f: 'F18', rows: '6, 7, 34', real: ['ADAPTER_MAILER'],
    note: 'Transactional and broadcast streams, the webhook Basic credentials (Postmark does not sign), the sender and reply-to addresses. IYS_* names arrive with the İYS registration (F25, F31).',
    names: [
      n('POSTMARK_SERVER_TOKEN'), n('POSTMARK_STREAM_TRANSACTIONAL'), n('POSTMARK_STREAM_BROADCAST'),
      n('POSTMARK_WEBHOOK_USER'), n('POSTMARK_WEBHOOK_PASSWORD'), n('MAIL_FROM_ADDRESS'), n('MAIL_REPLY_TO'),
    ],
  },
  {
    id: 'pager', title: 'PagerDuty and the email fallback', f: 'F19, F20', rows: '9, 10',
    note: 'PagerDuty Events v2 routing key for Sev-1 and Sev-2 (adapter PAGER). OPS_ALERT_TO is the email fallback and is required in production. A Slack webhook URL is a per-tenant secret in the secret store, never an environment variable.',
    names: [n('PAGERDUTY_ROUTING_KEY', { real: ['ADAPTER_PAGER'] }), n('OPS_ALERT_TO', { tiers: T('optional', 'optional', 'required') })],
  },
  {
    id: 'parasut', title: 'Paraşüt: TR e-Fatura and e-Arşiv', f: 'F9, F23, F30', rows: '22', real: ['ADAPTER_INVOICING'],
    note: 'OAuth2 client and the company; a Paraşüt test company in staging.',
    names: [n('PARASUT_CLIENT_ID'), n('PARASUT_CLIENT_SECRET'), n('PARASUT_USERNAME'), n('PARASUT_PASSWORD'), n('PARASUT_COMPANY_ID'), n('PARASUT_BASE_URL')],
  },
  {
    id: 'fx', title: 'FX of record', f: 'F10', rows: '11', real: ['ADAPTER_FX'],
    note: 'The accountant picks the TCMB rate side and day (F10); the ECB cross-check tolerance is a percentage. All four are optional: unset means tcmb, buying, same_day and 1.5 (words: FX_RECORD_KIND buying | selling | banknote_buying | banknote_selling; FX_RECORD_DAY same_day | previous_day).',
    names: [n('FX_RECORD_SOURCE', { tiers: OPTIONAL }), n('FX_RECORD_KIND', { tiers: OPTIONAL }), n('FX_RECORD_DAY', { tiers: OPTIONAL }), n('FX_CROSSCHECK_TOLERANCE_PCT', { tiers: OPTIONAL })],
  },
  {
    id: 'connectors', title: 'T&E\'s own connector apps (Azure, AWS, GCP)', f: 'F24', rows: '27, 28, 29', real: ['ADAPTER_PROVIDERS'],
    note: 'Keyless for the customer: Entra admin consent, an AWS role with an ExternalId, a GCP grant through Workload Identity Federation. These name T&E\'s own app and service account. The Anthropic and OpenAI admin keys are NEVER environment variables: they go into the secret store (F5).',
    names: [
      n('AZURE_CONNECTOR_CLIENT_ID'), n('AZURE_CONNECTOR_CLIENT_SECRET'), n('AWS_CONNECTOR_ROLE_ARN'),
      n('GCP_WORKLOAD_IDENTITY_PROVIDER'), n('GCP_CONNECTOR_SERVICE_ACCOUNT'), n('GCP_BILLING_QUERY_PROJECT'),
    ],
  },
  {
    id: 'sentry', title: 'Sentry', f: 'F15, F16', rows: '35', tiers: T('optional', 'optional', 'required'),
    note: 'Server-only, Node runtime; a Better Stack or Axiom log drain is configured on Vercel, not here.',
    names: [n('SENTRY_DSN')],
  },
  {
    id: 'fallback', title: 'Fallback sanctions list and qualified e-signature (only if needed)', f: 'F21, F31', rows: '16, 24', tiers: OPTIONAL,
    note: 'CSL_API_KEY only if Sumsub\'s coverage letter leaves a gap; ESIGN_QUALIFIED_KINDS stays empty until counsel names the document kinds.',
    names: [n('CSL_API_KEY'), n('ESIGN_QUALIFIED_KINDS')],
  },
  {
    id: 'ci', title: 'CI only: Vercel and Neon', f: 'F11, F12, F13', rows: '1, 2', ciOnly: true,
    note: 'GitHub Environments (staging, production) hold these; they are never in a runtime environment and `pnpm env:check` does not check them.',
    names: [n('VERCEL_TOKEN'), n('VERCEL_ORG_ID'), n('VERCEL_PROJECT_ID'), n('NEON_API_KEY')],
  },
]

/** Every name the table knows, once. */
export const ALL_NAMES: readonly string[] = [...new Set(ENV_GROUPS.flatMap((g) => g.names.map((x) => x.name)))]

export type Verdict = 'ok' | 'missing' | 'weak' | 'invalid' | 'optional-missing' | 'skipped' | 'unused' | 'ci'
export type Row = { group: string; name: string; verdict: Verdict }
export type AdapterMode = 'mock' | 'real' | 'first_party' | 'qualified' | 'unset' | 'invalid'
export type Report = { tier: Tier; tierNote: string | null; adapters: Record<AdapterName, AdapterMode>; rows: Row[]; failures: Row[] }

type Env = Readonly<Record<string, string | undefined>>
const RANK: Readonly<Record<Req, number>> = { unused: 0, optional: 1, required: 2 }
const present = (env: Env, name: string) => (env[name] ?? '').trim().length > 0

/** How an adapter is set in this environment, as a word: never the text that was set. */
function adapterMode(env: Env, tier: Tier, adapter: AdapterName, alias: string): AdapterMode {
  const v = (env[adapter] ?? '').trim().toLowerCase()
  // e-signature is the one switch with its own vocabulary (ADR-0017 §3 decision 8, deviation 7): there is no vendor to be
  // `real` about. `first_party` is the DB-only signer and needs no vendor names; `qualified` gates a qualified-vendor group.
  if (adapter === 'ADAPTER_ESIGN' && (v === 'first_party' || v === 'qualified')) return v
  if (v === 'real') return adapter === 'ADAPTER_ESIGN' ? 'invalid' : 'real'
  // production drops the mock schema: adapters/select.ts refuses a `mock` there at call time (mock_in_production), so
  // this is where it is caught before the deploy.
  if (v === 'mock') return tier === 'production' ? 'invalid' : 'mock'
  if (v !== '') return 'invalid'
  if (tier === 'dev' && (env[alias] ?? '').trim() === '1') return 'mock' // the dev-only alias: staging and production name every switch
  return 'unset'
}

/** The tier this check judges. Read like lib/env/app-env.ts reads it (trimmed, lower-cased), except that a word which is
 *  none of the three is NOT quietly dev: the runtime would read it as production on a deployment (`APP_ENV=prod`), so
 *  here it is a failure on the `APP_ENV` row (`badAppEnv`) and the rest is judged as dev. */
export function tierOf(env: Env, override?: string): { tier: Tier; note: string | null; badAppEnv: boolean } {
  const fromEnv = (env.APP_ENV ?? '').trim().toLowerCase()
  const badAppEnv = fromEnv !== '' && !(TIERS as readonly string[]).includes(fromEnv)
  const raw = (override ?? env.APP_ENV ?? '').trim().toLowerCase()
  if (raw === '') return { tier: 'dev', note: 'APP_ENV is not set, so this is the dev tier', badAppEnv }
  if ((TIERS as readonly string[]).includes(raw)) return { tier: raw as Tier, note: badAppEnv ? 'APP_ENV is set but is not dev, staging or production' : null, badAppEnv }
  return { tier: 'dev', note: 'APP_ENV is set but is not dev, staging or production; judged as dev, and it fails', badAppEnv }
}

export function checkEnv(env: Env, tierOverride?: string): Report {
  const { tier, note, badAppEnv } = tierOf(env, tierOverride)
  const adapters = Object.fromEntries(ADAPTERS.map(([a, alias]) => [a, adapterMode(env, tier, a, alias)])) as Report['adapters']
  const anyReal = (list: readonly AdapterName[]) => list.some((a) => adapters[a] === 'real' || adapters[a] === 'qualified')
  const rows: Row[] = []

  for (const g of ENV_GROUPS) {
    for (const e of g.names) {
      const push = (verdict: Verdict) => rows.push({ group: g.id, name: e.name, verdict })
      if (g.ciOnly) { push('ci'); continue }

      // a vendor name is required exactly when one of its adapters is real; anything else is judged by its tier
      const gate = e.real ?? g.real
      let req: Req = gate
        ? (anyReal(gate) ? (e.tiers?.[tier] === 'optional' ? 'optional' : 'required') : 'unused')
        : (e.tiers ?? g.tiers ?? ALWAYS)[tier]
      if (e.also && RANK[e.also[tier]] > RANK[req]) req = e.also[tier]
      if (e.whenSet && e.whenSet.names.some((x) => present(env, x)) && RANK[e.whenSet.tiers[tier]] > RANK[req]) req = e.whenSet.tiers[tier]
      // set at all in a tier that refuses it: invalid, whatever its requirement (checked before `unused` skips the name)
      if (e.refusedIn?.includes(tier) && (env[e.name] ?? '') !== '') { push('invalid'); continue }
      if (req === 'unused') { push(gate ? 'skipped' : 'unused'); continue }

      if (e.name === 'APP_ENV' && badAppEnv) { push('invalid'); continue }

      if (g.id === 'adapters') {
        const mode = adapters[e.name as AdapterName]
        if (mode === 'invalid') { push('invalid'); continue }
        if (mode === 'unset') { push(req === 'required' ? 'missing' : 'optional-missing'); continue }
        push('ok')
        continue
      }
      if (!present(env, e.name)) { push(req === 'required' ? 'missing' : 'optional-missing'); continue }
      if (e.secret && isWeakSecret(env[e.name])) { push(req === 'required' ? 'weak' : 'optional-missing'); continue }
      if (e.exact !== undefined && env[e.name] !== e.exact) { push('invalid'); continue }
      push('ok')
    }
  }
  return { tier, tierNote: note, adapters, rows, failures: rows.filter((r) => r.verdict === 'missing' || r.verdict === 'weak' || r.verdict === 'invalid') }
}

/** The printed report: group by group, names and verdicts only. */
export function render(report: Report): string[] {
  const out: string[] = []
  out.push(`  env:check · tier ${report.tier}${report.tierNote ? ` (${report.tierNote})` : ''}`)
  const reals = ADAPTERS.map(([a]) => a).filter((a) => ['real', 'first_party', 'qualified'].includes(report.adapters[a]))
  out.push(`  adapters: ${reals.length} real${reals.length ? ` (${reals.join(', ')})` : ''}, the rest mock or unset`)
  for (const g of ENV_GROUPS) {
    const mine = report.rows.filter((r) => r.group === g.id)
    const count = (v: Verdict) => mine.filter((r) => r.verdict === v).length
    if (g.ciOnly) { out.push(`  ci       ${g.id.padEnd(11)} ${mine.length} name(s), checked by the pipeline, not here`); continue }
    if (mine.every((r) => r.verdict === 'skipped')) { out.push(`  skip     ${g.id.padEnd(11)} ${g.real?.join(' / ')} not real`); continue }
    const bad = mine.filter((r) => r.verdict === 'missing' || r.verdict === 'weak' || r.verdict === 'invalid')
    const opt = mine.filter((r) => r.verdict === 'optional-missing')
    const set = count('ok')
    const head = bad.length ? 'MISSING ' : 'ok      '
    out.push(`  ${head} ${g.id.padEnd(11)} ${set} set${bad.length ? `, ${bad.length} to fix` : ''}${opt.length ? `, ${opt.length} optional unset` : ''}`)
    for (const r of bad) out.push(`             ${r.verdict === 'missing' ? 'missing' : r.verdict}: ${r.name}`)
    if (opt.length) out.push(`             optional, not set: ${opt.map((r) => r.name).join(', ')}`)
  }
  out.push(report.failures.length
    ? `  env:check: ${report.failures.length} name(s) missing, weak or invalid for the ${report.tier} tier`
    : `  env:check: nothing required is missing for the ${report.tier} tier`)
  return out
}

async function main() {
  await import('dotenv/config')
  const argv = process.argv.slice(2)
  const at = argv.indexOf('--tier')
  const override = at >= 0 ? argv[at + 1]?.trim().toLowerCase() : undefined
  if (override !== undefined && !(TIERS as readonly string[]).includes(override)) throw new Error('usage: pnpm env:check [--tier dev|staging|production]')
  const report = checkEnv(process.env, override)
  for (const line of render(report)) console.log(line)
  if (report.failures.length) process.exitCode = 1
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : 'env:check failed')
    process.exit(1)
  })
}
