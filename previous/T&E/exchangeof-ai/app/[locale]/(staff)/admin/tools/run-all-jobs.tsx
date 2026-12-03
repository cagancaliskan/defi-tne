'use client'
/* <RunAllJobs> — Admin › Test tools › Jobs › "Run every job now", and what the run did
   (Round 3 · Drinking water, 10 Oct 2026; transfer walk D2).

     Confirmed — press Run every job now again.          ← only back from "Confirm it's you"
     30 of 31 jobs ran. 1 failed: Old records clean-up — relation "core.lead" does not exist
     [Run every job now]

   The run used to answer through <AdminForm>, whose banner has one sentence for a success
   ("Done.") and one for an error ("Something went wrong") — so a run where 30 of 31 jobs ran
   and the transfer was paid read as a failure. `runAllJobsAction` now returns the run's report
   (lib/actions/admin/jobs.ts `RunAllReport`), and this form says it: how many ran and each
   failed job by its name, with its one-line reason. Every other answer — the step-up refusal
   with its "Confirm it's you" remedy, a schema failure, an error with no report — is the admin
   forms' own <Banner>, unchanged.

   The idempotency discipline is <AdminForm>'s: one key per intent, a new one once an answer
   settles, so a second press after the step-up round trip is a new run, not a replay.

   The words arrive from the server (`admin` never ships to the browser whole, SEC-019); the
   `{ran}` / `{total}` / `{count}` holes are filled here. 21st.dev: the page's own Fold and the
   admin form already are the action row (see page.tsx), so nothing was installed. */
import { useActionState, useState } from 'react'

import { Banner, type AdminFormLabels } from '@/components/admin/admin-form'
import { SubmitButton } from '@/components/app/submit-button'
import { runAllJobsAction, type RunAllJobsState, type RunAllReport } from '@/lib/actions/admin/jobs'

export type RunAllJobsLabels = {
  /** "Run every job now". */
  submit: string
  submitting: string
  /** "All {total} jobs ran." */
  all: string
  /** "{ran} of {total} jobs ran." */
  some: string
  /** "None of the {total} jobs ran." */
  none: string
  /** "One failed:" */
  failedOne: string
  /** "{count} failed:" */
  failedMany: string
  /** "Confirmed — press Run every job now again." — shown when the page is reached back from
   *  "Confirm it's you" with the confirmation still fresh. */
  confirmed: string
  form: AdminFormLabels
}

const IDLE: RunAllJobsState = { status: 'idle' }

function fill(template: string, vars: Readonly<Record<string, number>>): string {
  return template.replace(/\{(\w+)\}/g, (hole, name: string) => (name in vars ? String(vars[name]) : hole))
}

function reportOf(state: RunAllJobsState): RunAllReport | null {
  return 'report' in state && state.report ? state.report : null
}

export function RunAllJobs({ labels, names, confirmed }: { labels: RunAllJobsLabels; names: Readonly<Record<string, string>>; confirmed: boolean }) {
  const [state, formAction] = useActionState(runAllJobsAction, IDLE)
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID())
  const [lastState, setLastState] = useState(state)
  if (state !== lastState) {
    setLastState(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }

  const report = reportOf(state)
  return (
    <form action={formAction} noValidate className="grid grid-cols-1 gap-3" data-run-all-jobs="">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {state.status === 'idle' && confirmed ? (
        <p role="status" className="m-0 text-footnote text-foreground" data-run-all-confirmed="">
          {labels.confirmed}
        </p>
      ) : null}
      {report ? <Report report={report} labels={labels} names={names} /> : <Banner state={state} labels={labels.form} />}
      <div>
        <SubmitButton label={labels.submit} pendingLabel={labels.submitting} size="sm" />
      </div>
    </form>
  )
}

/** "30 of 31 jobs ran. 1 failed: Old records clean-up — relation …". One failure reads inline;
 *  more read as a short list under the sentence. Exported for its render test
 *  (tests/unit/components/admin/run-all-jobs.test.ts): `useActionState` holds the idle state
 *  under a static render, so the report is drawn directly there. */
export function Report({ report, labels, names }: { report: RunAllReport; labels: RunAllJobsLabels; names: Readonly<Record<string, string>> }) {
  const { total, ran, failed } = report
  const lead = fill(failed.length === 0 ? labels.all : ran === 0 ? labels.none : labels.some, { ran, total })
  const name = (kind: string) => names[kind] ?? kind
  const failedLead = failed.length === 1 ? labels.failedOne : fill(labels.failedMany, { count: failed.length })
  const role = ran === 0 && total > 0 ? 'alert' : 'status'
  return (
    <div role={role} className="grid gap-1 text-footnote" data-run-all-report="" data-ran={ran} data-total={total} data-failed={failed.length}>
      <p className="m-0 text-foreground">
        {lead}
        {failed.length === 1 ? (
          <>
            {' '}
            {failedLead}{' '}
            <span title={failed[0].kind} data-failed-kind={failed[0].kind}>
              {name(failed[0].kind)}
            </span>
            <span className="text-muted-foreground"> — {failed[0].reason}</span>
          </>
        ) : failed.length > 1 ? (
          <> {failedLead}</>
        ) : null}
      </p>
      {failed.length > 1 ? (
        <ul className="m-0 grid list-disc gap-1 pl-5">
          {failed.map((f) => (
            <li key={f.kind} title={f.kind} data-failed-kind={f.kind}>
              {name(f.kind)}
              <span className="text-muted-foreground"> — {f.reason}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
