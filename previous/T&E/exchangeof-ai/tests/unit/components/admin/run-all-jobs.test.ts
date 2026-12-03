/* <RunAllJobs> and its <Report> — Admin › Test tools › "Run every job now" says what the run did
   (Round 3 · Drinking water, 10 Oct 2026; transfer walk D2).

     · every job ran: "All 31 jobs ran." as a status, nothing failed named;
     · one failed among many: "30 of 31 jobs ran. One failed: Old records clean-up — <reason>",
       the job by its name, its code in `title` and `data-failed-kind`, still a status;
     · more than one failed: the lead sentence, then one list item per failed job;
     · none ran: "None of the 3 jobs ran." as an alert;
     · a kind with no name yet reads as its code, never a throw;
     · the form: idle with the step-up fresh shows "Confirmed — press Run every job now again."
       above the button, and without it shows no hint and no report.

   `useActionState` holds the idle state under a static render, so the report is drawn through
   the exported <Report> and the form is checked in its idle states. Pure render, no action. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/admin/jobs', () => ({ runAllJobsAction: async () => ({ status: 'idle' }) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))

const { Report, RunAllJobs } = await import('@/app/[locale]/(staff)/admin/tools/run-all-jobs')

const LABELS = {
  submit: 'Run every job now',
  submitting: 'Running…',
  all: 'All {total} jobs ran.',
  some: '{ran} of {total} jobs ran.',
  none: 'None of the {total} jobs ran.',
  failedOne: 'One failed:',
  failedMany: '{count} failed:',
  confirmed: 'Confirmed — press Run every job now again.',
  form: { refusalLabel: 'Why', refusalRule: 'Rule', refusalAudited: 'Recorded as', fallback: 'Something went wrong', refusedFallback: 'Refused.', done: 'Done.', invalidHint: 'Check the fields.', refused: {} },
}
const NAMES = { retention: 'Old records clean-up', listing_advance: 'Listings advance' }

const report = (ran: number, total: number, failed: { kind: string; reason: string; jobRunId: string | null }[]) =>
  renderToStaticMarkup(h(Report, { report: { total, ran, failed }, labels: LABELS, names: NAMES }))

describe('<Report> — what "Run every job now" did', () => {
  it('every job ran: one sentence, a status, nothing named', () => {
    const html = report(31, 31, [])
    expect(html).toContain('All 31 jobs ran.')
    expect(html).toMatch(/role="status"[^>]*data-run-all-report=""[^>]*data-ran="31"[^>]*data-total="31"[^>]*data-failed="0"/)
    expect(html).not.toContain('failed:')
    expect(html).not.toContain('data-failed-kind')
    expect(html).not.toContain('<ul')
  })

  it('one failed among many: the job by its name with its reason, inline, still a status', () => {
    const html = report(30, 31, [{ kind: 'retention', reason: 'relation "core.lead" does not exist', jobRunId: 'run-9' }])
    expect(html).toContain('30 of 31 jobs ran.')
    expect(html).toContain('One failed:')
    expect(html).toMatch(/<span title="retention" data-failed-kind="retention">Old records clean-up<\/span>/)
    expect(html).toContain('relation &quot;core.lead&quot; does not exist')
    expect(html).toContain('role="status"')
    expect(html).toContain('data-failed="1"')
    expect(html).not.toContain('<ul')
    expect(html).not.toContain('Something went wrong')
  })

  it('more than one failed: the count, then one list item per failed job', () => {
    const html = report(29, 31, [
      { kind: 'retention', reason: 'relation "core.lead" does not exist', jobRunId: 'run-9' },
      { kind: 'listing_advance', reason: 'timeout', jobRunId: 'run-10' },
    ])
    expect(html).toContain('29 of 31 jobs ran.')
    expect(html).toContain('2 failed:')
    expect(html).not.toContain('One failed:')
    expect(html.match(/<li /g)?.length).toBe(2)
    expect(html).toMatch(/<li title="retention" data-failed-kind="retention">Old records clean-up/)
    expect(html).toMatch(/<li title="listing_advance" data-failed-kind="listing_advance">Listings advance/)
    expect(html).toContain('timeout')
  })

  it('none ran: an alert', () => {
    const html = report(0, 3, [
      { kind: 'retention', reason: 'a', jobRunId: null },
      { kind: 'listing_advance', reason: 'b', jobRunId: null },
      { kind: 'evidence_assembly', reason: 'c', jobRunId: null },
    ])
    expect(html).toContain('None of the 3 jobs ran.')
    expect(html).toContain('role="alert"')
    expect(html).toContain('3 failed:')
  })

  it('a kind with no name yet reads as its code, never a throw', () => {
    const html = report(2, 3, [{ kind: 'evidence_assembly', reason: 'x', jobRunId: null }])
    expect(html).toMatch(/data-failed-kind="evidence_assembly">evidence_assembly</)
  })
})

describe('<RunAllJobs> — the form in its idle states', () => {
  it('back from "Confirm it\'s you" with the confirmation fresh: the one-line hint above the button', () => {
    const html = renderToStaticMarkup(h(RunAllJobs, { labels: LABELS, names: NAMES, confirmed: true }))
    expect(html).toContain('data-run-all-jobs=""')
    expect(html).toMatch(/<p role="status"[^>]*data-run-all-confirmed="">Confirmed — press Run every job now again.<\/p>/)
    expect(html.indexOf('data-run-all-confirmed')).toBeLessThan(html.indexOf('Run every job now</button>'))
    expect(html).toContain('name="idempotencyKey"')
    expect(html).not.toContain('data-run-all-report')
  })

  it('a plain open: no hint, no report, the button alone', () => {
    const html = renderToStaticMarkup(h(RunAllJobs, { labels: LABELS, names: NAMES, confirmed: false }))
    expect(html).not.toContain('data-run-all-confirmed')
    expect(html).not.toContain('data-run-all-report')
    expect(html).toContain('Run every job now')
  })
})
