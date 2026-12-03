/* The CSV upload form (16 §5.2–§5.3; product.md §1.3 /register/sources/csv): the adapter is
   CHOSEN (no sniffing), the file is validated and the report shown check by check; only a
   report with no hard failure before check 10 offers Load, and Load reads the stored file
   back by its content address. A reload says "0 new rows, 0 cost delta".

   THE QUIET PASS (Wave 1, 24 Sep 2026). The result was a mono block of raw values in <code>:
   the counts are <Rate>, the cost delta is <Money> in the file's currency, the run status is
   its word, and the file's hash sits in a closed fold ("File fingerprint") — it is copied,
   never read. The adapter notes are plain text inside their fold. `data-testid="rows-new"`
   and `"cost-delta"` are unchanged.

   TWO FORMS, ONE AFTER THE OTHER (Round 4 · Part 2, debt #56; SECURITY-R2 SEC2-021). The FILE
   never rides in a Server Action any more:
     · VALIDATE is a plain multipart <form> posting to the authenticated upload handler
       (`POST /<locale>/register/usage-csv`, lib/actions/register/csv-handler.ts), which asks who
       is asking before it reads a byte and caps the body as it streams. With JavaScript the file
       first goes in 4 MiB parts to the app's own /api/uploads (components/app/chunked-upload.tsx;
       Round 4 · Part 3, lane L7 — Vercel refuses one request over 4.5 MB), and the post is a `fetch`
       (Accept: JSON) of the same form with `uploadId` in place of the file; the answer is the same
       RegisterState the action used to return, so the report draws in place. Without it the handler answers 303 back to this
       sheet with `?csvFile=<fingerprint>` (or `?csvRefused=<code>`, `?csvInvalid=<field>`), and
       the form opens on the load step for that stored file.
     · LOAD is `csvAction`, a Server Action that names the stored file (by key, or by
       fingerprint after a no-JavaScript round trip) and carries no file — and re-validates it.
   Both forms carry `#csv-adapter` and one submit, so "the form's submit" is always the step's. */
'use client'

import { useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'

import { uploadInParts } from '@/components/app/chunked-upload'
import { Fold } from '@/components/app/fold'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Button } from '@/components/ui/button'
import { failed, IDLE, invalid, refused, type RegisterState } from './action-state'
import { Banner, FieldError, Labelled, RegisterForm, Submit, inputClass, type BannerLabels } from './form'
import { isRegisterRefusalCode } from './refusals'
import { ValidationReport } from './validation-report'
import type { CsvResult } from '@/lib/actions/register/csv-adapters'
import { csvAction } from '@/lib/actions/register/csv'
import { routes } from '@/lib/routes'

export type CsvLabels = {
  adapter: string
  adapterHint: string
  file: string
  statedTotal: string
  statedTotalHint: string
  statedCurrency: string
  validate: string
  validating: string
  load: string
  loading: string
  sha256: string
  rows: string
  rowsNew: string
  costDelta: string
  status: string
  /** `register.sources.runStatus` — a run status by its word. */
  statusNames?: Record<string, string>
  warnings: string
  again: string
  report: { heading: string; pass: string; fail: string; hard: string; soft: string; names: Record<string, string> }
  banner: BannerLabels
}

function parse(detail: string | undefined): CsvResult | null {
  if (!detail) return null
  try {
    return JSON.parse(detail) as CsvResult
  } catch {
    return null
  }
}

function Result({ r, labels }: { r: CsvResult; labels: CsvLabels }) {
  return (
    <div className="mb-4" data-csv-step={r.step} data-rows-new={r.rowsNew ?? ''} data-cost-delta={r.costDelta ?? ''}>
      <dl className="m-0 mb-3 grid grid-cols-[160px_1fr] gap-y-1 text-footnote">
        <dt className="text-muted-foreground">{labels.rows}</dt>
        <dd className="m-0"><Rate v={String(r.rowsIn)} unit="count" decimals={0} /></dd>
        {r.step === 'load' ? (
          <>
            <dt className="text-muted-foreground">{labels.rowsNew}</dt>
            <dd className="m-0"><span data-testid="rows-new"><Rate v={r.rowsNew === undefined ? null : String(r.rowsNew)} unit="count" decimals={0} /></span></dd>
            <dt className="text-muted-foreground">{labels.costDelta}</dt>
            <dd className="m-0"><span data-testid="cost-delta"><Money v={r.costDelta ?? null} currency={r.currency === 'TRY' ? 'TRY' : 'USD'} /></span></dd>
            <dt className="text-muted-foreground">{labels.status}</dt>
            <dd className="m-0"><span title={r.status} data-code={r.status}>{(r.status && labels.statusNames?.[r.status]) ?? r.status ?? '—'}</span></dd>
          </>
        ) : null}
      </dl>
      {/* The file's hash is copied, never read: one step away. */}
      <Fold name="file-fingerprint" summary={labels.sha256} className="mb-3">
        <code className="block break-all text-caption">{r.sha256}</code>
      </Fold>
      {r.warnings.length ? (
        <Fold name="file-warnings" summary={labels.warnings} className="mb-3">
          <ul className="m-0 pl-5 text-caption">{r.warnings.map((w) => <li key={w} className="break-words">{w}</li>)}</ul>
        </Fold>
      ) : null}
      <ValidationReport checks={r.checks} labels={labels.report} />
    </div>
  )
}

type Stored = { sha256: string; storageKey?: string; result: CsvResult | null; state: RegisterState }

const SHA256_HEX = /^[0-9a-f]{64}$/
const FIELD = /^(adapter|file|statedTotal|statedCurrency)$/

/** What a no-JavaScript round trip through the upload handler handed back in the URL. */
function fromQuery(q: URLSearchParams | null, adapterIds: readonly string[]) {
  const get = (k: string) => q?.get(k) ?? null
  const file = get('csvFile')
  const adapter = get('csvAdapter')
  const total = get('csvTotal')
  const currency = get('csvCurrency')
  const refusedCode = get('csvRefused')
  const field = get('csvInvalid')
  const state: RegisterState = isRegisterRefusalCode(refusedCode)
    ? refused(refusedCode)
    : field !== null && FIELD.test(field)
      ? invalid({ [field]: '' })
      : IDLE
  return {
    stored: file !== null && SHA256_HEX.test(file) ? ({ sha256: file, result: null, state: IDLE } satisfies Stored) : null,
    adapter: adapter !== null && adapterIds.includes(adapter) ? adapter : null,
    total: total !== null && /^-?\d+(\.\d+)?$/.test(total) ? total : '',
    currency: currency === 'TRY' ? 'TRY' : 'USD',
    state,
  }
}

/** The handler's answer as the RegisterState the form draws: its JSON, or a guard's bare code. */
async function answerOf(res: Response): Promise<RegisterState> {
  if ((res.headers.get('content-type') ?? '').includes('application/json')) return (await res.json()) as RegisterState
  const code = (await res.text()).trim()
  if (isRegisterRefusalCode(code)) return refused(code)
  return failed(/^[a-z_]+$/.test(code) ? code : 'action_failed')
}

export function CsvForm({ adapters, locale, labels }: { adapters: { id: string; label: string }[]; locale: 'en' | 'tr'; labels: CsvLabels }) {
  const search = useSearchParams()
  const [initial] = useState(() => fromQuery(search, adapters.map((a) => a.id)))
  const [adapter, setAdapter] = useState(initial.adapter ?? adapters[0]?.id ?? 'passthrough')
  const [stated, setStated] = useState({ total: initial.total, currency: initial.currency })
  const [stored, setStored] = useState<Stored | null>(initial.stored)
  const [validateState, setValidateState] = useState<RegisterState>(initial.state)
  const [busy, setBusy] = useState(false)
  const handler = `/${locale}${routes.register.usageCsv()}`

  const fieldNames = { adapter: labels.adapter, file: labels.file, statedTotal: labels.statedTotal, statedCurrency: labels.statedCurrency }
  const anchors = { adapter: 'csv-adapter', file: 'csv-file', statedTotal: 'csv-stated', statedCurrency: 'csv-currency' }

  const adapterSelect = (name: string | undefined, disabled: boolean) => (
    <select id="csv-adapter" name={name} className={inputClass} value={adapter} onChange={(e) => setAdapter(e.target.value)} disabled={disabled}>
      {adapters.map((a) => (
        <option key={a.id} value={a.id}>{a.label}</option>
      ))}
    </select>
  )
  const statedFields = (state: RegisterState) => (
    <>
      <Labelled id="csv-stated" label={labels.statedTotal} hint={labels.statedTotalHint}>
        <input id="csv-stated" name="statedTotal" inputMode="decimal" className={inputClass} value={stated.total} onChange={(e) => setStated({ ...stated, total: e.target.value })} />
        <FieldError state={state} name="statedTotal" />
      </Labelled>
      <Labelled id="csv-currency" label={labels.statedCurrency}>
        <select id="csv-currency" name="statedCurrency" className={inputClass} value={stated.currency} onChange={(e) => setStated({ ...stated, currency: e.target.value as 'USD' | 'TRY' })}>
          <option value="USD">USD</option>
          <option value="TRY">TRY</option>
        </select>
      </Labelled>
    </>
  )

  /* ── 1. validate: the file goes to the upload handler ─────────────────────────────────── */
  if (!stored || (stored.result !== null && stored.result.checks.some((c) => c.level === 'hard' && !c.passed && c.n !== 10))) {
    async function submit(e: FormEvent<HTMLFormElement>) {
      e.preventDefault()
      if (busy) return
      setBusy(true)
      try {
        // The file goes in parts to /api/uploads; the handler gets the choices and the session's id.
        const body = new FormData(e.currentTarget)
        const file = body.get('file')
        if (file instanceof File && file.size > 0) {
          const sent = await uploadInParts(file, 'usage_csv')
          if (!sent.ok) {
            setValidateState(isRegisterRefusalCode(sent.code) ? refused(sent.code) : refused('csv_unreadable', undefined, sent.code))
            setStored(null)
            return
          }
          body.delete('file')
          body.set('uploadId', sent.uploadId)
        }
        const res = await fetch(handler, { method: 'POST', body, headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        const state = await answerOf(res)
        const result = state.status === 'ok' ? parse(state.detail) : null
        setValidateState(state)
        setStored(result ? { sha256: result.sha256, storageKey: result.storageKey, result, state } : null)
      } catch {
        setValidateState(failed('action_failed'))
      } finally {
        setBusy(false)
      }
    }
    const blockedResult = stored?.result ?? null
    return (
      <form method="post" action={handler} encType="multipart/form-data" noValidate onSubmit={submit} data-csv-upload="">
        <Banner state={validateState} labels={labels.banner} fieldNames={fieldNames} anchors={anchors} />
        {blockedResult ? <Result r={blockedResult} labels={labels} /> : null}
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Labelled id="csv-adapter" label={labels.adapter} hint={labels.adapterHint}>
            {adapterSelect('adapter', false)}
            <FieldError state={validateState} name="adapter" />
          </Labelled>
          <Labelled id="csv-file" label={labels.file}>
            <input id="csv-file" name="file" type="file" accept=".csv,text/csv" className={inputClass} required />
          </Labelled>
          {statedFields(validateState)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy} aria-busy={busy}>
            {busy ? labels.validating : labels.validate}
          </Button>
        </div>
      </form>
    )
  }

  /* ── 2. load: the stored file, named and never sent again ─────────────────────────────── */
  return (
    <RegisterForm action={csvAction} locale={locale}>
      {(state) => {
        const loaded = state.status === 'ok' || state.status === 'refused' ? parse(state.detail) : null
        const r = loaded ?? stored.result
        return (
          <>
            <Banner state={state.status === 'idle' ? stored.state : state} labels={labels.banner} fieldNames={fieldNames} anchors={anchors} />
            {r ? (
              <Result r={r} labels={labels} />
            ) : (
              <Fold name="file-fingerprint" summary={labels.sha256} className="mb-3">
                <code className="block break-all text-caption">{stored.sha256}</code>
              </Fold>
            )}
            <input type="hidden" name="step" value="load" />
            {stored.storageKey ? <input type="hidden" name="storageKey" value={stored.storageKey} /> : <input type="hidden" name="sha256" value={stored.sha256} />}
            <input type="hidden" name="adapter" value={adapter} />
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Labelled id="csv-adapter" label={labels.adapter} hint={labels.adapterHint}>
                {adapterSelect(undefined, true)}
              </Labelled>
              <div />
              {statedFields(state)}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Submit label={r?.step === 'load' ? labels.again : labels.load} pendingLabel={labels.loading} />
            </div>
          </>
        )
      }}
    </RegisterForm>
  )
}
