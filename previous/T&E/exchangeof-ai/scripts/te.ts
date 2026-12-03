#!/usr/bin/env tsx
/* `pnpm te …` — the operator CLI (16 §4.4).

     pnpm te commitment load <file.yaml> [--tenant <slug>] [--dry-run] [--create-as-new]
         Import one commitment record. The file is the 16 §4.4 YAML with `clause_refs`; it is
         validated by the SAME schema and refusal rules as the terms form
         (`lib/actions/register/commitment-core.ts`) and written by the same `saveCommitmentIn`
         as the tenant (RLS), with one `register.commitment.save` audit row. A load never
         verifies: the record lands `unverified` until a second human confirms it in the
         commitment's verify mode, /register/commitments/[id]?verify=1.

         If the file carries an `id:` that does not resolve to a commitment of the target
         tenant, the load is REFUSED (`commitment_not_found`) rather than silently inserting a
         new record under a new id — a mistyped id or a `--tenant` pointed at the wrong org
         must not mint a duplicate. Pass `--create-as-new` to insert the record as new anyway
         (the id line is then dropped and a fresh id is assigned).

     pnpm te commitment dump <id> [--tenant <slug>]
         Print one commitment as that YAML (round-trips through `load`).

     pnpm te org create --type <te_staff|provider|regulator_readonly|benchmark_admin> --name "<name>" --first <email> [--country <CC>]
         Create an organisation that is not a customer, for a person who already has an account
         and no seat (Round 3 · Stage 6). Its purpose is the EMPTY database: the very first
         operating organisation (`--type te_staff`), whose first person becomes its ops admin and
         can make every other organisation from Admin › Organisations. The rules and refusals are
         `createOrgAction`'s (lib/actions/admin/org-create.ts) — one te_staff and one
         benchmark_admin per database, the person must have signed up, and must hold no seat —
         and it writes one `admin.orgs.create` audit row as the operator CLI. `--country`
         defaults to TR. The person is mailed (`waitlist.approved`, a sign-in link).

   Exit codes: 0 ok · 1 refused / invalid (the reason is printed) · 2 usage. */
import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { adapters } from '@/adapters'
import { CommitmentTermsSchema, saveCommitmentIn, termsProblem } from '@/lib/actions/register/commitment-core'
import { commitmentFromYaml, commitmentToYaml, parseYaml, YamlError, type DumpableCommitment } from '@/lib/actions/register/commitment-yaml'
import { closeDb } from '@/lib/db/client'
import { writeAudit } from '@/lib/queries/auth/audit'
import { commitmentByIdIn, listStepChangesIn } from '@/lib/queries/register/commitments'
import { asRegisterStaff, asTenantId, one, raw } from '@/lib/queries/register/sql'
import { createStaffOrg, OrgCreateRefused, STAFF_CREATED_ORG_TYPES, type StaffCreatedOrgType } from '@/lib/actions/admin/org-create'

const USAGE =
  'usage: pnpm te commitment load <file.yaml> [--tenant <slug>] [--dry-run] | pnpm te commitment dump <id> [--tenant <slug>]' +
  ' | pnpm te org create --type <te_staff|provider|regulator_readonly|benchmark_admin> --name "<name>" --first <email> [--country <CC>]'

function usage(code: number): never {
  console.log(USAGE)
  process.exit(code)
}

function option(args: string[], name: string): string | null {
  const i = args.indexOf(name)
  return i >= 0 ? (args[i + 1] ?? null) : null
}

async function tenantBySlug(slug: string): Promise<{ id: string; slug: string } | null> {
  return asRegisterStaff((tx) =>
    one<{ id: string; slug: string }>(tx, raw`select id::text, slug from core.tenant where slug = ${slug} and org_type = 'customer'`),
  )
}

export async function load(file: string, args: string[]): Promise<number> {
  let doc
  try {
    doc = parseYaml(readFileSync(file, 'utf8'))
  } catch (e) {
    console.error(`te: ${file}: ${e instanceof YamlError ? e.message : String(e)}`)
    return 1
  }
  const loaded = commitmentFromYaml(doc)
  const slug = option(args, '--tenant') ?? loaded.tenantSlug
  if (!slug) {
    console.error('te: no tenant — put `tenant: <slug>` in the file or pass --tenant <slug>')
    return 1
  }
  const tenant = await tenantBySlug(slug)
  if (!tenant) {
    console.error(`te: tenant "${slug}" is not a customer organisation`)
    return 1
  }

  const record = { ...loaded.record }
  if (loaded.source) {
    const account = await asTenantId(tenant.id, (tx) =>
      one<{ id: string; provider: string }>(
        tx,
        raw`select id::text, provider::text as provider from register.provider_account
             where external_account_id = ${loaded.source} or display_name = ${loaded.source}
             order by revoked_at nulls first limit 1`,
      ),
    )
    if (!account) {
      console.error(`te: source "${loaded.source}" is not a provider account of ${slug} (connect it first, or remove the line)`)
      return 1
    }
    record.providerAccountId = account.id
    if (!record.provider) record.provider = account.provider
  }
  if (!record.label) record.label = `${record.provider || 'commitment'} ${record.kind || ''} ${record.startsOn || ''}`.trim()

  const parsed = CommitmentTermsSchema.safeParse(record)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) console.error(`te: invalid ${issue.path.join('.') || 'record'}: ${issue.message}`)
    return 1
  }
  const problem = termsProblem(parsed.data)
  if (problem) {
    console.error(
      problem.code === 'clause_ref_required'
        ? `te: refused — clause_ref_required: "${problem.field}" needs clause_refs.${problem.field} with a quote, or \`${problem.field}: unknown\` (16 §4.4: "unknown, not a guess")`
        : problem.code === 'term_invalid'
          ? 'te: refused — term_invalid: ends_on must be after starts_on'
          : `te: refused — ${problem.code}`,
    )
    return 1
  }
  for (const i of loaded.ignored) {
    console.log(`te: note — ${i.field} ignored (${i.reason === 'verification_is_a_second_human' ? 'verification is a second human on the verify page' : 'upload the document through the terms form'})`)
  }
  for (const k of loaded.unknownKeys) console.log(`te: note — unknown key "${k}" ignored`)

  if (args.includes('--dry-run')) {
    console.log(`te: ${file} is valid for ${slug} (dry run, nothing written)`)
    return 0
  }

  await adapters()
  if (parsed.data.id) {
    const exists = await asTenantId(tenant.id, (tx) =>
      one<{ id: string }>(tx, raw`select id::text from register.commitment where id = ${parsed.data.id}::uuid`),
    )
    if (!exists && !args.includes('--create-as-new')) {
      console.error(
        `te: refused — commitment_not_found: commitment ${parsed.data.id} not found for ${slug} (pass --create-as-new to insert it as a new commitment instead)`,
      )
      return 1
    }
    if (!exists) parsed.data.id = undefined
  }
  const saved = await asTenantId(tenant.id, (tx) => saveCommitmentIn(tx, tenant.id, parsed.data, null))
  await writeAudit({
    tenantId: tenant.id,
    actorUserId: null,
    actorRole: 'operator_cli',
    action: 'register.commitment.save',
    resource: `commitment:${saved.id}`,
    meta: { outcome: 'ok', version: saved.version, created: saved.created, reopened_verification: saved.reopened, via: 'te_commitment_load' },
  })
  console.log(`te: ${saved.created ? 'created' : 'updated'} commitment ${saved.id} (version ${saved.version}) for ${slug} — data_quality unverified until a second human verifies it`)
  return 0
}

async function dump(id: string, args: string[]): Promise<number> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    console.error('te: dump takes a commitment uuid')
    return 2
  }
  const found = await asRegisterStaff((tx) =>
    one<{ tenant_id: string; slug: string }>(
      tx,
      raw`select c.tenant_id::text, t.slug from register.commitment c join core.tenant t on t.id = c.tenant_id where c.id = ${id}::uuid`,
    ),
  )
  const slug = option(args, '--tenant')
  if (!found || (slug && found.slug !== slug)) {
    console.error(`te: commitment ${id} not found${slug ? ` for ${slug}` : ''}`)
    return 1
  }
  const out = await asTenantId(found.tenant_id, async (tx) => {
    const c = await commitmentByIdIn(tx, id)
    if (!c) return null
    const steps = await listStepChangesIn(tx, id)
    const account = c.providerAccountId
      ? await one<{ ext: string }>(tx, raw`select external_account_id as ext from register.provider_account where id = ${c.providerAccountId}::uuid`)
      : null
    const dumpable: DumpableCommitment = {
      ...c,
      tenantSlug: found.slug,
      source: account?.ext ?? null,
      clauseRefs: Object.fromEntries(Object.entries(c.clauseRefs).map(([k, r]) => [k, { page: r.page ?? null, quote: r.quote ?? null, unknown: (r as { unknown?: boolean }).unknown === true }])),
      stepChanges: steps.map((s) => ({ effectiveOn: s.effectiveOn, factor: s.factor, note: s.note })),
    }
    return commitmentToYaml(dumpable)
  })
  if (!out) {
    console.error(`te: commitment ${id} not found`)
    return 1
  }
  process.stdout.write(out)
  return 0
}

/** `pnpm te org create …` — an organisation that is not a customer; the empty database's first
 *  operating organisation above all. Exported for tests/db/admin-orgs.test.ts. */
export async function orgCreate(args: string[]): Promise<number> {
  const type = option(args, '--type')
  const name = option(args, '--name')?.trim() ?? ''
  const first = option(args, '--first')?.trim() ?? ''
  const country = (option(args, '--country') ?? 'TR').trim().toUpperCase()
  if (!type || !(STAFF_CREATED_ORG_TYPES as readonly string[]).includes(type)) {
    console.error(`te: --type is one of ${STAFF_CREATED_ORG_TYPES.join(', ')} (a customer comes through the waitlist)`)
    return 2
  }
  if (name.length < 2 || name.length > 200 || /[\p{Cc}]/u.test(name)) {
    console.error('te: --name is the organisation\'s name, two to two hundred characters on one line')
    return 2
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(first)) {
    console.error('te: --first is the email of a person who already has an account')
    return 2
  }
  if (!/^[A-Z]{2}$/.test(country)) {
    console.error('te: --country is a two-letter country code, e.g. TR')
    return 2
  }
  await adapters()
  try {
    const made = await createStaffOrg({ orgType: type as StaffCreatedOrgType, name, firstEmail: first, decidedBy: null, jurisdiction: country })
    await writeAudit({
      tenantId: made.organizationId,
      actorUserId: null,
      actorRole: 'operator_cli',
      action: 'admin.orgs.create',
      resource: `tenant:${made.organizationId}`,
      meta: { outcome: 'created', orgType: made.orgType, firstUser: made.firstUserId, activated: made.activated, waitlistClosed: made.waitlistClosed, via: 'te_org_create' },
    })
    console.log(`te: created ${made.orgType} organisation ${made.organizationId} (${made.slug}); ${first} holds its first seat and was told by mail`)
    return 0
  } catch (e) {
    if (e instanceof OrgCreateRefused) {
      console.error(`te: refused — ${e.code}${e.detail ? `: ${e.detail}` : ''}`)
      return 1
    }
    throw e
  }
}

async function main(): Promise<number> {
  const [group, verb, target, ...rest] = process.argv.slice(2)
  if (!group) usage(0)
  if (group === 'commitment' && verb === 'load' && target) return load(target, rest)
  if (group === 'commitment' && verb === 'dump' && target) return dump(target, rest)
  if (group === 'org' && verb === 'create') return orgCreate(process.argv.slice(4))
  usage(2)
}

// Run only when executed directly (`pnpm te …` → `tsx scripts/te.ts …`), never on import —
// tests/db/register.test.ts imports `load`/`dump` against a cloned database and must not
// trigger a second CLI run (with its own process.exit) as a side effect of the import.
const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main()
    .then(async (code) => {
      await closeDb().catch(() => {})
      process.exit(code)
    })
    .catch(async (e) => {
      console.error(`te: ${e instanceof Error ? e.message : String(e)}`)
      await closeDb().catch(() => {})
      process.exit(1)
    })
}
