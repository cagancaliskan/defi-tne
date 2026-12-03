#!/usr/bin/env tsx
/* `pnpm exec tsx scripts/rotate-ubo-name-key.ts [--dry-run]` — the re-hash half of a UBO_NAME_KEY rotation (Round 4 ·
   Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13 "app secret rotation ×4 (UBO_NAME_KEY_PREVIOUS side by side)";
   docs/runbooks/secret-rotation.md). The reader half is lib/env/ubo-name-key.ts.

   With UBO_NAME_KEY the NEW key and UBO_NAME_KEY_PREVIOUS the OLD one, every stored hash the venue can re-make is
   moved from the old key to the new one, in one transaction, as the migrator (the direct endpoint):

     1. core.personal_identity.person_hash — HMAC(key, legal name ‖ date of birth ‖ nationality), the same composition
        as lib/actions/onboarding/profile.ts personHashOf; the three inputs are in the row, so the hash is re-made;
     2. compliance.kyb_ubo.name_hash of a PERSON's check (subject_kind = 'person': a personal account is its own only
        owner, lib/actions/onboarding/kyb.ts) — HMAC(key, the legal name), re-made from core.personal_identity;
     3. compliance.kyb_ubo.name_hash of a COMPANY's check — the owners' names are not kept (08 §2.1; the screen is the
        record), so these rows CANNOT be re-made. They are counted and named in the report; the runbook says what to do
        with them (the owners are collected again on the next review).

   A row is touched only when its stored hash equals the hash under the previous key; a row already under the current
   key is counted as such; a row under neither (an older rotation, a seed) is counted as unknown and left alone. The
   run is idempotent. Names, dates and hashes are never printed: counts only.

   THE IDENTITY VERSION DOES NOT MOVE. core.personal_identity's integrity trigger (0050, SEC2-009) adds one to
   identity_version whenever person_hash changes, because a changed hash normally means a changed person — and 0909
   refuses to clear a check the identity has moved past. A rotated key changes no person, so that trigger is disabled
   for the length of this transaction (the migrator owns the table) and updated_at is stamped by hand; the AFTER
   trigger that opens a re-verification watches the date of birth, nationality and tax id, none of which change here.
   Orchestrator decision, pending the founder's line. */
import 'dotenv/config'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

import { uboNameHash } from '../domain/identity/ubo-name'
import { databaseUrl } from '../lib/db/urls'
import { uboNameKeys, type UboNameKeys } from '../lib/env/ubo-name-key'

type Sql = ReturnType<typeof postgres>

export type RotationCounts = { examined: number; rehashed: number; current: number; unknown: number }
export type RotationReport = {
  dryRun: boolean
  personIdentity: RotationCounts
  personOwner: RotationCounts
  /** compliance.kyb_ubo rows of a company's check: their names are not kept, so they are only counted. */
  companyOwnersNotRehashable: number
}

export type RotationOptions = {
  sql: Sql
  keys: UboNameKeys
  dryRun?: boolean
  log?: (s: string) => void
}

const zero = (): RotationCounts => ({ examined: 0, rehashed: 0, current: 0, unknown: 0 })

/** The exact composition profile.ts hashes: name ‖ ISO date ‖ upper-cased nationality, joined by ' | '. */
export function personHashInput(legalName: string, dob: string, nationality: string): string {
  return [legalName, dob, nationality.toUpperCase()].join(' | ')
}

/** Which key a stored hash is under, for one plaintext. Pure. */
export function classify(stored: string, plaintext: string, keys: UboNameKeys): 'current' | 'previous' | 'unknown' {
  const s = stored.trim()
  if (s === uboNameHash(plaintext, keys.current)) return 'current'
  if (keys.previous !== null && s === uboNameHash(plaintext, keys.previous)) return 'previous'
  return 'unknown'
}

export async function rotateUboNameKey(opts: RotationOptions): Promise<RotationReport> {
  const { sql, keys } = opts
  const dryRun = opts.dryRun ?? false
  const log = opts.log ?? ((s: string) => console.log(s))
  if (keys.previous === null) throw new Error('rotate-ubo-name-key: UBO_NAME_KEY_PREVIOUS is unset, empty, or the same as UBO_NAME_KEY — nothing to rotate from')

  const personIdentity = zero()
  const personOwner = zero()
  let companyOwnersNotRehashable = 0

  await sql.begin(async (tx) => {
    // 1. a person's own identity hash
    const people = await tx<{ tenant_id: string; legal_name: string; dob: string | null; nationality: string | null; person_hash: string }[]>`
      SELECT p.tenant_id::text AS tenant_id, p.legal_name, to_char(p.date_of_birth, 'YYYY-MM-DD') AS dob, p.nationality, p.person_hash
        FROM core.personal_identity p
       WHERE p.person_hash IS NOT NULL
       ORDER BY p.tenant_id`
    const personMoves: { tenantId: string; from: string; to: string }[] = []
    for (const p of people) {
      personIdentity.examined++
      if (p.dob === null || p.nationality === null) {
        personIdentity.unknown++
        continue
      }
      const input = personHashInput(p.legal_name, p.dob, p.nationality)
      const where = classify(p.person_hash, input, keys)
      if (where === 'current') personIdentity.current++
      else if (where === 'previous') personMoves.push({ tenantId: p.tenant_id, from: p.person_hash, to: uboNameHash(input, keys.current) })
      else personIdentity.unknown++
    }

    // 2. a person's own owner row
    const owners = await tx<{ id: string; name_hash: string; legal_name: string }[]>`
      SELECT u.id::text AS id, u.name_hash, p.legal_name
        FROM compliance.kyb_ubo u
        JOIN compliance.kyb_check k ON k.id = u.kyb_check_id AND k.subject_kind = 'person'
        JOIN core.personal_identity p ON p.tenant_id = k.tenant_id
       ORDER BY u.id`
    const ownerMoves: { id: string; from: string; to: string }[] = []
    for (const u of owners) {
      personOwner.examined++
      const where = classify(u.name_hash, u.legal_name, keys)
      if (where === 'current') personOwner.current++
      else if (where === 'previous') ownerMoves.push({ id: u.id, from: u.name_hash, to: uboNameHash(u.legal_name, keys.current) })
      else personOwner.unknown++
    }

    // 3. a company's owners: counted, never re-made
    const [c] = await tx<{ n: number }[]>`
      SELECT count(*)::int AS n
        FROM compliance.kyb_ubo u
        JOIN compliance.kyb_check k ON k.id = u.kyb_check_id
       WHERE k.subject_kind <> 'person'`
    companyOwnersNotRehashable = c?.n ?? 0

    if (dryRun) {
      personIdentity.rehashed = personMoves.length
      personOwner.rehashed = ownerMoves.length
      return
    }

    if (personMoves.length > 0) {
      await tx.unsafe('ALTER TABLE core.personal_identity DISABLE TRIGGER personal_identity_assert')
      try {
        for (const mv of personMoves) {
          const r = await tx`
            UPDATE core.personal_identity
               SET person_hash = ${mv.to}, updated_at = ops.now()
             WHERE tenant_id = ${mv.tenantId}::uuid AND person_hash = ${mv.from}`
          personIdentity.rehashed += r.count
        }
      } finally {
        await tx.unsafe('ALTER TABLE core.personal_identity ENABLE TRIGGER personal_identity_assert')
      }
    }
    for (const mv of ownerMoves) {
      const r = await tx`
        UPDATE compliance.kyb_ubo SET name_hash = ${mv.to}
         WHERE id = ${mv.id}::uuid AND name_hash = ${mv.from}`
      personOwner.rehashed += r.count
    }
  })

  const say = (label: string, c: RotationCounts) =>
    log(`  rotate: ${label} — ${c.examined} examined, ${c.rehashed} ${dryRun ? 'would move' : 'moved'} to the current key, ${c.current} already under it, ${c.unknown} under neither key (left alone)`)
  say('personal identities', personIdentity)
  say("persons' own owner rows", personOwner)
  log(`  rotate: ${companyOwnersNotRehashable} owner rows of companies' checks keep no name and cannot be re-made (collected again on the next review)`)
  return { dryRun, personIdentity, personOwner, companyOwnersNotRehashable }
}

async function main(): Promise<void> {
  const dryRun = process.argv.slice(2).includes('--dry-run')
  const keys = uboNameKeys()
  if (keys.previous === null) {
    console.error('\n  rotate-ubo-name-key: set UBO_NAME_KEY to the NEW key and UBO_NAME_KEY_PREVIOUS to the OLD one first (docs/runbooks/secret-rotation.md).\n')
    process.exit(2)
  }
  const sql = postgres(databaseUrl('migrator'), { max: 1, prepare: false, onnotice: () => {} })
  try {
    await rotateUboNameKey({ sql, keys, dryRun })
    if (dryRun) console.log('  rotate (dry run): nothing was changed.')
  } finally {
    await sql.end({ timeout: 5 })
  }
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().then(
    () => process.exit(0),
    (err: unknown) => {
      console.error(`\n  rotate-ubo-name-key failed: ${err instanceof Error ? err.message : String(err)}\n`)
      process.exit(1)
    },
  )
}
