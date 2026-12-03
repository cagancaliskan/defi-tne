/* Moved (Round 4 · Part 3 · Stage A, lane L2): the mail bodies and `renderMail` are lib/mail/render.ts. This path
   re-exports them for the jobs and tests that still import it (lib/jobs/{alerts,digest}.ts, the golden and unit tests);
   new code imports '@/lib/mail/render'. It no longer reaches into adapters/mock/* (tests/perimeter/no-mock-imports.test.ts). */
export { MAIL, mailBody, renderMail, type MailBody } from '@/lib/mail/render'

/** Kept for its callers: every mail now renders its real body whoever sends it — the queue reads lib/mail/render.ts
 *  itself, and the adapter factory hands the same bodies to the mock mailer when it builds the bundle. Building the
 *  bundle is therefore all that is left to do here. */
export async function installMailBundles(): Promise<void> {
  const { adapters } = await import('@/adapters')
  await adapters()
}
