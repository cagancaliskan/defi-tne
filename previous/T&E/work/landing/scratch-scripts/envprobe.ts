import { randomBytes } from 'node:crypto'
import { checkEnv, render } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/scripts/env-check'
const hex = () => randomBytes(32).toString('hex')
// Exactly the Vercel Production variables the runbook's table lists (names from the runbook; values made up here, never printed).
const adapters = ['PROVIDERS','SECRETS','KYB','SANCTIONS','DOMAIN_PROOF','LIVENESS','ESIGN','PAYMENTS','INVOICING','MAILER','PAGER','FX','BLOBS','ATTESTATION']
const env: Record<string, string> = {
  APP_ENV: 'staging',
  BETTER_AUTH_URL: 'https://example.test',
  DATABASE_URL: 'postgres://u:p@h/d', DATABASE_AUTH_URL: 'postgres://u:p@h/d',
  DB_PASSWORD_APP_LOGIN: hex(), DB_PASSWORD_APP_AUTH: hex(), DB_PASSWORD_APP_MIGRATOR: hex(),
  BETTER_AUTH_SECRET: hex(), REPORT_TOKEN_PEPPER: hex(), CRON_SECRET: hex(), UBO_NAME_KEY: hex(),
}
for (const a of adapters) env['ADAPTER_' + a] = 'mock'
const r = checkEnv(env, 'staging')
for (const line of render(r)) console.log(line)
console.log('failures:', r.failures.map((f) => f.name + ':' + f.verdict).join(', ') || 'none')
// And with the P5-style nothing extra; now drop CRON_SECRET to prove the probe can fail.
const r2 = checkEnv({ ...env, CRON_SECRET: '' }, 'staging')
console.log('probe sanity (CRON_SECRET removed):', r2.failures.map((f) => f.name + ':' + f.verdict).join(', '))
