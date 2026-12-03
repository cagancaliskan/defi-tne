/* What one minute's trigger calls. Pure: no fetch, no env, no Worker globals, so the app's unit tests can import it
   (tests/unit/jobs/clock-worker.test.ts). index.js is the Worker around it. */

/** The four jobs a walked transfer needs, in the app's own order (lib/jobs/registry.ts JOB_ORDER). */
export const MEETING_KINDS = ['settlement_run', 'invoice_issue', 'evidence_assembly', 'outbox_dispatch']

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/

/** `MEETING_WINDOWS`: "start/end,start/end", each an ISO instant in UTC ending in Z (`2026-10-21T09:00Z`).
 *  Empty means none. An entry that is not a start before an end is counted in `bad` and ignored. */
export function parseWindows(text) {
  const windows = []
  let bad = 0
  for (const entry of String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [a = '', b = '', extra] = entry.split('/')
    const start = INSTANT.test(a) ? Date.parse(a) : NaN
    const end = INSTANT.test(b) ? Date.parse(b) : NaN
    if (extra !== undefined || !(start < end)) bad++
    else windows.push({ start, end })
  }
  return { windows, bad }
}

/** Inside a window: from its start, up to but not including its end. `at` is epoch milliseconds. */
export function inWindow(at, windows) {
  return windows.some((w) => w.start <= at && at < w.end)
}

/** The paths a trigger at `at` (epoch ms, the trigger's scheduled minute) calls, in order: inside a meeting window the
 *  four jobs; then, on a minute divisible by 30, /api/jobs/due — after the four, so it finds them just run. */
export function callsAt(at, windows) {
  const paths = inWindow(at, windows) ? MEETING_KINDS.map((kind) => `/api/jobs/${kind}`) : []
  if (Math.floor(at / 60_000) % 30 === 0) paths.push('/api/jobs/due')
  return paths
}
