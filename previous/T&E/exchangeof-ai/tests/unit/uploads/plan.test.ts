/* lib/uploads/plan.ts — the chunked upload's numbers, held equal everywhere they are written (Round 4 · Part 3 · Stage A,
   lane L7; ADR-0017 §3 decision 10): the browser cuts by them, the routes accept by them, migration 1303's CHECKs
   refuse by them, and each purpose's cap is its consuming handler's own. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { isUploadId, normaliseMime, openRefusal, partBytesOf, partCountOf, partRanges, UPLOAD_PART_BYTES, UPLOAD_PURPOSES } from '@/lib/uploads/plan'

/** A handler's cap as its source writes it (`export const X = <n> * 1024 * 1024`): the handlers pull the whole app in
 *  at import, and the number is what is being held equal. */
function capOf(file: string, name: string): number {
  const m = new RegExp(`export const ${name} = (\\d+) \\* 1024 \\* 1024\\b`).exec(readFileSync(join(process.cwd(), file), 'utf8'))
  if (!m) throw new Error(`${file}: ${name} is not written as <n> * 1024 * 1024`)
  return Number(m[1]) * 1024 * 1024
}
const ORDER_FORM_MAX_BYTES = capOf('lib/actions/register/order-form-handler.ts', 'ORDER_FORM_MAX_BYTES')
const USAGE_CSV_MAX_BYTES = capOf('lib/actions/register/csv-handler.ts', 'USAGE_CSV_MAX_BYTES')

const SQL = readFileSync(join(process.cwd(), 'db/migrations/1303_upload_sessions.sql'), 'utf8')
const MiB = 1024 * 1024

describe('the part size', () => {
  it('is 4 MiB — under Vercel\'s 4.5 MB request cap with room for the request line and headers', () => {
    expect(UPLOAD_PART_BYTES).toBe(4 * MiB)
    expect(UPLOAD_PART_BYTES + 64 * 1024).toBeLessThan(4_500_000)
  })

  it('is the number 1303 checks, and the one ops.upload_open divides by', () => {
    expect(SQL).toContain(`CHECK (part_size = ${UPLOAD_PART_BYTES})`)
    expect(SQL).toContain(`(p_byte_size + ${UPLOAD_PART_BYTES} - 1) / ${UPLOAD_PART_BYTES}`)
    expect(SQL).toContain(`byte_size BETWEEN 1 AND ${UPLOAD_PART_BYTES}`)
  })
})

describe('the purposes', () => {
  it('cap each file at its consuming handler\'s own cap, which 1303 repeats', () => {
    expect(UPLOAD_PURPOSES.order_form.maxBytes).toBe(ORDER_FORM_MAX_BYTES)
    expect(UPLOAD_PURPOSES.usage_csv.maxBytes).toBe(USAGE_CSV_MAX_BYTES)
    expect(SQL).toContain(`WHEN 'order_form' THEN ${ORDER_FORM_MAX_BYTES} ELSE ${USAGE_CSV_MAX_BYTES} END`)
    expect(SQL).toContain(`CHECK (purpose IN (${Object.keys(UPLOAD_PURPOSES).map((p) => `'${p}'`).join(', ')}))`)
  })

  it('ask the consuming handler\'s permission', () => {
    expect(UPLOAD_PURPOSES.order_form.permission).toBe('register.commitment.write')
    expect(UPLOAD_PURPOSES.usage_csv.permission).toBe('register.source.connect')
  })

  it('never need more parts than 1303 allows (n < 16)', () => {
    for (const p of Object.values(UPLOAD_PURPOSES)) expect(partCountOf(p.maxBytes)).toBeLessThanOrEqual(16)
  })
})

describe('cutting a file', () => {
  it('counts the parts and sizes each — exactly 4 MiB but the last', () => {
    expect(partCountOf(1)).toBe(1)
    expect(partCountOf(4 * MiB)).toBe(1)
    expect(partCountOf(4 * MiB + 1)).toBe(2)
    expect(partCountOf(25 * MiB)).toBe(7)
    expect(partBytesOf(25 * MiB, 0)).toBe(4 * MiB)
    expect(partBytesOf(25 * MiB, 6)).toBe(MiB)
    expect(partBytesOf(4 * MiB, 0)).toBe(4 * MiB)
    expect(partBytesOf(10, 0)).toBe(10)
    for (const bad of [-1, 7, 1.5, Number.NaN]) expect(partBytesOf(25 * MiB, bad), String(bad)).toBeNull()
  })

  it('slices contiguous ranges that cover the file once', () => {
    const size = 9 * MiB + 17
    const r = partRanges(size)
    expect(r.map((x) => x.n)).toEqual([0, 1, 2])
    expect(r[0]).toEqual({ n: 0, start: 0, end: 4 * MiB })
    expect(r[2]).toEqual({ n: 2, start: 8 * MiB, end: size })
    expect(r.reduce((a, x) => a + (x.end - x.start), 0)).toBe(size)
    for (const x of r) expect(x.end - x.start).toBe(partBytesOf(size, x.n))
  })
})

describe('opening', () => {
  it('refuses an unknown purpose, an empty or fractional size, and a file over the purpose\'s cap', () => {
    expect(openRefusal('avatar', 10)).toBe('upload_purpose_unknown')
    expect(openRefusal('__proto__', 10)).toBe('upload_purpose_unknown')
    expect(openRefusal('order_form', 0)).toBe('upload_empty')
    expect(openRefusal('order_form', 1.5)).toBe('upload_empty')
    expect(openRefusal('order_form', '10')).toBe('upload_empty')
    expect(openRefusal('order_form', 25 * MiB + 1)).toBe('upload_too_large')
    expect(openRefusal('usage_csv', 20 * MiB + 1)).toBe('upload_too_large')
    expect(openRefusal('order_form', 25 * MiB)).toBeNull()
    expect(openRefusal('usage_csv', 1)).toBeNull()
  })

  it('stores a plain declared type or application/octet-stream', () => {
    expect(normaliseMime('application/pdf')).toBe('application/pdf')
    expect(normaliseMime('Text/CSV; charset=utf-8')).toBe('text/csv')
    for (const bad of ['', undefined, 'pdf', 'text/csv\r\nX: y', 'a'.repeat(200) + '/b']) expect(normaliseMime(bad)).toBe('application/octet-stream')
  })

  it('knows an upload id by its shape', () => {
    expect(isUploadId('11111111-1111-4111-8111-111111111111')).toBe(true)
    for (const bad of ['', 'x', '11111111-1111-4111-8111-11111111111', "1' or '1'='1"]) expect(isUploadId(bad)).toBe(false)
  })
})
