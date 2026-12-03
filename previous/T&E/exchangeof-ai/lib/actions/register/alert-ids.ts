/* The input of "Got it" on the alerts inbox (24 Sep 2026): the open alerts of one group, as a
   comma list in one hidden field, acknowledged all or nothing by `acknowledgeAlertAction`
   (lib/actions/register/alerts.ts).

   Its own module because a `'use server'` file may export only async functions, and the
   schema is tested on its own (tests/actions/register/alerts.test.ts).

   The list is trimmed and de-duplicated BEFORE it is counted, so a repeated id neither counts
   twice toward the fifty nor makes the all-or-nothing count in the statement disagree with
   the rows it can find. One to fifty, every one a uuid. */
import { z } from 'zod'

export const AckAlertsInput = z.object({
  alertIds: z
    .string()
    .transform((s) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))])
    .pipe(z.array(z.string().uuid()).min(1).max(50)),
  idempotencyKey: z.string().min(8),
})

export type AckAlerts = z.output<typeof AckAlertsInput>
