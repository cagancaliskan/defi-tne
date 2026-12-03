/* SECURITY-R1 SEC-032 — the pure halves of lib/jobs/audit.ts: where the hourly ship may write
   (`shipTarget`), who the anchor goes to beyond the compliance seats (`auditorAddresses`), and
   the template it goes through. The database halves (the anchor mail, the per-chain ship, the
   verifier over genesis, head and anchor) are tests/db/audit-anchor.test.ts.

   `lib/db/client.ts` builds its pool at import time; mocked away, as tests/unit/jobs/registry
   does, because nothing here touches a database. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { ANCHOR_TEMPLATE, auditorAddresses, shipTarget } = await import('@/lib/jobs/audit')
const { mailTemplate } = await import('@/adapters/mock/templates')

describe('shipTarget — a copy that vanishes with the process is not a copy', () => {
  it('in the dev tier, refuses a Vercel function filesystem (a preview) whatever the directory', () => {
    expect(shipTarget({ VERCEL: '1', AUDIT_SHIP_DIR: '/mnt/audit' })).toEqual({ ok: false, reason: 'vercel_function_filesystem', dir: '/mnt/audit' })
    expect(shipTarget({ VERCEL: '1', APP_ENV: 'dev' })).toMatchObject({ ok: false, reason: 'vercel_function_filesystem' })
  })

  it('in the dev tier, the local default stands in (debt #5)', () => {
    expect(shipTarget({})).toEqual({ ok: true, kind: 'dir', dir: '.data/audit-ship' })
    expect(shipTarget({ APP_ENV: 'dev', AUDIT_SHIP_DIR: '/tmp/x' })).toEqual({ ok: true, kind: 'dir', dir: '/tmp/x' })
  })

  /* Round 4 · Part 3 · Stage A, lane L7 (CONNECT LIST row 4): the hardened tiers ship to the Object Lock bucket, never
     to a directory — on Vercel or off it. */
  it('in a hardened tier, the target is S3 with its retention — on Vercel too', () => {
    for (const tier of ['staging', 'production']) {
      expect(shipTarget({ APP_ENV: tier, S3_BUCKET_AUDIT: 'te-audit', S3_AUDIT_RETENTION_DAYS: '2555' })).toEqual({ ok: true, kind: 's3', bucket: 'te-audit', retentionDays: 2555 })
      expect(shipTarget({ APP_ENV: tier, VERCEL: '1', S3_BUCKET_AUDIT: 'te-audit', S3_AUDIT_RETENTION_DAYS: '7' })).toEqual({ ok: true, kind: 's3', bucket: 'te-audit', retentionDays: 7 })
    }
  })

  it('in a hardened tier, a missing bucket or retention is refused (and a directory is no substitute)', () => {
    expect(shipTarget({ APP_ENV: 'production' })).toEqual({ ok: false, reason: 's3_unconfigured', dir: null })
    expect(shipTarget({ NODE_ENV: 'production', AUDIT_SHIP_DIR: '/mnt/audit-ship' })).toEqual({ ok: false, reason: 's3_unconfigured', dir: null })
    expect(shipTarget({ APP_ENV: 'staging', S3_BUCKET_AUDIT: 'te-audit' })).toEqual({ ok: false, reason: 's3_unconfigured', dir: null })
    for (const days of ['0', '', '  ', '-1', '1.5', 'ten']) {
      expect(shipTarget({ APP_ENV: 'production', S3_BUCKET_AUDIT: 'te-audit', S3_AUDIT_RETENTION_DAYS: days }), days).toEqual({ ok: false, reason: 's3_unconfigured', dir: null })
    }
    expect(shipTarget({ APP_ENV: 'production', S3_BUCKET_AUDIT: '   ', S3_AUDIT_RETENTION_DAYS: '30' })).toEqual({ ok: false, reason: 's3_unconfigured', dir: null })
  })
})

describe('auditorAddresses — AUDIT_ANCHOR_TO', () => {
  it('reads a comma-separated list, trims it, and drops what is not an address', () => {
    expect(auditorAddresses({ AUDIT_ANCHOR_TO: ' auditor@firm.example , not-an-address,second@firm.example,,a@b ' })).toEqual(['auditor@firm.example', 'second@firm.example'])
  })

  it('is empty when unset', () => {
    expect(auditorAddresses({})).toEqual([])
  })
})

describe('the anchor template', () => {
  it('mails through a catalogued template carrying the time, the chain count, the digest and the heads themselves (fix round)', () => {
    expect(mailTemplate(ANCHOR_TEMPLATE)?.vars).toEqual(['time', 'chains', 'digest', 'heads'])
  })
})
