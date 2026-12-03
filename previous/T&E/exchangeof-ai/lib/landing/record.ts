/* The landing counter's one write (Round 3 · Stage 10, lane C; migration 1006).

   `ops.landing_count(event, locale)` is SECURITY DEFINER and executable by app_staff alone; the
   beacon handler is signed out, so it runs in a staff-shaped transaction with no person
   (`asStaff(null, …)`), the way core.lead and the rate-limit buckets are written. The function
   adds one to today's (UTC) `views` or `band_seen` for the locale and stores nothing else. */
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

import type { BeaconHit } from './contract'

export async function countLandingHit(hit: BeaconHit): Promise<void> {
  await asStaff(null, (tx) => rows(tx, raw`select ops.landing_count(${hit.event}, ${hit.locale})`))
}
