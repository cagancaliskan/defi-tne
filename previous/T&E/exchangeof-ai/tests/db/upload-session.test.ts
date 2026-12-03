/* 1303 ops.upload + ops.upload_part — a chunked upload belongs to one person of one organisation, is used once, and
   is whole or nothing (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 10).

     1  THE DOORS, AS A TENANT SESSION — open binds the tenant and person from the session (none → 42501); a bad purpose
        or size is 22023; a part must be exactly 4 MiB but the last, of an existing part number, under its own upload's
        key; another person's or another organisation's upload is `upload_not_found`; consume refuses the wrong purpose,
        an incomplete set and a second use; an expired session takes no part; a tenant holds at most eight open;
     2  NO DIRECT WRITE — a tenant may read its own sessions and nobody else's, and write nothing but through the doors;
     3  THE SERVER HALF (lib/uploads/sessions.ts on the mock blob store): open → parts → consume returns the concatenated
        bytes and their sha256; a part whose stored bytes no longer hash to its key is refused (`upload_corrupt`). */
import { createHash } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'upload_session'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const MiB = 1024 * 1024

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { code?: string; message?: string; cause?: { code?: string; message?: string } }
    const code = err.code ?? err.cause?.code ?? ''
    const msg = (err.message ?? '') + (err.cause?.message ?? '')
    const name = /(upload_[a-z_]+):/.exec(msg)?.[1]
    return name ? `${code} ${name}`.trim() : code
  }
}

let A: { tenant: string; user: string; other: string }
let B: { tenant: string; user: string }
let sessions: typeof import('@/lib/uploads/sessions')

const as = <T>(w: { tenant: string; user: string }, fn: (tx: import('../helpers/db').Sql) => Promise<T>) =>
  db.as('app_tenant', { tenantId: w.tenant, userId: w.user, roleSlug: 'owner' }, fn)
const open = (w: { tenant: string; user: string }, purpose: string, size: number) =>
  as(w, async (tx) => (await tx<{ id: string }[]>`SELECT ops.upload_open(${purpose}, ${size}::bigint, 'application/pdf')::text AS id`)[0]!.id)
const key = (id: string, n: number) => `tmp/uploads/${id}/${n}/${'a'.repeat(64)}`
const put = (w: { tenant: string; user: string }, id: string, n: number, size: number, storageKey = key(id, n)) =>
  as(w, (tx) => tx`SELECT ops.upload_part_put(${id}::uuid, ${n}::integer, ${storageKey}, ${'a'.repeat(64)}, ${size}::integer)`)
const consume = (w: { tenant: string; user: string }, id: string, purpose: string) =>
  as(w, (tx) => tx<{ n: number }[]>`SELECT n FROM ops.upload_consume(${id}::uuid, ${purpose})`)

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  sessions = await import('@/lib/uploads/sessions')
  const ta = await makeTenant(db)
  const tb = await makeTenant(db)
  A = { tenant: ta.id, user: await makeUser(db), other: await makeUser(db) }
  B = { tenant: tb.id, user: await makeUser(db) }
})

describe('1 · the doors', () => {
  it('open takes the tenant and the person from the session, never a parameter', async () => {
    const id = await open(A, 'order_form', 5 * MiB)
    const [row] = await db.migrator<{ tenant_id: string; user_id: string; part_count: number; state: string }[]>`SELECT tenant_id::text, user_id::text, part_count, state FROM ops.upload WHERE id = ${id}`
    expect(row).toEqual({ tenant_id: A.tenant, user_id: A.user, part_count: 2, state: 'open' })
    expect(await failure(db.as('app_tenant', { tenantId: A.tenant, userId: null }, (tx) => tx`SELECT ops.upload_open('order_form', 10::bigint, 'application/pdf')`))).toBe('42501 upload_no_session')
  })

  it('refuses a purpose or a size an upload may not have', async () => {
    expect(await failure(open(A, 'avatar', 10))).toBe('22023 upload_invalid')
    expect(await failure(open(A, 'order_form', 0))).toBe('22023 upload_invalid')
    expect(await failure(open(A, 'order_form', 25 * MiB + 1))).toBe('22023 upload_invalid')
    expect(await failure(open(A, 'usage_csv', 20 * MiB + 1))).toBe('22023 upload_invalid')
  })

  it('takes exactly 4 MiB parts but the last, of a part that exists, under its own key', async () => {
    const id = await open(A, 'order_form', 5 * MiB)
    expect(await failure(put(A, id, 0, 4 * MiB - 1))).toBe('22023 upload_part_size')
    expect(await failure(put(A, id, 1, 4 * MiB))).toBe('22023 upload_part_size')
    expect(await failure(put(A, id, 2, MiB))).toBe('22023 upload_part_invalid')
    expect(await failure(put(A, id, 0, 4 * MiB, `tmp/uploads/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}/0/${'a'.repeat(64)}`))).toBe('22023 upload_part_invalid')
    expect(await failure(put(A, id, 0, 4 * MiB))).toBeNull()
    expect(await failure(put(A, id, 0, 4 * MiB))).toBeNull() // a resent part replaces the earlier one
  })

  it('refuses another person\'s or another organisation\'s upload as not found', async () => {
    const id = await open(A, 'order_form', 10)
    expect(await failure(put({ tenant: A.tenant, user: A.other }, id, 0, 10))).toBe('42501 upload_not_found')
    expect(await failure(put(B, id, 0, 10))).toBe('42501 upload_not_found')
    expect(await failure(consume({ tenant: A.tenant, user: A.other }, id, 'order_form'))).toBe('42501 upload_not_found')
  })

  it('consumes once, whole, for its own purpose', async () => {
    const id = await open(A, 'usage_csv', 5 * MiB)
    await put(A, id, 0, 4 * MiB)
    expect(await failure(consume(A, id, 'usage_csv'))).toBe('P0001 upload_incomplete')
    await put(A, id, 1, MiB)
    expect(await failure(consume(A, id, 'order_form'))).toBe('42501 upload_not_found')
    expect((await consume(A, id, 'usage_csv')).map((r) => r.n)).toEqual([0, 1])
    expect(await failure(consume(A, id, 'usage_csv'))).toBe('P0001 upload_consumed')
    expect(await failure(put(A, id, 1, MiB))).toBe('P0001 upload_consumed')
  })

  it('takes no part after an hour', async () => {
    const id = await open(A, 'order_form', 10)
    await db.migrator`UPDATE ops.upload SET created_at = ops.now() - interval '2 hours', expires_at = ops.now() - interval '1 hour' WHERE id = ${id}`
    expect(await failure(put(A, id, 0, 10))).toBe('P0001 upload_expired')
    expect(await failure(consume(A, id, 'order_form'))).toBe('P0001 upload_expired')
  })

  it('holds a tenant to eight open sessions', async () => {
    const t = await makeTenant(db)
    const w = { tenant: t.id, user: await makeUser(db) }
    for (let i = 0; i < 8; i++) await open(w, 'order_form', 10)
    expect(await failure(open(w, 'order_form', 10))).toBe('P0001 upload_too_many_open')
  })
})

describe('2 · no direct write', () => {
  it('a tenant reads its own sessions only, and writes nothing directly', async () => {
    const id = await open(A, 'order_form', 10)
    expect((await as(A, (tx) => tx`SELECT id FROM ops.upload WHERE id = ${id}`)).length).toBe(1)
    expect((await as(B, (tx) => tx`SELECT id FROM ops.upload WHERE id = ${id}`)).length).toBe(0)
    expect(await failure(as(A, (tx) => tx`UPDATE ops.upload SET state = 'consumed', consumed_at = ops.now() WHERE id = ${id}`))).toBe('42501')
    expect(await failure(as(A, (tx) => tx`INSERT INTO ops.upload (tenant_id, user_id, purpose, mime, byte_size, part_count, expires_at) VALUES (${A.tenant}, ${A.user}, 'order_form', 'application/pdf', 10, 1, ops.now() + interval '1 hour')`))).toBe('42501')
    expect(await failure(as(A, (tx) => tx`INSERT INTO ops.upload_part (upload_id, tenant_id, n, storage_key, sha256, byte_size) VALUES (${id}, ${A.tenant}, 0, ${key(id, 0)}, ${'a'.repeat(64)}, 10)`))).toBe('42501')
    expect(await failure(as(A, (tx) => tx`DELETE FROM ops.upload WHERE id = ${id}`))).toBe('42501')
  })
})

describe('3 · the server half on the mock blob store', () => {
  const ctx = () => ({ tenantId: A.tenant, userId: A.user, orgType: 'customer' as const, dbRole: 'app_tenant' as const, role: 'owner' as const, kybTier: 'T2' as const, grants: [], accountKind: 'company' as const, activeMembers: 2 })

  it('opens, takes the parts and hands back the whole file once', async () => {
    const file = new Uint8Array(4 * MiB + 1234)
    for (let i = 0; i < file.length; i++) file[i] = i % 251
    const { uploadId, partCount } = await sessions.openUpload(ctx(), { purpose: 'order_form', byteSize: file.byteLength, mime: 'application/pdf' })
    expect(partCount).toBe(2)
    const row = (await sessions.uploadOf(ctx(), uploadId))!
    await sessions.putPart(ctx(), row, 1, file.subarray(4 * MiB))
    await sessions.putPart(ctx(), row, 0, file.subarray(0, 4 * MiB))
    const out = await sessions.consumeUpload(ctx(), uploadId, 'order_form')
    expect(out.bytes.byteLength).toBe(file.byteLength)
    expect(out.sha256).toBe(createHash('sha256').update(file).digest('hex'))
    expect(out.mime).toBe('application/pdf')
    await expect(sessions.consumeUpload(ctx(), uploadId, 'order_form')).rejects.toMatchObject({ code: 'upload_consumed' })
  })

  it('refuses a part of the wrong size before storing it, and a corrupted part at consume', async () => {
    const { uploadId } = await sessions.openUpload(ctx(), { purpose: 'usage_csv', byteSize: 10, mime: 'text/csv' })
    const row = (await sessions.uploadOf(ctx(), uploadId))!
    await expect(sessions.putPart(ctx(), row, 0, new Uint8Array(9))).rejects.toMatchObject({ code: 'upload_part_size' })
    await sessions.putPart(ctx(), row, 0, new TextEncoder().encode('a,b,c\n1,2,'))
    // The mock blob row is changed under the key: the bytes no longer hash to the name they are stored by.
    await db.migrator`UPDATE mock.blob SET bytes = ${Buffer.from('x,y,z\n9,9,')} WHERE storage_key LIKE ${`tmp/uploads/${uploadId}/0/%`}`
    await expect(sessions.consumeUpload(ctx(), uploadId, 'usage_csv')).rejects.toMatchObject({ code: 'upload_corrupt' })
    // Refused before the door: still open.
    const [s] = await db.migrator<{ state: string }[]>`SELECT state FROM ops.upload WHERE id = ${uploadId}`
    expect(s!.state).toBe('open')
  })

  it('another person of the same organisation does not see the session as theirs', async () => {
    const { uploadId } = await sessions.openUpload(ctx(), { purpose: 'order_form', byteSize: 10 })
    expect(await sessions.uploadOf({ ...ctx(), userId: A.other }, uploadId)).toBeNull()
    await expect(sessions.consumeUpload({ ...ctx(), userId: A.other }, uploadId, 'order_form')).rejects.toMatchObject({ code: 'upload_not_found' })
  })
})
