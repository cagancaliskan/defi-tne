/* SECURITY-R1 SEC-060 — whoever knows a report id cannot throttle the people who hold its link.
   The per-requester bucket is spent on every request; the per-link bucket only on a failed
   token, and a request with the right token is never refused by it. */
import { describe, expect, it } from 'vitest'

import { linkAllowance, requesterBucketKey } from '@/lib/report/link-gate'
import { hashReportToken, newReportToken, type LinkRow } from '@/lib/report/token'

const ID = '3f0c2a1e-0000-4000-8000-000000000001'

function harness(opts: { requesterLeft?: number; failuresLeft?: number } = {}) {
  let requester = opts.requesterLeft ?? 60
  let failures = opts.failuresLeft ?? 60
  const spent: string[] = []
  return {
    spent,
    gate: {
      takeRequester: async (key: string) => {
        spent.push(`requester:${key}`)
        return { allowed: requester-- > 0 }
      },
      takeFailure: async (id: string) => {
        spent.push(`failure:${id}`)
        return { allowed: failures-- > 0 }
      },
    },
  }
}

const token = newReportToken()
const row: LinkRow = { id: ID, tenantId: 't-1', urlTokenSha256: hashReportToken(token), expiresAt: '2026-09-28T09:00:00.000Z', revokedAt: null }

describe('the report link gate', () => {
  it('keys the requester bucket on the coarsened address', () => {
    expect(requesterBucketKey(ID, '203.0.113.77')).toBe(`${ID}:ip:203.0.113.0`)
    expect(requesterBucketKey(ID, '2001:db8:1:2::1')).toBe(requesterBucketKey(ID, '2001:db8:1:ffff::9'))
    expect(requesterBucketKey(ID, '203.0.113.77')).toBe(requesterBucketKey(ID, '203.0.113.5'))
    expect(requesterBucketKey(ID, '198.51.100.1')).not.toBe(requesterBucketKey(ID, '203.0.113.5'))
    expect(requesterBucketKey(ID, null)).toBe(`${ID}:ip:unknown`)
  })

  it('the right token spends only the requester bucket', async () => {
    const h = harness()
    const out = await linkAllowance({ id: ID, ip: '203.0.113.7' }, h.gate, async () => row, token)
    expect(out).toMatchObject({ allowed: true, tokenMatched: true })
    expect(h.spent).toEqual([`requester:${requesterBucketKey(ID, '203.0.113.7')}`])
  })

  it('an exhausted per-link bucket (someone hammering wrong tokens) never refuses the right token', async () => {
    const h = harness({ failuresLeft: 0 })
    const ok = await linkAllowance({ id: ID, ip: '198.51.100.9' }, h.gate, async () => row, token)
    expect(ok.allowed).toBe(true)
    const bad = await linkAllowance({ id: ID, ip: '198.51.100.9' }, h.gate, async () => row, newReportToken())
    expect(bad).toMatchObject({ allowed: false, tokenMatched: false })
  })

  it('a wrong, malformed or missing token, and an unknown id, spend the per-link bucket alike', async () => {
    for (const [read, presented] of [
      [async () => row, newReportToken()],
      [async () => row, 'short'],
      [async () => row, null],
      [async () => null, token],
    ] as const) {
      const h = harness()
      const out = await linkAllowance({ id: ID, ip: '203.0.113.7' }, h.gate, read, presented)
      expect(out.tokenMatched).toBe(false)
      expect(h.spent).toContain(`failure:${ID}`)
    }
  })

  it('an exhausted requester bucket refuses before the row is read', async () => {
    const h = harness({ requesterLeft: 0 })
    let read = false
    const out = await linkAllowance({ id: ID, ip: '203.0.113.7' }, h.gate, async () => {
      read = true
      return row
    }, token)
    expect(out.allowed).toBe(false)
    expect(read).toBe(false)
  })

  it('fix round (verifier 3 #9): with no client address, the right token is never refused by the shared "unknown" bucket and spends nothing', async () => {
    const h = harness({ requesterLeft: 0, failuresLeft: 0 })
    const ok = await linkAllowance({ id: ID, ip: null }, h.gate, async () => row, token)
    expect(ok).toMatchObject({ allowed: true, tokenMatched: true })
    expect(h.spent).toEqual([])
  })

  it('with no client address, a failed token spends the shared requester bucket and the per-link one', async () => {
    const h = harness()
    const bad = await linkAllowance({ id: ID, ip: null }, h.gate, async () => row, newReportToken())
    expect(bad).toMatchObject({ allowed: true, tokenMatched: false })
    expect(h.spent).toEqual([`requester:${requesterBucketKey(ID, null)}`, `failure:${ID}`])
    const exhausted = harness({ requesterLeft: 0 })
    expect((await linkAllowance({ id: ID, ip: null }, exhausted.gate, async () => row, 'short')).allowed).toBe(false)
  })
})
