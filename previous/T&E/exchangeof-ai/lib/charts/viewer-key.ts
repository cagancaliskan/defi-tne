/* lib/charts/viewer-key.ts — the per-viewer key the Technical workspace stores its layout under
   (charts spec §2.2, §3.5; critique 1 E8).

   A layout is saved in the browser as `te-chart:v1:<viewerKey>:<seriesCode>`. The key is the
   first 16 hex characters of HMAC-SHA256(BETTER_AUTH_SECRET, 'te-chart:v1:' + userId): two people
   on one browser never read each other's layout, and neither the raw user id nor anything
   guessable from it is written to storage. The label keeps this HMAC from ever equalling one the
   same secret signs for another purpose (lib/auth/invitation-link.ts uses its own).

   Server-only: it reads the auth secret. The client receives the 16 hex characters and nothing
   else (`ChartCapabilities.viewerKey`). */
import 'server-only'

import { createHmac } from 'node:crypto'

import { requireSecret } from '@/lib/env/secret'

const LABEL = 'te-chart:v1:'

/** 16 lowercase hex characters — the shape lib/charts/layout-schema.ts `layoutKey` accepts. */
export const VIEWER_KEY = /^[0-9a-f]{16}$/

/** The viewer's storage key. `secret` defaults to BETTER_AUTH_SECRET (refused when weak outside
 *  tests, lib/env/secret.ts); the tests pass their own to show the key depends on it. */
export function viewerKey(userId: string, secret: string = requireSecret('BETTER_AUTH_SECRET')): string {
  if (!userId) throw new TypeError('lib/charts/viewer-key: no user id')
  return createHmac('sha256', secret).update(LABEL + userId).digest('hex').slice(0, 16)
}
