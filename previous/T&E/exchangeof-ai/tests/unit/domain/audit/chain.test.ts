/* The audit hash chain — ADR-05, 05 §2.9, integrity.md §4.1. Tests: key-order
   independence; genesis; tamper detection; per-tenant independence; the pinned fixture.
   SECURITY-R1 SEC-032: every break is reported, and the chain is checked against its
   genesis, its stored head and its last external anchor when those are given. */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { anchorDigest, canonicalJson, chainHash, genesisHash, verifyChain, type AnchoredHead, type AuditRow } from '@/domain/audit'

const FIXTURE = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/audit/canonical.json'), 'utf8')) as {
  tenantId: string
  genesisHash: string
  row: Record<string, unknown>
  canonicalJson: string
  hash: string
}

describe('domain/audit genesisHash', () => {
  it('is sha256 of the tenant uuid', () => {
    expect(genesisHash(FIXTURE.tenantId)).toBe(FIXTURE.genesisHash)
  })
  it('the zero uuid stands in for a tenant-less (platform) chain', () => {
    expect(genesisHash(null)).toBe(genesisHash('00000000-0000-0000-0000-000000000000'))
  })
  it('two different tenants never share a genesis hash', () => {
    expect(genesisHash('11111111-1111-1111-1111-111111111111')).not.toBe(genesisHash('22222222-2222-2222-2222-222222222222'))
  })
})

describe('domain/audit chainHash — the pinned fixture, byte-for-byte', () => {
  it('canonicalJson(row) matches the pinned bytes exactly', () => {
    expect(canonicalJson(FIXTURE.row as never)).toBe(FIXTURE.canonicalJson)
  })
  it('chainHash(genesis, row) matches the pinned hash exactly', () => {
    expect(chainHash(FIXTURE.genesisHash, FIXTURE.row as never)).toBe(FIXTURE.hash)
  })
  it('key order in the input row never changes the hash (JCS key-order independence)', () => {
    const shuffled = Object.fromEntries(Object.entries(FIXTURE.row).reverse())
    expect(chainHash(FIXTURE.genesisHash, shuffled as never)).toBe(FIXTURE.hash)
  })
  it('refuses a row carrying `id`', () => {
    expect(() => chainHash(FIXTURE.genesisHash, { ...FIXTURE.row, id: 'x' } as never)).toThrow()
  })
  it('refuses a row carrying `hash`', () => {
    expect(() => chainHash(FIXTURE.genesisHash, { ...FIXTURE.row, hash: 'x' } as never)).toThrow()
  })
  it('refuses a row whose own prev_hash disagrees with the argument', () => {
    expect(() => chainHash('deadbeef', FIXTURE.row as never)).toThrow()
  })
})

function row(prevHash: string, action: string, at: string, hash: string): AuditRow {
  return { prev_hash: prevHash, action, at, hash }
}

describe('domain/audit verifyChain', () => {
  it('verifies a well-formed three-row chain', () => {
    const genesis = genesisHash('11111111-1111-1111-1111-111111111111')
    const r1hash = chainHash(genesis, { prev_hash: genesis, action: 'auth.sign_in', at: '2026-09-14T09:00:00.000Z' })
    const r1 = row(genesis, 'auth.sign_in', '2026-09-14T09:00:00.000Z', r1hash)
    const r2hash = chainHash(r1hash, { prev_hash: r1hash, action: 'listing.transition.listed', at: '2026-09-14T09:05:00.000Z' })
    const r2 = row(r1hash, 'listing.transition.listed', '2026-09-14T09:05:00.000Z', r2hash)
    expect(verifyChain([r1, r2])).toEqual({ ok: true, breaks: [] })
  })

  it('detects tamper at row k — a changed field breaks that row, not earlier ones', () => {
    const genesis = genesisHash('11111111-1111-1111-1111-111111111111')
    const r1hash = chainHash(genesis, { prev_hash: genesis, action: 'auth.sign_in', at: '2026-09-14T09:00:00.000Z' })
    const r1 = row(genesis, 'auth.sign_in', '2026-09-14T09:00:00.000Z', r1hash)
    const r2hash = chainHash(r1hash, { prev_hash: r1hash, action: 'listing.transition.listed', at: '2026-09-14T09:05:00.000Z' })
    const r2good = row(r1hash, 'listing.transition.listed', '2026-09-14T09:05:00.000Z', r2hash)
    const r3hash = chainHash(r2hash, { prev_hash: r2hash, action: 'match.create', at: '2026-09-14T09:10:00.000Z' })
    const r3 = row(r2hash, 'match.create', '2026-09-14T09:10:00.000Z', r3hash)

    // Tamper row 2 (index 1): the action changes but the stored hash does not.
    const r2tampered: AuditRow = { ...r2good, action: 'listing.transition.rejected' }
    expect(verifyChain([r1, r2tampered, r3])).toEqual({ ok: false, brokenAt: 1, breaks: [{ index: 1, reason: 'hash' }] })
  })

  it('detects a broken chain link (prev_hash does not match the previous row hash)', () => {
    const genesis = genesisHash('11111111-1111-1111-1111-111111111111')
    const r1hash = chainHash(genesis, { prev_hash: genesis, action: 'auth.sign_in', at: '2026-09-14T09:00:00.000Z' })
    const r1 = row(genesis, 'auth.sign_in', '2026-09-14T09:00:00.000Z', r1hash)
    const r2 = row('not-the-real-prev-hash', 'match.create', '2026-09-14T09:10:00.000Z', 'irrelevant')
    // The link is broken AND the stored hash is not the row's: both are reported.
    expect(verifyChain([r1, r2])).toEqual({
      ok: false,
      brokenAt: 1,
      breaks: [
        { index: 1, reason: 'link' },
        { index: 1, reason: 'hash' },
      ],
    })
  })

  it('per-tenant independence — the same action/at under two tenants hashes to two different chains', () => {
    const genesisA = genesisHash('11111111-1111-1111-1111-111111111111')
    const genesisB = genesisHash('22222222-2222-2222-2222-222222222222')
    const baseRow = { prev_hash: genesisA, action: 'auth.sign_in', at: '2026-09-14T09:00:00.000Z' }
    const hashUnderA = chainHash(genesisA, baseRow)
    const rowUnderB = { ...baseRow, prev_hash: genesisB }
    const hashUnderB = chainHash(genesisB, rowUnderB)
    expect(hashUnderA).not.toBe(hashUnderB)
  })
})

/* ── SEC-032: genesis, head, anchor, every break ──────────────────────────────────────── */

const TENANT = '11111111-1111-1111-1111-111111111111'

/** A well-formed chain of `n` rows with ids '1'…'n' on `tenant`'s chain, starting at `from`
 *  (the genesis by default) — what `writeAudit` would have written. */
function chainOf(n: number, opts: { tenant?: string | null; from?: string; firstId?: number; action?: (i: number) => string } = {}): (AuditRow & { id: string })[] {
  const out: (AuditRow & { id: string })[] = []
  let prev = opts.from ?? genesisHash(opts.tenant === undefined ? TENANT : opts.tenant)
  for (let i = 0; i < n; i++) {
    const body = { prev_hash: prev, action: opts.action ? opts.action(i) : `test.event.${i}`, at: `2026-09-14T09:0${i % 10}:00.000Z` }
    const hash = chainHash(prev, body)
    out.push({ id: String((opts.firstId ?? 1) + i), ...body, hash })
    prev = hash
  }
  return out
}

/** Re-hash `rows` from `start` onwards as an insider with the table owner's rights would. */
function relinkFrom(rows: (AuditRow & { id: string })[], start: number): (AuditRow & { id: string })[] {
  const out = rows.map((r) => ({ ...r }))
  for (let i = start; i < out.length; i++) {
    const prev = i === 0 ? out[0]!.prev_hash : out[i - 1]!.hash
    const { id, hash: _h, ...rest } = out[i]!
    void _h
    const body = { ...rest, prev_hash: prev }
    out[i] = { id, ...body, hash: chainHash(prev, body) }
  }
  return out
}

describe('verifyChain · genesis (SEC-032)', () => {
  it('passes a chain that starts at its own genesis', () => {
    expect(verifyChain(chainOf(3), { chainKey: TENANT })).toEqual({ ok: true, breaks: [] })
  })

  it('the platform chain: null and the zero uuid are the same key', () => {
    const rows = chainOf(2, { tenant: null })
    expect(verifyChain(rows, { chainKey: null }).ok).toBe(true)
    expect(verifyChain(rows, { chainKey: '00000000-0000-0000-0000-000000000000' }).ok).toBe(true)
  })

  it('a chain whose first rows were deleted (the rest intact) is broken at row 0', () => {
    const rows = chainOf(4).slice(2)
    expect(verifyChain(rows).ok).toBe(true) // internally consistent …
    expect(verifyChain(rows, { chainKey: TENANT })).toEqual({ ok: false, brokenAt: 0, breaks: [{ index: 0, id: '3', reason: 'genesis' }] })
  })

  it("editing row 0's prev_hash and re-hashing the whole chain is still caught", () => {
    const rows = chainOf(3)
    rows[0] = { ...rows[0]!, prev_hash: 'f'.repeat(64) }
    const forged = relinkFrom(rows, 0)
    expect(verifyChain(forged).ok).toBe(true)
    expect(verifyChain(forged, { chainKey: TENANT }).breaks).toEqual([{ index: 0, id: '1', reason: 'genesis' }])
  })

  it("the genesis of another tenant's chain is not this chain's", () => {
    const rows = chainOf(2, { tenant: '22222222-2222-2222-2222-222222222222' })
    expect(verifyChain(rows, { chainKey: TENANT }).breaks[0]?.reason).toBe('genesis')
  })
})

describe('verifyChain · the head (SEC-032)', () => {
  it('passes when the last row is the stored head', () => {
    const rows = chainOf(3)
    expect(verifyChain(rows, { chainKey: TENANT, head: { lastHash: rows[2]!.hash, lastId: '3' } }).ok).toBe(true)
  })

  it('deleting the last row is broken — invisible to the linkage alone', () => {
    const rows = chainOf(3)
    const cut = rows.slice(0, 2)
    expect(verifyChain(cut).ok).toBe(true)
    expect(verifyChain(cut, { head: { lastHash: rows[2]!.hash, lastId: '3' } })).toEqual({
      ok: false,
      brokenAt: 1,
      breaks: [{ index: 1, id: '2', reason: 'head' }],
    })
  })

  it('a head naming another id than the last row is broken', () => {
    const rows = chainOf(2)
    expect(verifyChain(rows, { head: { lastHash: rows[1]!.hash, lastId: '9' } }).breaks).toEqual([{ index: 1, id: '2', reason: 'head' }])
  })

  it('rows with no head, and a head with no rows, are both broken', () => {
    expect(verifyChain(chainOf(2), { head: null }).breaks).toEqual([{ index: 1, id: '2', reason: 'head' }])
    expect(verifyChain([], { head: { lastHash: 'a'.repeat(64), lastId: '1' } })).toEqual({ ok: false, brokenAt: 0, breaks: [{ index: 0, reason: 'head' }] })
  })

  it('an empty chain with no head is intact', () => {
    expect(verifyChain([], { chainKey: TENANT, head: null })).toEqual({ ok: true, breaks: [] })
  })
})

describe('verifyChain · every break, not only the first (SEC-032)', () => {
  it('reports two edits in one chain, each at its own row', () => {
    const rows = chainOf(4)
    rows[0] = { ...rows[0]!, action: 'edited.first' }
    rows[2] = { ...rows[2]!, action: 'edited.third' }
    expect(verifyChain(rows, { chainKey: TENANT }).breaks).toEqual([
      { index: 0, id: '1', reason: 'hash' },
      { index: 2, id: '3', reason: 'hash' },
    ])
  })

  it('a row removed from the middle breaks the link at the next row, and nothing else', () => {
    const rows = chainOf(4)
    const gap = [rows[0]!, rows[1]!, rows[3]!]
    expect(verifyChain(gap, { chainKey: TENANT, head: { lastHash: rows[3]!.hash, lastId: '4' } }).breaks).toEqual([{ index: 2, id: '4', reason: 'link' }])
  })

  it('a row that cannot be hashed is malformed, and the walk goes on', () => {
    const rows = chainOf(3)
    const bad = [rows[0]!, { ...rows[1]!, detail: Number.NaN as never }, rows[2]!]
    expect(verifyChain(bad).breaks).toEqual([{ index: 1, id: '2', reason: 'malformed' }])
  })
})

describe('verifyChain · the anchor (SEC-032)', () => {
  it('a chain rewritten from row 2 onwards, head included, fails only against the anchor', () => {
    const rows = chainOf(4)
    const anchor = { lastId: '3', lastHash: rows[2]!.hash }
    const edited = rows.map((r, i) => (i === 1 ? { ...r, action: 'rewritten' } : r))
    const forged = relinkFrom(edited, 1)
    const head = { lastHash: forged[3]!.hash, lastId: '4' }
    expect(verifyChain(forged, { chainKey: TENANT, head }).ok).toBe(true)
    expect(verifyChain(forged, { chainKey: TENANT, head, anchor })).toEqual({ ok: false, brokenAt: 2, breaks: [{ index: 2, id: '3', reason: 'anchor' }] })
  })

  it('an anchored row that no longer exists is broken where it would have been', () => {
    const rows = chainOf(4)
    const anchor = { lastId: '3', lastHash: rows[2]!.hash }
    const cut = relinkFrom([rows[0]!, rows[1]!, rows[3]!], 2)
    expect(verifyChain(cut, { anchor }).breaks).toEqual([{ index: 2, reason: 'anchor' }])
  })

  it('an anchor beyond the rows (the tail was cut after the anchor) is broken at the end', () => {
    const rows = chainOf(10)
    const anchor = { lastId: '10', lastHash: rows[9]!.hash }
    expect(verifyChain(rows.slice(0, 9), { anchor }).breaks).toEqual([{ index: 9, reason: 'anchor' }])
  })

  it('ids compare as numbers, not text ("10" comes after "9")', () => {
    const rows = chainOf(11, { firstId: 1 })
    const anchor = { lastId: '9', lastHash: rows[8]!.hash }
    const withoutNine = relinkFrom([...rows.slice(0, 8), ...rows.slice(9)], 8)
    expect(verifyChain(withoutNine, { anchor }).breaks).toEqual([{ index: 8, reason: 'anchor' }])
  })

  it('rows written after the anchor do not disturb it', () => {
    const rows = chainOf(5)
    expect(verifyChain(rows, { anchor: { lastId: '2', lastHash: rows[1]!.hash } }).ok).toBe(true)
  })
})

describe('anchorDigest (SEC-032)', () => {
  const heads: AnchoredHead[] = [
    { chain_key: '22222222-2222-2222-2222-222222222222', last_id: '7', last_hash: 'b'.repeat(64) },
    { chain_key: '00000000-0000-0000-0000-000000000000', last_id: '9', last_hash: 'a'.repeat(64) },
  ]

  it('is a sha256 hex digest', () => {
    expect(anchorDigest(heads)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('does not depend on the order the heads were read in', () => {
    expect(anchorDigest([...heads].reverse())).toBe(anchorDigest(heads))
  })

  it('changes when any one head changes', () => {
    const moved = heads.map((h, i) => (i === 0 ? { ...h, last_id: '8' } : h))
    expect(anchorDigest(moved)).not.toBe(anchorDigest(heads))
    const rehashed = heads.map((h, i) => (i === 1 ? { ...h, last_hash: 'c'.repeat(64) } : h))
    expect(anchorDigest(rehashed)).not.toBe(anchorDigest(heads))
  })

  it('is the sha256 of the canonical JSON of the heads sorted by chain key', () => {
    const sorted = [...heads].sort((a, b) => (a.chain_key < b.chain_key ? -1 : 1))
    expect(anchorDigest(heads)).toBe(createHash('sha256').update(canonicalJson(sorted as never), 'utf8').digest('hex'))
  })
})

/* SECURITY-R1 SEC-032 (fix round, verifier 3 #3): the heads travel in the mail and come back out. */
describe('formatAnchorHeads / parseAnchorHeads', () => {
  const heads = [
    { chain_key: '0f1e2d3c-4b5a-4968-8776-655443322110', last_id: '97', last_hash: 'b'.repeat(64) },
    { chain_key: '00000000-0000-0000-0000-000000000000', last_id: '412', last_hash: 'a'.repeat(64) },
    { chain_key: '11111111-2222-4333-8444-555555555555', last_id: null, last_hash: 'c'.repeat(64) },
  ]

  it('formats one head per line in the canonical order, and reads them back exactly', async () => {
    const { formatAnchorHeads, parseAnchorHeads, canonicalHeads, anchorDigest } = await import('@/domain/audit')
    const text = formatAnchorHeads(heads)
    expect(text.split('\n')).toHaveLength(3)
    expect(text.split('\n')[0]).toBe(`00000000-0000-0000-0000-000000000000 412 ${'a'.repeat(64)}`)
    expect(parseAnchorHeads(text)).toEqual(canonicalHeads(heads))
    expect(anchorDigest(parseAnchorHeads(text))).toBe(anchorDigest(heads))
  })

  it('reads the heads out of a whole mail body — re-flowed onto one line, upper-cased — and ignores the rest', async () => {
    const { formatAnchorHeads, parseAnchorHeads, canonicalHeads } = await import('@/domain/audit')
    const mail = `Hello,\n\nfingerprint:\n\n${'d'.repeat(64)}\n\nThe latest entry of each chain:\n\n${formatAnchorHeads(heads).toUpperCase().replace(/\n/g, ' ')}\n\nKeep this message.`
    expect(parseAnchorHeads(mail)).toEqual(canonicalHeads(heads))
  })
})
