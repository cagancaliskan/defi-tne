#!/usr/bin/env bash
# Writes the four database URLs into ~/.exchangeofai/staging.env from Neon's owner connection string (go-live step 5).
# The founder pastes the string at a hidden prompt; this prints user and host names only, never a password.
#   DATABASE_ADMIN_URL     the owner      direct
#   DATABASE_MIGRATOR_URL  app_migrator   direct   (password: DB_PASSWORD_APP_MIGRATOR from the same file)
#   DATABASE_URL           app_login      pooled   (DB_PASSWORD_APP_LOGIN)
#   DATABASE_AUTH_URL      app_auth       pooled   (DB_PASSWORD_APP_AUTH)
# The app sets sslmode=verify-full and the endpoint per role itself (lib/db/urls.ts); these carry sslmode=require.
set -euo pipefail
FILE="$HOME/.exchangeofai/staging.env"
[ -f "$FILE" ] || { echo "No $FILE. Nothing was written."; exit 1; }

printf 'Paste the connection string from Neon (it stays hidden), then press Enter: '
IFS= read -rs OWNER_URL
echo

OWNER_URL="$OWNER_URL" FILE="$FILE" node - <<'JS'
const fs = require('fs')
const file = process.env.FILE
const stop = (why) => { console.error(`${why} Nothing was written.`); process.exit(1) }

const m = (process.env.OWNER_URL || '').match(/postgres(?:ql)?:\/\/[^\s'"]+/)
if (!m) stop('That was not a postgresql:// connection string.')
let owner
try { owner = new URL(m[0]) } catch { stop('That could not be read as a URL.') }
if (!/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(owner.hostname)) stop(`The host ${owner.hostname} is not a Neon endpoint.`)
if (!owner.username) stop('The string names no user.')
if (!owner.password) stop('The string has no password in it. In Neon\'s Connect window, turn on "Show password" and copy again.')

const [first, ...rest] = owner.hostname.split('.')
const bare = first.replace(/-pooler$/, '')
const direct = [bare, ...rest].join('.')
const pooled = [`${bare}-pooler`, ...rest].join('.')
const database = decodeURIComponent(owner.pathname.replace(/^\//, '')) || 'neondb'

let text = fs.readFileSync(file, 'utf8')
const get = (k) => { const r = text.match(new RegExp(`^${k}=(.*)$`, 'm')); return r ? r[1].trim() : '' }
const build = (user, password, host) => {
  const u = new URL('postgresql://placeholder/')
  u.hostname = host
  u.username = user
  u.password = password
  u.pathname = `/${database}`
  u.searchParams.set('sslmode', 'require')
  return u.toString()
}
const need = (k) => { const v = get(k); if (!v) stop(`${k} is empty in ${file}.`); return v }

const ownerUser = decodeURIComponent(owner.username)
const urls = {
  DATABASE_ADMIN_URL: build(ownerUser, decodeURIComponent(owner.password), direct),
  DATABASE_MIGRATOR_URL: build('app_migrator', need('DB_PASSWORD_APP_MIGRATOR'), direct),
  DATABASE_URL: build('app_login', need('DB_PASSWORD_APP_LOGIN'), pooled),
  DATABASE_AUTH_URL: build('app_auth', need('DB_PASSWORD_APP_AUTH'), pooled),
}
for (const [k, v] of Object.entries(urls)) {
  const line = new RegExp(`^${k}=.*$`, 'm')
  text = line.test(text) ? text.replace(line, () => `${k}=${v}`) : `${text.replace(/\n?$/, '\n')}${k}=${v}\n`
}
fs.writeFileSync(file, text, { mode: 0o600 })
fs.chmodSync(file, 0o600)

console.log('Written to ~/.exchangeofai/staging.env (no password printed):')
console.log(`  DATABASE_ADMIN_URL     ${ownerUser} @ ${direct} / ${database}`)
console.log(`  DATABASE_MIGRATOR_URL  app_migrator @ ${direct} / ${database}`)
console.log(`  DATABASE_URL           app_login @ ${pooled} / ${database}`)
console.log(`  DATABASE_AUTH_URL      app_auth @ ${pooled} / ${database}`)
JS
unset OWNER_URL
