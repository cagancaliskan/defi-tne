/* The job routes' one door (`/api/jobs/<kind>` and `/api/jobs/due`): the caller presents `CRON_SECRET`, as
   `Authorization: Bearer …` (what Vercel's cron and the clock Worker in ops/clock-worker send) or as `x-cron-secret`.
   Moved here unchanged from app/api/jobs/[kind]/route.ts when the second route arrived (free stack P1, 19 Oct 2026):
   a route file may export only its handlers, so the two routes share it from here.
   tests/perimeter/api-route-guards.test.ts holds both routes to it, and it to the weak-secret refusal and the
   constant-time comparison. */
import { isWeakSecret, secretEquals } from '@/lib/env/secret'

export function cronAuthorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  // Fail closed: an unset or placeholder secret is not "anyone may call this".
  if (isWeakSecret(secret)) return false
  const auth = request.headers.get('authorization')
  if (auth && auth.startsWith('Bearer ') && secretEquals(auth.slice('Bearer '.length), secret as string)) return true
  return secretEquals(request.headers.get('x-cron-secret'), secret as string)
}
