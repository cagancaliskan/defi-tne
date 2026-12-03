/* components/app/chunked-upload.tsx — the browser's half (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 10):
   one session, then every 4 MiB slice in order to the app's OWN origin, a lost part retried, a refusal returned as the
   server's code and never retried, and no exception escapes. `fetch` is stubbed; nothing leaves the process. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { uploadInParts } from '@/components/app/chunked-upload'

const MiB = 1024 * 1024
const UPLOAD = '33333333-3333-4333-8333-333333333333'

type Call = { url: string; method: string; bytes: number; credentials?: string; body?: string }

function stub(answer: (c: Call, i: number) => Response | Promise<Response>): Call[] {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = init.body
    const bytes = body instanceof Blob ? body.size : typeof body === 'string' ? body.length : 0
    const c: Call = { url, method: String(init.method), bytes, credentials: init.credentials, body: typeof body === 'string' ? body : undefined }
    calls.push(c)
    return answer(c, calls.length - 1)
  })
  return calls
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

describe('uploadInParts', () => {
  it('opens one session and sends every slice, in order, to its own origin', async () => {
    const calls = stub((c) => (c.method === 'POST' ? json(201, { uploadId: UPLOAD, partBytes: 4 * MiB, partCount: 3 }) : json(200, { n: 0, sha256: 'x' })))
    const progress: number[] = []
    const out = await uploadInParts(new Blob([new Uint8Array(9 * MiB)], { type: 'application/pdf' }), 'order_form', { onProgress: (sent) => progress.push(sent) })
    expect(out).toEqual({ ok: true, uploadId: UPLOAD })
    expect(calls.map((c) => `${c.method} ${c.url} ${c.bytes}`)).toEqual([
      `POST /api/uploads ${calls[0]!.bytes}`,
      `PUT /api/uploads/${UPLOAD}/parts/0 ${4 * MiB}`,
      `PUT /api/uploads/${UPLOAD}/parts/1 ${4 * MiB}`,
      `PUT /api/uploads/${UPLOAD}/parts/2 ${MiB}`,
    ])
    expect(JSON.parse(calls[0]!.body!)).toEqual({ purpose: 'order_form', byteSize: 9 * MiB, mime: 'application/pdf' })
    expect(calls.every((c) => c.credentials === 'same-origin' && c.url.startsWith('/api/uploads'))).toBe(true)
    expect(progress).toEqual([0, 4 * MiB, 8 * MiB, 9 * MiB])
  })

  it('retries a part lost to the network or a 5xx, twice, and gives up with upload_failed', async () => {
    let lost = 0
    stub((c) => {
      if (c.method === 'POST') return json(201, { uploadId: UPLOAD })
      if (lost++ < 2) throw new TypeError('network')
      return json(200, { n: 0 })
    })
    expect(await uploadInParts(new Blob([new Uint8Array(10)]), 'usage_csv')).toEqual({ ok: true, uploadId: UPLOAD })
    stub((c) => (c.method === 'POST' ? json(201, { uploadId: UPLOAD }) : new Response('boom', { status: 503 })))
    expect(await uploadInParts(new Blob([new Uint8Array(10)]), 'usage_csv')).toEqual({ ok: false, code: 'upload_failed', status: 503 })
  })

  it('returns a refusal as the server\'s code, without retrying it', async () => {
    const calls = stub((c) => (c.method === 'POST' ? json(201, { uploadId: UPLOAD }) : json(410, { refused: 'upload_expired' })))
    expect(await uploadInParts(new Blob([new Uint8Array(10)]), 'usage_csv')).toEqual({ ok: false, code: 'upload_expired', status: 410 })
    expect(calls).toHaveLength(2)
    stub(() => new Response('permission_denied', { status: 403 }))
    expect(await uploadInParts(new Blob([new Uint8Array(10)]), 'usage_csv')).toEqual({ ok: false, code: 'permission_denied', status: 403 })
    stub(() => {
      throw new TypeError('offline')
    })
    expect(await uploadInParts(new Blob([new Uint8Array(10)]), 'order_form')).toEqual({ ok: false, code: 'upload_failed', status: 0 })
  })
})
