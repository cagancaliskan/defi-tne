'use client'
/* A FILE IN 4 MiB PARTS, TO OUR OWN ORIGIN (Round 4 · Part 3 · Stage A, lane L7; plan deviation 2: "Large uploads:
   chunked, same-origin (≤ 4 MiB parts to our own route handlers, concatenated server-side); CSP unchanged"; ADR-0017
   §3 decision 10).

   Vercel refuses a function request over 4.5 MB, and an Order Form may be 25 MB. With JavaScript, an upload zone hands
   its file to `uploadInParts`: it opens a session (`POST /api/uploads`), sends each 4 MiB slice in turn
   (`PUT /api/uploads/<id>/parts/<n>`, the last slice shorter, a failed part retried twice), and resolves with the
   session's id. The zone then posts its OWN handler a small form carrying `uploadId` in place of `file`
   (lib/actions/register/{order-form,csv}-handler.ts), which concatenates the parts server-side and goes on exactly as
   if the file had come whole. Every request is same-origin with the session cookie (CSP `connect-src 'self'` is the
   browser's half of rule 8); nothing goes to a storage vendor from the browser.

   WITHOUT JAVASCRIPT nothing here runs: the zone's plain multipart <form> posts the file in one body to the same
   handler, as it always did (a file over the platform's request cap is then refused by the platform, and the page says
   so in the handler's own words). This module draws nothing — it is the transport the existing zones call, so their
   look, their words and their no-script fallback stay theirs (rule 16: the drop zone is the catalog's, unmodified). */
import { useCallback, useRef, useState } from 'react'

import { uploadRoutes } from '@/lib/routes'
import { partRanges, type UploadPurpose } from '@/lib/uploads/plan'

export type ChunkedUploadResult =
  | { ok: true; uploadId: string }
  /** `code` is the server's refusal (`upload_too_large`, `permission_denied`, …) or `upload_failed` for the network. */
  | { ok: false; code: string; status: number }

const PART_RETRIES = 2

/** The server's refusal code; a 5xx is the platform failing, never a refusal about this file. */
async function codeOf(res: Response): Promise<string> {
  if (res.status >= 500) return 'upload_failed'
  try {
    if ((res.headers.get('content-type') ?? '').includes('application/json')) {
      const body = (await res.json()) as { refused?: unknown }
      if (typeof body.refused === 'string' && /^[a-z_]+$/.test(body.refused)) return body.refused
    }
    const text = (await res.text()).trim()
    return /^[a-z_]+$/.test(text) ? text : 'upload_failed'
  } catch {
    return 'upload_failed'
  }
}

/** Send `file` in parts for `purpose`. Never throws: a refusal or a lost connection is a result. */
export async function uploadInParts(
  file: Blob,
  purpose: UploadPurpose,
  opts: { signal?: AbortSignal; onProgress?: (sentBytes: number, totalBytes: number) => void } = {},
): Promise<ChunkedUploadResult> {
  const init = { credentials: 'same-origin' as const, signal: opts.signal }
  try {
    const opened = await fetch(uploadRoutes.open, {
      ...init,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ purpose, byteSize: file.size, mime: file.type || 'application/octet-stream' }),
    })
    if (opened.status !== 201) return { ok: false, code: await codeOf(opened), status: opened.status }
    const { uploadId } = (await opened.json()) as { uploadId: string }
    let sent = 0
    opts.onProgress?.(0, file.size)
    for (const { n, start, end } of partRanges(file.size)) {
      let res: Response | null = null
      for (let attempt = 0; attempt <= PART_RETRIES; attempt++) {
        try {
          res = await fetch(uploadRoutes.part(uploadId, n), {
            ...init,
            method: 'PUT',
            headers: { 'Content-Type': 'application/octet-stream', Accept: 'application/json' },
            body: file.slice(start, end),
          })
        } catch (e) {
          if (opts.signal?.aborted) throw e
          res = null
        }
        // A refusal is the server's answer about this upload and is not retried; a lost connection or a 5xx is.
        if (res && (res.ok || res.status < 500)) break
      }
      if (!res) return { ok: false, code: 'upload_failed', status: 0 }
      if (!res.ok) return { ok: false, code: await codeOf(res), status: res.status }
      sent += end - start
      opts.onProgress?.(sent, file.size)
    }
    return { ok: true, uploadId }
  } catch {
    return { ok: false, code: 'upload_failed', status: 0 }
  }
}

/** `uploadInParts` with its progress as state, for a zone that wants to say how far it has got. */
export function useChunkedUpload(purpose: UploadPurpose) {
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null)
  const abort = useRef<AbortController | null>(null)
  const upload = useCallback(
    async (file: Blob): Promise<ChunkedUploadResult> => {
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      try {
        return await uploadInParts(file, purpose, { signal: controller.signal, onProgress: (sent, total) => setProgress({ sent, total }) })
      } finally {
        setProgress(null)
        if (abort.current === controller) abort.current = null
      }
    },
    [purpose],
  )
  return { upload, progress, cancel: () => abort.current?.abort() }
}
