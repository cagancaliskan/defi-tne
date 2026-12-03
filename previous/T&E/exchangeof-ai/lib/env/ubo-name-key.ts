/* THE KEY UNDER WHICH A PERSON'S NAME IS HASHED, AND THE ONE BEFORE IT (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3
   decision 13 "app secret rotation ×4 (UBO_NAME_KEY_PREVIOUS side by side)"; docs/runbooks/secret-rotation.md).

   `compliance.kyb_ubo.name_hash` and `core.personal_identity.person_hash` are HMAC-SHA256 under UBO_NAME_KEY
   (domain/identity/ubo-name.ts). The names behind kyb_ubo rows are never kept, so a rotated key cannot simply re-hash
   them; what the venue does instead is keep the old key beside the new one for the length of the rotation:

     · every WRITE is under the current key (`uboNameHashes(name)[0]`);
     · the one in-process READER that compares a fresh name with stored hashes — lib/identity/record.ts, which asks
       whether an owner the vendor reports is already held — tries BOTH keys, so a re-poll during the rotation never
       records the same owner twice;
     · the stored-against-stored comparisons (the same-group check at match, TM9 identity reuse, the 0908 duplicate
       flag) are SQL joins of two stored values, so they are right only once the rows are under one key again:
       `scripts/rotate-ubo-name-key.ts` re-hashes every row whose plaintext the venue holds (a person's own identity,
       and a personal account's own owner row) from the previous key to the current one; an owner reported by the
       vendor for a company has no stored name and is collected again (the runbook says how).

   UBO_NAME_KEY_PREVIOUS is optional (scripts/env-check.ts), read as unset when empty, refused when weak (the same rule
   as the current key: a short or published value signs nothing), and ignored when it equals the current key (the
   rotation is over and the variable was simply not removed). */
import { uboNameHash } from '@/domain/identity/ubo-name'
import { isWeakSecret, MIN_SECRET_LENGTH, requireSecret } from '@/lib/env/secret'

type Env = Readonly<Record<string, string | undefined>>

export type UboNameKeys = { current: string; previous: string | null }

export class WeakPreviousKeyError extends Error {
  readonly code = 'ubo_name_key_previous_weak'
  constructor() {
    super(
      `UBO_NAME_KEY_PREVIOUS is set but shorter than ${MIN_SECRET_LENGTH} characters or a published placeholder: ` +
        'it must be the exact old UBO_NAME_KEY, or unset.',
    )
    this.name = 'WeakPreviousKeyError'
  }
}

/** The previous key alone: null when unset, empty, or equal to `current`; thrown when set but weak. Pure. */
export function previousUboNameKey(current: string, env: Env = process.env): string | null {
  const raw = env.UBO_NAME_KEY_PREVIOUS
  const v = raw === undefined ? '' : raw.trim()
  if (v === '') return null
  if (isWeakSecret(v)) throw new WeakPreviousKeyError()
  return v === current ? null : v
}

/** The current key (UBO_NAME_KEY through lib/env/secret.ts: required, refused when weak) and the previous one. */
export function uboNameKeys(env: Env = process.env): UboNameKeys {
  const current = requireSecret('UBO_NAME_KEY')
  return { current, previous: previousUboNameKey(current, env) }
}

/** Every hash a name may be stored under, the CURRENT key's first. `[0]` is the one to write; `some(held.has)` is
 *  the comparison. One element outside a rotation. */
export function uboNameHashes(name: string, keys: UboNameKeys = uboNameKeys()): string[] {
  const hashes = [uboNameHash(name, keys.current)]
  if (keys.previous !== null) hashes.push(uboNameHash(name, keys.previous))
  return hashes
}
