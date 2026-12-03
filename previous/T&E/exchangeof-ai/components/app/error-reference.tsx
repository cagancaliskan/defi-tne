'use client'
/* The ERR state's reference line (product.md §0 "ERR"): the reference the server recorded for
   this error, which is what a person quotes and what ops looks up.

   The boundary only holds Next's `error.digest`; instrumentation.ts `onRequestError` wrote the
   audit row with that digest in `detail` (lib/db/request-error.ts). This asks
   `GET /api/errors/[digest]` for the row's reference. Since SECURITY-R1's fix round (SEC-070,
   25 Sep 2026) that is an OPAQUE twelve-digit number stored in the row (`detail.ref`), never the
   row id: the global `audit_event.id` was a venue-wide activity counter for anyone who could
   make an error. Ops finds the row by `detail->>'ref'`. `data-reference-kind="audit_event"`
   still names the case "the server recorded it" — the value is that row's reference.

   Until it answers nothing is shown — a digest that turns into a different number a moment
   later would be quoted wrong. If no row is found (the database is down, or the error happened
   in the browser and never reached the server) the digest is shown instead, marked as such by
   `data-reference-kind="digest"`, so the line is never empty when there is something to
   quote. */
import { useEffect, useState } from 'react'
import { Fold } from '@/components/app/fold'
import { routes } from '@/lib/routes'

export type ErrorReferenceResult = { kind: 'audit_event'; value: string } | { kind: 'digest'; value: string }

type Fetcher = (url: string, init: RequestInit) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/** Resolve a digest to the recorded row's opaque reference (a digit string, twelve digits
 *  today), falling back to the digest. Never throws. */
export async function resolveErrorReference(digest: string, fetcher: Fetcher = (u, i) => fetch(u, i)): Promise<ErrorReferenceResult> {
  try {
    const res = await fetcher(routes.outside.errorReference(digest), { cache: 'no-store', headers: { accept: 'application/json' } })
    if (res.ok) {
      const body = (await res.json()) as { reference?: unknown }
      if (typeof body?.reference === 'string' && /^[0-9]{1,19}$/.test(body.reference)) return { kind: 'audit_event', value: body.reference }
    }
  } catch {
    // fall through to the digest
  }
  return { kind: 'digest', value: digest }
}

export function ErrorReference({ digest, label }: { digest?: string; label: string }) {
  const [result, setResult] = useState<{ digest: string; ref: ErrorReferenceResult } | null>(null)

  useEffect(() => {
    if (!digest) return
    let live = true
    void resolveErrorReference(digest).then((ref) => {
      if (live) setResult({ digest, ref })
    })
    return () => {
      live = false
    }
  }, [digest])

  if (!digest || !result || result.digest !== digest) return null
  /* The reference sits in a closed fold named by its label (Wave 1 quiet pass, 24 Sep 2026):
     a long number is for the reader who quotes it, and the fold keeps it in the markup and
     the accessibility tree for them. The number itself stays mono — it is copied digit by
     digit. `data-reference-kind` says which of the two it is. */
  return (
    <div className="mt-3 text-footnote text-muted-foreground" data-reference-kind={result.ref.kind}>
      <Fold name="reference" summary={label}>
        <code className="text-caption text-foreground">{result.ref.value}</code>
      </Fold>
    </div>
  )
}
