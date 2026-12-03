/* lib/crypto/envelope.ts — the one envelope helper (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 9).

   Holds, without a database or a network:
     · seal → open round-trips a string and bytes; every envelope has a fresh data key and nonce;
     · the CONTEXT is bound in: the same envelope under another context, or another name, does not open;
     · tampering with any byte (ciphertext, tag, nonce, wrapped key) is refused, never decrypted into garbage;
     · the local KEK is dev-only, derived from OUTBOX_SEAL_KEY (else the dev key), and a value sealed under another key
       is refused by name (`envelope_kek_mismatch`);
     · the mode table: kms in staging and production always, kms in dev when ADAPTER_SECRETS=real, local otherwise;
     · ZEROING: the data key is overwritten after `seal`, the opened value after `withOpened` — even when the callback
       throws;
     · the one-string encoding round-trips and refuses anything else;
     · the KMS half refuses an unset key id and is AdapterNotBuiltError until stage C. */
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import {
  contextBytes, decodeEnvelope, encodeEnvelope, EnvelopeError, envelopeModeFor, kmsKeyWrapper, localKeyWrapper, open, seal,
  sealToString, withOpened, withOpenedString, type KeyWrapper,
} from '@/lib/crypto/envelope'

const DEV = { APP_ENV: 'dev', OUTBOX_SEAL_KEY: 'a'.repeat(64), BETTER_AUTH_SECRET: 'b'.repeat(64) }
const CTX = { purpose: 'secret', name: 'te/acme/anthropic_admin' }

const flip = (u: Uint8Array, i = 0) => {
  const c = new Uint8Array(u)
  c[i] = c[i]! ^ 0x01
  return c
}

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'resolved'
  } catch (e) {
    return (e as { code?: string }).code ?? (e as Error).name
  }
}

describe('seal and open', () => {
  const w = localKeyWrapper(DEV)

  it('round-trips a string and bytes, and the ciphertext is not the value', async () => {
    const e = await seal('sk-ant-admin01-value', CTX, w)
    expect(e.mode).toBe('local')
    expect(Buffer.from(e.ciphertext).toString('utf8')).not.toContain('sk-ant')
    expect((await open(e, CTX, w)).toString('utf8')).toBe('sk-ant-admin01-value')
    const bytes = new Uint8Array([0, 1, 2, 250, 255])
    expect([...(await open(await seal(bytes, CTX, w), CTX, w))]).toEqual([...bytes])
  })

  it('uses a fresh data key and nonce for every envelope', async () => {
    const [a, b] = [await seal('same', CTX, w), await seal('same', CTX, w)]
    expect(Buffer.from(a.wrappedDek).equals(Buffer.from(b.wrappedDek))).toBe(false)
    expect(Buffer.from(a.iv).equals(Buffer.from(b.iv))).toBe(false)
    expect(Buffer.from(a.ciphertext).equals(Buffer.from(b.ciphertext))).toBe(false)
  })

  it('binds the context: another name or purpose does not open', async () => {
    const e = await seal('value', CTX, w)
    expect(await codeOf(open(e, { ...CTX, name: 'te/other/anthropic_admin' }, w))).toBe('envelope_open_failed')
    expect(await codeOf(open(e, { purpose: 'outbox', name: CTX.name }, w))).toBe('envelope_open_failed')
  })

  it('refuses a tampered byte anywhere', async () => {
    const e = await seal('value', CTX, w)
    expect(await codeOf(open({ ...e, ciphertext: flip(e.ciphertext) }, CTX, w))).toBe('envelope_open_failed')
    expect(await codeOf(open({ ...e, tag: flip(e.tag) }, CTX, w))).toBe('envelope_open_failed')
    expect(await codeOf(open({ ...e, iv: flip(e.iv) }, CTX, w))).toBe('envelope_open_failed')
    expect(await codeOf(open({ ...e, wrappedDek: flip(e.wrappedDek, 20) }, CTX, w))).toBe('envelope_open_failed')
    expect(await codeOf(open({ ...e, iv: e.iv.slice(1) }, CTX, w))).toBe('envelope_malformed')
  })
})

describe('the local key', () => {
  it('is derived from OUTBOX_SEAL_KEY, else from the dev key, and says which (never the value)', () => {
    expect(localKeyWrapper(DEV).keyId).toMatch(/^local:OUTBOX_SEAL_KEY:[0-9a-f]{8}$/)
    expect(localKeyWrapper({ ...DEV, OUTBOX_SEAL_KEY: '' }).keyId).toMatch(/^local:BETTER_AUTH_SECRET:[0-9a-f]{8}$/)
    expect(localKeyWrapper({ ...DEV, OUTBOX_SEAL_KEY: 'change-me' }).keyId).toMatch(/^local:BETTER_AUTH_SECRET:/)
    expect(localKeyWrapper(DEV).keyId).not.toContain('a'.repeat(8))
  })

  it('refuses a value sealed under another key by name', async () => {
    const e = await seal('value', CTX, localKeyWrapper(DEV))
    const other = localKeyWrapper({ ...DEV, OUTBOX_SEAL_KEY: 'c'.repeat(64) })
    expect(await codeOf(open(e, CTX, other))).toBe('envelope_kek_mismatch')
  })

  it('is dev-only: staging and production are refused', () => {
    for (const APP_ENV of ['staging', 'production']) {
      expect(() => localKeyWrapper({ ...DEV, APP_ENV })).toThrow(EnvelopeError)
    }
    expect(() => localKeyWrapper({ NODE_ENV: 'production', OUTBOX_SEAL_KEY: 'a'.repeat(64) })).toThrow(/dev-only/)
  })

  it('refuses a dev environment with neither key', () => {
    expect(() => localKeyWrapper({ APP_ENV: 'dev' })).toThrow(/BETTER_AUTH_SECRET is missing or weak/)
  })
})

describe('the mode', () => {
  it('is kms in the hardened tiers whatever the switch, kms in dev for the real store, local otherwise', () => {
    expect(envelopeModeFor({ APP_ENV: 'production' })).toBe('kms')
    expect(envelopeModeFor({ APP_ENV: 'staging', ADAPTER_SECRETS: 'mock' })).toBe('kms')
    expect(envelopeModeFor({ NODE_ENV: 'production' })).toBe('kms')
    expect(envelopeModeFor({ APP_ENV: 'dev', ADAPTER_SECRETS: 'real' })).toBe('kms')
    expect(envelopeModeFor({ APP_ENV: 'dev', ADAPTER_SECRETS: ' REAL ' })).toBe('kms')
    expect(envelopeModeFor({ APP_ENV: 'dev' })).toBe('local')
    expect(envelopeModeFor({ APP_ENV: 'dev', ADAPTER_SECRETS: 'mock' })).toBe('local')
  })

  it('a local envelope is never opened by the kms wrapper, nor the reverse', async () => {
    const e = await seal('value', CTX, localKeyWrapper(DEV))
    expect(await codeOf(open(e, CTX, kmsKeyWrapper({ KMS_KEY_ID_SECRETS: 'alias/te-secrets' })))).toBe('envelope_mode_refused')
  })
})

describe('zeroing', () => {
  /** A wrapper that hands out the local wrapper's keys and keeps a reference to every plaintext data key. */
  function spying(): { w: KeyWrapper; deks: Buffer[] } {
    const inner = localKeyWrapper(DEV)
    const deks: Buffer[] = []
    return {
      deks,
      w: {
        mode: inner.mode,
        keyId: inner.keyId,
        async generateDataKey(c) {
          const out = await inner.generateDataKey(c)
          deks.push(out.plaintext)
          return out
        },
        async unwrap(wrapped, keyId, c) {
          const k = await inner.unwrap(wrapped, keyId, c)
          deks.push(k)
          return k
        },
      },
    }
  }

  it('overwrites the data key after seal and after open', async () => {
    const { w, deks } = spying()
    const e = await seal('value', CTX, w)
    await open(e, CTX, w)
    expect(deks).toHaveLength(2)
    for (const k of deks) expect(k.every((b) => b === 0)).toBe(true)
  })

  it('overwrites the opened value after the callback — also when it throws', async () => {
    const w = localKeyWrapper(DEV)
    const e = await seal('value', CTX, w)
    let held: Buffer | null = null
    expect(await withOpened(e, CTX, async (v) => {
      held = v
      return v.toString('utf8')
    }, w)).toBe('value')
    expect(held!.every((b) => b === 0)).toBe(true)
    let thrown: Buffer | null = null
    await expect(withOpened(e, CTX, async (v) => {
      thrown = v
      throw new Error('callback failed')
    }, w)).rejects.toThrow('callback failed')
    expect(thrown!.every((b) => b === 0)).toBe(true)
  })
})

describe('the one-string encoding', () => {
  it('round-trips, and carries nothing readable', async () => {
    const w = localKeyWrapper(DEV)
    const s = await sealToString('https://example.test/reset/abc123', { purpose: 'outbox', name: 'msg-1' }, w)
    expect(s.startsWith('tev1.local.')).toBe(true)
    expect(s).not.toContain('reset')
    expect(await withOpenedString(s, { purpose: 'outbox', name: 'msg-1' }, async (v) => v, w)).toBe('https://example.test/reset/abc123')
    const back = decodeEnvelope(encodeEnvelope(decodeEnvelope(s)))
    expect(encodeEnvelope(back)).toBe(s)
  })

  it('refuses anything that is not a tev1 envelope', () => {
    for (const bad of ['', 'tev1', 'tev2.local.a.b.c.d.e', 'tev1.other.a.b.c.d.e', 'tev1.local.a.b.c.d', 'tev1.local.a.b.c.d.e!']) {
      expect(() => decodeEnvelope(bad), bad).toThrow(EnvelopeError)
    }
  })
})

describe('the context', () => {
  it('is canonical (order does not matter) and refuses anything but short plain words', () => {
    expect(contextBytes({ b: '2', a: '1' }).equals(contextBytes({ a: '1', b: '2' }))).toBe(true)
    for (const bad of [{}, { Purpose: 'x' }, { purpose: 'has space' }, { purpose: 'x'.repeat(201) }, { purpose: 'line\nbreak' }]) {
      expect(() => contextBytes(bad as Record<string, string>), JSON.stringify(bad)).toThrow(EnvelopeError)
    }
  })
})

describe('the kms half', () => {
  it('refuses an unset key id before any network', async () => {
    expect(await codeOf(seal('v', CTX, kmsKeyWrapper({ APP_ENV: 'staging' })))).toBe('envelope_mode_refused')
  })

  it('is AdapterNotBuiltError until stage C proves it against a real key', async () => {
    const w = kmsKeyWrapper({ APP_ENV: 'staging', KMS_KEY_ID_SECRETS: 'arn:aws:kms:eu-central-1:000000000000:key/x' })
    await expect(seal('v', CTX, w)).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(w.unwrap(new Uint8Array(60), 'arn:x', CTX)).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})
