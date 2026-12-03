/* THE REAL SECRET STORE: KMS ENVELOPES IN `ops.secret_envelope` (Round 4 · Part 3 · Stage A, lane L7; plan "PART 3",
   "Storage/secrets/audit (AWS)"; ADR-0017 §3 decision 9; CONNECT LIST row 5; migration 1302).

   Chosen by `ADAPTER_SECRETS=real` (adapters/index.ts REAL_FACTORIES). The same four promises as the mock vault
   (adapters/mock/secret-store.ts), kept by different means:

     · the value never reaches the caller's scope — `withSecret` hands it to a callback, in this order:
         HALT GATE  (adapters/shared/halt.ts, as app_staff; fails closed) →
         READ       (`ops.secret_read(name)`, the one door — no role can SELECT the table) →
         DECRYPT    (lib/crypto/envelope.ts: KMS unwraps the data key, AES-256-GCM opens the value, the data key is zeroed) →
         CALLBACK   (the value as a string, for the callback's duration only) →
         ZERO       (the opened Buffer is overwritten, whatever the callback did);
     · it never logs one — nothing here logs at all, and no error carries a value or a ciphertext;
     · it refuses entirely while a CB7 halt (`secret_reads`, or `all`) is open — and the halt gate runs BEFORE the read,
       so a halted process does not even fetch the ciphertext;
     · a revoked name behaves as if it never existed (`ops.secret_revoke` shreds the bytes; `UnknownSecretError`).

   The envelope's context binds each ciphertext to its name (`{ purpose: 'secret', name }`): a row's bytes copied under
   another name do not open. Every database call runs as app_staff (`asStaff(null, …)`) — the doors' only grantee —
   because the store is keyed for every tenant at once (`te/<tenantSlug>/…`) and is the platform's, never a tenant's
   (0040). The wrapper is injectable for the tests (the local dev wrapper); the factory's default is the KMS one,
   which throws `AdapterNotBuiltError` on first use until stage C (adapters/real/aws/kms.ts). */
import { UnknownSecretError } from '@/adapters/errors'
import { assertNoHaltAsStaff, SECRET_READ_HALT_SCOPES } from '@/adapters/shared/halt'
import type { SecretStore } from '@/adapters/types'
import { defaultKeyWrapper, seal, withOpened, type KeyWrapper, type SealedEnvelope } from '@/lib/crypto/envelope'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

type EnvelopeRow = { kek_mode: 'local' | 'kms'; kms_key_id: string; wrapped_dek: Buffer; iv: Buffer; auth_tag: Buffer; ciphertext: Buffer }

const contextFor = (name: string) => ({ purpose: 'secret', name })

function toEnvelope(r: EnvelopeRow): SealedEnvelope {
  return {
    v: 1,
    mode: r.kek_mode,
    keyId: r.kms_key_id,
    wrappedDek: new Uint8Array(r.wrapped_dek),
    iv: new Uint8Array(r.iv),
    tag: new Uint8Array(r.auth_tag),
    ciphertext: new Uint8Array(r.ciphertext),
  }
}

export function createKmsSecretStore(opts: { wrapper?: () => KeyWrapper } = {}): SecretStore {
  const wrapper = opts.wrapper ?? (() => defaultKeyWrapper())
  return {
    async put(name, value) {
      const e = await seal(value, contextFor(name), wrapper())
      await asStaff(null, (tx) =>
        rows(
          tx,
          raw`select ops.secret_write(${name}, ${e.mode}, ${e.keyId}, ${Buffer.from(e.wrappedDek)}, ${Buffer.from(e.iv)}, ${Buffer.from(e.tag)}, ${Buffer.from(e.ciphertext)})`,
        ),
      )
    },

    async exists(name) {
      const r = await asStaff(null, (tx) => rows<{ ok: boolean }>(tx, raw`select ops.secret_exists(${name}) as ok`))
      return r[0]?.ok === true
    },

    async revoke(name) {
      await asStaff(null, (tx) => rows(tx, raw`select ops.secret_revoke(${name})`))
    },

    async withSecret(name, fn) {
      await assertNoHaltAsStaff(SECRET_READ_HALT_SCOPES)
      const found = await asStaff(null, (tx) =>
        rows<EnvelopeRow>(tx, raw`select kek_mode, kms_key_id, wrapped_dek, iv, auth_tag, ciphertext from ops.secret_read(${name})`),
      )
      const row = found[0]
      if (!row) throw new UnknownSecretError(name)
      const envelope = toEnvelope(row)
      const w = wrapper()
      return withOpened(envelope, contextFor(name), (value) => fn(value.toString('utf8')), w.mode === envelope.mode ? w : undefined)
    },
  }
}
