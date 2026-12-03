#!/usr/bin/env bash
# Sends every secret from ~/.exchangeofai/staging.env to Vercel and GitHub (go-live steps 6 and 8). The founder runs it once,
# after work/prod/neon-urls.sh. It prints names and verdicts only, never a value. Safe to run again: Vercel variables are
# overwritten, the bypass secret and the GitHub token are made only when they are not there yet.
#
#   Vercel (project tn-e/exchangeof-ai, Production, type Config — the runbook's rule):
#     DATABASE_URL, DATABASE_AUTH_URL, DB_PASSWORD_APP_{LOGIN,AUTH,MIGRATOR},
#     BETTER_AUTH_SECRET, REPORT_TOKEN_PEPPER, CRON_SECRET, UBO_NAME_KEY
#   Vercel Protection Bypass for Automation: a 32-character secret made here, registered through the Vercel API, and kept in
#     the private file as VERCEL_AUTOMATION_BYPASS_SECRET (move it to the password manager with the rest).
#   Vercel token "github-deploy": made through the Vercel API and sent straight to GitHub; it is stored nowhere else.
#   GitHub repository secrets (cagancaliskan/TnE): VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID, DATABASE_MIGRATOR_URL,
#     DATABASE_ADMIN_URL, DB_PASSWORD_APP_{LOGIN,AUTH,MIGRATOR}, VERCEL_AUTOMATION_BYPASS_SECRET
#   GitHub repository variable: BETTER_AUTH_URL=https://exchangeof.ai
set -euo pipefail
FILE="$HOME/.exchangeofai/staging.env"
REPO_DIR="/Users/cagancaliskan/Desktop/T&E/exchangeof-ai"
GH_REPO="cagancaliskan/TnE"
APP_URL="https://exchangeof.ai"
VERCEL=(pnpm dlx vercel@63.1.2)

[ -f "$FILE" ] || { echo "No $FILE. Nothing was sent."; exit 1; }
cd "$REPO_DIR"
[ -f .vercel/project.json ] || { echo "No .vercel/project.json in the repository. Nothing was sent."; exit 1; }

set -a
# shellcheck disable=SC1090
. "$FILE"
set +a

VERCEL_SECRETS=(DATABASE_URL DATABASE_AUTH_URL DB_PASSWORD_APP_LOGIN DB_PASSWORD_APP_AUTH DB_PASSWORD_APP_MIGRATOR
  BETTER_AUTH_SECRET REPORT_TOKEN_PEPPER CRON_SECRET UBO_NAME_KEY)
missing=()
for n in "${VERCEL_SECRETS[@]}" DATABASE_MIGRATOR_URL DATABASE_ADMIN_URL; do
  [ -n "${!n:-}" ] || missing+=("$n")
done
if [ ${#missing[@]} -gt 0 ]; then
  echo "Empty in $FILE: ${missing[*]}"
  echo "Run work/prod/neon-urls.sh first if the DATABASE_* lines are the empty ones. Nothing was sent."
  exit 1
fi

ORG_ID=$(node -e 'process.stdout.write(require("./.vercel/project.json").orgId)')
PROJECT_ID=$(node -e 'process.stdout.write(require("./.vercel/project.json").projectId)')

echo "1/4 Vercel variables (Production, Config)"
for n in "${VERCEL_SECRETS[@]}"; do
  if printf '%s' "${!n}" | "${VERCEL[@]}" env add "$n" production --type config --force --yes >/dev/null 2>&1; then
    echo "  ok      $n"
  else
    echo "  FAILED  $n"; exit 1
  fi
done

echo "2/4 Vercel Protection Bypass for Automation"
if [ -n "${VERCEL_AUTOMATION_BYPASS_SECRET:-}" ]; then
  echo "  ok      already made (VERCEL_AUTOMATION_BYPASS_SECRET is in the private file)"
else
  BYPASS=$(openssl rand -hex 16)
  if printf '{"generate":{"secret":"%s","note":"GitHub deploy smoke"}}' "$BYPASS" \
    | "${VERCEL[@]}" api "/v1/projects/$PROJECT_ID/protection-bypass?teamId=$ORG_ID" -X PATCH --input - --silent >/dev/null 2>&1; then
    printf 'VERCEL_AUTOMATION_BYPASS_SECRET=%s\n' "$BYPASS" >>"$FILE"
    chmod 600 "$FILE"
    VERCEL_AUTOMATION_BYPASS_SECRET=$BYPASS
    echo "  ok      made, registered on Vercel, kept in the private file"
  else
    echo "  FAILED  the Vercel API refused the bypass secret. Nothing after this step was sent."; exit 1
  fi
  unset BYPASS
fi

echo "3/4 Vercel token for GitHub"
if gh secret list -R "$GH_REPO" 2>/dev/null | grep -q '^VERCEL_TOKEN[[:space:]]'; then
  echo "  ok      GitHub already holds VERCEL_TOKEN (delete that secret on GitHub to make a new one)"
  NEW_TOKEN=""
else
  # The CLI's own sign-in may not create tokens (Vercel answers 403 "Cannot create tokens for this app"), so the founder
  # makes "github-deploy" at vercel.com/account/settings/tokens and pastes it here, hidden.
  printf '  Paste the Vercel token "github-deploy" (it stays hidden), then press Enter: '
  IFS= read -rs NEW_TOKEN
  echo
  NEW_TOKEN=$(printf '%s' "$NEW_TOKEN" | tr -d '[:space:]')
  [ -n "$NEW_TOKEN" ] || { echo "  FAILED  nothing was pasted. Nothing after this step was sent."; exit 1; }
  code=$(printf 'Authorization: Bearer %s\n' "$NEW_TOKEN" | curl -s -o /dev/null -w '%{http_code}' -H @- https://api.vercel.com/v2/user || true)
  [ "$code" = "200" ] || { echo "  FAILED  Vercel does not accept that token (HTTP $code). Nothing after this step was sent."; exit 1; }
  echo "  ok      Vercel accepts the token"
fi

echo "4/4 GitHub ($GH_REPO)"
put() { if printf '%s' "$2" | gh secret set "$1" -R "$GH_REPO" >/dev/null 2>&1; then echo "  ok      $1"; else echo "  FAILED  $1"; exit 1; fi; }
[ -n "$NEW_TOKEN" ] && put VERCEL_TOKEN "$NEW_TOKEN"
unset NEW_TOKEN
put VERCEL_ORG_ID "$ORG_ID"
put VERCEL_PROJECT_ID "$PROJECT_ID"
put DATABASE_MIGRATOR_URL "$DATABASE_MIGRATOR_URL"
put DATABASE_ADMIN_URL "$DATABASE_ADMIN_URL"
put DB_PASSWORD_APP_LOGIN "$DB_PASSWORD_APP_LOGIN"
put DB_PASSWORD_APP_AUTH "$DB_PASSWORD_APP_AUTH"
put DB_PASSWORD_APP_MIGRATOR "$DB_PASSWORD_APP_MIGRATOR"
put VERCEL_AUTOMATION_BYPASS_SECRET "$VERCEL_AUTOMATION_BYPASS_SECRET"
if gh variable set BETTER_AUTH_URL -R "$GH_REPO" -b "$APP_URL" >/dev/null 2>&1; then echo "  ok      BETTER_AUTH_URL (variable)"; else echo "  FAILED  BETTER_AUTH_URL"; exit 1; fi

echo "Done. Every secret is on Vercel and GitHub; no value was printed."
