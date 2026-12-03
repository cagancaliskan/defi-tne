'use client'
/* <OrderFormDrop> — the Order Form, stored the moment it is dropped (W3-L3, 26 Sep 2026;
   w3-register.md §4.4; BUILD-SPEC-W3-7 V4, §3.3; SECURITY-R2 PR-01 / SEC2-021).

   THE FILE NEVER RIDES IN THE SAVE. It goes to the authenticated upload handler
   (`POST /register/commitments/order-form`, lib/actions/register/order-form-handler.ts), which
   asks who is asking before it reads a byte, caps the body as it streams, sniffs the PDF by its
   own first bytes and answers the stored document's id. The commitment form then names that id
   (`documentId`, a hidden field of the basics) — so a rejected field can never clear the file
   again, which the old form had to warn about in red.

   TWO WAYS IN, ONE ANSWER.
     · With JavaScript: choosing or dropping a file sends it in 4 MiB parts to the app's own
       /api/uploads (components/app/chunked-upload.tsx — Vercel refuses one request over 4.5 MB,
       and an Order Form may be 25 MB; Round 4 · Part 3, lane L7), then posts the handler the
       session's `uploadId` with `fetch` (Accept: JSON); the handler concatenates the parts and
       answers as before. The zone becomes one line, "{name} is stored.", with Replace and the
       fingerprint in a closed fold. A file over the cap is refused here, before a byte leaves the
       browser.
     · Without it: the zone is a plain multipart <form> whose file input is opened by the
       "Choose file" label and posted by Upload; the handler answers 303 back to the page it came
       from with `?document=<id>` (or `?refused=<code>`), and the page draws the same stored line.
   This <form> is its own, never nested in the basics' form (HTML forbids it): the id crosses by
   `onStored` into the basics' hidden `documentId`.

   INSIDE "MORE DETAILS" (Round 4 · P14, 11 Oct 2026). The zone now sits in the basics' "More details"
   fold, which is inside the basics' form, so the upload <form> cannot be its ancestor. The page
   draws an EMPTY upload <form id> outside the basics' form (`OrderFormForm`) and passes its id here
   as `formId`: the zone is then a <div>, and its file input and its Upload button name that form
   with the `form` attribute — the same multipart post, from a control that sits elsewhere in the DOM.

   FROM THE CATALOG: 21st.dev #19201 (joyco "File Dropzone"), adopted 24 Sep 2026 and COPIED,
   not installed — its registry payload overwrites components/ui/button.tsx and needs a
   `use-file-upload` hook it does not ship (rule 16). Kept: the dashed neutral drop area, the
   drag state as a fill, the hidden input opened by a button, the one-file mode and the error
   line under the zone. Dropped: the icon in a round tile (DESIGN-DIRECTION §2.8: no icon as
   illustration), the image preview, the ✕ over the file, the `toFixed` size (rule 3 — the size
   is a message filled by the page through lib/fmt), and the English strings (messages). */
import { useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from 'react'

import { uploadInParts } from '@/components/app/chunked-upload'
import { Fold } from '@/components/app/fold'
import { fill } from '@/components/figure/labels'
import { Button, buttonVariants } from '@/components/ui/button'

export type StoredDocument = {
  documentId: string
  sha256: string
  /** The file's own name when this browser chose it; absent after a no-JavaScript round trip
   *  or on a commitment already on file, where the zone names "the Order Form" instead. */
  name?: string
}

/** The codes the zone can meet: the handler's two file refusals, and the guard's. */
export type DropRefusal = { code: string; message: string }

export type OrderFormDropLabels = {
  prompt: string
  choose: string
  /** "PDF, up to {size}", filled by the page. */
  limits: string
  storing: string
  /** RAW `register.form.drop.stored` ("{name} is stored."), filled here with the file's name. */
  stored: string
  /** The name the stored line uses when the file's own is not known ("Order Form"). */
  storedName: string
  replace: string
  /** The no-JavaScript submit ("Upload"). */
  upload: string
  /** "Details": the fold that holds the fingerprint. */
  details: string
  fingerprint: string
  /** The sentence of each refusal code the zone can meet, filled by the page. */
  refusals: Readonly<Record<string, string>>
  fallback: string
}

const INPUT_ID = 'order-form-file'

const noSubscription = () => () => {}

/** The empty upload <form> a zone with a `formId` posts through: drawn OUTSIDE the basics' form. It
 *  carries the commitment's id (a no-JavaScript post comes back to the page it came from). */
export function OrderFormForm({ id, action, commitmentId }: { id: string; action: string; commitmentId?: string }) {
  return (
    <form id={id} method="post" action={action} encType="multipart/form-data" data-order-form-upload="">
      {commitmentId ? <input type="hidden" name="commitmentId" value={commitmentId} /> : null}
    </form>
  )
}

export function OrderFormDrop({
  action,
  commitmentId,
  maxBytes,
  initial,
  refused: refusedAtLoad,
  onStored,
  labels,
  formId,
}: {
  /** The handler's locale path (`/en/register/commitments/order-form`). */
  action: string
  /** Set on a commitment's edit page, so a no-JavaScript post comes back to it. */
  commitmentId?: string
  maxBytes: number
  initial: StoredDocument | null
  /** A refusal the handler's 303 carried back (`?refused=`), already worded. */
  refused?: DropRefusal | null
  onStored?: (doc: StoredDocument) => void
  labels: OrderFormDropLabels
  /** The id of an <OrderFormForm> drawn outside this zone's own form ancestry: the zone is then a
   *  <div> whose controls name that form. Absent: the zone draws its own <form>. */
  formId?: string
}) {
  const [stored, setStored] = useState<StoredDocument | null>(initial)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [refused, setRefused] = useState<DropRefusal | null>(refusedAtLoad ?? null)
  // The plain form's Upload is for a browser that runs no script; once this one does, a chosen
  // file posts itself and the button would be a second, dead control. False in the server HTML,
  // true from hydration on.
  const scripted = useSyncExternalStore(noSubscription, () => true, () => false)
  const input = useRef<HTMLInputElement>(null)

  const refuse = (code: string) => setRefused({ code, message: labels.refusals[code] ?? labels.fallback })

  async function store(file: File) {
    setRefused(null)
    if (file.size > maxBytes) return refuse('order_form_too_large')
    setBusy(true)
    try {
      // The file goes in parts to /api/uploads; the handler is posted only the session's id.
      const sent = await uploadInParts(file, 'order_form')
      if (!sent.ok) return refuse(sent.code === 'upload_too_large' ? 'order_form_too_large' : sent.code)
      const body = new FormData()
      body.set('uploadId', sent.uploadId)
      if (commitmentId) body.set('commitmentId', commitmentId)
      const res = await fetch(action, { method: 'POST', body, headers: { Accept: 'application/json' }, credentials: 'same-origin' })
      const type = res.headers.get('content-type') ?? ''
      if (type.includes('application/json')) {
        const answer = (await res.json()) as { documentId?: string; sha256?: string; refused?: string }
        if (res.ok && answer.documentId && answer.sha256) {
          const doc = { documentId: answer.documentId, sha256: answer.sha256, name: file.name }
          setStored(doc)
          onStored?.(doc)
          return
        }
        return refuse(answer.refused ?? 'order_form_not_pdf')
      }
      // The guards answer a bare code (`permission_denied`, `impersonation_refused`, …).
      const code = (await res.text()).trim()
      return refuse(/^[a-z_]+$/.test(code) ? code : 'action_failed')
    } catch {
      return refuse('action_failed')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file && !busy) void store(file)
  }

  const chooser = (
    <label htmlFor={INPUT_ID} className={buttonVariants({ variant: 'outline' })} data-order-form-choose>
      {stored ? labels.replace : labels.choose}
    </label>
  )

  return (
    <div data-order-form-drop className="flex flex-col gap-2">
      <Wrap action={action} formId={formId} commitmentId={commitmentId}>
        <div
          data-dragging={dragging || undefined}
          data-stored={stored ? '' : undefined}
          aria-busy={busy || undefined}
          onDragEnter={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={
            stored
              ? 'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-dashed border-input px-4 py-3 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-foreground'
              : 'flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-input p-4 text-center transition-colors data-[dragging=true]:bg-accent/50 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-foreground'
          }
        >
          <input
            ref={input}
            id={INPUT_ID}
            name="file"
            form={formId}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              if (file && scripted) void store(file)
            }}
          />
          {busy ? (
            <p role="status" className="m-0 text-body text-muted-foreground">
              {labels.storing}
            </p>
          ) : stored ? (
            <>
              <p role="status" className="m-0 min-w-0 flex-1 text-body text-foreground" data-order-form-stored={stored.documentId}>
                {fill(labels.stored, { name: stored.name ?? labels.storedName })}
              </p>
              {chooser}
            </>
          ) : (
            <>
              <p className="m-0 text-body font-medium text-foreground">{labels.prompt}</p>
              {chooser}
              <p className="m-0 text-caption text-muted-foreground">{labels.limits}</p>
            </>
          )}
          {scripted ? null : (
            <Button type="submit" form={formId} variant="outline" data-order-form-submit>
              {labels.upload}
            </Button>
          )}
        </div>
      </Wrap>
      {stored ? (
        <Fold name="order-form-fingerprint" summary={labels.details} className="text-caption text-muted-foreground">
          <p className="m-0">
            {labels.fingerprint}{' '}
            <code translate="no" className="break-all font-mono">
              {stored.sha256}
            </code>
          </p>
        </Fold>
      ) : null}
      {/* A file refused is an answer about the file, said at the zone in one line (DESIGN-DIRECTION
          X3: an error sits at its field) — the handler records no row for it, so it is not drawn
          as an audited refusal. The code rides in `data-refusal-code` for the journeys. */}
      {refused ? (
        <p role="alert" data-refusal-code={refused.code} className="m-0 text-caption text-destructive">
          {refused.message}
        </p>
      ) : null}
    </div>
  )
}

/** The zone's wrapper: its own multipart <form> (the standalone shape), or a bare <div> when the
 *  page drew the upload <form> elsewhere and the controls name it with `form=`. */
function Wrap({ action, formId, commitmentId, children }: { action: string; formId?: string; commitmentId?: string; children: ReactNode }) {
  if (formId) return <div data-order-form-upload="">{children}</div>
  return (
    <form method="post" action={action} encType="multipart/form-data" data-order-form-upload="">
      {commitmentId ? <input type="hidden" name="commitmentId" value={commitmentId} /> : null}
      {children}
    </form>
  )
}
