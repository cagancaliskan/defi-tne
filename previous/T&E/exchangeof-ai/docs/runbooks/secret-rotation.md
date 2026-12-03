# Secret rotation — the app's own four secrets, and the database role passwords

For a scheduled rotation, a departing person who saw a value, or a suspected leak (then `incident.md` first). Written in
Round 4 · Part 3 · Stage A (lane L8, 12 Oct 2026; plan "PART 3": "app secret rotation ×4 (`UBO_NAME_KEY_PREVIOUS` side by
side)"). Every new value is made with `openssl rand -hex 32`, pasted straight into Vercel or the GitHub Environment, and
never into a file, a ticket or chat. `pnpm env:check --tier <tier>` confirms the NAMES afterwards.

Vercel applies a changed variable to the NEXT deployment: after each change, redeploy the current commit (Vercel →
Deployments → the current one → Redeploy) and run the smoke (`deploy.md`).

## The four app secrets

| Secret | What it signs or keys | What rotating it does |
|---|---|---|
| `BETTER_AUTH_SECRET` | session cookies and verification tokens | every person is signed out and every open reset or invitation link stops working: tell them first |
| `REPORT_TOKEN_PEPPER` | the hash of every report link token | every report link already sent stops opening; people ask for a new one |
| `CRON_SECRET` | the bearer the clock Worker (`ops/clock-worker`) and Vercel's one daily cron present to `/api/jobs/*` | change it on Vercel and redeploy, AND run `npx wrangler secret put CRON_SECRET` in `ops/clock-worker` with the same value — else every Worker call answers 401 while the daily Vercel cron hides it |
| `UBO_NAME_KEY` | the HMAC of beneficial owners' names (overlap checks) | every stored name hash is under the old key — see below |

**`UBO_NAME_KEY` is side by side, not a swap.** Every beneficial owner's name hash (`compliance.kyb_ubo.name_hash`) and
every personal account's identity hash (`core.personal_identity.person_hash`) is an HMAC under this key, and the
same-group check at match, the TM9 identity-reuse rule and the 0908 duplicate flag compare those stored values with
each other. A plain swap would leave old rows under one key and new rows under another, and every such comparison
would miss. So the old key stays beside the new one for the length of the rotation (`lib/env/ubo-name-key.ts`):

1. Set `UBO_NAME_KEY` to the NEW value and `UBO_NAME_KEY_PREVIOUS` to the OLD one, in every tier that rotates
   (Vercel: production and preview; the GitHub Environment), and redeploy. From now on every new hash is written under
   the new key, and the one reader that compares a fresh name with stored hashes (`lib/identity/record.ts`, the owners a
   vendor reports) tries both keys, so a review completed during the rotation never records an owner twice. A weak
   `UBO_NAME_KEY_PREVIOUS` is refused at the first read, by the same rule as the current key; a value equal to the
   current key is ignored.
2. Re-make the stored hashes, once, from a shell that holds both values and the migrator's URL (the direct endpoint):
   `pnpm exec tsx scripts/rotate-ubo-name-key.ts --dry-run`, read the counts, then without `--dry-run`. In one
   transaction it moves every `person_hash` (from the legal name, date of birth and nationality in the row) and every
   personal account's own owner row (`kyb_ubo` of a `subject_kind = 'person'` check) from the old key to the new one,
   leaves a row under neither key alone, and prints counts only — never a name or a hash. It is idempotent. It does not
   move `identity_version` (0050 would add one on a changed `person_hash`, and 0909 would then refuse to clear the
   person's open check; a rotated key changes no person — the script disables that one trigger for the length of its
   transaction, as the table's owner).
3. **A company's owners cannot be re-made.** Their names are not kept (08 §2.1: the screen is the record), so their
   `kyb_ubo` rows stay under the old key; the script counts them. Until a company's review is done again (the next
   periodic re-verification, or a review compliance opens by hand — the vendor reports the owners afresh and
   `record.ts` records them under the new key), the same-group check cannot see a shared owner between a company
   reviewed before the rotation and one reviewed after it. Rotate this key on a schedule you can afford that gap for, or
   on a suspected leak (then `incident.md` first) and tell compliance which companies are affected: the script's count.
4. Once the script reports nothing left to move and compliance has re-reviewed what it chose to, remove
   `UBO_NAME_KEY_PREVIOUS` (leave it empty or unset) and redeploy. `pnpm env:check --tier <tier>` lists it as optional.

## The database role passwords

`DB_PASSWORD_APP_LOGIN`, `DB_PASSWORD_APP_AUTH`, `DB_PASSWORD_APP_MIGRATOR` (lib/db/migrate.ts `applyRoles`; refused when
weak on a hosted database):

1. New value into the tier's GitHub Environment secret AND the Vercel project (and the Preview environment).
2. Run `pnpm db:migrate` through the deploy workflow (or `scripts/db-bootstrap.ts` by hand): it sets the role's password
   to the new value, sent as a SCRAM verifier.
3. Update the matching URL (`DATABASE_URL` for `app_login`, `DATABASE_AUTH_URL` for `app_auth`, `DATABASE_MIGRATOR_URL`
   for `app_migrator`) in the same places, and redeploy. Between steps 2 and 3 the running app still holds connections
   opened with the old password; new connections fail until the redeploy — do it in one sitting.
