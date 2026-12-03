/* countersignAction hashes the bytes again at the click (W2-L5; DESIGN-DIRECTION AM-W2-15;
   SECURITY-R1 SEC-063).

   THE DEFECT. The envelope commits to a document's sha256, and the person signs what the
   document page showed — the bytes in the blob store. Nothing checked, at the moment of
   signing, that those bytes still hashed to the record, so a person could countersign bytes
   that had changed after they were filed.

   What is asserted, with the blob store, the envelope read, the seller's session, the session
   and the audit writer replaced (no database in tests/actions):
     1. the stored bytes were TAMPERED → refused `document_changed`; one audit row records the
        refusal with its reason; `esign.sign` is never called, so the envelope is
        exactly as it was;
     2. no document behind the envelope is readable by this organisation → refused
        `document_unavailable`, envelope unchanged;
     3. the bytes still hash to the record → signed, and only then — by the first-party
        `esign.sign` with the person's own signing act over the envelope's sha256 (lane L5);
     4. a person not named on the envelope is refused `not_a_signer` BEFORE the bytes are read
        — whether they changed is not theirs to learn. */
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ORIGINAL = new TextEncoder().encode('{"kind":"seller_slice_schedule","units":"10"}')
const SHA = createHash('sha256').update(ORIGINAL).digest('hex')
const ENVELOPE = '44444444-4444-4444-8444-444444444444'
const ME = '11111111-1111-4111-8111-111111111111'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  blob: null as Uint8Array | null,
  docs: [] as { storage_key: string }[],
  countersigned: [] as string[],
  acts: [] as { userId: string; role: string; documentSha256?: string; consentTextKey: string; sessionSha256: string | null }[],
  blobReads: 0,
  signers: [] as { userId: string; role: 'signer' | 'countersigner' }[],
}))

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  requireSession: async () => ({
    sessionId: 's1', userId: ME, name: 'Emre Kaya', email: 'e@example.com', status: 'active', locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222', organizationName: 'Anadolu', role: 'signing_officer', orgType: 'customer',
    kybTier: 'T2', grants: [], accountKind: 'company', activeMembers: 3, memberships: [], impersonatedBy: null, ip: null,
  }),
  activeTenant: () => ({ tenantId: '22222222-2222-4222-8222-222222222222', orgType: 'customer', dbRole: 'app_tenant', role: 'signing_officer', kybTier: 'T2', userId: ME, grants: [], accountKind: 'company', activeMembers: 3 }),
}))
vi.mock('@/lib/auth/access', () => ({ assert: () => {}, permissionRefusal: () => ({ code: 'permission_denied', meta: {}, detail: '' }) }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))
vi.mock('@/lib/db/client', () => ({ loadClockOverride: async () => null }))
vi.mock('@/lib/queries/market-seller/sql', () => ({
  asSeller: async (_ctx: unknown, fn: (tx: unknown) => unknown) => fn({}),
  raw: (s: TemplateStringsArray) => s.join('?'),
  rows: async () => h.docs,
}))
vi.mock('@/lib/queries/market-seller/documents', async () => ({
  sha256Hex: (b: Uint8Array) => createHash('sha256').update(b).digest('hex'),
  envelopeById: async (id: string) => (id === ENVELOPE ? { id, signers: h.signers, state: 'sent', documentSha256: SHA } : null),
}))
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    blobs: {
      get: async () => {
        h.blobReads++
        return h.blob
      },
    },
    esign: {
      sign: async (id: string, act: (typeof h.acts)[number]) => {
        h.countersigned.push(id)
        h.acts.push(act)
        return { state: 'countersigned' }
      },
    },
  }),
}))

const { countersignAction } = await import('@/lib/actions/market-seller/signatures')

let n = 0
function form(): FormData {
  const f = new FormData()
  n += 1
  f.append('idempotencyKey', `countersign-${String(n).padStart(4, '0')}`)
  f.append('envelopeId', ENVELOPE)
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.countersigned.length = 0
  h.acts.length = 0
  h.blobReads = 0
  h.blob = ORIGINAL
  h.docs = [{ storage_key: 'listing/x/seller_slice_schedule' }]
  h.signers = [{ userId: ME, role: 'countersigner' }]
})

describe('countersignAction — the bytes are hashed again at the click', () => {
  it('TAMPERED bytes → refused document_changed, audited, and the envelope is left unchanged', async () => {
    h.blob = new TextEncoder().encode('{"kind":"seller_slice_schedule","units":"1000"}')
    const out = await countersignAction({ status: 'idle' }, form())
    expect(out.status).toBe('refused')
    expect(out.status === 'refused' && out.code).toBe('document_changed')
    expect(h.countersigned, 'esign.sign is never called').toEqual([])
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0].action).toBe('signature.sign')
    expect(h.audited[0].meta).toMatchObject({ outcome: 'refused', reason: 'document_changed' })
  })

  it('no readable document behind the envelope → refused document_unavailable, never signed blind', async () => {
    h.docs = []
    const out = await countersignAction({ status: 'idle' }, form())
    expect(out.status === 'refused' && out.code).toBe('document_unavailable')
    expect(h.countersigned).toEqual([])
  })

  it('a missing blob is not a match → refused document_changed', async () => {
    h.blob = null
    const out = await countersignAction({ status: 'idle' }, form())
    expect(out.status === 'refused' && out.code).toBe('document_changed')
    expect(h.countersigned).toEqual([])
  })

  it('bytes that still hash to the record → signed', async () => {
    const out = await countersignAction({ status: 'idle' }, form())
    expect(out.status).toBe('ok')
    expect(h.countersigned).toEqual([ENVELOPE])
    // The person's own act, in the role the envelope names them in, over the sha256 the page showed (lane L5).
    expect(h.acts[0]).toMatchObject({ userId: ME, role: 'countersigner', documentSha256: SHA, consentTextKey: 'esign.consent.first_party.v1' })
    expect(h.acts[0].sessionSha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('a person not named on the envelope → not_a_signer, before the bytes are read', async () => {
    h.signers = [{ userId: '55555555-5555-4555-8555-555555555555', role: 'countersigner' }]
    h.blob = new TextEncoder().encode('tampered')
    const out = await countersignAction({ status: 'idle' }, form())
    expect(out.status === 'refused' && out.code).toBe('not_a_signer')
    expect(h.blobReads).toBe(0)
    expect(h.countersigned).toEqual([])
  })
})
